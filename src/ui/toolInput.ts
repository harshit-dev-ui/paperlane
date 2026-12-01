import type { CatalogTool } from './toolCatalog';

export type ToolInput = {
  label: string;
  shortLabel: string;
  accept: string;
  isPdf: boolean;
  isImage: boolean;
  matches: (file: File) => boolean;
};

const byExtension = (pattern: RegExp) => (file: File) => pattern.test(file.name);

export function toolInput(tool: CatalogTool): ToolInput {
  switch (tool.id) {
    case 'image-to-pdf':
    case 'scan-to-pdf':
      return { label: 'JPG or PNG images', shortLabel: 'images', accept: 'image/jpeg,image/png,.jpg,.jpeg,.png', isPdf: false, isImage: true, matches: byExtension(/\.(jpe?g|png)$/i) };
    case 'word-to-pdf':
      return { label: 'Word DOCX file', shortLabel: 'DOCX file', accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document', isPdf: false, isImage: false, matches: byExtension(/\.docx$/i) };
    case 'powerpoint-to-pdf':
      return { label: 'PowerPoint PPTX file', shortLabel: 'PPTX file', accept: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation', isPdf: false, isImage: false, matches: byExtension(/\.pptx$/i) };
    case 'excel-to-pdf':
      return { label: 'Excel XLSX file', shortLabel: 'XLSX file', accept: '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', isPdf: false, isImage: false, matches: byExtension(/\.xlsx$/i) };
    case 'html-to-pdf':
      return { label: 'HTML file', shortLabel: 'HTML file', accept: '.html,.htm,text/html', isPdf: false, isImage: false, matches: byExtension(/\.html?$/i) };
    default:
      return { label: 'PDF files', shortLabel: 'PDFs', accept: 'application/pdf,.pdf', isPdf: true, isImage: false, matches: byExtension(/\.pdf$/i) };
  }
}
