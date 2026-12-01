export type Category =
  | 'Organize PDF'
  | 'Optimize PDF'
  | 'Convert to PDF'
  | 'Convert from PDF'
  | 'Edit PDF'
  | 'PDF security';

export type CatalogTool = {
  id: string;
  title: string;
  description: string;
  category: Category;
  phase: 1 | 2 | 3;
};

export const categories: Category[] = [
  'Organize PDF',
  'Optimize PDF',
  'Convert to PDF',
  'Convert from PDF',
  'Edit PDF',
  'PDF security',
];

export const catalog: CatalogTool[] = [
  { id: 'merge', title: 'Merge PDF', description: 'Combine files into one PDF in your chosen order.', category: 'Organize PDF', phase: 1 },
  { id: 'split', title: 'Split PDF', description: 'Turn page ranges into separate documents.', category: 'Organize PDF', phase: 1 },
  { id: 'remove', title: 'Remove pages', description: 'Take unwanted pages out of a document.', category: 'Organize PDF', phase: 1 },
  { id: 'extract', title: 'Extract pages', description: 'Make a new PDF from selected pages.', category: 'Organize PDF', phase: 1 },
  { id: 'organize', title: 'Organize PDF', description: 'Rearrange pages with a visual page board.', category: 'Organize PDF', phase: 1 },
  { id: 'scan-to-pdf', title: 'Scan to PDF', description: 'Capture pages with a camera or add local images.', category: 'Organize PDF', phase: 2 },
  { id: 'compress', title: 'Compress PDF', description: 'Try lossless compression while keeping pages, images, and searchable text.', category: 'Optimize PDF', phase: 3 },
  { id: 'repair', title: 'Repair PDF', description: 'Recover content from damaged files where possible.', category: 'Optimize PDF', phase: 3 },
  { id: 'ocr', title: 'OCR PDF', description: 'Make scanned pages searchable.', category: 'Optimize PDF', phase: 3 },
  { id: 'image-to-pdf', title: 'JPG to PDF', description: 'Convert JPG or PNG images into a PDF.', category: 'Convert to PDF', phase: 1 },
  { id: 'word-to-pdf', title: 'Word to PDF', description: 'Convert a Word document locally.', category: 'Convert to PDF', phase: 3 },
  { id: 'powerpoint-to-pdf', title: 'PowerPoint to PDF', description: 'Convert slides into PDF pages.', category: 'Convert to PDF', phase: 3 },
  { id: 'excel-to-pdf', title: 'Excel to PDF', description: 'Convert spreadsheets into a PDF.', category: 'Convert to PDF', phase: 3 },
  { id: 'html-to-pdf', title: 'HTML to PDF', description: 'Convert a local HTML file into a PDF.', category: 'Convert to PDF', phase: 3 },
  { id: 'pdf-to-image', title: 'PDF to JPG', description: 'Export PDF pages as JPG or PNG images.', category: 'Convert from PDF', phase: 1 },
  { id: 'pdf-to-word', title: 'PDF to Word', description: 'Convert PDF content into an editable document.', category: 'Convert from PDF', phase: 3 },
  { id: 'pdf-to-powerpoint', title: 'PDF to PowerPoint', description: 'Convert PDF pages into presentation slides.', category: 'Convert from PDF', phase: 3 },
  { id: 'pdf-to-excel', title: 'PDF to Excel', description: 'Extract tables into a spreadsheet.', category: 'Convert from PDF', phase: 3 },
  { id: 'pdf-to-pdfa', title: 'PDF to PDF/A', description: 'Create a document for long-term archiving.', category: 'Convert from PDF', phase: 3 },
  { id: 'rotate', title: 'Rotate PDF', description: 'Turn pages clockwise and save the rotation.', category: 'Edit PDF', phase: 1 },
  { id: 'page-numbers', title: 'Add page numbers', description: 'Place page numbers throughout your document.', category: 'Edit PDF', phase: 2 },
  { id: 'watermark', title: 'Add watermark', description: 'Stamp translucent text across PDF pages.', category: 'Edit PDF', phase: 2 },
  { id: 'crop', title: 'Crop PDF', description: 'Trim the visible margins of each page.', category: 'Edit PDF', phase: 2 },
  { id: 'edit', title: 'Edit PDF', description: 'Add text, shapes, images and drawings, or click existing text to change it.', category: 'Edit PDF', phase: 2 },
  { id: 'forms', title: 'PDF forms', description: 'Fill existing text fields or add a basic field.', category: 'Edit PDF', phase: 2 },
  { id: 'unlock', title: 'Unlock PDF', description: 'Open a password-protected PDF you own.', category: 'PDF security', phase: 3 },
  { id: 'protect', title: 'Protect PDF', description: 'Add password protection to a PDF.', category: 'PDF security', phase: 3 },
  { id: 'sign', title: 'Sign PDF', description: 'Draw a visible signature on a document.', category: 'PDF security', phase: 2 },
  { id: 'redact', title: 'Redact PDF', description: 'Permanently remove selected sensitive content.', category: 'PDF security', phase: 3 },
  { id: 'compare', title: 'Compare PDF', description: 'Spot differences between two document versions.', category: 'PDF security', phase: 3 },
];
