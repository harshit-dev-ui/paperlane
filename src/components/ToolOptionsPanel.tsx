import { FileText, LockKeyhole, X } from 'lucide-react';
import type { EditorMark, NewFormFieldSpec, ToolOptions } from '../pdf/api';
import { rangeIsValid } from '../ui/pageRangeUtils';
import type { CatalogTool } from '../ui/toolCatalog';
import { FormFieldInspector } from './FormFieldProperties';
import { MarkInspector } from './MarkProperties';
import { PdfThumbnail } from './PdfThumbnail';

export type ImagePdfSettings = {
  pageSize: NonNullable<ToolOptions['imagePageSize']>;
  orientation: NonNullable<ToolOptions['imageOrientation']>;
  fit: NonNullable<ToolOptions['imageFit']>;
  margin: number;
};

export type PageNumberSettings = {
  font: NonNullable<ToolOptions['pageNumberFont']>;
  size: number;
  color: string;
  margin: number;
  pages: string;
  prefix: string;
  suffix: string;
};

export type WatermarkSettings = {
  font: NonNullable<ToolOptions['watermarkFont']>;
  size: number;
  rotation: number;
  position: NonNullable<ToolOptions['watermarkPosition']>;
  color: string;
  pages: string;
};

export type EditorMode =
  | 'select'
  | 'text'
  | 'highlight'
  | 'rectangle'
  | 'ellipse'
  | 'image'
  | 'ink'
  | 'signature'
  | 'field'
  | 'replace';

export type OptionsPanelProps = {
  tool: CatalogTool;
  pageCount?: number;
  pageSizes?: { width: number; height: number }[];
  file?: File;
  range: string;
  setRange: (value: string) => void;
  pageOrder: number[];
  movePage: (index: number, by: number) => void;
  activePage: number;
  onSelectPage: (page: number) => void;
  removedPages: number[];
  toggleRemoved: (page: number) => void;
  rotation: 90 | 180 | 270;
  setRotation: (value: 90 | 180 | 270) => void;
  imageFormat: 'jpg' | 'png';
  setImageFormat: (value: 'jpg' | 'png') => void;
  imageWidth: number;
  setImageWidth: (value: number) => void;
  imageQuality: number;
  setImageQuality: (value: number) => void;
  imagePdfSettings: ImagePdfSettings;
  setImagePdfSettings: (value: ImagePdfSettings) => void;
  pageNumberStart: number;
  setPageNumberStart: (value: number) => void;
  pageNumberPosition: NonNullable<ToolOptions['pageNumberPosition']>;
  setPageNumberPosition: (value: NonNullable<ToolOptions['pageNumberPosition']>) => void;
  pageNumberSettings: PageNumberSettings;
  setPageNumberSettings: (value: PageNumberSettings) => void;
  watermarkText: string;
  setWatermarkText: (value: string) => void;
  watermarkOpacity: number;
  setWatermarkOpacity: (value: number) => void;
  watermarkSettings: WatermarkSettings;
  setWatermarkSettings: (value: WatermarkSettings) => void;
  cropMargin: number;
  setCropMargin: (value: number) => void;
  formFields: { name: string; value: string; type: 'text' }[];
  formValues: Record<string, string>;
  formsLoaded: boolean;
  setFormValue: (name: string, value: string) => void;
  newFormFields: NewFormFieldSpec[];
  newFieldName: string;
  setNewFieldName: (value: string) => void;
  newFieldType: 'text' | 'checkbox' | 'dropdown';
  setNewFieldType: (value: 'text' | 'checkbox' | 'dropdown') => void;
  newFieldPage: number;
  setNewFieldPage: (value: number) => void;
  addFormField: () => void;
  removeFormField: (name: string) => void;
  movingFieldName: string | null;
  selectedFieldName: string | null;
  selectFormField: (name: string) => void;
  moveFormField: (name: string) => void;
  updateNewFormField: (name: string, patch: Partial<NewFormFieldSpec>) => void;
  duplicateNewFormField: (field: NewFormFieldSpec) => void;
  annotations: EditorMark[];
  editorMode: EditorMode;
  editorText: string;
  setEditorText: (value: string) => void;
  editorTextSize: number;
  setEditorTextSize: (value: number) => void;
  editorFont: 'helvetica' | 'times' | 'courier';
  setEditorFont: (value: 'helvetica' | 'times' | 'courier') => void;
  editorColor: string;
  setEditorColor: (value: string) => void;
  chooseEditorImage: () => void;
  editorImageReady: boolean;
  undoEditorMark: () => void;
  movingMarkIndex: number | null;
  selectedMarkIndex: number | null;
  selectEditorMark: (index: number) => void;
  moveEditorMark: (index: number) => void;
  removeEditorMark: (index: number) => void;
  updateEditorMark: (index: number, next: EditorMark) => void;
  duplicateEditorMark: (index: number) => void;
  hasSavedSignature: boolean;
  stampSavedSignature: () => void;
  wordChangesCount: number;
};

