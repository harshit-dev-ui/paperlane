import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, CircleHelp, Download, FileImage, FilePlus2, FileStack, FileText, Images, Layers3, LockKeyhole, RotateCw, Scissors, Search, ShieldCheck, Trash2, UploadCloud, X } from 'lucide-react';
import { inspectEditableWords, inspectFormFields, inspectPdf, runTool, supportedTools, type EditorMark, type ToolId, type ToolOptions } from './pdf/api';
import type { EditableWord, TextObjectEdit } from './pdf/existingTextProof';
import { CategoryIcon } from './components/CategoryIcon';
import { PdfThumbnail } from './components/PdfThumbnail';
import { catalog, categories, type CatalogTool, type Category } from './ui/toolCatalog';
import { toolInput } from './ui/toolInput';

type FileInfo = { pages?: number; pageSizes?: { width: number; height: number }[]; error?: string };
type DownloadResult = { url: string; filename: string; size: number; previewFile?: File };
type ImagePdfSettings = { pageSize: NonNullable<ToolOptions['imagePageSize']>; orientation: NonNullable<ToolOptions['imageOrientation']>; fit: NonNullable<ToolOptions['imageFit']>; margin: number };
type PageNumberSettings = { font: NonNullable<ToolOptions['pageNumberFont']>; size: number; color: string; margin: number; pages: string; prefix: string; suffix: string };
type WatermarkSettings = { font: NonNullable<ToolOptions['watermarkFont']>; size: number; rotation: number; position: NonNullable<ToolOptions['watermarkPosition']>; color: string; pages: string };
type EditorMode = 'text' | 'rectangle' | 'image' | 'ink' | 'signature' | 'replace';

function readToolFromHash(): string | null {
  const match = window.location.hash.match(/^#\/tool\/([^/]+)$/);
  if (!match) return null;
  try { return decodeURIComponent(match[1]); }
  catch { return null; }
}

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

function rangeIsValid(value: string, pageCount?: number): boolean {
  if (!pageCount || !value.trim()) return false;
  return value.split(',').every((part) => {
    const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match) return false;
    const from = Number(match[1]);
    const to = Number(match[2] ?? match[1]);
    return from >= 1 && from <= to && to <= pageCount;
  });
}

function Logo() {
  return <span className="brand" aria-label="Paperlane home">
    <span className="brand-mark"><span /></span>
    <span>paperlane<span className="brand-period">.</span></span>
  </span>;
}

function Landing({ onOpen }: { onOpen: (id: string) => void }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<Category | 'All tools'>('All tools');
  const [showPlanned, setShowPlanned] = useState(false);
  const normalized = search.trim().toLowerCase();
  const visible = useMemo(() => catalog.filter((tool) =>
    (category === 'All tools' || tool.category === category) &&
    (showPlanned || supportedTools.includes(tool.id as ToolId)) &&
    (!normalized || `${tool.title} ${tool.description} ${tool.category}`.toLowerCase().includes(normalized)),
  ), [category, normalized, showPlanned]);

  return <main id="tools" className="container catalog-main">
    <section className="intro" aria-labelledby="hero-title">
      <div className="intro-copy"><h1 id="hero-title">Get your PDF<br />work done.</h1><p>Choose a task, add your files, and save the result. Everything runs in this browser.</p><span className="intro-assurance"><ShieldCheck size={17} aria-hidden="true" /> Files stay on your device</span></div>
      <button className="featured-tool" onClick={() => onOpen('merge')} aria-label="Start merging PDFs"><span className="featured-top"><span>Start with a common task</span></span><span className="featured-visual" aria-hidden="true"><span className="feature-page feature-page-one"><i /><i /><i /></span><span className="feature-page feature-page-two"><i /><i /><i /></span><span className="feature-page feature-page-final"><i /><i /><i /><i /></span></span><span className="featured-bottom"><strong>Merge PDF</strong><span>Combine files in the order you choose</span></span></button>
    </section>
    <div className="catalog-layout">
      <aside className="catalog-sidebar" aria-label="Tool categories"><p className="sidebar-title">Browse tools</p><div className="category-filter" role="group" aria-label="Filter PDF tools by category">{(['All tools', ...categories] as const).map((item) => <button key={item} className={`filter-chip ${category === item ? 'active' : ''}`} onClick={() => setCategory(item)} aria-pressed={category === item}>{item}</button>)}</div><div className="sidebar-note"><ShieldCheck size={19} /><span>Files stay on your device. Nothing is uploaded.</span></div></aside>
      <section className="catalog-content" aria-labelledby="catalog-title"><div className="section-heading"><div><h2 id="catalog-title">{category === 'All tools' ? 'Choose a tool' : category}</h2><p>{showPlanned ? 'Available now and coming later' : 'Ready to use in your browser'}</p></div><span className="tool-count">{visible.length} {visible.length === 1 ? 'tool' : 'tools'}</span></div><label className="catalog-search"><Search size={19} aria-hidden="true" /><span className="sr-only">Search PDF tools</span><input type="search" placeholder="Search tools, e.g. split or rotate" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        {visible.length ? <div className="tool-grid">{visible.map((tool) => <ToolCard key={tool.id} tool={tool} onOpen={onOpen} />)}</div> : <div className="empty-search"><Search size={26} /><h3>No matching tools</h3><p>Try a different search or category.</p><button className="text-button" onClick={() => { setSearch(''); setCategory('All tools'); }}>Clear filters</button></div>}
        <button className="planned-toggle" onClick={() => setShowPlanned((current) => !current)} aria-expanded={showPlanned}>{showPlanned ? 'Show ready tools only' : 'Explore upcoming tools'}<span aria-hidden="true">{showPlanned ? '−' : '+'}</span></button>
      </section>
    </div>
  </main>;
}

function ToolCard({ tool, onOpen }: { tool: CatalogTool; onOpen: (id: string) => void }) {
  const ready = supportedTools.includes(tool.id as ToolId);
  const icon = {
    merge: <Layers3 size={23} />,
    split: <Scissors size={23} />,
    remove: <Trash2 size={23} />,
    extract: <FileStack size={23} />,
    organize: <FileStack size={23} />,
    'image-to-pdf': <Images size={23} />,
    'pdf-to-image': <FileImage size={23} />,
    rotate: <RotateCw size={23} />,
  }[tool.id];
  return <button className="tool-card" onClick={() => onOpen(tool.id)} aria-label={`${tool.title}, ${ready ? 'ready to use' : 'planned'}`}>
    <span className={`card-icon group-${categories.indexOf(tool.category)}`} aria-hidden="true">{icon ?? <CategoryIcon category={tool.category} size={23} />}</span>
    <span className="card-title-row"><strong>{tool.title}</strong><span className={`status-label ${ready ? 'ready' : 'planned'}`}>{ready ? 'Ready' : 'Planned'}</span></span>
    <span className="card-desc">{tool.description}</span>
  </button>;
}

