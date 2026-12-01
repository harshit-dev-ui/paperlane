import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Check,
  Circle,
  CircleHelp,
  Download,
  Eye,
  FilePlus2,
  FileText,
  Highlighter,
  Image as ImageIcon,
  Images,
  LockKeyhole,
  MousePointer2,
  PenLine,
  Pencil,
  Redo2,
  ShieldCheck,
  Signature,
  Square,
  TextCursorInput,
  Type,
  Undo2,
  UploadCloud,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import * as pdfApi from '../pdf/api';
import {
  inspectEditableWords,
  inspectFormFields,
  inspectPdf,
  runTool,
  supportedTools,
  type EditorMark,
  type FormFieldWidget,
  type NewFormFieldSpec,
  type ToolId,
  type ToolOptions,
} from '../pdf/api';
import type { EditableWord, TextObjectEdit } from '../pdf/existingTextProof';
import { FormFieldWidgetContent } from './FormFieldProperties';
import { effectivePageRotation, LiveOverlays } from './LiveOverlays';
import { getMarkBounds, MarkVisualContent } from './MarkProperties';
import { PageThumbnailRail, type RailPageMeta } from './PageThumbnailRail';
import { PdfThumbnail } from './PdfThumbnail';
import { TransformBox, type TransformRect } from './TransformBox';
import { parseRangeGroupsSafe, rangeIsValid, selectedPagesList } from '../ui/pageRangeUtils';
import { type CatalogTool } from '../ui/toolCatalog';
import { toolInput } from '../ui/toolInput';
import { ToolOptionsPanel, type EditorMode, type ImagePdfSettings, type PageNumberSettings, type WatermarkSettings } from './ToolOptionsPanel';

type FileInfo = { pages?: number; pageSizes?: { width: number; height: number }[]; error?: string };
type DownloadResult = { url: string; filename: string; size: number; previewFile?: File; previewPages?: number };
type ViewMode = 'live' | 'original' | 'applied';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isImage(file: File): boolean {
  return ['image/jpeg', 'image/png'].includes(file.type) || /\.(jpe?g|png)$/i.test(file.name);
}

function ImageThumbnail({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const previewUrl = URL.createObjectURL(file);
    setUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [file]);
  return url ? <img className="image-file-preview" src={url} alt={`Preview of ${file.name}`} /> : <Images size={21} aria-hidden="true" />;
}