const SIMPLE_COPY: Record<string, { title: string; body: string; isLock?: boolean }> = {
  merge: {
    title: 'Arrange your files',
    body: 'Use the Up and Down controls beside each PDF to set their order in the final document.',
  },
  'html-to-pdf': {
    title: 'Local HTML only',
    body: 'Scripts, external assets, and custom styles are removed. The result is image-based, so its text is not selectable. Review the generated PDF before sharing.',
  },
  'word-to-pdf': {
    title: 'Text-first conversion',
    body: 'This keeps document text and its order. Images, charts, formulas, and original formatting are not reproduced. Review the PDF before sharing.',
  },
  'powerpoint-to-pdf': {
    title: 'Text-first conversion',
    body: 'This keeps document text and its order. Images, charts, formulas, and original formatting are not reproduced. Review the PDF before sharing.',
  },
  'excel-to-pdf': {
    title: 'Text-first conversion',
    body: 'This keeps document text and its order. Images, charts, formulas, and original formatting are not reproduced. Review the PDF before sharing.',
  },
  'pdf-to-word': {
    title: 'Editable text export',
    body: 'Selectable text is extracted into an editable file. Page layout, images, and tables are not preserved. Scanned PDFs need OCR and cannot be converted here.',
  },
  'pdf-to-powerpoint': {
    title: 'Editable text export',
    body: 'Selectable text is extracted into an editable file. Page layout, images, and tables are not preserved. Scanned PDFs need OCR and cannot be converted here.',
  },
  'pdf-to-excel': {
    title: 'Editable text export',
    body: 'Selectable text is extracted into an editable file. Page layout, images, and tables are not preserved. Scanned PDFs need OCR and cannot be converted here.',
  },
  'pdf-to-pdfa': {
    title: 'PDF/A-2b output',
    body: 'Creates an archival PDF with an embedded color profile. Complex files may need independent conformance review before long-term storage.',
  },
  protect: {
    title: 'Add a password',
    body: 'The result uses AES-256 encryption. Save your password before downloading.',
    isLock: true,
  },
};