function ToolWorkspace({ tool, onBack }: { tool: CatalogTool; onBack: () => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [fileInfo, setFileInfo] = useState<FileInfo[]>([]);
  const [formFields, setFormFields] = useState<{ name: string; value: string; type: 'text' }[]>([]);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [newFormFields, setNewFormFields] = useState<{ name: string; page: number; x: number; y: number; width: number; height: number }[]>([]);
  const [movingFieldName, setMovingFieldName] = useState<string | null>(null);
  const [newFieldName, setNewFieldName] = useState('');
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
  const [movingMarkIndex, setMovingMarkIndex] = useState<number | null>(null);
  const [editorMode, setEditorMode] = useState<EditorMode>(tool.id === 'sign' ? 'signature' : 'text');
  const [editorText, setEditorText] = useState('');
  const [textDraft, setTextDraft] = useState<{ page: number; x: number; y: number; text: string } | null>(null);
  const [editableWords, setEditableWords] = useState<EditableWord[]>([]);
  const [wordLoading, setWordLoading] = useState(false);
  const [wordError, setWordError] = useState('');
  const [wordDraft, setWordDraft] = useState<{ word: EditableWord; value: string } | null>(null);
  const [wordChanges, setWordChanges] = useState<{ word: EditableWord; replacement: string }[]>([]);
  const [editorImage, setEditorImage] = useState('');
  const [editorPage, setEditorPage] = useState(1);
  const [previewPage, setPreviewPage] = useState(1);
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
  const mountedRef = useRef(true);
  const ready = supportedTools.includes(tool.id as ToolId);
  const input = toolInput(tool);
  const imagesOnly = input.isImage;
  const singleFile = !['merge', 'image-to-pdf', 'scan-to-pdf'].includes(tool.id);
  const pageCount = files.length > 0 ? fileInfo[0]?.pages : undefined;
  const pageSizes = files.length > 0 ? fileInfo[0]?.pageSizes : undefined;
  const hasInvalidFile = fileInfo.some((info) => Boolean(info.error));
  const inspectionComplete = !input.isPdf || (files.length > 0 && fileInfo.length === files.length);

  useEffect(() => {
    let active = true;
    setFileInfo([]); setPageOrder([]); setRemovedPages([]); setRange(''); setResult(null); setError('');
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

  useEffect(() => { setAnnotations([]); setEditorPage(1); setNewFieldPage(1); setDraftPoints([]); setTextDraft(null); setWordDraft(null); setWordChanges([]); setMovingMarkIndex(null); setMovingFieldName(null); }, [files]);
  useEffect(() => { if (textDraft) inlineTextRef.current?.focus(); }, [textDraft?.page, textDraft?.x, textDraft?.y]);
  useEffect(() => { if (wordDraft) { inlineWordRef.current?.focus(); inlineWordRef.current?.select(); } }, [wordDraft?.word.pageIndex, wordDraft?.word.objectIndex, wordDraft?.word.start]);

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
    setFormFields([]); setFormValues({}); setNewFormFields([]); setNewFieldName(''); setFormsLoaded(false);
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
    return () => { active = false; };
  }, [files, tool.id]);

  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);

  function addFiles(next: FileList | File[] | null) {
    if (!next || busy) return;
    const chosen = Array.from(next);
    const valid = chosen.filter(input.matches);
    if (valid.length !== chosen.length) setError(`Choose ${input.label} for this tool.`);
    else setError('');
    if (valid.length) { setFiles((previous) => singleFile ? [valid[0]] : [...previous, ...valid]); setPreviewPage(1); setResult(null); }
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
    setResult(null);
  }

  function toggleRemoved(page: number) {
    if (busy) return;
    setRemovedPages((current) => current.includes(page) ? current.filter((item) => item !== page) : [...current, page]);
    setResult(null);
  }

  function addFormField(point?: { x: number; y: number }) {
    if (movingFieldName && point) {
      const field = newFormFields.find((item) => item.name === movingFieldName);
      const size = field && pageSizes?.[field.page - 1];
      if (field && size) {
        setNewFormFields((current) => current.map((item) => item.name === movingFieldName ? { ...item, x: Math.max(0, Math.min(point.x, size.width - item.width)), y: Math.max(0, Math.min(point.y, size.height - item.height)) } : item));
        setResult(null);
      }
      setMovingFieldName(null);
      return;
    }
    const name = newFieldName.trim();
    if (!name || !pageCount || !Number.isInteger(newFieldPage) || newFieldPage < 1 || newFieldPage > pageCount || formFields.some((field) => field.name === name) || newFormFields.some((field) => field.name === name)) return;
    const size = pageSizes?.[newFieldPage - 1];
    if (!size || size.width < 40 || size.height < 35) return;
    const width = Math.min(180, size.width - 24);
    const height = Math.min(24, size.height - 12);
    const x = point ? Math.max(0, Math.min(point.x, size.width - width)) : Math.min(48, size.width - width - 12);
    const y = point ? Math.max(0, Math.min(point.y, size.height - height)) : Math.min(48, size.height - height - 12);
    setNewFormFields((current) => [...current, { name, page: newFieldPage, x, y, width, height }]);
    setNewFieldName('');
    setResult(null);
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
    if (busy || (movingMarkIndex === null && ['ink', 'signature', 'replace'].includes(editorMode))) return;
    const point = stagePoint(event);
    if (point) placeEditorMark(point);
  }

  function handleEditorKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (busy || !['Enter', ' '].includes(event.key)) return;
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
      setAnnotations((current) => [...current, { kind: editorMode as 'ink' | 'signature', page: editorPage, points, thickness: editorMode === 'signature' ? 2 : 1.5 }]);
      setResult(null);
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
      setResult(null);
      return;
    }
    if (editorMode === 'text') {
      if (editorText.trim()) mark = { kind: 'text', page: editorPage, x: Math.max(0, Math.min(point.x, size.width - editorText.trim().length * 18)), y: Math.max(0, Math.min(point.y, size.height - 18)), text: editorText.trim(), size: 18 };
      else setTextDraft({ page: editorPage, ...point, text: '' });
    }
    if (editorMode === 'rectangle') { const width = Math.min(100, size.width); const height = Math.min(60, size.height); mark = { kind: 'rectangle', page: editorPage, x: Math.min(point.x, size.width - width), y: Math.min(point.y, size.height - height), width, height }; }
    if (editorMode === 'image' && editorImage) { const width = Math.min(120, size.width); const height = Math.min(90, size.height); mark = { kind: 'image', page: editorPage, x: Math.min(point.x, size.width - width), y: Math.min(point.y, size.height - height), width, height, dataUrl: editorImage }; }
    if (mark) { setAnnotations((current) => [...current, mark]); setResult(null); }
  }

  function commitTextDraft() {
    if (!textDraft) return;
    const text = textDraft.text.trim();
    const size = pageSizes?.[textDraft.page - 1];
    if (text && size) {
      setAnnotations((current) => [...current, { kind: 'text', page: textDraft.page, x: Math.max(0, Math.min(textDraft.x, size.width - text.length * 18)), y: Math.max(0, Math.min(textDraft.y, size.height - 18)), text, size: 18 }]);
      setResult(null);
    }
    setTextDraft(null);
  }

  function commitWordDraft() {
    if (!wordDraft) return;
    const replacement = wordDraft.value.trim();
    if (!replacement || /[\u0000-\u001f\u007f]/.test(replacement)) {
      setWordError('Type visible replacement text. Some PDF fonts may reject unsupported characters.');
      return;
    }
    const selected = wordDraft.word;
    setWordChanges((current) => {
      const others = current.filter(({ word }) => word.pageIndex !== selected.pageIndex || word.objectIndex !== selected.objectIndex || word.start !== selected.start);
      return replacement === selected.text ? others : [...others, { word: selected, replacement }];
    });
    setWordError(''); setWordDraft(null); setResult(null);
  }

  function selectedWordText(word: EditableWord): string {
    return wordChanges.find((change) => change.word.pageIndex === word.pageIndex && change.word.objectIndex === word.objectIndex && change.word.start === word.start)?.replacement ?? word.text;
  }

  function textObjectEdits(): TextObjectEdit[] {
    const groups = new Map<string, { word: EditableWord; replacements: { start: number; end: number; text: string }[] }>();
    for (const change of wordChanges) {
      const key = `${change.word.pageIndex}:${change.word.objectIndex}`;
      const group = groups.get(key) ?? { word: change.word, replacements: [] };
      group.replacements.push({ start: change.word.start, end: change.word.end, text: change.replacement });
      groups.set(key, group);
    }
    return Array.from(groups.values(), ({ word, replacements }) => ({
      pageIndex: word.pageIndex, objectIndex: word.objectIndex, originalText: word.objectText,
      replacementText: replacements.sort((a, b) => b.start - a.start).reduce((text, replacement) => text.slice(0, replacement.start) + replacement.text + text.slice(replacement.end), word.objectText),
    }));
  }

  function importEditorImage(file?: File) {
    if (!file) return;
    if (!isImage(file)) { setError('Choose a JPG or PNG image.'); return; }
    const reader = new FileReader();
    reader.onload = () => { setEditorImage(String(reader.result)); setEditorMode('image'); setError(''); };
    reader.onerror = () => setError('Could not read this image.');
    reader.readAsDataURL(file);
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
    (tool.id !== 'edit' || (editorMode === 'replace' ? wordChanges.length > 0 : annotations.length > 0));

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
    if (tool.id === 'forms' && newFormFields.length) options.newFormFields = newFormFields;
    if (tool.id === 'edit' || tool.id === 'sign') options.annotations = tool.id === 'edit' && editorMode === 'replace' ? [] : annotations;
    if (tool.id === 'edit' && editorMode === 'replace') options.textObjectEdits = textObjectEdits();
    try {
      const output = await runTool(tool.id as ToolId, files, options);
      if (!mountedRef.current) return;
      setResult({ url: URL.createObjectURL(output.blob), filename: output.filename, size: output.blob.size, previewFile: output.mimeType === 'application/pdf' && tool.id !== 'protect' ? new File([output.blob], output.filename, { type: output.mimeType }) : undefined });
    } catch (cause) {
      if (mountedRef.current) setError(cause instanceof Error ? cause.message : 'This operation could not finish. Please try another file.');
    } finally { if (mountedRef.current) setBusy(false); }
  }

  const cropControls = tool.id === 'crop' ? <div className="option-block settings-editor crop-extra">
    <label className="crop-mode"><input type="checkbox" checked={cropDifferent} onChange={(event) => { setCropDifferent(event.target.checked); setResult(null); }} /> Use different margins for each side</label>
    {cropDifferent && <div className="crop-grid">{(['top', 'right', 'bottom', 'left'] as const).map((side) => <label key={side} htmlFor={`crop-${side}`}>{side[0].toUpperCase() + side.slice(1)}<input id={`crop-${side}`} type="number" min="0" max="200" value={cropMargins[side]} onChange={(event) => { setCropMargins((current) => ({ ...current, [side]: Number(event.target.value) })); setResult(null); }} /></label>)}</div>}
    <label htmlFor="crop-pages">Pages to crop</label><input id="crop-pages" type="text" placeholder={pageCount ? `All ${pageCount} pages` : 'All pages'} value={cropPages} onChange={(event) => { setCropPages(event.target.value); setResult(null); }} aria-invalid={Boolean(cropPages) && !rangeIsValid(cropPages, pageCount)} />
    <p>Leave page selection empty for all pages. Cropping hides content outside the visible area; it does not remove that content from the file.</p>
  </div> : null;

  return <main className={`workspace-main ${files.length ? 'workspace-active' : 'workspace-intake'}`}>
    <div className="workspace-toolbar"><button className="back-link" onClick={onBack}>All tools</button><span className="workspace-divider" aria-hidden="true">/</span><h1>{tool.title}</h1><span className="workspace-privacy"><LockKeyhole size={16} aria-hidden="true" /> Files stay on your device</span></div>
    <p className="workspace-description">{tool.description}</p>
    {!ready ? <section className="planned-panel"><div className="planned-icon"><CircleHelp size={32} /></div><h2>On the roadmap</h2><p>We're building this tool for local browser processing. It will appear here only after its output and limits have been verified.</p><button className="primary-button" onClick={onBack}>Back to all tools</button></section> :
      <div className="workspace-layout"><section className="work-card" aria-labelledby="files-heading">
        <div className="panel-heading"><div><span className="step-label">STEP 1</span><h2 id="files-heading">{files.length ? 'Selected files' : `Add your ${input.label}`}</h2></div>{files.length > 0 && <button className="quiet-button" disabled={busy} onClick={() => { setFiles([]); setResult(null); setError(''); setProtectPassword(''); }}>Clear all</button>}</div>
        <input ref={inputRef} className="sr-only" type="file" disabled={busy} accept={input.accept} multiple={!singleFile} onChange={(event) => addFiles(event.target.files)} aria-label={`Choose ${input.label}`} />
        {tool.id === 'scan-to-pdf' && <input ref={cameraRef} className="sr-only" type="file" accept="image/jpeg,image/png" capture="environment" disabled={busy} onChange={(event) => addFiles(event.target.files)} aria-label="Capture a page" />}
        {tool.id === 'edit' && <input ref={editorImageRef} className="sr-only" type="file" accept="image/jpeg,image/png" onChange={(event) => importEditorImage(event.target.files?.[0])} aria-label="Choose image to add" />}
        {files.length === 0 && <div className={`dropzone ${isDragging ? 'dragging' : ''}`} onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setIsDragging(false); }} onDrop={(event) => { event.preventDefault(); setIsDragging(false); addFiles(event.dataTransfer.files); }}>
          <span className="upload-icon"><UploadCloud size={29} /></span><strong>Drop {input.shortLabel} here</strong><span>or choose files from your device</span>
          <button className="secondary-button" disabled={busy} onClick={() => inputRef.current?.click()}><FilePlus2 size={17} /> Choose files</button>
        </div>}
        {files.length === 0 && error && <div className="error-banner" role="alert">{error}</div>}
        {files.length > 0 && <p className="selection-count" role="status">{files.length} {files.length === 1 ? 'file' : 'files'} selected</p>}
        {files.length > 0 && <div className="file-list" aria-label="Selected files">{files.map((file, index) => <div className="file-row" key={`${file.name}-${file.lastModified}-${index}`}><span className="file-badge">{imagesOnly ? <ImageThumbnail file={file} /> : <FileText size={21} />}</span><div className="file-detail"><strong title={file.name}>{file.name}</strong><span>{formatBytes(file.size)}{fileInfo[index]?.pages ? ` · ${fileInfo[index].pages} pages` : ''}</span>{fileInfo[index]?.error && <span className="inline-error">{fileInfo[index].error}</span>}</div>{!singleFile && <div className="file-actions"><button onClick={() => moveFile(index, -1)} disabled={busy || index === 0} aria-label={`Move ${file.name} up`}>Up</button><button onClick={() => moveFile(index, 1)} disabled={busy || index === files.length - 1} aria-label={`Move ${file.name} down`}>Down</button></div>}<button className="icon-button" disabled={busy} onClick={() => setFiles(files.filter((_, item) => item !== index))} aria-label={`Remove ${file.name}`}><X size={17} /></button></div>)}</div>}
        {files.length > 0 && <div className={`compact-upload ${isDragging ? 'dragging' : ''}`} onDragOver={(event) => { event.preventDefault(); setIsDragging(true); }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setIsDragging(false); }} onDrop={(event) => { event.preventDefault(); setIsDragging(false); addFiles(event.dataTransfer.files); }}><button className="add-more" disabled={busy} onClick={() => inputRef.current?.click()}><FilePlus2 size={17} /> {singleFile ? 'Replace file' : 'Add more files'}</button><span>or drop {input.shortLabel} here</span></div>}
        {tool.id === 'scan-to-pdf' && <button className="secondary-button camera-button" disabled={busy} onClick={() => cameraRef.current?.click()}>Capture with camera</button>}
        {files.length > 0 && !['edit', 'sign', 'forms'].includes(tool.id) && <div className="document-viewer" aria-label="Document preview">
          <div className="document-viewer-heading"><div><span className="mini-heading">DOCUMENT PREVIEW</span><strong>{singleFile ? files[0].name : `${files.length} files in output order`}</strong></div>{singleFile && !imagesOnly && pageCount && <div className="preview-page-controls"><button type="button" disabled={previewPage <= 1} onClick={() => setPreviewPage((page) => page - 1)}>Previous</button><span>Page {previewPage} of {pageCount}</span><button type="button" disabled={previewPage >= pageCount} onClick={() => setPreviewPage((page) => page + 1)}>Next</button></div>}</div>
          {imagesOnly ? <div className="document-grid">{files.map((file, index) => <figure className="document-sheet image-sheet" key={`${file.name}-${index}`}><ImageThumbnail file={file} /><figcaption>Page {index + 1} · {file.name}</figcaption></figure>)}</div>
            : !input.isPdf ? <div className="source-preview"><FileText size={34} aria-hidden="true" /><strong>{files[0].name}</strong><p>Source preview is unavailable for this format. Review the generated PDF before using it.</p></div>
            : singleFile ? <div className="document-stage">{pageCount ? <PdfThumbnail file={files[0]} pageNumber={Math.min(previewPage, pageCount)} width={520} /> : <p>Preparing page preview…</p>}</div>
              : <div className="document-grid">{files.map((file, index) => <figure className="document-sheet" key={`${file.name}-${index}`}><PdfThumbnail file={file} pageNumber={1} width={220} /><figcaption>{index + 1}. {file.name}{fileInfo[index]?.pages && <span className="document-page-count">Page 1 of {fileInfo[index].pages}</span>}</figcaption></figure>)}</div>}
        </div>}
        {['edit', 'sign'].includes(tool.id) && files[0] && pageSizes?.[editorPage - 1] && (
          <div className="editor-workbench">
            <div className="editor-page-nav">
              <strong>Page {editorPage} of {pageCount}</strong>
              <div>
                <button disabled={busy || editorPage === 1} onClick={() => setEditorPage((page) => page - 1)}>Previous page</button>
                <button disabled={busy || editorPage === pageCount} onClick={() => setEditorPage((page) => page + 1)}>Next page</button>
              </div>
            </div>
            <div
              className="editor-stage"
              ref={stageRef}
              role="button"
              tabIndex={0}
              aria-label="PDF editing canvas"
              style={{ aspectRatio: `${pageSizes[editorPage - 1].width} / ${pageSizes[editorPage - 1].height}` }}
              onClick={handleEditorClick}
              onKeyDown={handleEditorKeyDown}
              onDragStart={(event) => event.preventDefault()}
              onDoubleClick={(event) => { if (['ink', 'signature'].includes(editorMode)) event.preventDefault(); }}
              onPointerDown={handleEditorPointerDown}
              onPointerMove={handleEditorPointerMove}
              onPointerUp={handleEditorPointerUp}
              onPointerCancel={handleEditorPointerCancel}
            >
              <PdfThumbnail file={files[0]} pageNumber={editorPage} width={500} />
              <div className="editor-overlay" aria-hidden="true">
                {annotations.filter((mark) => mark.page === editorPage).map((mark, index) => (
                  <EditorMarkPreview key={index} mark={mark} pageSize={pageSizes[editorPage - 1]} />
                ))}
                {draftPoints.length > 1 && <EditorMarkPreview mark={{ kind: editorMode as 'ink' | 'signature', page: editorPage, points: draftPoints }} pageSize={pageSizes[editorPage - 1]} />}
              </div>
              {editorMode === 'replace' && (
                <div className="editable-word-layer">
                  {editableWords.map((word) => (
                    <button
                      key={`${word.pageIndex}:${word.objectIndex}:${word.start}`}
                      type="button"
                      className={`editable-word ${wordChanges.some((change) => change.word.pageIndex === word.pageIndex && change.word.objectIndex === word.objectIndex && change.word.start === word.start) ? 'changed' : ''}`}
                      aria-label={`Edit word ${selectedWordText(word)}`}
                      title={selectedWordText(word)}
                      style={{
                        left: `${word.x / pageSizes[editorPage - 1].width * 100}%`,
                        top: `${(pageSizes[editorPage - 1].height - word.y - word.height) / pageSizes[editorPage - 1].height * 100}%`,
                        width: `${word.width / pageSizes[editorPage - 1].width * 100}%`,
                        height: `${word.height / pageSizes[editorPage - 1].height * 100}%`,
                      }}
                      onClick={(event) => { event.stopPropagation(); setWordDraft({ word, value: selectedWordText(word) }); }}
                    ><span>{selectedWordText(word)}</span></button>
                  ))}
                </div>
              )}
            </div>
            {textDraft && textDraft.page === editorPage && stageRef.current && createPortal(
              <input
                ref={inlineTextRef}
                className="editor-inline-text"
                aria-label="Text on page"
                placeholder="Type here"
                maxLength={200}
                value={textDraft.text}
                style={{ left: `${textDraft.x / pageSizes[editorPage - 1].width * 100}%`, top: `${(pageSizes[editorPage - 1].height - textDraft.y - 18) / pageSizes[editorPage - 1].height * 100}%` }}
                onChange={(event) => setTextDraft((current) => current ? { ...current, text: event.target.value } : null)}
                onBlur={commitTextDraft}
                onClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => { event.stopPropagation(); if (event.key === 'Enter') { event.preventDefault(); commitTextDraft(); } if (event.key === 'Escape') setTextDraft(null); }}
              />, stageRef.current,
            )}
            {wordDraft && wordDraft.word.pageIndex === editorPage - 1 && stageRef.current && createPortal(
              <input
                ref={inlineWordRef}
                className="editor-inline-word"
                aria-label="Edit selected word"
                maxLength={200}
                value={wordDraft.value}
                style={{ left: `${wordDraft.word.x / pageSizes[editorPage - 1].width * 100}%`, top: `${(pageSizes[editorPage - 1].height - wordDraft.word.y - wordDraft.word.height) / pageSizes[editorPage - 1].height * 100}%` }}
                onChange={(event) => setWordDraft((current) => current ? { ...current, value: event.target.value } : null)}
                onBlur={commitWordDraft}
                onClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => { event.stopPropagation(); if (event.key === 'Enter') { event.preventDefault(); commitWordDraft(); } if (event.key === 'Escape') { event.preventDefault(); setWordDraft(null); } }}
              />, stageRef.current,
            )}
            {editorMode === 'replace' && (
              <p className="editor-word-status" role="status">
                {wordLoading ? 'Finding editable words…' : wordError || (editableWords.length ? `${editableWords.length} editable words on this page. Click one to change it.` : 'No editable text was found on this page. Scanned pages need OCR.')}
              </p>
            )}
            <p className="editor-hint">{tool.id === 'sign' ? 'Draw your signature on the page. This adds a visible mark, not a cryptographic signature.' : 'Choose a tool, then click or draw on the page. For text, click first and type there.'}</p>
          </div>
        )}
        {tool.id === 'forms' && files[0] && pageSizes?.[newFieldPage - 1] && <div className="editor-workbench">
          <div className="editor-page-nav"><strong>Page {newFieldPage} of {pageCount}</strong><div><button disabled={busy || newFieldPage === 1} onClick={() => setNewFieldPage((page) => page - 1)}>Previous page</button><button disabled={busy || newFieldPage === pageCount} onClick={() => setNewFieldPage((page) => page + 1)}>Next page</button></div></div>
          <div className="editor-stage form-stage" role="button" tabIndex={0} aria-label="PDF form canvas" style={{ aspectRatio: `${pageSizes[newFieldPage - 1].width} / ${pageSizes[newFieldPage - 1].height}` }} onClick={(event) => { const point = pointOnPage(event, newFieldPage); if (!busy && point) addFormField(point); }} onKeyDown={(event) => { if (!busy && ['Enter', ' '].includes(event.key)) { event.preventDefault(); const size = pageSizes[newFieldPage - 1]; addFormField({ x: Math.round(size.width / 2), y: Math.round(size.height / 2) }); } }}>
            <PdfThumbnail file={files[0]} pageNumber={newFieldPage} width={500} />
            <div className="form-overlay" aria-hidden="true">{newFormFields.filter((field) => field.page === newFieldPage).map((field) => <span key={field.name} className="form-field-preview" style={{ left: `${field.x / pageSizes[newFieldPage - 1].width * 100}%`, top: `${(pageSizes[newFieldPage - 1].height - field.y - field.height) / pageSizes[newFieldPage - 1].height * 100}%`, width: `${field.width / pageSizes[newFieldPage - 1].width * 100}%`, height: `${field.height / pageSizes[newFieldPage - 1].height * 100}%` }}>{field.name}</span>)}</div>
          </div>
          <p className="editor-hint">Enter a new field name, then click where the field should appear. Use the page buttons to place fields on other pages.</p>
        </div>}      </section>
      {files.length > 0 && <aside className="options-card" aria-labelledby="options-heading"><div className="panel-heading"><div><span className="step-label">STEP 2</span><h2 id="options-heading">Choose your settings</h2></div></div><fieldset className="options-fieldset" disabled={busy}><ToolOptionsPanel tool={tool} pageCount={pageCount} file={files[0]} range={range} setRange={(value) => { setRange(value); setResult(null); }} pageOrder={pageOrder} movePage={movePage} removedPages={removedPages} toggleRemoved={toggleRemoved} rotation={rotation} setRotation={(value) => { setRotation(value); setResult(null); }} imageFormat={imageFormat} setImageFormat={(value) => { setImageFormat(value); setResult(null); }} imageWidth={imageWidth} setImageWidth={(value) => { setImageWidth(value); setResult(null); }} imageQuality={imageQuality} setImageQuality={(value) => { setImageQuality(value); setResult(null); }} imagePdfSettings={imagePdfSettings} setImagePdfSettings={(value) => { setImagePdfSettings(value); setResult(null); }} pageNumberStart={pageNumberStart} setPageNumberStart={(value) => { setPageNumberStart(value); setResult(null); }} pageNumberPosition={pageNumberPosition} setPageNumberPosition={(value) => { setPageNumberPosition(value); setResult(null); }} pageNumberSettings={pageNumberSettings} setPageNumberSettings={(value) => { setPageNumberSettings(value); setResult(null); }} watermarkText={watermarkText} setWatermarkText={(value) => { setWatermarkText(value); setResult(null); }} watermarkOpacity={watermarkOpacity} setWatermarkOpacity={(value) => { setWatermarkOpacity(value); setResult(null); }} watermarkSettings={watermarkSettings} setWatermarkSettings={(value) => { setWatermarkSettings(value); setResult(null); }} cropMargin={cropMargin} setCropMargin={(value) => { setCropMargin(value); setResult(null); }} formFields={formFields} formValues={formValues} formsLoaded={formsLoaded} setFormValue={(name, value) => { setFormValues((current) => ({ ...current, [name]: value })); setResult(null); }} newFormFields={newFormFields} newFieldName={newFieldName} setNewFieldName={setNewFieldName} newFieldPage={newFieldPage} setNewFieldPage={setNewFieldPage} addFormField={addFormField} movingFieldName={movingFieldName} moveFormField={(name) => { const field = newFormFields.find((item) => item.name === name); if (field) setNewFieldPage(field.page); setMovingFieldName(name); }} removeFormField={(name) => { setNewFormFields((current) => current.filter((field) => field.name !== name)); setResult(null); }} annotations={annotations} editorMode={editorMode} setEditorMode={setEditorMode} editorText={editorText} setEditorText={setEditorText} chooseEditorImage={() => editorImageRef.current?.click()} editorImageReady={Boolean(editorImage)} undoEditorMark={() => { setAnnotations((current) => current.slice(0, -1)); setResult(null); }} movingMarkIndex={movingMarkIndex} moveEditorMark={(index) => { setEditorPage(annotations[index].page); setMovingMarkIndex(index); }} />{cropControls}{tool.id === 'protect' && <div className="option-block"><label htmlFor="protect-password">Password</label><input id="protect-password" type="password" autoComplete="new-password" value={protectPassword} onChange={(event) => { setProtectPassword(event.target.value); setResult(null); }} /><p>The password is used only in this browser. Keep a copy; it cannot be recovered.</p></div>}</fieldset>
        {error && <div className="error-banner" role="alert">{error}</div>}
        <button className="primary-button process-button" disabled={!canRun} onClick={process}>{busy ? 'Processing locally…' : `Process ${tool.title}`}</button>
        {!canRun && !busy && files.length > 0 && !error && <p className="action-hint">{tool.id === 'merge' && files.length < 2 ? 'Add at least two PDFs to merge.' : ['split', 'extract', 'pdf-to-image'].includes(tool.id) && !rangeIsValid(range, pageCount) ? 'Enter valid page ranges first.' : tool.id === 'remove' ? 'Choose pages to remove, keeping at least one.' : hasInvalidFile ? 'Choose a readable PDF.' : 'Preparing your file…'}</p>}
        {result && <div className="result-panel" role="status"><span className="result-check"><Check size={19} /></span><div><strong>Your file is ready</strong><span>{result.filename} · {formatBytes(result.size)}{tool.id === 'compress' && files[0] ? ` · ${formatBytes(files[0].size - result.size)} smaller (${Math.round((1 - result.size / files[0].size) * 100)}%)` : ''}</span></div><a className="download-button" href={result.url} download={result.filename}><Download size={17} /> Download</a>{result.previewFile && <div className="result-preview"><span>RESULT PREVIEW</span><PdfThumbnail file={result.previewFile} width={118} pageNumber={1} /></div>}</div>}
        <p className="local-note"><ShieldCheck size={16} /> Processing happens in this browser. Your files are not uploaded.</p>
      </aside>}</div>}
  </main>;
}