function ImageSheetPreview({ file, settings, showOriginal }: { file: File; settings: ImagePdfSettings; showOriginal: boolean }) {
  const [url, setUrl] = useState('');
  const [natural, setNatural] = useState<{ w: number; h: number }>({ w: 3, h: 4 });
  useEffect(() => {
    const previewUrl = URL.createObjectURL(file);
    setUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [file]);

  if (!url) return <Images size={21} aria-hidden="true" />;
  if (showOriginal) {
    return <img className="image-file-preview" src={url} alt={`Preview of ${file.name}`} />;
  }

  let baseW = settings.pageSize === 'a4' ? 595.28 : settings.pageSize === 'letter' ? 612 : natural.w;
  let baseH = settings.pageSize === 'a4' ? 841.89 : settings.pageSize === 'letter' ? 792 : natural.h;
  const desired = settings.orientation === 'auto' ? (natural.w > natural.h ? 'landscape' : 'portrait') : settings.orientation;
  if ((desired === 'landscape') !== (baseW > baseH)) [baseW, baseH] = [baseH, baseW];
  const padX = Math.min(35, (settings.margin / Math.max(1, baseW)) * 100);
  const padY = Math.min(35, (settings.margin / Math.max(1, baseH)) * 100);

  return (
    <div
      className="image-page-frame"
      style={{
        aspectRatio: `${baseW} / ${baseH}`,
        padding: `${padY}% ${padX}%`,
      }}
    >
      <img
        className="image-file-preview"
        src={url}
        alt={`Preview of ${file.name}`}
        style={{ objectFit: settings.fit }}
        onLoad={(event) => {
          const img = event.currentTarget;
          if (img.naturalWidth && img.naturalHeight) {
            setNatural({ w: img.naturalWidth, h: img.naturalHeight });
          }
        }}
      />
    </div>
  );
}

const HANDOFF_TARGETS: { id: ToolId; label: string }[] = [
  { id: 'edit', label: 'Edit PDF' },
  { id: 'watermark', label: 'Watermark' },
  { id: 'page-numbers', label: 'Page numbers' },
  { id: 'sign', label: 'Sign' },
  { id: 'protect', label: 'Protect' },
];

function wordIdentity(w: EditableWord): string {
  return w.objectIndex >= 0
    ? `${w.pageIndex}:${w.objectIndex}:${w.start}`
    : `${w.pageIndex}:fb:${Math.round(w.x * 10)}:${Math.round(w.y * 10)}:${w.start}`;
}

function wordFontCss(word: EditableWord, pageWidth: number): React.CSSProperties {
  const family = word.fontFamily === 'times'
    ? 'Georgia, "Times New Roman", serif'
    : word.fontFamily === 'courier'
      ? '"Courier New", monospace'
      : 'Helvetica, Arial, sans-serif';
  const pt = Math.max(8, Math.min(72, word.fontSize ?? word.height));
  return {
    fontFamily: family,
    fontSize: `${(pt / Math.max(1, pageWidth)) * 100}cqw`,
    fontWeight: word.bold ? 700 : 400,
    fontStyle: word.italic ? 'italic' : 'normal',
    lineHeight: 1,
  };
}

export function ToolWorkspace({
  tool,
  initialFile,
  onConsumeInitialFile,
  onBack,
  onHandoff,
}: {
  tool: CatalogTool;
  initialFile?: File | null;
  onConsumeInitialFile: () => void;
  onBack: () => void;
  onHandoff: (targetId: string, file: File) => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [fileInfo, setFileInfo] = useState<FileInfo[]>([]);
  const [formFields, setFormFields] = useState<{ name: string; value: string; type: 'text' }[]>([]);
  const [formWidgets, setFormWidgets] = useState<FormFieldWidget[]>([]);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [newFormFields, setNewFormFields] = useState<NewFormFieldSpec[]>([]);
  const [movingFieldName, setMovingFieldName] = useState<string | null>(null);
  const [selectedFieldName, setSelectedFieldName] = useState<string | null>(null);
  const [newFieldName, setNewFieldName] = useState('');
  const [newFieldType, setNewFieldType] = useState<'text' | 'checkbox' | 'dropdown'>('text');
  const [newFieldPage, setNewFieldPage] = useState(1);
  const [formsLoaded, setFormsLoaded] = useState(false);
  const [range, setRange] = useState('');
  const [pageOrder, setPageOrder] = useState<number[]>([]);
  const [removedPages, setRemovedPages] = useState<number[]>([]);
  const [rotation, setRotation] = useState<90 | 180 | 270>(90);
  const [imageFormat, setImageFormat] = useState<'jpg' | 'png'>('jpg');
  const [imagePdfSettings, setImagePdfSettings] = useState<ImagePdfSettings>({ pageSize: 'original', orientation: 'auto', fit: 'contain', margin: 0 });
  const [imageWidth, setImageWidth] = useState(1600);
  const [imageQuality, setImageQuality] = useState(90);
  const [pageNumberStart, setPageNumberStart] = useState(1);
  const [pageNumberPosition, setPageNumberPosition] = useState<NonNullable<ToolOptions['pageNumberPosition']>>('bottom-center');
  const [pageNumberSettings, setPageNumberSettings] = useState<PageNumberSettings>({ font: 'helvetica', size: 12, color: '#2b2630', margin: 24, pages: '', prefix: '', suffix: '' });
  const [watermarkText, setWatermarkText] = useState('');
  const [watermarkOpacity, setWatermarkOpacity] = useState(30);
  const [watermarkSettings, setWatermarkSettings] = useState<WatermarkSettings>({ font: 'helvetica', size: 48, rotation: -35, position: 'center', color: '#777777', pages: '' });
  const [cropMargin, setCropMargin] = useState(12);
  const [cropDifferent, setCropDifferent] = useState(false);
  const [cropMargins, setCropMargins] = useState({ top: 12, right: 12, bottom: 12, left: 12 });
  const [cropPages, setCropPages] = useState('');
  const [protectPassword, setProtectPassword] = useState('');
  const [annotations, setAnnotations] = useState<EditorMark[]>([]);
  const [redoAnnotations, setRedoAnnotations] = useState<EditorMark[]>([]);
  const [movingMarkIndex, setMovingMarkIndex] = useState<number | null>(null);
  const [selectedMarkIndex, setSelectedMarkIndex] = useState<number | null>(null);
  const [editingMarkIndex, setEditingMarkIndex] = useState<number | null>(null);
  const [snapGuides, setSnapGuides] = useState<{ x?: number; y?: number }>({});
  const [savedSignature, setSavedSignature] = useState<{ points: { x: number; y: number }[]; thickness?: number; color?: string } | null>(null);
  const [editorMode, setEditorMode] = useState<EditorMode>(tool.id === 'sign' ? 'signature' : 'text');
  const [editorText, setEditorText] = useState('');
  const [editorTextSize, setEditorTextSize] = useState(18);
  const [editorFont, setEditorFont] = useState<'helvetica' | 'times' | 'courier'>('helvetica');
  const [editorColor, setEditorColor] = useState('#2b2630');
  const [textDraft, setTextDraft] = useState<{ page: number; x: number; y: number; text: string } | null>(null);
  const [editableWords, setEditableWords] = useState<EditableWord[]>([]);
  const [wordLoading, setWordLoading] = useState(false);
  const [wordError, setWordError] = useState('');
  const [wordDraft, setWordDraft] = useState<{ word: EditableWord; value: string } | null>(null);
  const [wordChanges, setWordChanges] = useState<{ word: EditableWord; replacement: string }[]>([]);
  const [editorImage, setEditorImage] = useState('');
  const [editorPage, setEditorPage] = useState(1);
  const [previewPage, setPreviewPage] = useState(1);
  const [appliedPage, setAppliedPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [viewMode, setViewMode] = useState<ViewMode>('live');
  const [draftPoints, setDraftPoints] = useState<{ x: number; y: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<DownloadResult | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const editorImageRef = useRef<HTMLInputElement>(null);
  const inlineTextRef = useRef<HTMLInputElement>(null);
  const inlineWordRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const formStageRef = useRef<HTMLDivElement>(null);
  const mountedRef = useRef(true);

  const ready = supportedTools.includes(tool.id as ToolId);
  const input = toolInput(tool);
  const imagesOnly = input.isImage;
  const singleFile = !['merge', 'image-to-pdf', 'scan-to-pdf'].includes(tool.id);
  const isInteractiveCanvasTool = ['edit', 'sign', 'forms'].includes(tool.id);
  const pageCount = files.length > 0 ? fileInfo[0]?.pages : undefined;
  const pageSizes = files.length > 0 ? fileInfo[0]?.pageSizes : undefined;
  const hasInvalidFile = fileInfo.some((info) => Boolean(info.error));
  const inspectionComplete = !input.isPdf || (files.length > 0 && fileInfo.length === files.length);

  useEffect(() => {
    if (initialFile && input.matches(initialFile)) {
      setFiles([initialFile]);
      setPreviewPage(1);
      setResult(null);
      onConsumeInitialFile();
    }
  }, [initialFile, input, onConsumeInitialFile]);

  useEffect(() => {
    let active = true;
    setFileInfo([]); setPageOrder([]); setRemovedPages([]); setRange(''); setResult(null); setError(''); setViewMode('live');
    if (!files.length || !input.isPdf) return;
    Promise.all(files.map(async (file) => {
      try { const details = await inspectPdf(file); return { pages: details.pageCount, pageSizes: details.pageSizes }; }
      catch (cause) { return { error: cause instanceof Error ? cause.message : 'Could not read PDF' }; }
    })).then((items) => {
      if (!active) return;
      setFileInfo(items);
      if (items[0]?.pages) {
        setPageOrder(Array.from({ length: items[0].pages }, (_, index) => index + 1));
        if (tool.id === 'pdf-to-image') setRange(`1-${items[0].pages}`);
      }
    });
    return () => { active = false; };
  }, [files, input.isPdf, tool.id]);

  useEffect(() => {
    setAnnotations([]);
    setRedoAnnotations([]);
    setEditorPage(1);
    setNewFieldPage(1);
    setDraftPoints([]);
    setTextDraft(null);
    setWordDraft(null);
    setWordChanges([]);
    setMovingMarkIndex(null);
    setSelectedMarkIndex(null);
    setEditingMarkIndex(null);
    setMovingFieldName(null);
    setSelectedFieldName(null);
    setSnapGuides({});
    setZoom(1);
    setViewMode('live');
  }, [files]);

  useEffect(() => { if (textDraft) inlineTextRef.current?.focus(); }, [textDraft?.page, textDraft?.x, textDraft?.y]);
  useEffect(() => { if (wordDraft) { inlineWordRef.current?.focus(); inlineWordRef.current?.select(); } }, [wordDraft ? wordIdentity(wordDraft.word) : '']);

  useEffect(() => {
    let active = true;
    setEditableWords([]); setWordError('');
    if (tool.id !== 'edit' || editorMode !== 'replace' || !files[0] || !pageSizes?.[editorPage - 1]) { setWordLoading(false); return; }
    setWordLoading(true);
    inspectEditableWords(files[0], editorPage).then((words) => {
      if (active) { setEditableWords(words); setWordLoading(false); }
    }).catch((cause) => {
      if (active) { setWordError(cause instanceof Error ? cause.message : 'Could not inspect this page text.'); setWordLoading(false); }
    });
    return () => { active = false; };
  }, [files, editorPage, editorMode, pageSizes, tool.id]);

  useEffect(() => {
    let active = true;
    setFormFields([]); setFormWidgets([]); setFormValues({}); setNewFormFields([]); setNewFieldName(''); setFormsLoaded(false);
    if (tool.id !== 'forms' || !files[0]) return;
    inspectFormFields(files[0]).then((fields) => {
      if (!active) return;
      setFormFields(fields);
      setFormValues(Object.fromEntries(fields.map(({ name, value }) => [name, value])));
      setFormsLoaded(true);
    }).catch((cause) => {
      if (!active) return;
      setFormsLoaded(true);
      setError(cause instanceof Error ? cause.message : 'Could not read form fields.');
    });
    if (typeof pdfApi.inspectFormFieldWidgets === 'function') {
      pdfApi.inspectFormFieldWidgets(files[0]).then((widgets) => {
        if (active) setFormWidgets(widgets);
      }).catch(() => { /* Widget coordinates are a progressive enhancement for live preview. */ });
    }
    return () => { active = false; };
  }, [files, tool.id]);

  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);

  function clearResultToLive() {
    setResult(null);
    if (viewMode === 'applied') setViewMode('live');
  }

  function addFiles(next: FileList | File[] | null) {
    if (!next || busy) return;
    const chosen = Array.from(next);
    const valid = chosen.filter(input.matches);
    if (valid.length !== chosen.length) setError(`Choose ${input.label} for this tool.`);
    else setError('');
    if (valid.length) {
      setFiles((previous) => singleFile ? [valid[0]] : [...previous, ...valid]);
      setPreviewPage(1);
      clearResultToLive();
    }
    if (inputRef.current) inputRef.current.value = '';
    if (cameraRef.current) cameraRef.current.value = '';
  }

  function moveFile(index: number, by: number) {
    if (busy) return;
    const next = [...files];
    const destination = index + by;
    if (destination < 0 || destination >= next.length) return;
    [next[index], next[destination]] = [next[destination], next[index]];
    setFiles(next);
  }

  function movePage(index: number, by: number) {
    if (busy) return;
    const destination = index + by;
    if (destination < 0 || destination >= pageOrder.length) return;
    const next = [...pageOrder];
    [next[index], next[destination]] = [next[destination], next[index]];
    setPageOrder(next);
    clearResultToLive();
  }

  function toggleRemoved(page: number) {
    if (busy) return;
    setRemovedPages((current) => current.includes(page) ? current.filter((item) => item !== page) : [...current, page]);
    clearResultToLive();
  }

  function addFormField(point?: { x: number; y: number }, targetPage?: number, allowAutoName = false) {
    if (movingFieldName && point) {
      const field = newFormFields.find((item) => item.name === movingFieldName);
      const size = field && pageSizes?.[field.page - 1];
      if (field && size) {
        setNewFormFields((current) => current.map((item) => item.name === movingFieldName ? { ...item, x: Math.max(0, Math.min(point.x, size.width - item.width)), y: Math.max(0, Math.min(point.y, size.height - item.height)) } : item));
        clearResultToLive();
      }
      setMovingFieldName(null);
      return;
    }
    const pageNum = targetPage ?? newFieldPage;
    let name = newFieldName.trim();
    if (!name && allowAutoName) {
      const prefix = newFieldType === 'checkbox' ? 'Check' : newFieldType === 'dropdown' ? 'Choice' : 'Field';
      let n = newFormFields.length + 1;
      while (formFields.some((f) => f.name === `${prefix} ${n}`) || newFormFields.some((f) => f.name === `${prefix} ${n}`)) n++;
      name = `${prefix} ${n}`;
    }
    if (!name || !pageCount || !Number.isInteger(pageNum) || pageNum < 1 || pageNum > pageCount || formFields.some((field) => field.name === name) || newFormFields.some((field) => field.name === name)) return;
    const size = pageSizes?.[pageNum - 1];
    if (!size || size.width < 40 || size.height < 35) return;
    const isCheckbox = newFieldType === 'checkbox';
    const width = isCheckbox ? Math.min(22, size.width - 24) : Math.min(180, size.width - 24);
    const height = isCheckbox ? Math.min(22, size.height - 12) : Math.min(24, size.height - 12);
    const x = point ? Math.max(0, Math.min(point.x, size.width - width)) : Math.min(48, size.width - width - 12);
    const y = point ? Math.max(0, Math.min(point.y, size.height - height)) : Math.min(48, size.height - height - 12);
    const nextField: NewFormFieldSpec = newFieldType === 'text'
      ? { name, page: pageNum, x, y, width, height }
      : newFieldType === 'checkbox'
        ? { name, page: pageNum, x, y, width, height, fieldType: 'checkbox', checked: false }
        : { name, page: pageNum, x, y, width, height, fieldType: 'dropdown', options: ['Option 1', 'Option 2'] };
    setNewFormFields((current) => [...current, nextField]);
    setSelectedFieldName(name);
    setSelectedMarkIndex(null);
    setNewFieldName('');
    clearResultToLive();
  }

  function updateNewFormField(name: string, patch: Partial<NewFormFieldSpec>) {
    setNewFormFields((current) => current.map((field) => field.name === name ? { ...field, ...patch } : field));
    if (patch.name && selectedFieldName === name) setSelectedFieldName(patch.name);
    clearResultToLive();
  }

  function duplicateNewFormField(field: NewFormFieldSpec) {
    const size = pageSizes?.[field.page - 1];
    if (!size) return;
    let copyName = `${field.name} copy`;
    let n = 2;
    while (formFields.some((f) => f.name === copyName) || newFormFields.some((f) => f.name === copyName)) {
      copyName = `${field.name} copy ${n++}`;
    }
    const x = Math.max(0, Math.min(size.width - field.width, field.x + 14));
    const y = Math.max(0, Math.min(size.height - field.height, field.y - 14));
    setNewFormFields((current) => [...current, { ...field, name: copyName, x, y }]);
    setSelectedFieldName(copyName);
    clearResultToLive();
  }

  function pointOnPage(event: React.PointerEvent<HTMLDivElement> | React.MouseEvent<HTMLDivElement>, pageNumber: number) {
    const rect = event.currentTarget.getBoundingClientRect();
    const size = pageSizes?.[pageNumber - 1];
    if (!size || !rect.width || !rect.height || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return null;
    return {
      x: Math.round(Math.max(0, Math.min(size.width, (event.clientX - rect.left) / rect.width * size.width))),
      y: Math.round(Math.max(0, Math.min(size.height, (1 - (event.clientY - rect.top) / rect.height) * size.height))),
    };
  }

  function stagePoint(event: React.PointerEvent<HTMLDivElement> | React.MouseEvent<HTMLDivElement>) {
    return pointOnPage(event, editorPage);
  }

  function handleEditorClick(event: React.MouseEvent<HTMLDivElement>) {
    if (busy || (movingMarkIndex === null && movingFieldName === null && ['ink', 'signature', 'replace'].includes(editorMode))) return;
    if (editorMode === 'select' && movingMarkIndex === null && movingFieldName === null) {
      setSelectedMarkIndex(null);
      setSelectedFieldName(null);
      return;
    }
    const point = stagePoint(event);
    if (!point) return;
    if (editorMode === 'field' || movingFieldName !== null) {
      addFormField(point, editorPage, true);
      return;
    }
    placeEditorMark(point);
  }

  function applyTransformToMark(mark: EditorMark, next: TransformRect): EditorMark {
    if ('points' in mark) {
      const old = getMarkBounds(mark);
      const scaleX = old.width > 0 ? next.width / old.width : 1;
      const scaleY = old.height > 0 ? next.height / old.height : 1;
      return {
        ...mark,
        points: mark.points.map((p) => ({
          x: Math.round(next.x + (p.x - old.x) * scaleX),
          y: Math.round(next.y + (p.y - old.y) * scaleY),
        })),
      };
    }
    if (mark.kind === 'text') {
      return {
        ...mark,
        x: next.x,
        y: next.y,
        size: Math.max(8, Math.min(72, Math.round(next.height))),
        ...(next.rotation ? { rotation: next.rotation } : { rotation: undefined }),
      };
    }
    return {
      ...mark,
      x: next.x,
      y: next.y,
      width: next.width,
      height: next.height,
      ...(next.rotation ? { rotation: next.rotation } : { rotation: undefined }),
    };
  }

  function handleEditorKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (busy) return;
    if ((event.key === 'Delete' || event.key === 'Backspace') && (selectedMarkIndex !== null || selectedFieldName !== null)) {
      event.preventDefault();
      if (selectedMarkIndex !== null) removeEditorMark(selectedMarkIndex);
      else if (selectedFieldName !== null) {
        setNewFormFields((current) => current.filter((f) => f.name !== selectedFieldName));
        setSelectedFieldName(null);
        clearResultToLive();
      }
      return;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      const step = event.shiftKey ? 10 : 2;
      const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
      const dy = event.key === 'ArrowUp' ? step : event.key === 'ArrowDown' ? -step : 0;
      const size = pageSizes?.[editorPage - 1];
      if (!size) return;
      if (selectedMarkIndex !== null) {
        event.preventDefault();
        setAnnotations((current) => current.map((item, idx) => {
          if (idx !== selectedMarkIndex) return item;
          const b = getMarkBounds(item);
          const nx = Math.max(0, Math.min(size.width - b.width, b.x + dx));
          const ny = Math.max(0, Math.min(size.height - b.height, b.y + dy));
          return applyTransformToMark(item, { ...b, x: nx, y: ny });
        }));
        clearResultToLive();
        return;
      }
      if (selectedFieldName !== null) {
        event.preventDefault();
        const field = newFormFields.find((f) => f.name === selectedFieldName);
        if (field) {
          updateNewFormField(field.name, {
            x: Math.max(0, Math.min(size.width - field.width, field.x + dx)),
            y: Math.max(0, Math.min(size.height - field.height, field.y + dy)),
          });
        }
        return;
      }
    }
    if (!['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    const size = pageSizes?.[editorPage - 1];
    if (size) placeEditorMark({ x: Math.round(size.width / 2), y: Math.round(size.height / 2) });
  }

  function handleEditorPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (busy || movingMarkIndex !== null || !['ink', 'signature'].includes(editorMode) || event.button !== 0) return;
    event.preventDefault();
    const point = stagePoint(event);
    if (!point) return;
    setDraftPoints([point]);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function handleEditorPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (!draftPoints.length || !event.buttons) return;
    const point = stagePoint(event);
    if (point) setDraftPoints((current) => [...current, point]);
  }

  function handleEditorPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (!draftPoints.length) return;
    const point = stagePoint(event);
    const points = point ? [...draftPoints, point] : draftPoints;
    const moved = points.some(({ x, y }) => Math.hypot(x - points[0].x, y - points[0].y) >= 3);
    if (moved) {
      const nextMark: EditorMark = {
        kind: editorMode as 'ink' | 'signature',
        page: editorPage,
        points,
        thickness: editorMode === 'signature' ? 2 : 1.5,
        ...(editorColor !== '#2b2630' ? { color: editorColor } : {}),
      };
      if (editorMode === 'signature') {
        setSavedSignature({ points, thickness: 2, color: editorColor !== '#2b2630' ? editorColor : undefined });
      }
      setAnnotations((current) => {
        setSelectedMarkIndex(current.length);
        return [...current, nextMark];
      });
      setRedoAnnotations([]);
      clearResultToLive();
    }
    setDraftPoints([]);
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  }

  function handleEditorPointerCancel(event: React.PointerEvent<HTMLDivElement>) {
    setDraftPoints([]);
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  }

  function placeEditorMark(point: { x: number; y: number }) {
    let mark: EditorMark | null = null;
    const size = pageSizes?.[editorPage - 1];
    if (!size) return;
    if (movingMarkIndex !== null) {
      setAnnotations((current) => current.map((item, index) => {
        if (index !== movingMarkIndex) return item;
        if ('points' in item) {
          const xs = item.points.map((position) => position.x);
          const ys = item.points.map((position) => position.y);
          const dx = Math.max(-Math.min(...xs), Math.min(point.x - Math.min(...xs), size.width - Math.max(...xs)));
          const dy = Math.max(-Math.min(...ys), Math.min(point.y - Math.min(...ys), size.height - Math.max(...ys)));
          return { ...item, points: item.points.map((position) => ({ x: position.x + dx, y: position.y + dy })) };
        }
        const width = item.kind === 'text' ? item.text.length * (item.size ?? 18) : item.width;
        const height = item.kind === 'text' ? item.size ?? 18 : item.height;
        return { ...item, x: Math.max(0, Math.min(point.x, size.width - width)), y: Math.max(0, Math.min(point.y, size.height - height)) };
      }));
      setMovingMarkIndex(null);
      clearResultToLive();
      return;
    }
    if (editorMode === 'text') {
      if (editorText.trim()) {
        mark = {
          kind: 'text',
          page: editorPage,
          x: Math.max(0, Math.min(point.x, size.width - editorText.trim().length * editorTextSize)),
          y: Math.max(0, Math.min(point.y, size.height - editorTextSize)),
          text: editorText.trim(),
          size: editorTextSize,
          ...(editorFont !== 'helvetica' ? { font: editorFont } : {}),
          ...(editorColor !== '#2b2630' ? { color: editorColor } : {}),
        };
      } else {
        setEditingMarkIndex(null);
        setTextDraft({ page: editorPage, ...point, text: '' });
      }
    }
    if (editorMode === 'rectangle') {
      const width = Math.min(100, size.width);
      const height = Math.min(60, size.height);
      mark = {
        kind: 'rectangle',
        page: editorPage,
        x: Math.min(point.x, size.width - width),
        y: Math.min(point.y, size.height - height),
        width,
        height,
        ...(editorColor !== '#2b2630' ? { color: editorColor } : {}),
      };
    }
    if (editorMode === 'ellipse') {
      const width = Math.min(100, size.width);
      const height = Math.min(70, size.height);
      mark = {
        kind: 'ellipse',
        page: editorPage,
        x: Math.min(point.x, size.width - width),
        y: Math.min(point.y, size.height - height),
        width,
        height,
        ...(editorColor !== '#2b2630' ? { color: editorColor } : {}),
      };
    }
    if (editorMode === 'highlight') {
      const width = Math.min(140, size.width);
      const height = Math.min(20, size.height);
      mark = {
        kind: 'highlight',
        page: editorPage,
        x: Math.min(point.x, size.width - width),
        y: Math.min(point.y, size.height - height),
        width,
        height,
        color: '#facc15',
        opacity: 0.35,
      };
    }
    if (editorMode === 'image' && editorImage) {
      const width = Math.min(120, size.width);
      const height = Math.min(90, size.height);
      mark = { kind: 'image', page: editorPage, x: Math.min(point.x, size.width - width), y: Math.min(point.y, size.height - height), width, height, dataUrl: editorImage };
    }
    if (mark) {
      setAnnotations((current) => {
        setSelectedMarkIndex(current.length);
        setSelectedFieldName(null);
        return [...current, mark!];
      });
      setRedoAnnotations([]);
      clearResultToLive();
    }
  }

  function commitTextDraft() {
    if (!textDraft) return;
    const text = textDraft.text.trim();
    const size = pageSizes?.[textDraft.page - 1];
    if (text && size) {
      if (editingMarkIndex !== null) {
        setAnnotations((current) => current.map((item, idx) => idx === editingMarkIndex && item.kind === 'text' ? { ...item, text } : item));
        clearResultToLive();
      } else {
        setAnnotations((current) => {
          setSelectedMarkIndex(current.length);
          setSelectedFieldName(null);
          return [
            ...current,
            {
              kind: 'text',
              page: textDraft.page,
              x: Math.max(0, Math.min(textDraft.x, size.width - text.length * editorTextSize)),
              y: Math.max(0, Math.min(textDraft.y, size.height - editorTextSize)),
              text,
              size: editorTextSize,
              ...(editorFont !== 'helvetica' ? { font: editorFont } : {}),
              ...(editorColor !== '#2b2630' ? { color: editorColor } : {}),
            },
          ];
        });
        setRedoAnnotations([]);
        clearResultToLive();
      }
    }
    setEditingMarkIndex(null);
    setTextDraft(null);
  }

  function commitWordDraft() {
    if (!wordDraft) return;
    const replacement = wordDraft.value.trim();
    if (/[\u0000-\u001f\u007f]/.test(replacement)) {
      setWordError('Use visible text characters without control codes.');
      return;
    }
    const selected = wordDraft.word;
    const selectedId = wordIdentity(selected);
    setWordChanges((current) => {
      const others = current.filter(({ word }) => wordIdentity(word) !== selectedId);
      return replacement === selected.text ? others : [...others, { word: selected, replacement }];
    });
    setWordError('');
    setWordDraft(null);
    clearResultToLive();
  }

  function textObjectEdits(): TextObjectEdit[] {
    const groups = new Map<string, { word: EditableWord; items: { word: EditableWord; replacement: string }[] }>();
    for (const change of wordChanges) {
      const key = change.word.objectIndex >= 0
        ? `${change.word.pageIndex}:${change.word.objectIndex}`
        : `fb:${wordIdentity(change.word)}`;
      const group = groups.get(key) ?? { word: change.word, items: [] };
      group.items.push(change);
      groups.set(key, group);
    }
    return Array.from(groups.values(), ({ word, items }) => {
      const replacementText = items
        .slice()
        .sort((a, b) => b.word.start - a.word.start)
        .reduce((text, item) => text.slice(0, item.word.start) + item.replacement + text.slice(item.word.end), word.objectText);
      const needsVisualMeta = word.objectIndex < 0 || Boolean(word.embeddedFont) || items.some((i) => !i.replacement.trim());
      if (!needsVisualMeta) {
        return {
          pageIndex: word.pageIndex,
          objectIndex: word.objectIndex,
          originalText: word.objectText,
          replacementText,
        };
      }
      return {
        pageIndex: word.pageIndex,
        objectIndex: word.objectIndex,
        originalText: word.objectText,
        replacementText,
        ...(word.embeddedFont ? { embeddedFont: true } : {}),
        ...(word.objectIndex < 0 ? { useVisualReplacement: true } : {}),
        wordEdits: items.map(({ word: w, replacement }) => ({
          text: w.text,
          replacement,
          x: w.x,
          y: w.y,
          width: w.width,
          height: w.height,
          fontSize: w.fontSize,
          fontFamily: w.fontFamily,
          bold: w.bold,
          italic: w.italic,
        })),
      };
    });
  }

  function importEditorImage(file?: File) {
    if (!file) return;
    if (!isImage(file)) { setError('Choose a JPG or PNG image.'); return; }
    const reader = new FileReader();
    reader.onload = () => { setEditorImage(String(reader.result)); setEditorMode('image'); setError(''); };
    reader.onerror = () => setError('Could not read this image.');
    reader.readAsDataURL(file);
  }

  function undoEditorMark() {
    setAnnotations((current) => {
      if (!current.length) return current;
      const last = current[current.length - 1];
      setRedoAnnotations((redo) => [...redo, last]);
      return current.slice(0, -1);
    });
    setMovingMarkIndex(null);
    clearResultToLive();
  }

  function redoEditorMark() {
    setRedoAnnotations((current) => {
      if (!current.length) return current;
      const next = current[current.length - 1];
      setAnnotations((marks) => [...marks, next]);
      return current.slice(0, -1);
    });
    clearResultToLive();
  }

  function removeEditorMark(index: number) {
    setAnnotations((current) => current.filter((_, itemIndex) => itemIndex !== index));
    if (movingMarkIndex === index) setMovingMarkIndex(null);
    if (selectedMarkIndex === index) setSelectedMarkIndex(null);
    else if (selectedMarkIndex !== null && selectedMarkIndex > index) setSelectedMarkIndex(selectedMarkIndex - 1);
    clearResultToLive();
  }

  function duplicateMark(index: number) {
    const target = annotations[index];
    const size = target && pageSizes?.[target.page - 1];
    if (!target || !size) return;
    let copy: EditorMark;
    if ('points' in target) {
      copy = { ...target, points: target.points.map((p) => ({ x: Math.min(size.width, p.x + 14), y: Math.max(0, p.y - 14) })) };
    } else {
      const b = getMarkBounds(target);
      copy = {
        ...target,
        x: Math.max(0, Math.min(size.width - b.width, target.x + 14)),
        y: Math.max(0, Math.min(size.height - b.height, target.y - 14)),
      };
    }
    setAnnotations((current) => {
      setSelectedMarkIndex(current.length);
      return [...current, copy];
    });
    setRedoAnnotations([]);
    clearResultToLive();
  }

  function stampSavedSignature() {
    if (!savedSignature) return;
    const size = pageSizes?.[editorPage - 1];
    if (!size) return;
    const xs = savedSignature.points.map((p) => p.x);
    const ys = savedSignature.points.map((p) => p.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const w = Math.max(10, Math.max(...xs) - minX);
    const h = Math.max(10, Math.max(...ys) - minY);
    const targetX = Math.max(0, Math.min(size.width - w, (size.width - w) / 2));
    const targetY = Math.max(0, Math.min(size.height - h, 96));
    const stamped: EditorMark = {
      kind: 'signature',
      page: editorPage,
      points: savedSignature.points.map((p) => ({ x: Math.round(targetX + (p.x - minX)), y: Math.round(targetY + (p.y - minY)) })),
      thickness: savedSignature.thickness ?? 2,
      ...(savedSignature.color ? { color: savedSignature.color } : {}),
    };
    setAnnotations((current) => {
      setSelectedMarkIndex(current.length);
      return [...current, stamped];
    });
    setRedoAnnotations([]);
    clearResultToLive();
  }

  const canRun = ready && !busy && inspectionComplete && files.length >= (tool.id === 'merge' ? 2 : 1) && !hasInvalidFile &&
    (!['split', 'extract', 'pdf-to-image'].includes(tool.id) || rangeIsValid(range, pageCount)) &&
    (!imagesOnly || (Number.isFinite(imagePdfSettings.margin) && imagePdfSettings.margin >= 0 && imagePdfSettings.margin <= 144)) &&
    (tool.id !== 'pdf-to-image' || (Number.isInteger(imageWidth) && imageWidth >= 300 && imageWidth <= 4000 && Number.isInteger(imageQuality) && imageQuality >= 10 && imageQuality <= 100)) &&
    (tool.id !== 'rotate' || !range.trim() || rangeIsValid(range, pageCount)) &&
    (tool.id !== 'remove' || (removedPages.length > 0 && removedPages.length < (pageCount ?? 0))) &&
    (tool.id !== 'page-numbers' || (Number.isInteger(pageNumberStart) && pageNumberStart >= 1 && pageNumberStart <= 999999 && pageNumberSettings.size >= 8 && pageNumberSettings.size <= 72 && pageNumberSettings.margin >= 0 && pageNumberSettings.margin <= 200 && (!pageNumberSettings.pages.trim() || rangeIsValid(pageNumberSettings.pages, pageCount)))) &&
    (tool.id !== 'watermark' || (watermarkText.trim().length > 0 && watermarkOpacity >= 1 && watermarkOpacity <= 100 && watermarkSettings.size >= 8 && watermarkSettings.size <= 120 && watermarkSettings.rotation >= -180 && watermarkSettings.rotation <= 180 && (!watermarkSettings.pages.trim() || rangeIsValid(watermarkSettings.pages, pageCount)))) &&
    (tool.id !== 'crop' || (cropDifferent ? Object.values(cropMargins).every((margin) => Number.isFinite(margin) && margin >= 0 && margin <= 200) : Number.isFinite(cropMargin) && cropMargin >= 0 && cropMargin <= 200 && Boolean(pageSizes?.every(({ width, height }) => cropMargin * 2 < Math.min(width, height)))) && (!cropPages.trim() || rangeIsValid(cropPages, pageCount))) &&
    (tool.id !== 'protect' || protectPassword.trim().length > 0) &&
    (tool.id !== 'forms' || (formsLoaded && (formFields.length > 0 || newFormFields.length > 0))) &&
    (tool.id !== 'sign' || annotations.length > 0) &&
    (tool.id !== 'edit' || (editorMode === 'replace' ? wordChanges.length > 0 : (annotations.length > 0 || newFormFields.length > 0)));

  async function process() {
    if (!canRun) return;
    setBusy(true); setError(''); setResult(null);
    const options: ToolOptions = {};
    if (tool.id === 'split' || tool.id === 'extract' || tool.id === 'pdf-to-image') options.pageRanges = range;
    if (tool.id === 'organize') options.pageOrder = pageOrder;
    if (tool.id === 'remove') options.removePages = removedPages;
    if (tool.id === 'rotate') { options.rotation = rotation; options.rotationPages = range; }
    if (imagesOnly) { options.imagePageSize = imagePdfSettings.pageSize; options.imageOrientation = imagePdfSettings.orientation; options.imageFit = imagePdfSettings.fit; options.imageMargin = imagePdfSettings.margin; }
    if (tool.id === 'pdf-to-image') { options.imageFormat = imageFormat; options.imageWidth = imageWidth; options.imageQuality = imageQuality / 100; }
    if (tool.id === 'page-numbers') { options.pageNumberStart = pageNumberStart; options.pageNumberPosition = pageNumberPosition; options.pageNumberFont = pageNumberSettings.font; options.pageNumberSize = pageNumberSettings.size; options.pageNumberColor = pageNumberSettings.color; options.pageNumberMargin = pageNumberSettings.margin; options.pageNumberPages = pageNumberSettings.pages; options.pageNumberPrefix = pageNumberSettings.prefix; options.pageNumberSuffix = pageNumberSettings.suffix; }
    if (tool.id === 'watermark') { options.watermarkText = watermarkText.trim(); options.watermarkOpacity = watermarkOpacity / 100; options.watermarkFont = watermarkSettings.font; options.watermarkSize = watermarkSettings.size; options.watermarkRotation = watermarkSettings.rotation; options.watermarkPosition = watermarkSettings.position; options.watermarkColor = watermarkSettings.color; options.watermarkPages = watermarkSettings.pages; }
    if (tool.id === 'crop') { options.cropMargin = cropMargin; if (cropDifferent) options.cropMargins = cropMargins; options.cropPages = cropPages; }
    if (tool.id === 'protect') options.protectPassword = protectPassword;
    if (tool.id === 'forms') options.formValues = formValues;
    if ((tool.id === 'forms' || (tool.id === 'edit' && editorMode !== 'replace')) && newFormFields.length) options.newFormFields = newFormFields;
    if (tool.id === 'edit' || tool.id === 'sign') options.annotations = tool.id === 'edit' && editorMode === 'replace' ? [] : annotations;
    if (tool.id === 'edit' && editorMode === 'replace') options.textObjectEdits = textObjectEdits();
    try {
      const output = await runTool(tool.id as ToolId, files, options);
      if (!mountedRef.current) return;
      const previewFile = output.mimeType === 'application/pdf' && tool.id !== 'protect'
        ? new File([output.blob], output.filename, { type: output.mimeType })
        : undefined;
      let previewPages: number | undefined;
      if (previewFile) {
        try {
          previewPages = (await inspectPdf(previewFile)).pageCount;
        } catch {
          previewPages = undefined;
        }
      }
      if (!mountedRef.current) return;
      setAppliedPage(1);
      setResult({ url: URL.createObjectURL(output.blob), filename: output.filename, size: output.blob.size, previewFile, previewPages });
      if (previewFile && !isInteractiveCanvasTool) {
        setViewMode('applied');
      }
    } catch (cause) {
      if (mountedRef.current) setError(cause instanceof Error ? cause.message : 'This operation could not finish. Please try another file.');
    } finally {
      if (mountedRef.current) setBusy(false);
    }
  }

  // Live summary pill text for the stage header
  const liveSummary = useMemo(() => {
    if (viewMode === 'applied' && result?.previewFile) return 'Applied output';
    if (viewMode === 'original') return 'Original source';
    if (!input.isPdf && !imagesOnly) return 'Source file';
    switch (tool.id) {
      case 'rotate':
        return `Live · +${rotation}°${range.trim() ? ` (${range})` : ' all pages'}`;
      case 'watermark':
        return watermarkText.trim() ? `Live · "${watermarkText.trim()}"` : 'Live preview';
      case 'page-numbers':
        return `Live · ${pageNumberSettings.prefix}${pageNumberStart}${pageNumberSettings.suffix}…`;
      case 'crop':
        return `Live · ${cropDifferent ? `${cropMargins.top}/${cropMargins.right}/${cropMargins.bottom}/${cropMargins.left}` : cropMargin} pt trim`;
      case 'remove':
        return removedPages.length
          ? `Live · ${removedPages.length} removed (${Math.max(0, (pageCount ?? 0) - removedPages.length)} kept)`
          : 'Live · No pages marked';
      case 'organize':
        return pageOrder.length ? `Live · Order: ${pageOrder.slice(0, 6).join(', ')}${pageOrder.length > 6 ? '…' : ''}` : 'Live preview';
      case 'extract':
        return rangeIsValid(range, pageCount) ? `Live · ${selectedPagesList(range, pageCount).length} selected` : 'Live preview';
      case 'split': {
        const groups = parseRangeGroupsSafe(range, pageCount);
        return groups ? `Live · ${groups.length} split parts` : 'Live preview';
      }
      case 'edit':
      case 'sign':
        return `Live · ${annotations.length} ${annotations.length === 1 ? 'mark' : 'marks'}${newFormFields.length ? ` · ${newFormFields.length} ${newFormFields.length === 1 ? 'field' : 'fields'}` : ''}${wordChanges.length ? ` · ${wordChanges.length} words` : ''}`;
      case 'forms': {
        const filled = Object.values(formValues).filter((v) => v.trim().length > 0).length;
        return `Live · ${filled} filled · ${newFormFields.length} new`;
      }
      case 'image-to-pdf':
      case 'scan-to-pdf':
        return `Live · ${imagePdfSettings.pageSize.toUpperCase()} · ${imagePdfSettings.fit}`;
      default:
        return 'Live preview';
    }
  }, [
    annotations.length, cropDifferent, cropMargin, cropMargins, formValues, imagePdfSettings.fit,
    imagePdfSettings.pageSize, newFormFields.length, pageCount, pageNumberSettings.prefix,
    pageNumberSettings.suffix, pageNumberStart, pageOrder, range, removedPages.length,
    result?.previewFile, rotation, tool.id, viewMode, watermarkText, wordChanges.length, input.isPdf, imagesOnly,
  ]);

  // Determine active source page when organizing or viewing applied result
  const activeSourcePage = useMemo(() => {
    if (!pageCount) return 1;
    if (tool.id === 'organize' && viewMode === 'live' && pageOrder.length) {
      return pageOrder[Math.min(previewPage - 1, pageOrder.length - 1)] ?? 1;
    }
    return Math.min(previewPage, pageCount);
  }, [pageCount, pageOrder, previewPage, tool.id, viewMode]);

  // Thumbnail rail items reflecting live changes on every page
  const railPages = useMemo<RailPageMeta[]>(() => {
    if (!pageCount) return [];
    if (tool.id === 'organize' && viewMode === 'live' && pageOrder.length) {
      return pageOrder.map((srcPage, idx) => ({
        pageNumber: idx + 1,
        label: `Out ${idx + 1} (P${srcPage})`,
        badge: srcPage !== idx + 1 ? `P${srcPage}` : undefined,
      }));
    }
    const splitGroups = tool.id === 'split' ? parseRangeGroupsSafe(range, pageCount) : null;
    const extractSet = tool.id === 'extract' ? new Set(selectedPagesList(range, pageCount)) : null;

    return Array.from({ length: pageCount }, (_, index) => {
      const pageNumber = index + 1;
      const rot = effectivePageRotation(tool.id, pageNumber, pageCount, rotation, range, viewMode === 'original');
      const isRemoved = tool.id === 'remove' && viewMode !== 'original' && removedPages.includes(pageNumber);
      const editCount = ['edit', 'sign'].includes(tool.id)
        ? annotations.filter((m) => m.page === pageNumber).length + wordChanges.filter((w) => w.word.pageIndex + 1 === pageNumber).length
        : tool.id === 'forms'
          ? newFormFields.filter((f) => f.page === pageNumber).length
          : 0;
      const splitIndex = splitGroups ? splitGroups.findIndex((g) => g.includes(pageNumber)) : -1;
      const excluded = (tool.id === 'extract' && Boolean(range.trim()) && extractSet && !extractSet.has(pageNumber))
        || (tool.id === 'split' && Boolean(range.trim()) && splitGroups !== null && splitIndex === -1);

      let badge: string | undefined;
      let badgeTone: RailPageMeta['badgeTone'] = 'default';
      if (isRemoved) { badge = 'Del'; badgeTone = 'removed'; }
      else if (rot) { badge = `${rot}°`; }
      else if (editCount > 0) { badge = `${editCount}`; badgeTone = 'edited'; }
      else if (splitIndex >= 0) { badge = `Pt ${splitIndex + 1}`; badgeTone = 'split'; }

      return { pageNumber, badge, badgeTone, removed: isRemoved, excluded, rotation: rot };
    });
  }, [
    annotations, newFormFields, pageCount, pageOrder, range, removedPages,
    rotation, tool.id, viewMode, wordChanges,
  ]);

  const currentStageFile = viewMode === 'applied' && result?.previewFile ? result.previewFile : files[0];
  const currentStagePageCount = viewMode === 'applied' && result?.previewFile
    ? (result.previewPages ?? pageCount ?? 1)
    : pageCount;
  const currentStagePage = viewMode === 'applied' && result?.previewFile
    ? appliedPage
    : tool.id === 'organize' && viewMode === 'live'
      ? activeSourcePage
      : Math.min(previewPage, pageCount ?? 1);

  const currentPageSize = pageSizes?.[currentStagePage - 1] ?? { width: 612, height: 792 };
  const activeRotation = viewMode === 'applied' ? 0 : effectivePageRotation(tool.id, currentStagePage, pageCount ?? 1, rotation, range, viewMode === 'original');
  const swappedAspect = activeRotation === 90 || activeRotation === 270;
  const sheetAspect = swappedAspect ? `${currentPageSize.height} / ${currentPageSize.width}` : `${currentPageSize.width} / ${currentPageSize.height}`;
  const sheetBaseWidth = Math.round(540 * zoom);
  const renderPixelWidth = Math.max(520, Math.round(640 * zoom));

  const cropControls = tool.id === 'crop' ? (
    <div className="option-block settings-editor crop-extra">
      <label className="crop-mode">
        <input type="checkbox" checked={cropDifferent} onChange={(event) => { setCropDifferent(event.target.checked); clearResultToLive(); }} />
        Use different margins for each side
      </label>
      {cropDifferent && (
        <div className="crop-grid">
          {(['top', 'right', 'bottom', 'left'] as const).map((side) => (
            <label key={side} htmlFor={`crop-${side}`}>
              {side[0].toUpperCase() + side.slice(1)}
              <input
                id={`crop-${side}`}
                type="number"
                min="0"
                max="200"
                value={cropMargins[side]}
                onChange={(event) => { setCropMargins((current) => ({ ...current, [side]: Number(event.target.value) })); clearResultToLive(); }}
              />
            </label>
          ))}
        </div>
      )}
      <label htmlFor="crop-pages">Pages to crop</label>
      <input
        id="crop-pages"
        type="text"
        placeholder={pageCount ? `All ${pageCount} pages` : 'All pages'}
        value={cropPages}
        onChange={(event) => { setCropPages(event.target.value); clearResultToLive(); }}
        aria-invalid={Boolean(cropPages) && !rangeIsValid(cropPages, pageCount)}
      />
      <p>Leave page selection empty for all pages. Cropping hides content outside the visible area; it does not remove that content from the file.</p>
    </div>
  ) : null;

  return (
    <main className={`workspace-main ${files.length ? 'workspace-active' : 'workspace-intake'}`}>
      <div className="workspace-toolbar">
        <button className="back-link" onClick={onBack}>All tools</button>
        <span className="workspace-divider" aria-hidden="true">/</span>
        <h1>{tool.title}</h1>
        <span className="workspace-privacy"><LockKeyhole size={15} aria-hidden="true" /> Files stay on your device</span>
      </div>
      <p className="workspace-description">{tool.description}</p>
      {!ready ? (
        <section className="planned-panel">
          <div className="planned-icon"><CircleHelp size={32} /></div>
          <h2>On the roadmap</h2>
          <p>We're building this tool for local browser processing. It will appear here only after its output and limits have been verified.</p>
          <button className="primary-button" onClick={onBack}>Back to all tools</button>
        </section>
      ) : (
        <div className="workspace-layout">
          <section className="work-card" aria-labelledby="files-heading">
            <div className="panel-heading">
              <h2 id="files-heading">{files.length ? 'Selected files' : `Add your ${input.label}`}</h2>
              {files.length > 0 && (
                <button
                  className="quiet-button"
                  disabled={busy}
                  onClick={() => { setFiles([]); setResult(null); setError(''); setProtectPassword(''); setViewMode('live'); }}
                >
                  Clear all
                </button>
              )}
            </div>

            <input ref={inputRef} className="sr-only" type="file" disabled={busy} accept={input.accept} multiple={!singleFile} onChange={(event) => addFiles(event.target.files)} aria-label={`Choose ${input.label}`} />
            {tool.id === 'scan-to-pdf' && <input ref={cameraRef} className="sr-only" type="file" accept="image/jpeg,image/png" capture="environment" disabled={busy} onChange={(event) => addFiles(event.target.files)} aria-label="Capture a page" />}
            {tool.id === 'edit' && <input ref={editorImageRef} className="sr-only" type="file" accept="image/jpeg,image/png" onChange={(event) => importEditorImage(event.target.files?.[0])} aria-label="Choose image to add" />}

            {files.length === 0 && (
              <div
                className={`dropzone ${isDragging ? 'dragging' : ''}`}
                onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
                onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setIsDragging(false); }}
                onDrop={(event) => { event.preventDefault(); setIsDragging(false); addFiles(event.dataTransfer.files); }}
              >
                <span className="upload-icon"><UploadCloud size={30} /></span>
                <strong>Drop {input.shortLabel} here</strong>
                <span>or choose files from your device</span>
                <button className="secondary-button" disabled={busy} onClick={() => inputRef.current?.click()}>
                  <FilePlus2 size={17} /> Choose files
                </button>
              </div>
            )}
            {files.length === 0 && error && <div className="error-banner" role="alert">{error}</div>}

            {files.length > 0 && (
              <div className="file-intake-bar">
                <p className="selection-count" role="status">{files.length} {files.length === 1 ? 'file' : 'files'} selected</p>
                <div className="file-list" aria-label="Selected files">
                  {files.map((file, index) => (
                    <div className="file-row" key={`${file.name}-${file.lastModified}-${index}`}>
                      <span className="file-badge">{imagesOnly ? <ImageThumbnail file={file} /> : <FileText size={20} />}</span>
                      <div className="file-detail">
                        <strong title={file.name}>{file.name}</strong>
                        <span className="tabular">
                          {formatBytes(file.size)}{fileInfo[index]?.pages ? ` · ${fileInfo[index].pages} pages` : ''}
                        </span>
                        {fileInfo[index]?.error && <span className="inline-error">{fileInfo[index].error}</span>}
                      </div>
                      {!singleFile && (
                        <div className="file-actions">
                          <button onClick={() => moveFile(index, -1)} disabled={busy || index === 0} aria-label={`Move ${file.name} up`}>Up</button>
                          <button onClick={() => moveFile(index, 1)} disabled={busy || index === files.length - 1} aria-label={`Move ${file.name} down`}>Down</button>
                        </div>
                      )}
                      <button className="icon-button" disabled={busy} onClick={() => setFiles(files.filter((_, item) => item !== index))} aria-label={`Remove ${file.name}`}>
                        <X size={17} />
                      </button>
                    </div>
                  ))}
                </div>
                <div
                  className={`compact-upload ${isDragging ? 'dragging' : ''}`}
                  onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }}
                  onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setIsDragging(false); }}
                  onDrop={(event) => { event.preventDefault(); setIsDragging(false); addFiles(event.dataTransfer.files); }}
                >
                  <button className="add-more" disabled={busy} onClick={() => inputRef.current?.click()}>
                    <FilePlus2 size={16} /> {singleFile ? 'Replace file' : 'Add more files'}
                  </button>
                  <span>or drop {input.shortLabel} here</span>
                </div>
              </div>
            )}
            {tool.id === 'scan-to-pdf' && (
              <button className="secondary-button camera-button" disabled={busy} onClick={() => cameraRef.current?.click()}>
                Capture with camera
              </button>
            )}

            {/* LIVE DOCUMENT PREVIEW (All non-interactive-canvas tools) */}
            {files.length > 0 && !isInteractiveCanvasTool && (
              <div className="document-viewer" aria-label="Document preview">
                <div className="studio-header">
                  <div className="studio-title-group">
                    <strong>{viewMode === 'applied' && result ? result.filename : singleFile ? files[0].name : `${files.length} files in output order`}</strong>
                    <span className={`live-pill ${viewMode === 'applied' ? 'applied' : ''}`}>
                      <span className="live-pill-dot" aria-hidden="true" />
                      {liveSummary}
                    </span>
                  </div>

                  <div className="studio-controls">
                    {(input.isPdf || imagesOnly || result?.previewFile) && (
                      <div className="view-mode-switch" role="group" aria-label="Preview mode">
                        {(input.isPdf || imagesOnly) && <>
                          <button type="button" className={viewMode === 'live' ? 'active' : ''} aria-pressed={viewMode === 'live'} onClick={() => setViewMode('live')}>
                            Live preview
                          </button>
                          <button type="button" className={viewMode === 'original' ? 'active' : ''} aria-pressed={viewMode === 'original'} onClick={() => setViewMode('original')}>
                            Original
                          </button>
                        </>}
                        {result?.previewFile && (
                          <button type="button" className={viewMode === 'applied' ? 'active' : ''} aria-pressed={viewMode === 'applied'} onClick={() => setViewMode('applied')}>
                            Applied output
                          </button>
                        )}
                      </div>
                    )}

                    {singleFile && !imagesOnly && input.isPdf && currentStagePageCount && (
                      <>
                        <div className="zoom-controls" aria-label="Zoom controls">
                          <button type="button" aria-label="Zoom out" disabled={zoom <= 0.75} onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}>
                            <ZoomOut size={14} />
                          </button>
                          <span className="zoom-readout tabular">{Math.round(zoom * 100)}%</span>
                          <button type="button" aria-label="Zoom in" disabled={zoom >= 2} onClick={() => setZoom((z) => Math.min(2, +(z + 0.25).toFixed(2)))}>
                            <ZoomIn size={14} />
                          </button>
                        </div>
                        <div className="preview-page-controls">
                          <button
                            type="button"
                            disabled={viewMode === 'applied' ? appliedPage <= 1 : previewPage <= 1}
                            onClick={() => viewMode === 'applied' ? setAppliedPage((p) => p - 1) : setPreviewPage((p) => p - 1)}
                          >
                            Previous
                          </button>
                          <span className="tabular">Page {viewMode === 'applied' ? appliedPage : previewPage} of {currentStagePageCount}</span>
                          <button
                            type="button"
                            disabled={viewMode === 'applied' ? appliedPage >= currentStagePageCount : previewPage >= currentStagePageCount}
                            onClick={() => viewMode === 'applied' ? setAppliedPage((p) => p + 1) : setPreviewPage((p) => p + 1)}
                          >
                            Next
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {imagesOnly ? (
                  <div className="document-grid">
                    {files.map((file, index) => (
                      <figure className="document-sheet image-sheet" key={`${file.name}-${index}`}>
                        <ImageSheetPreview file={file} settings={imagePdfSettings} showOriginal={viewMode === 'original'} />
                        <figcaption>Page {index + 1} · {file.name}</figcaption>
                      </figure>
                    ))}
                  </div>
                ) : !input.isPdf ? (
                  viewMode === 'applied' && result?.previewFile ? (
                    <div className="document-stage">
                      <div className="live-sheet-frame" style={{ width: `min(100%, ${sheetBaseWidth}px)` }}>
                        <PdfThumbnail file={result.previewFile} pageNumber={appliedPage} width={renderPixelWidth} />
                      </div>
                    </div>
                  ) : (
                    <div className="source-preview">
                      <FileText size={34} aria-hidden="true" />
                      <strong>{files[0].name}</strong>
                      <p>Source preview is unavailable for this format. Review the generated PDF before using it.</p>
                    </div>
                  )
                ) : singleFile ? (
                  <div className={`studio-body ${viewMode === 'applied' || !pageCount || pageCount <= 1 ? 'no-rail' : ''}`}>
                    {viewMode !== 'applied' && pageCount && pageCount > 1 && (
                      <PageThumbnailRail
                        file={files[0]}
                        pages={tool.id === 'organize' && viewMode === 'live'
                          ? railPages
                          : railPages}
                        activePage={previewPage}
                        onSelect={(selected) => setPreviewPage(selected)}
                      />
                    )}
                    <div className="document-stage">
                      {tool.id === 'remove' && viewMode !== 'applied' && pageCount && (
                        <div className="stage-action-strip">
                          <span>
                            {removedPages.includes(currentStagePage)
                              ? <><strong>Page {currentStagePage}</strong> is marked for removal</>
                              : <><strong>Page {currentStagePage}</strong> will be kept in the output</>}
                          </span>
                          <button
                            type="button"
                            className="secondary-button"
                            style={{ marginTop: 0, padding: '6px 12px' }}
                            onClick={() => toggleRemoved(currentStagePage)}
                          >
                            {removedPages.includes(currentStagePage) ? 'Keep current page' : 'Remove current page'}
                          </button>
                        </div>
                      )}
                      {tool.id === 'organize' && viewMode === 'live' && pageOrder.length > 1 && (
                        <div className="stage-action-strip">
                          <span>Output position <strong>{previewPage}</strong> of {pageOrder.length} (source page {currentStagePage})</span>
                          <div className="page-controls">
                            <button type="button" disabled={previewPage <= 1} onClick={() => { movePage(previewPage - 1, -1); setPreviewPage((p) => p - 1); }}>Move earlier</button>
                            <button type="button" disabled={previewPage >= pageOrder.length} onClick={() => { movePage(previewPage - 1, 1); setPreviewPage((p) => p + 1); }}>Move later</button>
                          </div>
                        </div>
                      )}

                      {currentStageFile && currentStagePageCount ? (
                        <div
                          className={`live-sheet-frame ${tool.id === 'remove' && viewMode !== 'original' && viewMode !== 'applied' && removedPages.includes(currentStagePage) ? 'removed-sheet' : ''}`}
                          style={{
                            width: `min(100%, ${sheetBaseWidth}px)`,
                            aspectRatio: sheetAspect,
                          }}
                        >
                          <div
                            style={activeRotation ? {
                              position: 'absolute',
                              left: '50%',
                              top: '50%',
                              width: swappedAspect ? `${(currentPageSize.width / currentPageSize.height) * 100}%` : '100%',
                              height: swappedAspect ? `${(currentPageSize.height / currentPageSize.width) * 100}%` : '100%',
                              transform: `translate(-50%, -50%) rotate(${activeRotation}deg)`,
                              transformOrigin: 'center center',
                            } : { width: '100%', height: '100%' }}
                          >
                            <PdfThumbnail file={currentStageFile} pageNumber={currentStagePage} width={renderPixelWidth} />
                          </div>

                          {viewMode !== 'applied' && pageSizes?.[currentStagePage - 1] && (
                            <LiveOverlays
                              toolId={tool.id}
                              pageNumber={currentStagePage}
                              pageCount={pageCount ?? 1}
                              pageSize={currentPageSize}
                              showOriginal={viewMode === 'original'}
                              range={range}
                              removedPages={removedPages}
                              rotation={rotation}
                              pageNumberStart={pageNumberStart}
                              pageNumberPosition={pageNumberPosition}
                              pageNumberFont={pageNumberSettings.font}
                              pageNumberSize={pageNumberSettings.size}
                              pageNumberColor={pageNumberSettings.color}
                              pageNumberMargin={pageNumberSettings.margin}
                              pageNumberPages={pageNumberSettings.pages}
                              pageNumberPrefix={pageNumberSettings.prefix}
                              pageNumberSuffix={pageNumberSettings.suffix}
                              watermarkText={watermarkText}
                              watermarkOpacity={watermarkOpacity}
                              watermarkFont={watermarkSettings.font}
                              watermarkSize={watermarkSettings.size}
                              watermarkRotation={watermarkSettings.rotation}
                              watermarkPosition={watermarkSettings.position}
                              watermarkColor={watermarkSettings.color}
                              watermarkPages={watermarkSettings.pages}
                              cropMargin={cropMargin}
                              cropDifferent={cropDifferent}
                              cropMargins={cropMargins}
                              cropPages={cropPages}
                            />
                          )}
                        </div>
                      ) : (
                        <p>Preparing page preview…</p>
                      )}
                    </div>
                  </div>
                ) : viewMode === 'applied' && result?.previewFile ? (
                  <div className="document-stage">
                    <div className="live-sheet-frame" style={{ width: `min(100%, ${sheetBaseWidth}px)` }}>
                      <PdfThumbnail file={result.previewFile} pageNumber={appliedPage} width={renderPixelWidth} />
                    </div>
                  </div>
                ) : (
                  <div className="document-grid">
                    {files.map((file, index) => (
                      <figure className="document-sheet" key={`${file.name}-${index}`}>
                        <PdfThumbnail file={file} pageNumber={1} width={220} />
                        <figcaption>
                          {index + 1}. {file.name}
                          {fileInfo[index]?.pages && <span className="document-page-count">Page 1 of {fileInfo[index].pages}</span>}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* LIVE INTERACTIVE EDITOR WORKBENCH (Edit & Sign) */}
            {['edit', 'sign'].includes(tool.id) && files[0] && pageSizes?.[editorPage - 1] && (
              <div className="editor-workbench">
                <div className="studio-header">
                  <div className="studio-title-group">
                    <strong>{viewMode === 'applied' && result ? result.filename : files[0].name}</strong>
                    <span className={`live-pill ${viewMode === 'applied' ? 'applied' : ''}`}>
                      <span className="live-pill-dot" aria-hidden="true" />
                      {liveSummary}
                    </span>
                  </div>
                  <div className="studio-controls">
                    <div className="view-mode-switch" role="group" aria-label="Editor view mode">
                      <button type="button" className={viewMode === 'live' ? 'active' : ''} aria-pressed={viewMode === 'live'} onClick={() => setViewMode('live')}>
                        Live edits
                      </button>
                      <button type="button" className={viewMode === 'original' ? 'active' : ''} aria-pressed={viewMode === 'original'} onClick={() => setViewMode('original')}>
                        Original
                      </button>
                      {result?.previewFile && (
                        <button type="button" className={viewMode === 'applied' ? 'active' : ''} aria-pressed={viewMode === 'applied'} onClick={() => setViewMode('applied')}>
                          Applied output
                        </button>
                      )}
                    </div>
                    <div className="zoom-controls" aria-label="Editor zoom controls">
                      <button type="button" aria-label="Zoom out" disabled={zoom <= 0.75} onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}>
                        <ZoomOut size={14} />
                      </button>
                      <span className="zoom-readout tabular">{Math.round(zoom * 100)}%</span>
                      <button type="button" aria-label="Zoom in" disabled={zoom >= 2} onClick={() => setZoom((z) => Math.min(2, +(z + 0.25).toFixed(2)))}>
                        <ZoomIn size={14} />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="editor-studio-bar">
                  {tool.id === 'edit' ? (
                    <div className="editor-tool-grid" role="group" aria-label="Editing tools">
                      {([
                        { mode: 'select', label: 'Select', icon: <MousePointer2 size={14} /> },
                        { mode: 'replace', label: 'Edit existing text', icon: <Pencil size={14} /> },
                        { mode: 'text', label: 'Text', icon: <Type size={14} /> },
                        { mode: 'highlight', label: 'Highlight', icon: <Highlighter size={14} /> },
                        { mode: 'rectangle', label: 'Rectangle', icon: <Square size={14} /> },
                        { mode: 'ellipse', label: 'Ellipse', icon: <Circle size={14} /> },
                        { mode: 'image', label: 'Image', icon: <ImageIcon size={14} /> },
                        { mode: 'ink', label: 'Draw', icon: <PenLine size={14} /> },
                        { mode: 'signature', label: 'Signature', icon: <Signature size={14} /> },
                        { mode: 'field', label: 'Insert field', icon: <TextCursorInput size={14} /> },
                      ] as const).map(({ mode, label, icon }) => (
                        <button
                          key={mode}
                          type="button"
                          className={editorMode === mode ? 'active' : ''}
                          aria-pressed={editorMode === mode}
                          onClick={() => {
                            setEditorMode(mode);
                            if (mode === 'field') setNewFieldPage(editorPage);
                            if (viewMode !== 'live') setViewMode('live');
                          }}
                        >
                          {icon} {label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span className="field-label" style={{ margin: 0 }}>Draw signature on page</span>
                  )}
                  <div className="editor-history-actions">
                    <button type="button" disabled={!annotations.length} onClick={undoEditorMark}>
                      <Undo2 size={14} /> Undo last
                    </button>
                    <button type="button" disabled={!redoAnnotations.length} onClick={redoEditorMark} aria-label="Redo last">
                      <Redo2 size={14} /> Redo
                    </button>
                  </div>
                </div>

                <div className="editor-page-nav">
                  <strong className="tabular">Page {editorPage} of {pageCount}</strong>
                  <div>
                    <button disabled={busy || editorPage === 1} onClick={() => setEditorPage((page) => page - 1)}>Previous page</button>
                    <button disabled={busy || editorPage === pageCount} onClick={() => setEditorPage((page) => page + 1)}>Next page</button>
                  </div>
                </div>

                <div className={`studio-body ${!pageCount || pageCount <= 1 ? 'no-rail' : ''}`}>
                  {pageCount && pageCount > 1 && (
                    <PageThumbnailRail
                      file={files[0]}
                      pages={railPages}
                      activePage={editorPage}
                      onSelect={(selected) => setEditorPage(selected)}
                    />
                  )}
                  <div className="editor-stage-wrap">
                    {viewMode === 'applied' && result?.previewFile ? (
                      <div className="live-sheet-frame" style={{ width: `min(100%, ${Math.round(620 * zoom)}px)`, aspectRatio: `${pageSizes[editorPage - 1].width} / ${pageSizes[editorPage - 1].height}` }}>
                        <PdfThumbnail file={result.previewFile} pageNumber={editorPage} width={Math.max(520, Math.round(640 * zoom))} />
                      </div>
                    ) : (
                      <div
                        className="editor-stage"
                        ref={stageRef}
                        role="button"
                        tabIndex={0}
                        aria-label="PDF editing canvas"
                        style={{
                          width: `min(100%, ${Math.round(620 * zoom)}px)`,
                          aspectRatio: `${pageSizes[editorPage - 1].width} / ${pageSizes[editorPage - 1].height}`,
                        }}
                        onClick={handleEditorClick}
                        onKeyDown={handleEditorKeyDown}
                        onDragStart={(event) => event.preventDefault()}
                        onDoubleClick={(event) => { if (['ink', 'signature'].includes(editorMode)) event.preventDefault(); }}
                        onPointerDown={handleEditorPointerDown}
                        onPointerMove={handleEditorPointerMove}
                        onPointerUp={handleEditorPointerUp}
                        onPointerCancel={handleEditorPointerCancel}
                      >
                        <PdfThumbnail file={files[0]} pageNumber={editorPage} width={Math.max(500, Math.round(640 * zoom))} />
                        {snapGuides.x !== undefined && <div className="canvas-snap-guide-x" style={{ left: `${snapGuides.x}%` }} aria-hidden="true" />}
                        {snapGuides.y !== undefined && <div className="canvas-snap-guide-y" style={{ top: `${snapGuides.y}%` }} aria-hidden="true" />}
                        {viewMode !== 'original' && (
                          <div className="editor-overlay" aria-hidden={editorMode !== 'select' && editorMode !== 'field'}>
                            {annotations.map((mark, globalIndex) => {
                              if (mark.page !== editorPage) return null;
                              const bounds = getMarkBounds(mark);
                              return (
                                <TransformBox
                                  key={`mark-${globalIndex}`}
                                  x={bounds.x}
                                  y={bounds.y}
                                  width={bounds.width}
                                  height={bounds.height}
                                  rotation={bounds.rotation}
                                  pageSize={pageSizes[editorPage - 1]}
                                  stageRef={stageRef}
                                  interactive={editorMode === 'select' && movingMarkIndex === null}
                                  selected={selectedMarkIndex === globalIndex || movingMarkIndex === globalIndex}
                                  allowResize={true}
                                  allowRotate={!('points' in mark)}
                                  onSelect={() => { setSelectedMarkIndex(globalIndex); setSelectedFieldName(null); }}
                                  onDoubleClick={mark.kind === 'text' ? () => {
                                    setEditingMarkIndex(globalIndex);
                                    setTextDraft({ page: mark.page, x: mark.x, y: mark.y, text: mark.text });
                                  } : undefined}
                                  onSnapGuides={setSnapGuides}
                                  onChange={(nextRect) => {
                                    setAnnotations((current) => current.map((item, idx) => idx === globalIndex ? applyTransformToMark(item, nextRect) : item));
                                    clearResultToLive();
                                  }}
                                >
                                  <MarkVisualContent mark={mark} pageWidth={pageSizes[editorPage - 1].width} />
                                </TransformBox>
                              );
                            })}
                            {newFormFields.filter((field) => field.page === editorPage).map((field) => (
                              <TransformBox
                                key={`edit-field-${field.name}`}
                                x={field.x}
                                y={field.y}
                                width={field.width}
                                height={field.height}
                                rotation={field.rotation ?? 0}
                                pageSize={pageSizes[editorPage - 1]}
                                stageRef={stageRef}
                                interactive={(editorMode === 'select' || editorMode === 'field') && movingFieldName === null}
                                selected={selectedFieldName === field.name || movingFieldName === field.name}
                                snapRotation90={true}
                                minWidth={14}
                                minHeight={14}
                                ariaLabel={`Field ${field.name}`}
                                onSelect={() => { setSelectedFieldName(field.name); setSelectedMarkIndex(null); }}
                                onSnapGuides={setSnapGuides}
                                onChange={(nextRect) => {
                                  updateNewFormField(field.name, {
                                    x: nextRect.x,
                                    y: nextRect.y,
                                    width: nextRect.width,
                                    height: nextRect.height,
                                    rotation: (nextRect.rotation % 360) as 0 | 90 | 180 | 270,
                                  });
                                }}
                              >
                                <FormFieldWidgetContent field={field} pageWidth={pageSizes[editorPage - 1].width} />
                              </TransformBox>
                            ))}
                            {draftPoints.length > 1 && <EditorMarkPreview mark={{ kind: editorMode as 'ink' | 'signature', page: editorPage, points: draftPoints, ...(editorColor !== '#2b2630' ? { color: editorColor } : {}) }} pageSize={pageSizes[editorPage - 1]} />}
                          </div>
                        )}
                        {viewMode !== 'original' && editorMode !== 'replace' && wordChanges.some((c) => c.word.pageIndex === editorPage - 1) && (
                          <div className="editable-word-layer passive" aria-hidden="true">
                            {wordChanges
                              .filter((change) => change.word.pageIndex === editorPage - 1)
                              .map(({ word, replacement }) => (
                                <span
                                  key={`passive-${wordIdentity(word)}`}
                                  className="passive-word-replacement"
                                  style={{
                                    left: `${word.x / pageSizes[editorPage - 1].width * 100}%`,
                                    top: `${(pageSizes[editorPage - 1].height - word.y - word.height) / pageSizes[editorPage - 1].height * 100}%`,
                                    minWidth: `${word.width / pageSizes[editorPage - 1].width * 100}%`,
                                    minHeight: `${word.height / pageSizes[editorPage - 1].height * 100}%`,
                                    ...wordFontCss(word, pageSizes[editorPage - 1].width),
                                  }}
                                >
                                  {replacement}
                                </span>
                              ))}
                          </div>
                        )}
                        {viewMode !== 'original' && editorMode === 'replace' && (
                          <div className="editable-word-layer">
                            {editableWords.map((word) => {
                              const wid = wordIdentity(word);
                              const changedEntry = wordChanges.find((change) => wordIdentity(change.word) === wid);
                              const display = changedEntry ? changedEntry.replacement : word.text;
                              return (
                                <button
                                  key={wid}
                                  type="button"
                                  className={`editable-word ${changedEntry ? 'changed' : ''}`}
                                  aria-label={changedEntry && !display ? `Edit word (removed ${word.text})` : `Edit word ${display}`}
                                  title={display || `(removed: ${word.text})`}
                                  style={{
                                    left: `${word.x / pageSizes[editorPage - 1].width * 100}%`,
                                    top: `${(pageSizes[editorPage - 1].height - word.y - word.height) / pageSizes[editorPage - 1].height * 100}%`,
                                    width: `${word.width / pageSizes[editorPage - 1].width * 100}%`,
                                    height: `${word.height / pageSizes[editorPage - 1].height * 100}%`,
                                  }}
                                  onClick={(event) => { event.stopPropagation(); setWordDraft({ word, value: display }); }}
                                >
                                  <span style={changedEntry ? wordFontCss(word, pageSizes[editorPage - 1].width) : undefined}>{display}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {textDraft && textDraft.page === editorPage && stageRef.current && createPortal(
                  <input
                    ref={inlineTextRef}
                    className="editor-inline-text"
                    aria-label="Text on page"
                    placeholder="Type here"
                    maxLength={200}
                    value={textDraft.text}
                    style={{ left: `${textDraft.x / pageSizes[editorPage - 1].width * 100}%`, top: `${(pageSizes[editorPage - 1].height - textDraft.y - editorTextSize) / pageSizes[editorPage - 1].height * 100}%` }}
                    onChange={(event) => setTextDraft((current) => current ? { ...current, text: event.target.value } : null)}
                    onBlur={commitTextDraft}
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => { event.stopPropagation(); if (event.key === 'Enter') { event.preventDefault(); commitTextDraft(); } if (event.key === 'Escape') setTextDraft(null); }}
                  />,
                  stageRef.current,
                )}
                {wordDraft && wordDraft.word.pageIndex === editorPage - 1 && stageRef.current && createPortal(
                  <input
                    ref={inlineWordRef}
                    className="editor-inline-word"
                    aria-label="Edit selected word"
                    maxLength={200}
                    value={wordDraft.value}
                    style={{
                      left: `${wordDraft.word.x / pageSizes[editorPage - 1].width * 100}%`,
                      top: `${(pageSizes[editorPage - 1].height - wordDraft.word.y - wordDraft.word.height) / pageSizes[editorPage - 1].height * 100}%`,
                      minWidth: `${Math.max(12, wordDraft.word.width / pageSizes[editorPage - 1].width * 100)}%`,
                      ...wordFontCss(wordDraft.word, pageSizes[editorPage - 1].width),
                    }}
                    onChange={(event) => setWordDraft((current) => current ? { ...current, value: event.target.value } : null)}
                    onBlur={commitWordDraft}
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => { event.stopPropagation(); if (event.key === 'Enter') { event.preventDefault(); commitWordDraft(); } if (event.key === 'Escape') { event.preventDefault(); setWordDraft(null); } }}
                  />,
                  stageRef.current,
                )}
                {editorMode === 'replace' && (
                  <p className="editor-word-status" role="status">
                    {wordLoading ? 'Finding editable words…' : wordError || (editableWords.length ? `${editableWords.length} editable words on this page. Click one to change it.` : 'No editable text was found on this page. Scanned pages need OCR.')}
                  </p>
                )}
                <p className="editor-hint">
                  {tool.id === 'sign'
                    ? 'Draw your signature on the page. This adds a visible mark, not a cryptographic signature.'
                    : 'Choose a tool above, then click or draw on the page. Toggle Original to compare before and after.'}
                </p>
              </div>
            )}

            {/* LIVE FORM WORKBENCH */}
            {tool.id === 'forms' && files[0] && pageSizes?.[newFieldPage - 1] && (
              <div className="editor-workbench">
                <div className="studio-header">
                  <div className="studio-title-group">
                    <strong>{viewMode === 'applied' && result ? result.filename : files[0].name}</strong>
                    <span className={`live-pill ${viewMode === 'applied' ? 'applied' : ''}`}>
                      <span className="live-pill-dot" aria-hidden="true" />
                      {liveSummary}
                    </span>
                  </div>
                  <div className="studio-controls">
                    <div className="view-mode-switch" role="group" aria-label="Form view mode">
                      <button type="button" className={viewMode === 'live' ? 'active' : ''} aria-pressed={viewMode === 'live'} onClick={() => setViewMode('live')}>
                        Live preview
                      </button>
                      <button type="button" className={viewMode === 'original' ? 'active' : ''} aria-pressed={viewMode === 'original'} onClick={() => setViewMode('original')}>
                        Original
                      </button>
                      {result?.previewFile && (
                        <button type="button" className={viewMode === 'applied' ? 'active' : ''} aria-pressed={viewMode === 'applied'} onClick={() => setViewMode('applied')}>
                          Applied output
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                <div className="editor-page-nav">
                  <strong className="tabular">Page {newFieldPage} of {pageCount}</strong>
                  <div>
                    <button disabled={busy || newFieldPage === 1} onClick={() => setNewFieldPage((page) => page - 1)}>Previous page</button>
                    <button disabled={busy || newFieldPage === pageCount} onClick={() => setNewFieldPage((page) => page + 1)}>Next page</button>
                  </div>
                </div>
                <div className="editor-stage-wrap">
                  {viewMode === 'applied' && result?.previewFile ? (
                    <div className="live-sheet-frame" style={{ width: `min(100%, ${Math.round(620 * zoom)}px)`, aspectRatio: `${pageSizes[newFieldPage - 1].width} / ${pageSizes[newFieldPage - 1].height}` }}>
                      <PdfThumbnail file={result.previewFile} pageNumber={newFieldPage} width={600} />
                    </div>
                  ) : (
                    <div
                      ref={formStageRef}
                      className="editor-stage form-stage"
                      role="button"
                      tabIndex={0}
                      aria-label="PDF form canvas"
                      style={{ aspectRatio: `${pageSizes[newFieldPage - 1].width} / ${pageSizes[newFieldPage - 1].height}` }}
                      onClick={(event) => {
                        const point = pointOnPage(event, newFieldPage);
                        if (!busy && point) addFormField(point, newFieldPage, false);
                      }}
                      onKeyDown={(event) => {
                        if (busy) return;
                        if ((event.key === 'Delete' || event.key === 'Backspace') && selectedFieldName) {
                          event.preventDefault();
                          setNewFormFields((current) => current.filter((f) => f.name !== selectedFieldName));
                          setSelectedFieldName(null);
                          clearResultToLive();
                          return;
                        }
                        if (['Enter', ' '].includes(event.key)) {
                          event.preventDefault();
                          const size = pageSizes[newFieldPage - 1];
                          addFormField({ x: Math.round(size.width / 2), y: Math.round(size.height / 2) }, newFieldPage, false);
                        }
                      }}
                    >
                      <PdfThumbnail file={files[0]} pageNumber={newFieldPage} width={540} />
                      {snapGuides.x !== undefined && <div className="canvas-snap-guide-x" style={{ left: `${snapGuides.x}%` }} aria-hidden="true" />}
                      {snapGuides.y !== undefined && <div className="canvas-snap-guide-y" style={{ top: `${snapGuides.y}%` }} aria-hidden="true" />}
                      {viewMode !== 'original' && (
                        <LiveOverlays
                          toolId="forms"
                          pageNumber={newFieldPage}
                          pageCount={pageCount ?? 1}
                          pageSize={pageSizes[newFieldPage - 1]}
                          showOriginal={false}
                          range=""
                          removedPages={[]}
                          rotation={90}
                          pageNumberStart={1}
                          pageNumberPosition="bottom-center"
                          pageNumberFont="helvetica"
                          pageNumberSize={12}
                          pageNumberColor="#2b2630"
                          pageNumberMargin={24}
                          pageNumberPages=""
                          pageNumberPrefix=""
                          pageNumberSuffix=""
                          watermarkText=""
                          watermarkOpacity={30}
                          watermarkFont="helvetica"
                          watermarkSize={48}
                          watermarkRotation={-35}
                          watermarkPosition="center"
                          watermarkColor="#777777"
                          watermarkPages=""
                          cropMargin={12}
                          cropDifferent={false}
                          cropMargins={cropMargins}
                          cropPages=""
                          formWidgets={formWidgets}
                          formValues={formValues}
                        />
                      )}
                      {viewMode !== 'original' && (
                        <div className="form-overlay">
                          {newFormFields.filter((field) => field.page === newFieldPage).map((field) => (
                            <TransformBox
                              key={field.name}
                              x={field.x}
                              y={field.y}
                              width={field.width}
                              height={field.height}
                              rotation={field.rotation ?? 0}
                              pageSize={pageSizes[newFieldPage - 1]}
                              stageRef={formStageRef}
                              interactive={movingFieldName === null}
                              selected={selectedFieldName === field.name || movingFieldName === field.name}
                              snapRotation90={true}
                              minWidth={14}
                              minHeight={14}
                              ariaLabel={`Field ${field.name}`}
                              onSelect={() => setSelectedFieldName(field.name)}
                              onSnapGuides={setSnapGuides}
                              onChange={(nextRect) => {
                                updateNewFormField(field.name, {
                                  x: nextRect.x,
                                  y: nextRect.y,
                                  width: nextRect.width,
                                  height: nextRect.height,
                                  rotation: (nextRect.rotation % 360) as 0 | 90 | 180 | 270,
                                });
                              }}
                            >
                              <FormFieldWidgetContent field={field} pageWidth={pageSizes[newFieldPage - 1].width} />
                            </TransformBox>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
                <p className="editor-hint">Enter a new field name, then click where the field should appear. Use the page buttons to place fields on other pages.</p>
              </div>
            )}
          </section>

          {files.length > 0 && (
            <aside className="options-card" aria-labelledby="options-heading">
              <div className="panel-heading">
                <h2 id="options-heading">Choose your settings</h2>
              </div>
              <fieldset className="options-fieldset" disabled={busy}>
                <ToolOptionsPanel
                  tool={tool}
                  pageCount={pageCount}
                  pageSizes={pageSizes}
                  file={files[0]}
                  range={range}
                  setRange={(value) => { setRange(value); clearResultToLive(); }}
                  pageOrder={pageOrder}
                  movePage={movePage}
                  activePage={previewPage}
                  onSelectPage={setPreviewPage}
                  removedPages={removedPages}
                  toggleRemoved={toggleRemoved}
                  rotation={rotation}
                  setRotation={(value) => { setRotation(value); clearResultToLive(); }}
                  imageFormat={imageFormat}
                  setImageFormat={(value) => { setImageFormat(value); clearResultToLive(); }}
                  imageWidth={imageWidth}
                  setImageWidth={(value) => { setImageWidth(value); clearResultToLive(); }}
                  imageQuality={imageQuality}
                  setImageQuality={(value) => { setImageQuality(value); clearResultToLive(); }}
                  imagePdfSettings={imagePdfSettings}
                  setImagePdfSettings={(value) => { setImagePdfSettings(value); clearResultToLive(); }}
                  pageNumberStart={pageNumberStart}
                  setPageNumberStart={(value) => { setPageNumberStart(value); clearResultToLive(); }}
                  pageNumberPosition={pageNumberPosition}
                  setPageNumberPosition={(value) => { setPageNumberPosition(value); clearResultToLive(); }}
                  pageNumberSettings={pageNumberSettings}
                  setPageNumberSettings={(value) => { setPageNumberSettings(value); clearResultToLive(); }}
                  watermarkText={watermarkText}
                  setWatermarkText={(value) => { setWatermarkText(value); clearResultToLive(); }}
                  watermarkOpacity={watermarkOpacity}
                  setWatermarkOpacity={(value) => { setWatermarkOpacity(value); clearResultToLive(); }}
                  watermarkSettings={watermarkSettings}
                  setWatermarkSettings={(value) => { setWatermarkSettings(value); clearResultToLive(); }}
                  cropMargin={cropMargin}
                  setCropMargin={(value) => { setCropMargin(value); clearResultToLive(); }}
                  formFields={formFields}
                  formValues={formValues}
                  formsLoaded={formsLoaded}
                  setFormValue={(name, value) => { setFormValues((current) => ({ ...current, [name]: value })); clearResultToLive(); }}
                  newFormFields={newFormFields}
                  newFieldName={newFieldName}
                  setNewFieldName={setNewFieldName}
                  newFieldType={newFieldType}
                  setNewFieldType={setNewFieldType}
                  newFieldPage={newFieldPage}
                  setNewFieldPage={setNewFieldPage}
                  addFormField={() => addFormField(undefined, tool.id === 'edit' ? editorPage : newFieldPage, tool.id === 'edit')}
                  movingFieldName={movingFieldName}
                  selectedFieldName={selectedFieldName}
                  selectFormField={(name) => {
                    const field = newFormFields.find((item) => item.name === name);
                    if (field) {
                      if (tool.id === 'edit') setEditorPage(field.page);
                      else setNewFieldPage(field.page);
                    }
                    setSelectedFieldName(name);
                    setSelectedMarkIndex(null);
                  }}
                  moveFormField={(name) => { const field = newFormFields.find((item) => item.name === name); if (field) { setNewFieldPage(field.page); setEditorPage(field.page); } setMovingFieldName(name); }}
                  removeFormField={(name) => { setNewFormFields((current) => current.filter((field) => field.name !== name)); if (selectedFieldName === name) setSelectedFieldName(null); clearResultToLive(); }}
                  updateNewFormField={updateNewFormField}
                  duplicateNewFormField={duplicateNewFormField}
                  annotations={annotations}
                  editorMode={editorMode}
                  editorText={editorText}
                  setEditorText={setEditorText}
                  editorTextSize={editorTextSize}
                  setEditorTextSize={setEditorTextSize}
                  editorFont={editorFont}
                  setEditorFont={setEditorFont}
                  editorColor={editorColor}
                  setEditorColor={setEditorColor}
                  chooseEditorImage={() => editorImageRef.current?.click()}
                  editorImageReady={Boolean(editorImage)}
                  undoEditorMark={undoEditorMark}
                  movingMarkIndex={movingMarkIndex}
                  selectedMarkIndex={selectedMarkIndex}
                  selectEditorMark={(index) => {
                    setEditorPage(annotations[index].page);
                    setSelectedMarkIndex(index);
                    setSelectedFieldName(null);
                  }}
                  moveEditorMark={(index) => { setEditorPage(annotations[index].page); setMovingMarkIndex(index); }}
                  removeEditorMark={removeEditorMark}
                  updateEditorMark={(index, next) => { setAnnotations((current) => current.map((item, idx) => idx === index ? next : item)); clearResultToLive(); }}
                  duplicateEditorMark={duplicateMark}
                  hasSavedSignature={Boolean(savedSignature)}
                  stampSavedSignature={stampSavedSignature}
                  wordChangesCount={wordChanges.length}
                />
                {cropControls}
                {tool.id === 'protect' && (
                  <div className="option-block">
                    <label htmlFor="protect-password">Password</label>
                    <input id="protect-password" type="password" autoComplete="new-password" value={protectPassword} onChange={(event) => { setProtectPassword(event.target.value); clearResultToLive(); }} />
                    <p>The password is used only in this browser. Keep a copy; it cannot be recovered.</p>
                  </div>
                )}
              </fieldset>
              {error && <div className="error-banner" role="alert">{error}</div>}
              <button className="primary-button process-button" disabled={!canRun} onClick={process}>
                {busy ? 'Processing locally…' : `Process ${tool.title}`}
              </button>
              {!canRun && !busy && files.length > 0 && !error && (
                <p className="action-hint">
                  {tool.id === 'merge' && files.length < 2
                    ? 'Add at least two PDFs to merge.'
                    : ['split', 'extract', 'pdf-to-image'].includes(tool.id) && !rangeIsValid(range, pageCount)
                      ? 'Enter valid page ranges first.'
                      : tool.id === 'remove'
                        ? 'Choose pages to remove, keeping at least one.'
                        : hasInvalidFile
                          ? 'Choose a readable PDF.'
                          : 'Configure the options above to enable saving.'}
                </p>
              )}
              {result && (
                <div className="result-panel" role="status">
                  <span className="result-check"><Check size={19} /></span>
                  <div>
                    <strong>Your file is ready</strong>
                    <span className="tabular">
                      {result.filename} · {formatBytes(result.size)}
                      {tool.id === 'compress' && files[0]
                        ? ` · ${formatBytes(files[0].size - result.size)} smaller (${Math.round((1 - result.size / files[0].size) * 100)}%)`
                        : ''}
                    </span>
                  </div>
                  <a className="download-button" href={result.url} download={result.filename}>
                    <Download size={16} /> Download
                  </a>
                  {result.previewFile && (
                    <div className="result-actions-row">
                      {viewMode !== 'applied' && (
                        <button type="button" className="handoff-button" onClick={() => setViewMode('applied')}>
                          <Eye size={13} /> Inspect output on canvas
                        </button>
                      )}
                      {HANDOFF_TARGETS.filter((t) => t.id !== tool.id).slice(0, 3).map((target) => (
                        <button
                          key={target.id}
                          type="button"
                          className="handoff-button"
                          onClick={() => onHandoff(target.id, result.previewFile!)}
                        >
                          {target.label} <ArrowRight size={12} />
                        </button>
                      ))}
                    </div>
                  )}
                  {result.previewFile && (
                    <div className="result-preview">
                      <span>RESULT PREVIEW</span>
                      <PdfThumbnail file={result.previewFile} width={118} pageNumber={1} />
                    </div>
                  )}
                </div>
              )}
              <p className="local-note">
                <ShieldCheck size={16} /> Processing happens in this browser. Your files are not uploaded.
              </p>
            </aside>
          )}
        </div>
      )}
    </main>
  );
}

function EditorMarkPreview({ mark, pageSize, selected }: { mark: EditorMark; pageSize: { width: number; height: number }; selected?: boolean }) {
  const { width, height } = pageSize;
  if ('points' in mark) {
    return (
      <svg className={`editor-ink-preview ${selected ? 'editor-mark-selected' : ''}`} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
        <polyline points={mark.points.map((point) => `${point.x},${height - point.y}`).join(' ')} fill="none" stroke="currentColor" strokeWidth={mark.thickness ?? 2} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  const style = { left: `${mark.x / width * 100}%`, top: `${(height - mark.y - (mark.kind === 'text' ? mark.size ?? 18 : mark.height)) / height * 100}%` };
  if (mark.kind === 'text') return <span className={`editor-text-preview ${selected ? 'editor-mark-selected' : ''}`} style={{ ...style, fontSize: `${(mark.size ?? 18) / width * 100}cqw` }}>{mark.text}</span>;
  if (mark.kind === 'image') return <img className={`editor-image-preview ${selected ? 'editor-mark-selected' : ''}`} src={mark.dataUrl} alt="" style={{ ...style, width: `${mark.width / width * 100}%`, height: `${mark.height / height * 100}%` }} />;
  return <span className={`editor-rectangle-preview ${selected ? 'editor-mark-selected' : ''}`} style={{ ...style, width: `${mark.width / width * 100}%`, height: `${mark.height / height * 100}%` }} />;
}