export function ToolOptionsPanel(props: OptionsPanelProps) {
  const {
    tool, pageCount, pageSizes, file, range, setRange, pageOrder, movePage, activePage, onSelectPage,
    removedPages, toggleRemoved, rotation, setRotation, imageFormat, setImageFormat,
    imageWidth, setImageWidth, imageQuality, setImageQuality, imagePdfSettings, setImagePdfSettings,
    pageNumberStart, setPageNumberStart, pageNumberPosition, setPageNumberPosition,
    pageNumberSettings, setPageNumberSettings, watermarkText, setWatermarkText,
    watermarkOpacity, setWatermarkOpacity, watermarkSettings, setWatermarkSettings,
    cropMargin, setCropMargin, formFields, formValues, formsLoaded, setFormValue,
    newFormFields, newFieldName, setNewFieldName, newFieldType, setNewFieldType, newFieldPage, setNewFieldPage,
    addFormField, removeFormField, movingFieldName, selectedFieldName, selectFormField, moveFormField, updateNewFormField, duplicateNewFormField,
    annotations, editorMode, editorText, setEditorText, editorTextSize, setEditorTextSize, editorFont, setEditorFont, editorColor, setEditorColor,
    chooseEditorImage, editorImageReady, movingMarkIndex, selectedMarkIndex, selectEditorMark, moveEditorMark, removeEditorMark, updateEditorMark, duplicateEditorMark,
    hasSavedSignature, stampSavedSignature, wordChangesCount,
  } = props;

  if (tool.id === 'compress') {
    return (
      <div className="option-block">
        <span className="field-label">Lossless compression</span>
        <p>Repackages PDF objects without rasterizing pages or lowering image quality. Some files cannot be made smaller. Existing digital signatures may no longer validate after rewriting.</p>
      </div>
    );
  }
  if (tool.id === 'split' || tool.id === 'extract') {
    return (
      <div className="option-block">
        <label htmlFor="page-ranges">Page ranges</label>
        <p>Use commas to separate pages or ranges, such as 1-3, 5. The live preview highlights matching pages.</p>
        <input id="page-ranges" type="text" inputMode="text" placeholder={pageCount ? `1-${pageCount}` : '1-3, 5'} value={range} onChange={(event) => setRange(event.target.value)} aria-invalid={Boolean(range) && !rangeIsValid(range, pageCount)} />
        {pageCount && <span className="field-note">This PDF has {pageCount} pages. {tool.id === 'split' ? 'Each range becomes a separate PDF.' : 'Selected pages become a new PDF.'}</span>}
      </div>
    );
  }
  if (tool.id === 'rotate') {
    return (
      <div className="option-block settings-editor">
        <div className="settings-group">
          <h3>Turn pages</h3>
          <span className="field-label">Clockwise angle</span>
          <div className="segmented" role="group" aria-label="Rotation angle">
            {([90, 180, 270] as const).map((angle) => (
              <button key={angle} onClick={() => setRotation(angle)} aria-pressed={rotation === angle} className={rotation === angle ? 'active' : ''}>
                {angle}°
              </button>
            ))}
          </div>
        </div>
        <div className="settings-group">
          <h3>Page selection</h3>
          <label htmlFor="rotation-pages">Pages to rotate</label>
          <input id="rotation-pages" type="text" placeholder={pageCount ? `All ${pageCount} pages` : 'All pages'} value={range} onChange={(event) => setRange(event.target.value)} aria-invalid={Boolean(range) && !rangeIsValid(range, pageCount)} />
          <p>Leave empty to rotate every page. Use ranges such as 1, 3-5 to keep the other pages unchanged.</p>
        </div>
      </div>
    );
  }
  if (tool.id === 'pdf-to-image') {
    return (
      <div className="option-block settings-editor">
        <div className="settings-group">
          <h3>Image format</h3>
          <div className="segmented" role="group" aria-label="Image format">
            <button onClick={() => setImageFormat('jpg')} aria-pressed={imageFormat === 'jpg'} className={imageFormat === 'jpg' ? 'active' : ''}>JPG</button>
            <button onClick={() => setImageFormat('png')} aria-pressed={imageFormat === 'png'} className={imageFormat === 'png' ? 'active' : ''}>PNG</button>
          </div>
          <label htmlFor="image-width">Output width (pixels)</label>
          <input id="image-width" type="number" min="300" max="4000" step="100" value={imageWidth} onChange={(event) => setImageWidth(Number(event.target.value))} />
          <p>Height follows each page's aspect ratio.</p>
          {imageFormat === 'jpg' && (
            <>
              <label htmlFor="image-quality">JPG quality (percent)</label>
              <input id="image-quality" type="number" min="10" max="100" value={imageQuality} onChange={(event) => setImageQuality(Number(event.target.value))} />
            </>
          )}
        </div>
        <div className="settings-group">
          <h3>Pages</h3>
          <label htmlFor="image-page-ranges">Pages to convert</label>
          <input id="image-page-ranges" type="text" inputMode="text" placeholder={pageCount ? `1-${pageCount}` : '1-3'} value={range} onChange={(event) => setRange(event.target.value)} aria-invalid={Boolean(range) && !rangeIsValid(range, pageCount)} />
          {pageCount && (
            <div className="image-page-shortcuts">
              <button type="button" onClick={() => setRange(`1-${pageCount}`)}>All {pageCount} pages</button>
              <button type="button" onClick={() => setRange('1')}>First page only</button>
            </div>
          )}
          <p>One page downloads as an image; several download as a ZIP.</p>
        </div>
      </div>
    );
  }
  if (tool.id === 'page-numbers') {
    return (
      <div className="option-block settings-editor">
        <div className="settings-group">
          <h3>Numbering</h3>
          <label htmlFor="first-page-number">First page number</label>
          <input id="first-page-number" type="number" min="1" max="999999" value={pageNumberStart} onChange={(event) => setPageNumberStart(Number(event.target.value))} />
          <label htmlFor="page-number-prefix">Prefix</label>
          <input id="page-number-prefix" type="text" maxLength={40} placeholder="e.g. Page " value={pageNumberSettings.prefix} onChange={(event) => setPageNumberSettings({ ...pageNumberSettings, prefix: event.target.value })} />
          <label htmlFor="page-number-suffix">Suffix</label>
          <input id="page-number-suffix" type="text" maxLength={40} placeholder="e.g. of 10" value={pageNumberSettings.suffix} onChange={(event) => setPageNumberSettings({ ...pageNumberSettings, suffix: event.target.value })} />
        </div>
        <div className="settings-group">
          <h3>Appearance</h3>
          <label htmlFor="page-number-font">Font</label>
          <select id="page-number-font" value={pageNumberSettings.font} onChange={(event) => setPageNumberSettings({ ...pageNumberSettings, font: event.target.value as PageNumberSettings['font'] })}>
            <option value="helvetica">Helvetica</option>
            <option value="times">Times Roman</option>
            <option value="courier">Courier</option>
          </select>
          <label htmlFor="page-number-size">Font size (points)</label>
          <input id="page-number-size" type="number" min="8" max="72" value={pageNumberSettings.size} onChange={(event) => setPageNumberSettings({ ...pageNumberSettings, size: Number(event.target.value) })} />
          <label htmlFor="page-number-color">Color</label>
          <input id="page-number-color" type="color" value={pageNumberSettings.color} onChange={(event) => setPageNumberSettings({ ...pageNumberSettings, color: event.target.value })} />
        </div>
        <div className="settings-group">
          <h3>Placement</h3>
          <label htmlFor="page-number-position">Position</label>
          <select id="page-number-position" value={pageNumberPosition} onChange={(event) => setPageNumberPosition(event.target.value as NonNullable<ToolOptions['pageNumberPosition']>)}>
            {['top-left', 'top-center', 'top-right', 'bottom-left', 'bottom-center', 'bottom-right'].map((value) => (
              <option key={value} value={value}>{value.replace('-', ' ')}</option>
            ))}
          </select>
          <label htmlFor="page-number-margin">Edge margin (points)</label>
          <input id="page-number-margin" type="number" min="0" max="200" value={pageNumberSettings.margin} onChange={(event) => setPageNumberSettings({ ...pageNumberSettings, margin: Number(event.target.value) })} />
          <label htmlFor="page-number-pages">Pages to number</label>
          <input id="page-number-pages" type="text" placeholder={pageCount ? `All ${pageCount} pages` : 'All pages'} value={pageNumberSettings.pages} onChange={(event) => setPageNumberSettings({ ...pageNumberSettings, pages: event.target.value })} aria-invalid={Boolean(pageNumberSettings.pages) && !rangeIsValid(pageNumberSettings.pages, pageCount)} />
          <p>Leave empty to number every page. Selected pages receive consecutive numbers in the order entered.</p>
        </div>
      </div>
    );
  }
  if (tool.id === 'watermark') {
    return (
      <div className="option-block settings-editor">
        <div className="settings-group">
          <h3>Watermark text</h3>
          <label htmlFor="watermark-text">Watermark text</label>
          <input id="watermark-text" type="text" maxLength={120} placeholder="e.g. DRAFT" value={watermarkText} onChange={(event) => setWatermarkText(event.target.value)} />
        </div>
        <div className="settings-group">
          <h3>Appearance</h3>
          <label htmlFor="watermark-font">Font</label>
          <select id="watermark-font" value={watermarkSettings.font} onChange={(event) => setWatermarkSettings({ ...watermarkSettings, font: event.target.value as WatermarkSettings['font'] })}>
            <option value="helvetica">Helvetica</option>
            <option value="times">Times Roman</option>
            <option value="courier">Courier</option>
          </select>
          <label htmlFor="watermark-size">Font size (points)</label>
          <input id="watermark-size" type="number" min="8" max="120" value={watermarkSettings.size} onChange={(event) => setWatermarkSettings({ ...watermarkSettings, size: Number(event.target.value) })} />
          <label htmlFor="watermark-color">Color</label>
          <input id="watermark-color" type="color" value={watermarkSettings.color} onChange={(event) => setWatermarkSettings({ ...watermarkSettings, color: event.target.value })} />
          <label htmlFor="watermark-opacity">Opacity percent</label>
          <div className="range-input-row">
            <input type="range" min="1" max="100" aria-label="Opacity slider" value={watermarkOpacity} onChange={(event) => setWatermarkOpacity(Number(event.target.value))} />
            <input id="watermark-opacity" type="number" min="1" max="100" value={watermarkOpacity} onChange={(event) => setWatermarkOpacity(Number(event.target.value))} />
          </div>
        </div>
        <div className="settings-group">
          <h3>Placement</h3>
          <label htmlFor="watermark-angle">Angle (degrees)</label>
          <input id="watermark-angle" type="number" min="-180" max="180" value={watermarkSettings.rotation} onChange={(event) => setWatermarkSettings({ ...watermarkSettings, rotation: Number(event.target.value) })} />
          <label htmlFor="watermark-position">Position</label>
          <select id="watermark-position" value={watermarkSettings.position} onChange={(event) => setWatermarkSettings({ ...watermarkSettings, position: event.target.value as WatermarkSettings['position'] })}>
            {['top-left', 'top-center', 'top-right', 'middle-left', 'center', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right'].map((value) => (
              <option key={value} value={value}>{value === 'center' ? 'Center' : value.replace('-', ' ')}</option>
            ))}
          </select>
        </div>
        <div className="settings-group">
          <h3>Pages</h3>
          <label htmlFor="watermark-pages">Pages</label>
          <input id="watermark-pages" type="text" placeholder={pageCount ? `All ${pageCount} pages` : 'All pages'} value={watermarkSettings.pages} onChange={(event) => setWatermarkSettings({ ...watermarkSettings, pages: event.target.value })} aria-invalid={Boolean(watermarkSettings.pages) && !rangeIsValid(watermarkSettings.pages, pageCount)} />
          <p>Leave pages empty for all pages, or enter ranges such as 1, 3-5. Text stays selectable. Fonts currently support Latin characters.</p>
        </div>
      </div>
    );
  }
  if (tool.id === 'crop') {
    return (
      <div className="option-block">
        <label htmlFor="crop-margin">Margin to remove from each side</label>
        <input id="crop-margin" type="number" min="0" max="200" value={cropMargin} onChange={(event) => setCropMargin(Number(event.target.value))} />
        <span className="field-note">PDF points. 72 points equal one inch. The shaded frame on the preview shows the area being trimmed.</span>
      </div>
    );
  }
  if (tool.id === 'forms') {
    const selectedField = newFormFields.find((field) => field.name === selectedFieldName);
    return (
      <div className="option-block">
        <span className="field-label">Text fields in this PDF</span>
        {!file ? <p>Add a PDF to fill or create text fields.</p> : !formsLoaded ? <p>Finding form fields…</p> : formFields.length ? (
          <div className="form-fields">
            {formFields.map((field, index) => (
              <label key={field.name} htmlFor={`form-field-${index}`}>
                {field.name}
                <input id={`form-field-${index}`} type="text" value={formValues[field.name] ?? ''} onChange={(event) => setFormValue(field.name, event.target.value)} />
              </label>
            ))}
          </div>
        ) : <p>No fillable text fields were found in this PDF.</p>}
        <div className="form-builder">
          <strong>Add a form field</strong>
          <label htmlFor="new-field-type">Field type</label>
          <select id="new-field-type" value={newFieldType} onChange={(event) => setNewFieldType(event.target.value as 'text' | 'checkbox' | 'dropdown')}>
            <option value="text">Text field</option>
            <option value="checkbox">Checkbox</option>
            <option value="dropdown">Dropdown</option>
          </select>
          <label htmlFor="new-field-name">New field name</label>
          <input id="new-field-name" type="text" value={newFieldName} onChange={(event) => setNewFieldName(event.target.value)} />
          <label htmlFor="new-field-page">Page</label>
          <input id="new-field-page" type="number" min="1" max={pageCount ?? 1} value={newFieldPage} onChange={(event) => setNewFieldPage(Number(event.target.value))} />
          <button
            type="button"
            className="secondary-button"
            disabled={!file || !pageCount || !newFieldName.trim() || newFieldPage < 1 || newFieldPage > pageCount || formFields.some((field) => field.name === newFieldName.trim()) || newFormFields.some((field) => field.name === newFieldName.trim())}
            onClick={() => addFormField()}
          >
            Add field
          </button>
          <p>Click the PDF page to place the named field, or drag, resize, and rotate placed fields directly on the canvas.</p>
          {newFormFields.map((field) => (
            <div className="new-field-row" key={field.name}>
              <button type="button" onClick={() => selectFormField(field.name)} style={{ textAlign: 'left', flex: 1 }}>
                {field.name}, page {field.page}
              </button>
              <button type="button" onClick={() => moveFormField(field.name)} aria-label={`Move field ${field.name}`}>{movingFieldName === field.name ? 'Click a new spot' : 'Move'}</button>
              <button type="button" onClick={() => removeFormField(field.name)} aria-label={`Remove field ${field.name}`}>Remove</button>
            </div>
          ))}
        </div>
        {selectedField && pageSizes?.[selectedField.page - 1] && (
          <FormFieldInspector
            field={selectedField}
            pageSize={pageSizes[selectedField.page - 1]}
            existingNames={[
              ...formFields.map((f) => f.name),
              ...newFormFields.filter((f) => f.name !== selectedField.name).map((f) => f.name),
            ]}
            onUpdate={(patch) => updateNewFormField(selectedField.name, patch)}
            onDuplicate={() => duplicateNewFormField(selectedField)}
            onDelete={() => removeFormField(selectedField.name)}
          />
        )}
      </div>
    );
  }
  if (tool.id === 'edit' || tool.id === 'sign') {
    const selectedMark = selectedMarkIndex !== null ? annotations[selectedMarkIndex] : undefined;
    const selectedField = newFormFields.find((field) => field.name === selectedFieldName);
    return (
      <div className="option-block editor-options">
        <span className="field-label">{tool.id === 'sign' ? 'Drawn signature' : 'Tool options'}</span>
        {editorMode === 'select' && tool.id === 'edit' && (
          <p>Click any element on the page to drag, resize with 8 handles, or rotate. Double-click text to edit inline; use Arrow keys to nudge or Delete to remove.</p>
        )}
        {editorMode === 'text' && tool.id === 'edit' && (
          <>
            <label htmlFor="editor-text">
              Text to add
              <input id="editor-text" type="text" maxLength={200} value={editorText} onChange={(event) => setEditorText(event.target.value)} placeholder="Optional: type here before placing" />
            </label>
            <div className="property-grid-2" style={{ marginTop: 10 }}>
              <label htmlFor="editor-font">
                Font
                <select id="editor-font" value={editorFont} onChange={(event) => setEditorFont(event.target.value as 'helvetica' | 'times' | 'courier')}>
                  <option value="helvetica">Helvetica</option>
                  <option value="times">Times Roman</option>
                  <option value="courier">Courier</option>
                </select>
              </label>
              <label htmlFor="editor-text-size">
                Text size (points)
                <input id="editor-text-size" type="number" min="8" max="72" value={editorTextSize} onChange={(event) => setEditorTextSize(Math.max(8, Math.min(72, Number(event.target.value) || 18)))} />
              </label>
            </div>
          </>
        )}
        {['text', 'rectangle', 'ellipse', 'ink', 'signature'].includes(editorMode) && (
          <div style={{ marginTop: 10 }}>
            <span className="field-label" style={{ fontSize: 12, marginBottom: 4 }}>Ink / stroke color</span>
            <div className="color-swatch-row">
              {['#2b2630', '#984e34', '#1d4ed8', '#15803d', '#b91c1c'].map((hex) => (
                <button
                  key={hex}
                  type="button"
                  className={`color-swatch ${editorColor === hex ? 'active' : ''}`}
                  style={{ backgroundColor: hex }}
                  aria-label={`Set color ${hex}`}
                  onClick={() => setEditorColor(hex)}
                />
              ))}
              <input type="color" aria-label="Editor color" style={{ width: 32, height: 26, padding: 1 }} value={editorColor} onChange={(event) => setEditorColor(event.target.value)} />
            </div>
          </div>
        )}
        {editorMode === 'highlight' && tool.id === 'edit' && (
          <p>Click on the page to place a translucent highlight bar. Switch to Select to resize, drag, or change highlight color.</p>
        )}
        {editorMode === 'ellipse' && tool.id === 'edit' && (
          <p>Click on the page to place an ellipse or circle. Use Select to resize, fill, or rotate it.</p>
        )}
        {editorMode === 'field' && tool.id === 'edit' && (
          <div className="form-builder" style={{ marginTop: 8, paddingTop: 10 }}>
            <strong>Insert fillable field</strong>
            <label htmlFor="new-field-type">Field type</label>
            <select id="new-field-type" value={newFieldType} onChange={(event) => setNewFieldType(event.target.value as 'text' | 'checkbox' | 'dropdown')}>
              <option value="text">Text field</option>
              <option value="checkbox">Checkbox</option>
              <option value="dropdown">Dropdown</option>
            </select>
            <label htmlFor="new-field-name">New field name</label>
            <input id="new-field-name" type="text" placeholder="Optional (auto-named on click)" value={newFieldName} onChange={(event) => setNewFieldName(event.target.value)} />
            <button type="button" className="secondary-button" disabled={!file || !pageCount} onClick={() => addFormField()}>
              Add field
            </button>
            <p>Click anywhere on the page to insert a draggable, resizable, rotatable form field.</p>
          </div>
        )}
        {editorMode === 'replace' && tool.id === 'edit' && (
          <div className="replace-fields">
            <p>Click a word on the PDF, press Backspace, and type its replacement. Save the edited PDF when finished. Scanned pages and some fonts cannot be changed directly.</p>
            {wordChangesCount > 0 && <p><strong>{wordChangesCount}</strong> {wordChangesCount === 1 ? 'word' : 'words'} modified on the page.</p>}
          </div>
        )}
        {editorMode === 'image' && tool.id === 'edit' && (
          <button className="secondary-button" type="button" onClick={chooseEditorImage}>
            {editorImageReady ? 'Replace selected image' : 'Choose image'}
          </button>
        )}
        {['ink', 'signature'].includes(editorMode) && (
          <>
            <p>Draw directly on the page. This is a visible mark, not a cryptographic signature.</p>
            {editorMode === 'signature' && hasSavedSignature && (
              <button type="button" className="secondary-button" onClick={stampSavedSignature}>
                Stamp saved signature
              </button>
            )}
          </>
        )}
        <div className="editor-summary">
          <span>{annotations.length} {annotations.length === 1 ? 'addition' : 'additions'}</span>
          {newFormFields.length > 0 && <span>{newFormFields.length} {newFormFields.length === 1 ? 'field' : 'fields'}</span>}
        </div>
        <div className="editor-additions">
          {annotations.map((mark, index) => (
            <div className="editor-addition-row" key={index}>
              <button type="button" onClick={() => selectEditorMark(index)} style={{ textAlign: 'left', flex: 1 }}>
                {mark.kind === 'text' ? `Text "${mark.text.slice(0, 14)}${mark.text.length > 14 ? '…' : ''}"` : mark.kind === 'rectangle' ? 'Rectangle' : mark.kind === 'ellipse' ? 'Ellipse' : mark.kind === 'highlight' ? 'Highlight' : mark.kind === 'ink' ? 'Drawing' : mark.kind === 'signature' ? 'Signature' : 'Image'} · p.{mark.page}
              </button>
              <div className="editor-addition-actions">
                <button type="button" onClick={() => moveEditorMark(index)} aria-label={`Move addition ${index + 1}`}>
                  {movingMarkIndex === index ? 'Click a new spot' : 'Move'}
                </button>
                <button type="button" onClick={() => removeEditorMark(index)} aria-label={`Remove addition ${index + 1}`}>
                  <X size={13} />
                </button>
              </div>
            </div>
          ))}
          {tool.id === 'edit' && newFormFields.map((field) => (
            <div className="new-field-row" key={`edit-row-${field.name}`}>
              <button type="button" onClick={() => selectFormField(field.name)} style={{ textAlign: 'left', flex: 1 }}>
                {field.name}, page {field.page}
              </button>
              <button type="button" onClick={() => moveFormField(field.name)} aria-label={`Move field ${field.name}`}>{movingFieldName === field.name ? 'Click a new spot' : 'Move'}</button>
              <button type="button" onClick={() => removeFormField(field.name)} aria-label={`Remove field ${field.name}`}>Remove</button>
            </div>
          ))}
        </div>
        {selectedMark && selectedMarkIndex !== null && pageSizes?.[selectedMark.page - 1] && (
          <MarkInspector
            mark={selectedMark}
            index={selectedMarkIndex}
            pageSize={pageSizes[selectedMark.page - 1]}
            onUpdate={(next) => updateEditorMark(selectedMarkIndex, next)}
            onDuplicate={() => duplicateEditorMark(selectedMarkIndex)}
            onDelete={() => removeEditorMark(selectedMarkIndex)}
          />
        )}
        {selectedField && pageSizes?.[selectedField.page - 1] && (
          <FormFieldInspector
            field={selectedField}
            pageSize={pageSizes[selectedField.page - 1]}
            existingNames={[
              ...formFields.map((f) => f.name),
              ...newFormFields.filter((f) => f.name !== selectedField.name).map((f) => f.name),
            ]}
            onUpdate={(patch) => updateNewFormField(selectedField.name, patch)}
            onDuplicate={() => duplicateNewFormField(selectedField)}
            onDelete={() => removeFormField(selectedField.name)}
          />
        )}
        {tool.id === 'edit' && <p>Added marks sit above the PDF. Edit existing text changes the selected word in the document itself.</p>}
      </div>
    );
  }
  if ((tool.id === 'organize' || tool.id === 'remove') && pageCount && file) {
    return (
      <div className="option-block">
        <span className="field-label">{tool.id === 'remove' ? 'Select pages to remove' : 'Arrange pages'}</span>
        <p>{tool.id === 'remove' ? 'Select a page to mark it for removal. Keep at least one page.' : 'Use the controls to change page order. Click any tile to inspect it.'}</p>
        <div className="page-board">
          {(tool.id === 'organize' ? pageOrder : Array.from({ length: pageCount }, (_, index) => index + 1)).map((page, index) => (
            <div
              key={page}
              className={`page-tile ${removedPages.includes(page) && tool.id === 'remove' ? 'marked' : ''} ${(tool.id === 'organize' ? index + 1 : page) === activePage ? 'active-tile' : ''}`}
            >
              <div onClick={() => onSelectPage(tool.id === 'organize' ? index + 1 : page)} style={{ cursor: 'pointer', width: '100%', display: 'flex', justifyContent: 'center' }}>
                <PdfThumbnail file={file} pageNumber={page} width={100} alt={`Board thumbnail for page ${page}`} />
              </div>
              <span className="tabular">Page {page}</span>
              {tool.id === 'remove' ? (
                <button className="page-action" onClick={() => toggleRemoved(page)} aria-pressed={removedPages.includes(page)}>
                  {removedPages.includes(page) ? 'Keep page' : 'Remove page'}
                </button>
              ) : (
                <div className="page-controls">
                  <button onClick={() => movePage(index, -1)} disabled={index === 0} aria-label={`Move page ${page} earlier`}>Earlier</button>
                  <button onClick={() => movePage(index, 1)} disabled={index === pageOrder.length - 1} aria-label={`Move page ${page} later`}>Later</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (tool.id === 'image-to-pdf' || tool.id === 'scan-to-pdf') {
    return (
      <div className="option-block settings-editor">
        <div className="settings-group">
          <h3>PDF page layout</h3>
          <label htmlFor="image-pdf-size">Page size</label>
          <select id="image-pdf-size" value={imagePdfSettings.pageSize} onChange={(event) => setImagePdfSettings({ ...imagePdfSettings, pageSize: event.target.value as ImagePdfSettings['pageSize'] })}>
            <option value="original">Match each image</option>
            <option value="a4">A4</option>
            <option value="letter">US Letter</option>
          </select>
          <label htmlFor="image-pdf-orientation">Orientation</label>
          <select id="image-pdf-orientation" value={imagePdfSettings.orientation} onChange={(event) => setImagePdfSettings({ ...imagePdfSettings, orientation: event.target.value as ImagePdfSettings['orientation'] })}>
            <option value="auto">Match each image</option>
            <option value="portrait">Portrait</option>
            <option value="landscape">Landscape</option>
          </select>
          <label htmlFor="image-pdf-margin">Margin (points)</label>
          <input id="image-pdf-margin" type="number" min="0" max="144" value={imagePdfSettings.margin} onChange={(event) => setImagePdfSettings({ ...imagePdfSettings, margin: Number(event.target.value) })} />
        </div>
        <div className="settings-group">
          <h3>Image placement</h3>
          <label htmlFor="image-pdf-fit">Fit</label>
          <select id="image-pdf-fit" value={imagePdfSettings.fit} onChange={(event) => setImagePdfSettings({ ...imagePdfSettings, fit: event.target.value as ImagePdfSettings['fit'] })}>
            <option value="contain">Show entire image</option>
            <option value="cover">Fill page, crop edges</option>
          </select>
          <p>Images stay on your device. Arrange files above to set page order. Filling a page can crop image edges.</p>
        </div>
      </div>
    );
  }

  const simple = SIMPLE_COPY[tool.id];
  if (simple) {
    return (
      <div className="simple-options">
        <span className="simple-icon">{simple.isLock ? <LockKeyhole size={22} /> : <FileText size={22} />}</span>
        <strong>{simple.title}</strong>
        <p>{simple.body}</p>
      </div>
    );
  }

  return (
    <div className="simple-options">
      <span className="simple-icon"><FileText size={22} /></span>
      <strong>Ready to go</strong>
      <p>Add a PDF file to continue. This operation will use your entire document.</p>
    </div>
  );
}