type OptionsPanelProps = {
  tool: CatalogTool; pageCount?: number; file?: File;
  range: string; setRange: (value: string) => void;
  pageOrder: number[]; movePage: (index: number, by: number) => void;
  removedPages: number[]; toggleRemoved: (page: number) => void;
  rotation: 90 | 180 | 270; setRotation: (value: 90 | 180 | 270) => void;
  imageFormat: 'jpg' | 'png'; setImageFormat: (value: 'jpg' | 'png') => void;
  imageWidth: number; setImageWidth: (value: number) => void;
  imageQuality: number; setImageQuality: (value: number) => void;
  imagePdfSettings: ImagePdfSettings; setImagePdfSettings: (value: ImagePdfSettings) => void;
  pageNumberStart: number; setPageNumberStart: (value: number) => void;
  pageNumberPosition: NonNullable<ToolOptions['pageNumberPosition']>; setPageNumberPosition: (value: NonNullable<ToolOptions['pageNumberPosition']>) => void;
  pageNumberSettings: PageNumberSettings; setPageNumberSettings: (value: PageNumberSettings) => void;
  watermarkText: string; setWatermarkText: (value: string) => void;
  watermarkOpacity: number; setWatermarkOpacity: (value: number) => void;
  watermarkSettings: WatermarkSettings; setWatermarkSettings: (value: WatermarkSettings) => void;
  cropMargin: number; setCropMargin: (value: number) => void;
  formFields: { name: string; value: string; type: 'text' }[];
  formValues: Record<string, string>; formsLoaded: boolean;
  setFormValue: (name: string, value: string) => void;
  newFormFields: { name: string; page: number; x: number; y: number; width: number; height: number }[];
  newFieldName: string; setNewFieldName: (value: string) => void;
  newFieldPage: number; setNewFieldPage: (value: number) => void;
  addFormField: () => void; removeFormField: (name: string) => void;
  movingFieldName: string | null; moveFormField: (name: string) => void;
  annotations: EditorMark[];
  editorMode: EditorMode;
  setEditorMode: (value: EditorMode) => void;
  editorText: string; setEditorText: (value: string) => void;
  chooseEditorImage: () => void; editorImageReady: boolean; undoEditorMark: () => void;
  movingMarkIndex: number | null; moveEditorMark: (index: number) => void;
};

