import {
  Archive,
  Camera,
  Code2,
  Crop,
  FileCheck2,
  FileImage,
  FileOutput,
  FileSpreadsheet,
  FileStack,
  FileText,
  Hash,
  Images,
  Layers3,
  LockKeyhole,
  Pencil,
  Presentation,
  RotateCw,
  Scissors,
  Signature,
  Stamp,
  TextCursorInput,
  Trash2,
} from 'lucide-react';
import type { Category } from '../ui/toolCatalog';

export type CategoryTone = {
  bg: string;
  fg: string;
};

export const CATEGORY_TONES: Record<Category, CategoryTone> = {
  'Organize PDF': { bg: '#fae9e3', fg: '#b34625' },
  'Optimize PDF': { bg: '#e4f3ec', fg: '#1e6f52' },
  'Convert to PDF': { bg: '#fbf1dc', fg: '#a16207' },
  'Convert from PDF': { bg: '#e6eff8', fg: '#235789' },
  'Edit PDF': { bg: '#f5e7ef', fg: '#823462' },
  'PDF security': { bg: '#eaeaf6', fg: '#3e4478' },
};

export function ToolIcon({
  toolId,
  category,
  size = 20,
}: {
  toolId: string;
  category: Category;
  size?: number;
}) {
  switch (toolId) {
    case 'merge': return <Layers3 size={size} />;
    case 'split': return <Scissors size={size} />;
    case 'remove': return <Trash2 size={size} />;
    case 'extract': return <FileOutput size={size} />;
    case 'organize': return <FileStack size={size} />;
    case 'scan-to-pdf': return <Camera size={size} />;
    case 'compress': return <Archive size={size} />;
    case 'image-to-pdf': return <Images size={size} />;
    case 'word-to-pdf':
    case 'pdf-to-word': return <FileText size={size} />;
    case 'powerpoint-to-pdf':
    case 'pdf-to-powerpoint': return <Presentation size={size} />;
    case 'excel-to-pdf':
    case 'pdf-to-excel': return <FileSpreadsheet size={size} />;
    case 'html-to-pdf': return <Code2 size={size} />;
    case 'pdf-to-image': return <FileImage size={size} />;
    case 'pdf-to-pdfa': return <FileCheck2 size={size} />;
    case 'rotate': return <RotateCw size={size} />;
    case 'page-numbers': return <Hash size={size} />;
    case 'watermark': return <Stamp size={size} />;
    case 'crop': return <Crop size={size} />;
    case 'edit': return <Pencil size={size} />;
    case 'forms': return <TextCursorInput size={size} />;
    case 'protect': return <LockKeyhole size={size} />;
    case 'sign': return <Signature size={size} />;
    default: {
      void category;
      return <FileText size={size} />;
    }
  }
}

export function ToolBadge({
  toolId,
  category,
  size = 20,
  compact = false,
}: {
  toolId: string;
  category: Category;
  size?: number;
  compact?: boolean;
}) {
  const tone = CATEGORY_TONES[category];
  return (
    <span
      className={compact ? 'tool-badge-sm' : 'tool-badge-lg'}
      style={{ backgroundColor: tone.bg, color: tone.fg }}
      aria-hidden="true"
    >
      <ToolIcon toolId={toolId} category={category} size={size} />
    </span>
  );
}