function EditorMarkPreview({ mark, pageSize }: { mark: EditorMark; pageSize: { width: number; height: number } }) {
  const { width, height } = pageSize;
  if ('points' in mark) return <svg className="editor-ink-preview" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none"><polyline points={mark.points.map((point) => `${point.x},${height - point.y}`).join(' ')} fill="none" stroke="currentColor" strokeWidth={mark.thickness ?? 2} strokeLinecap="round" strokeLinejoin="round" /></svg>;
  const style = { left: `${mark.x / width * 100}%`, top: `${(height - mark.y - (mark.kind === 'text' ? mark.size ?? 18 : mark.height)) / height * 100}%` };
  if (mark.kind === 'text') return <span className="editor-text-preview" style={{ ...style, fontSize: `${(mark.size ?? 18) / width * 100}cqw` }}>{mark.text}</span>;
  if (mark.kind === 'image') return <img className="editor-image-preview" src={mark.dataUrl} alt="" style={{ ...style, width: `${mark.width / width * 100}%`, height: `${mark.height / height * 100}%` }} />;
  return <span className="editor-rectangle-preview" style={{ ...style, width: `${mark.width / width * 100}%`, height: `${mark.height / height * 100}%` }} />;
}

function ToolOptionsPanel({ tool, pageCount, file, range, setRange, pageOrder, movePage, removedPages, toggleRemoved, rotation, setRotation, imageFormat, setImageFormat, imageWidth, setImageWidth, imageQuality, setImageQuality, imagePdfSettings, setImagePdfSettings, pageNumberStart, setPageNumberStart, pageNumberPosition, setPageNumberPosition, pageNumberSettings, setPageNumberSettings, watermarkText, setWatermarkText, watermarkOpacity, setWatermarkOpacity, watermarkSettings, setWatermarkSettings, cropMargin, setCropMargin, formFields, formValues, formsLoaded, setFormValue, newFormFields, newFieldName, setNewFieldName, newFieldPage, setNewFieldPage, addFormField, removeFormField, movingFieldName, moveFormField, annotations, editorMode, setEditorMode, editorText, setEditorText, chooseEditorImage, editorImageReady, undoEditorMark, movingMarkIndex, moveEditorMark }: OptionsPanelProps) {
  if (tool.id === 'compress') return <div className="option-block"><span className="field-label">Lossless compression</span><p>Repackages PDF objects without rasterizing pages or lowering image quality. Some files cannot be made smaller. Existing digital signatures may no longer validate after rewriting.</p></div>;
  if (tool.id === 'split' || tool.id === 'extract') return <div className="option-block"><label htmlFor="page-ranges">Page ranges</label><p>Use commas to separate pages or ranges, such as 1-3, 5.</p><input id="page-ranges" type="text" inputMode="text" placeholder={pageCount ? `1-${pageCount}` : '1-3, 5'} value={range} onChange={(event) => setRange(event.target.value)} aria-invalid={Boolean(range) && !rangeIsValid(range, pageCount)} />{pageCount && <span className="field-note">This PDF has {pageCount} pages. {tool.id === 'split' ? 'Each range becomes a separate PDF.' : 'Selected pages become a new PDF.'}</span>}</div>;
  if (tool.id === 'rotate') return <div className="option-block settings-editor">
    <div className="settings-group"><h3>Turn pages</h3><span className="field-label">Clockwise angle</span><div className="segmented" role="group" aria-label="Rotation angle">{([90, 180, 270] as const).map((angle) => <button key={angle} onClick={() => setRotation(angle)} aria-pressed={rotation === angle} className={rotation === angle ? 'active' : ''}>{angle}°</button>)}</div></div>
    <div className="settings-group"><h3>Page selection</h3><label htmlFor="rotation-pages">Pages to rotate</label><input id="rotation-pages" type="text" placeholder={pageCount ? `All ${pageCount} pages` : 'All pages'} value={range} onChange={(event) => setRange(event.target.value)} aria-invalid={Boolean(range) && !rangeIsValid(range, pageCount)} /><p>Leave empty to rotate every page. Use ranges such as 1, 3-5 to keep the other pages unchanged.</p></div>
  </div>;
  if (tool.id === 'pdf-to-image') return <div className="option-block settings-editor">
    <div className="settings-group"><h3>Image format</h3><div className="segmented" role="group" aria-label="Image format"><button onClick={() => setImageFormat('jpg')} aria-pressed={imageFormat === 'jpg'} className={imageFormat === 'jpg' ? 'active' : ''}>JPG</button><button onClick={() => setImageFormat('png')} aria-pressed={imageFormat === 'png'} className={imageFormat === 'png' ? 'active' : ''}>PNG</button></div>
    <label htmlFor="image-width">Output width (pixels)</label><input id="image-width" type="number" min="300" max="4000" step="100" value={imageWidth} onChange={(event) => setImageWidth(Number(event.target.value))} /><p>Height follows each page's aspect ratio.</p>
    {imageFormat === 'jpg' && <><label htmlFor="image-quality">JPG quality (percent)</label><input id="image-quality" type="number" min="10" max="100" value={imageQuality} onChange={(event) => setImageQuality(Number(event.target.value))} /></>}</div>
    <div className="settings-group"><h3>Pages</h3><label htmlFor="image-page-ranges">Pages to convert</label><input id="image-page-ranges" type="text" inputMode="text" placeholder={pageCount ? `1-${pageCount}` : '1-3'} value={range} onChange={(event) => setRange(event.target.value)} aria-invalid={Boolean(range) && !rangeIsValid(range, pageCount)} />{pageCount && <div className="image-page-shortcuts"><button type="button" onClick={() => setRange(`1-${pageCount}`)}>All {pageCount} pages</button><button type="button" onClick={() => setRange('1')}>First page only</button></div>}<p>One page downloads as an image; several download as a ZIP.</p></div>
  </div>;
  if (tool.id === 'page-numbers') return <div className="option-block settings-editor">
    <div className="settings-group"><h3>Numbering</h3>
    <label htmlFor="first-page-number">First page number</label><input id="first-page-number" type="number" min="1" max="999999" value={pageNumberStart} onChange={(event) => setPageNumberStart(Number(event.target.value))} />
    <label htmlFor="page-number-prefix">Prefix</label><input id="page-number-prefix" type="text" maxLength={40} placeholder="e.g. Page " value={pageNumberSettings.prefix} onChange={(event) => setPageNumberSettings({ ...pageNumberSettings, prefix: event.target.value })} />
    <label htmlFor="page-number-suffix">Suffix</label><input id="page-number-suffix" type="text" maxLength={40} placeholder="e.g. of 10" value={pageNumberSettings.suffix} onChange={(event) => setPageNumberSettings({ ...pageNumberSettings, suffix: event.target.value })} />
    </div><div className="settings-group"><h3>Appearance</h3>
    <label htmlFor="page-number-font">Font</label><select id="page-number-font" value={pageNumberSettings.font} onChange={(event) => setPageNumberSettings({ ...pageNumberSettings, font: event.target.value as PageNumberSettings['font'] })}><option value="helvetica">Helvetica</option><option value="times">Times Roman</option><option value="courier">Courier</option></select>
    <label htmlFor="page-number-size">Font size (points)</label><input id="page-number-size" type="number" min="8" max="72" value={pageNumberSettings.size} onChange={(event) => setPageNumberSettings({ ...pageNumberSettings, size: Number(event.target.value) })} />
    <label htmlFor="page-number-color">Color</label><input id="page-number-color" type="color" value={pageNumberSettings.color} onChange={(event) => setPageNumberSettings({ ...pageNumberSettings, color: event.target.value })} />
    </div><div className="settings-group"><h3>Placement</h3>
    <label htmlFor="page-number-position">Position</label><select id="page-number-position" value={pageNumberPosition} onChange={(event) => setPageNumberPosition(event.target.value as NonNullable<ToolOptions['pageNumberPosition']>)}>{['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'].map((value) => <option key={value} value={value}>{value.replace('-', ' ')}</option>)}</select>
    <label htmlFor="page-number-margin">Edge margin (points)</label><input id="page-number-margin" type="number" min="0" max="200" value={pageNumberSettings.margin} onChange={(event) => setPageNumberSettings({ ...pageNumberSettings, margin: Number(event.target.value) })} />
    <label htmlFor="page-number-pages">Pages to number</label><input id="page-number-pages" type="text" placeholder={pageCount ? `All ${pageCount} pages` : 'All pages'} value={pageNumberSettings.pages} onChange={(event) => setPageNumberSettings({ ...pageNumberSettings, pages: event.target.value })} aria-invalid={Boolean(pageNumberSettings.pages) && !rangeIsValid(pageNumberSettings.pages, pageCount)} /><p>Leave empty to number every page. Selected pages receive consecutive numbers in the order entered.</p></div>
  </div>;
  if (tool.id === 'watermark') return <div className="option-block settings-editor">
    <div className="settings-group"><h3>Watermark text</h3>
    <label htmlFor="watermark-text">Watermark text</label><input id="watermark-text" type="text" maxLength={120} placeholder="e.g. DRAFT" value={watermarkText} onChange={(event) => setWatermarkText(event.target.value)} />
    </div><div className="settings-group"><h3>Appearance</h3>
    <label htmlFor="watermark-font">Font</label><select id="watermark-font" value={watermarkSettings.font} onChange={(event) => setWatermarkSettings({ ...watermarkSettings, font: event.target.value as WatermarkSettings['font'] })}><option value="helvetica">Helvetica</option><option value="times">Times Roman</option><option value="courier">Courier</option></select>
    <label htmlFor="watermark-size">Font size (points)</label><input id="watermark-size" type="number" min="8" max="120" value={watermarkSettings.size} onChange={(event) => setWatermarkSettings({ ...watermarkSettings, size: Number(event.target.value) })} />
    <label htmlFor="watermark-color">Color</label><input id="watermark-color" type="color" value={watermarkSettings.color} onChange={(event) => setWatermarkSettings({ ...watermarkSettings, color: event.target.value })} />
    <label htmlFor="watermark-opacity">Opacity percent</label><input id="watermark-opacity" type="number" min="1" max="100" value={watermarkOpacity} onChange={(event) => setWatermarkOpacity(Number(event.target.value))} />
    </div><div className="settings-group"><h3>Placement</h3>
    <label htmlFor="watermark-angle">Angle (degrees)</label><input id="watermark-angle" type="number" min="-180" max="180" value={watermarkSettings.rotation} onChange={(event) => setWatermarkSettings({ ...watermarkSettings, rotation: Number(event.target.value) })} />
    <label htmlFor="watermark-position">Position</label><select id="watermark-position" value={watermarkSettings.position} onChange={(event) => setWatermarkSettings({ ...watermarkSettings, position: event.target.value as WatermarkSettings['position'] })}>{['top-left', 'top-center', 'top-right', 'middle-left', 'center', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right'].map((value) => <option key={value} value={value}>{value === 'center' ? 'Center' : value.replace('-', ' ')}</option>)}</select>
    </div><div className="settings-group"><h3>Pages</h3>
    <label htmlFor="watermark-pages">Pages</label><input id="watermark-pages" type="text" placeholder={pageCount ? `All ${pageCount} pages` : 'All pages'} value={watermarkSettings.pages} onChange={(event) => setWatermarkSettings({ ...watermarkSettings, pages: event.target.value })} aria-invalid={Boolean(watermarkSettings.pages) && !rangeIsValid(watermarkSettings.pages, pageCount)} /><p>Leave pages empty for all pages, or enter ranges such as 1, 3-5. Text stays selectable. Fonts currently support Latin characters.</p></div>
  </div>;
  if (tool.id === 'crop') return <div className="option-block"><label htmlFor="crop-margin">Margin to remove from each side</label><input id="crop-margin" type="number" min="0" max="200" value={cropMargin} onChange={(event) => setCropMargin(Number(event.target.value))} /><span className="field-note">PDF points. 72 points equal one inch. The original page content remains inside the file.</span></div>;
  if (tool.id === 'forms') return <div className="option-block"><span className="field-label">Text fields in this PDF</span>{!file ? <p>Add a PDF to fill or create text fields.</p> : !formsLoaded ? <p>Finding form fields…</p> : formFields.length ? <div className="form-fields">{formFields.map((field, index) => <label key={field.name} htmlFor={`form-field-${index}`}>{field.name}<input id={`form-field-${index}`} type="text" value={formValues[field.name] ?? ''} onChange={(event) => setFormValue(field.name, event.target.value)} /></label>)}</div> : <p>No fillable text fields were found in this PDF.</p>}<div className="form-builder"><strong>Add a text field</strong><label htmlFor="new-field-name">New field name</label><input id="new-field-name" type="text" value={newFieldName} onChange={(event) => setNewFieldName(event.target.value)} /><label htmlFor="new-field-page">Page</label><input id="new-field-page" type="number" min="1" max={pageCount ?? 1} value={newFieldPage} onChange={(event) => setNewFieldPage(Number(event.target.value))} /><button type="button" className="secondary-button" disabled={!file || !pageCount || !newFieldName.trim() || newFieldPage < 1 || newFieldPage > pageCount || formFields.some((field) => field.name === newFieldName.trim()) || newFormFields.some((field) => field.name === newFieldName.trim())} onClick={() => addFormField()}>Add field</button><p>Click the PDF page to place the named field, or use Add field for a default position.</p>{newFormFields.map((field) => <div className="new-field-row" key={field.name}><span>{field.name}, page {field.page}</span><button type="button" onClick={() => moveFormField(field.name)} aria-label={`Move field ${field.name}`}>{movingFieldName === field.name ? 'Click a new spot' : 'Move'}</button><button type="button" onClick={() => removeFormField(field.name)} aria-label={`Remove field ${field.name}`}>Remove</button></div>)}</div></div>;
  if (tool.id === 'edit' || tool.id === 'sign') return <div className="option-block editor-options">
    <span className="field-label">{tool.id === 'sign' ? 'Drawn signature' : 'Add to the page'}</span>
    {tool.id === 'edit' && <div className="editor-tool-grid" role="group" aria-label="Editing tools">{(['text', 'rectangle', 'image', 'ink', 'signature', 'replace'] as const).map((mode) => <button key={mode} className={editorMode === mode ? 'active' : ''} aria-pressed={editorMode === mode} onClick={() => setEditorMode(mode)}>{mode === 'ink' ? 'Draw' : mode === 'signature' ? 'Signature' : mode === 'rectangle' ? 'Rectangle' : mode === 'image' ? 'Image' : mode === 'replace' ? 'Edit existing text' : 'Text'}</button>)}</div>}
    {editorMode === 'text' && tool.id === 'edit' && <label htmlFor="editor-text">Text to add<input id="editor-text" type="text" maxLength={200} value={editorText} onChange={(event) => setEditorText(event.target.value)} placeholder="Optional: type here before placing" /></label>}
    {editorMode === 'replace' && tool.id === 'edit' && <div className="replace-fields"><p>Click a word on the PDF, press Backspace, and type its replacement. Save the edited PDF when finished. Scanned pages and some fonts cannot be changed directly.</p></div>}
    {editorMode === 'image' && tool.id === 'edit' && <button className="secondary-button" type="button" onClick={chooseEditorImage}>{editorImageReady ? 'Replace selected image' : 'Choose image'}</button>}
    {['ink', 'signature'].includes(editorMode) && <p>Draw directly on the page. This is a visible mark, not a cryptographic signature.</p>}
    <div className="editor-summary"><span>{annotations.length} {annotations.length === 1 ? 'addition' : 'additions'}</span><button disabled={!annotations.length} onClick={undoEditorMark}>Undo last</button></div><div className="editor-additions">{annotations.map((mark, index) => <div className="editor-addition-row" key={index}><span>{mark.kind === 'rectangle' ? 'Shape' : mark.kind === 'ink' ? 'Drawing' : mark.kind === 'signature' ? 'Signature' : mark.kind === 'image' ? 'Image' : 'Text'} on page {mark.page}</span><button onClick={() => moveEditorMark(index)} aria-label={`Move addition ${index + 1}`}>{movingMarkIndex === index ? 'Click a new spot' : 'Move'}</button></div>)}</div>
    {tool.id === 'edit' && <p>Added marks sit above the PDF. Edit existing text changes the selected word in the document itself.</p>}
  </div>;
  if ((tool.id === 'organize' || tool.id === 'remove') && pageCount && file) return <div className="option-block"><span className="field-label">{tool.id === 'remove' ? 'Select pages to remove' : 'Arrange pages'}</span><p>{tool.id === 'remove' ? 'Select a page to mark it for removal. Keep at least one page.' : 'Use the controls to change page order.'}</p><div className="page-board">{(tool.id === 'organize' ? pageOrder : Array.from({ length: pageCount }, (_, index) => index + 1)).map((page, index) => <div key={page} className={`page-tile ${removedPages.includes(page) && tool.id === 'remove' ? 'marked' : ''}`}><PdfThumbnail file={file} pageNumber={page} width={100} /><span>Page {page}</span>{tool.id === 'remove' ? <button className="page-action" onClick={() => toggleRemoved(page)} aria-pressed={removedPages.includes(page)}>{removedPages.includes(page) ? 'Keep page' : 'Remove page'}</button> : <div className="page-controls"><button onClick={() => movePage(index, -1)} disabled={index === 0} aria-label={`Move page ${page} earlier`}>Earlier</button><button onClick={() => movePage(index, 1)} disabled={index === pageOrder.length - 1} aria-label={`Move page ${page} later`}>Later</button></div>}</div>)}</div></div>;
  if (tool.id === 'merge') return <div className="simple-options"><span className="simple-icon"><FileText size={23} /></span><strong>Arrange your files</strong><p>Use the Up and Down controls beside each PDF to set their order in the final document.</p></div>;
  if (tool.id === 'html-to-pdf') return <div className="simple-options"><span className="simple-icon"><FileText size={23} /></span><strong>Local HTML only</strong><p>Scripts, external assets, and custom styles are removed. The result is image-based, so its text is not selectable. Review the generated PDF before sharing.</p></div>;
  if (['word-to-pdf', 'powerpoint-to-pdf', 'excel-to-pdf'].includes(tool.id)) return <div className="simple-options"><span className="simple-icon"><FileText size={23} /></span><strong>Text-first conversion</strong><p>This keeps document text and its order. Images, charts, formulas, and original formatting are not reproduced. Review the PDF before sharing.</p></div>;
  if (['pdf-to-word', 'pdf-to-powerpoint', 'pdf-to-excel'].includes(tool.id)) return <div className="simple-options"><span className="simple-icon"><FileText size={23} /></span><strong>Editable text export</strong><p>Selectable text is extracted into an editable file. Page layout, images, and tables are not preserved. Scanned PDFs need OCR and cannot be converted here.</p></div>;
  if (tool.id === 'pdf-to-pdfa') return <div className="simple-options"><span className="simple-icon"><FileText size={23} /></span><strong>PDF/A-2b output</strong><p>Creates an archival PDF with an embedded color profile. Complex files may need independent conformance review before long-term storage.</p></div>;
  if (tool.id === 'protect') return <div className="simple-options"><span className="simple-icon"><LockKeyhole size={23} /></span><strong>Add a password</strong><p>The result uses AES-256 encryption. Save your password before downloading.</p></div>;
  if (tool.id === 'image-to-pdf' || tool.id === 'scan-to-pdf') return <div className="option-block settings-editor">
    <div className="settings-group"><h3>PDF page layout</h3><label htmlFor="image-pdf-size">Page size</label><select id="image-pdf-size" value={imagePdfSettings.pageSize} onChange={(event) => setImagePdfSettings({ ...imagePdfSettings, pageSize: event.target.value as ImagePdfSettings['pageSize'] })}><option value="original">Match each image</option><option value="a4">A4</option><option value="letter">US Letter</option></select>
    <label htmlFor="image-pdf-orientation">Orientation</label><select id="image-pdf-orientation" value={imagePdfSettings.orientation} onChange={(event) => setImagePdfSettings({ ...imagePdfSettings, orientation: event.target.value as ImagePdfSettings['orientation'] })}><option value="auto">Match each image</option><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select>
    <label htmlFor="image-pdf-margin">Margin (points)</label><input id="image-pdf-margin" type="number" min="0" max="144" value={imagePdfSettings.margin} onChange={(event) => setImagePdfSettings({ ...imagePdfSettings, margin: Number(event.target.value) })} /></div>
    <div className="settings-group"><h3>Image placement</h3><label htmlFor="image-pdf-fit">Fit</label><select id="image-pdf-fit" value={imagePdfSettings.fit} onChange={(event) => setImagePdfSettings({ ...imagePdfSettings, fit: event.target.value as ImagePdfSettings['fit'] })}><option value="contain">Show entire image</option><option value="cover">Fill page, crop edges</option></select><p>Images stay on your device. Arrange files above to set page order. Filling a page can crop image edges.</p></div>
  </div>;
  return <div className="simple-options"><span className="simple-icon"><FileText size={23} /></span><strong>Ready to go</strong><p>Add a PDF file to continue. This operation will use your entire document.</p></div>;
}

export default function App() {
  const [toolId, setToolId] = useState<string | null>(readToolFromHash);
  useEffect(() => { const listener = () => setToolId(readToolFromHash()); window.addEventListener('hashchange', listener); return () => window.removeEventListener('hashchange', listener); }, []);
  const tool = catalog.find((entry) => entry.id === toolId);

  function openTool(id: string) { window.location.hash = `/tool/${encodeURIComponent(id)}`; window.scrollTo(0, 0); }
  function backToTools() { window.location.hash = ''; window.scrollTo(0, 0); }

  return <div className={`site-shell ${tool ? 'tool-shell' : ''}`}><a className="skip-link" href="#main-content">Skip to main content</a>{!tool && <header className="site-header"><div className="container header-inner"><button className="brand-button" onClick={backToTools}><Logo /></button><nav aria-label="Primary"><button onClick={backToTools}>All tools</button><a href="#tools">Explore tools</a></nav><span className="header-private"><ShieldCheck size={17} aria-hidden="true" /> Browser-only</span></div></header>}<div id="main-content">{tool ? <ToolWorkspace key={tool.id} tool={tool} onBack={backToTools} /> : <Landing onOpen={openTool} />}</div>{!tool && <footer className="site-footer"><div className="container footer-inner"><Logo /><p>Made for documents that stay yours.</p><span>Local PDF tools · Phase 2</span></div></footer>}</div>;
}



