import { Copy, RotateCw, Trash2 } from 'lucide-react';
import type { EditorMark } from '../pdf/api';

const ARCHIVAL_SWATCHES = ['#2b2630', '#984e34', '#1d4ed8', '#15803d', '#b91c1c'];
const HIGHLIGHT_SWATCHES = ['#facc15', '#4ade80', '#fb7185', '#38bdf8'];

const FONT_CSS: Record<'helvetica' | 'times' | 'courier', string> = {
  helvetica: 'Helvetica, Arial, sans-serif',
  times: '"Times New Roman", Times, serif',
  courier: '"Courier New", Courier, monospace',
};

export function getMarkBounds(mark: EditorMark): { x: number; y: number; width: number; height: number; rotation: number } {
  if ('points' in mark) {
    const xs = mark.points.map((p) => p.x);
    const ys = mark.points.map((p) => p.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    return {
      x: minX,
      y: minY,
      width: Math.max(18, Math.max(...xs) - minX),
      height: Math.max(14, Math.max(...ys) - minY),
      rotation: 0,
    };
  }
  if (mark.kind === 'text') {
    const size = mark.size ?? 18;
    return {
      x: mark.x,
      y: mark.y,
      width: Math.max(24, mark.text.length * size * 0.56),
      height: size,
      rotation: mark.rotation ?? 0,
    };
  }
  return {
    x: mark.x,
    y: mark.y,
    width: mark.width,
    height: mark.height,
    rotation: mark.rotation ?? 0,
  };
}

export function MarkVisualContent({ mark, pageWidth = 612 }: { mark: EditorMark; pageWidth?: number }) {
  if ('points' in mark) {
    const bounds = getMarkBounds(mark);
    return (
      <svg
        className="editor-ink-preview"
        viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`}
        preserveAspectRatio="none"
        style={{ color: mark.color ?? '#302734', opacity: mark.opacity ?? 1 }}
      >
        <polyline
          points={mark.points.map((point) => `${point.x},${bounds.y + bounds.height - (point.y - bounds.y)}`).join(' ')}
          fill="none"
          stroke="currentColor"
          strokeWidth={mark.thickness ?? 2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (mark.kind === 'text') {
    const size = mark.size ?? 18;
    return (
      <span
        className="editor-text-preview"
        style={{
          position: 'static',
          display: 'block',
          fontFamily: FONT_CSS[mark.font ?? 'helvetica'],
          fontSize: `${(size / pageWidth) * 100}cqw`,
          color: mark.color ?? '#2b2630',
          opacity: mark.opacity ?? 1,
        }}
      >
        {mark.text}
      </span>
    );
  }
  if (mark.kind === 'image') {
    return (
      <img
        className="editor-image-preview"
        src={mark.dataUrl}
        alt=""
        style={{ width: '100%', height: '100%', opacity: mark.opacity ?? 1 }}
      />
    );
  }
  if (mark.kind === 'highlight') {
    return (
      <span
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          backgroundColor: mark.color ?? '#facc15',
          opacity: mark.opacity ?? 0.35,
          borderRadius: 2,
        }}
      />
    );
  }
  if (mark.kind === 'ellipse') {
    return (
      <span
        style={{
          display: 'block',
          width: '100%',
          height: '100%',
          borderRadius: '50%',
          border: `${mark.borderWidth ?? 2}px solid ${mark.color ?? '#984e34'}`,
          backgroundColor: mark.fillColor ?? 'rgba(152, 78, 52, 0.12)',
          opacity: mark.opacity ?? 1,
          boxSizing: 'border-box',
        }}
      />
    );
  }
  return (
    <span
      className="editor-rectangle-preview"
      style={{
        position: 'static',
        display: 'block',
        width: '100%',
        height: '100%',
        border: `${mark.borderWidth ?? 2}px solid ${mark.color ?? '#984e34'}`,
        backgroundColor: mark.fillColor ?? 'rgba(152, 78, 52, 0.14)',
        opacity: mark.opacity ?? 1,
        boxSizing: 'border-box',
      }}
    />
  );
}

export function MarkInspector({
  mark,
  index,
  pageSize,
  onUpdate,
  onDuplicate,
  onDelete,
}: {
  mark: EditorMark;
  index: number;
  pageSize: { width: number; height: number };
  onUpdate: (next: EditorMark) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const title = mark.kind === 'text'
    ? 'Text'
    : mark.kind === 'rectangle'
      ? 'Rectangle'
      : mark.kind === 'ellipse'
        ? 'Ellipse'
        : mark.kind === 'highlight'
          ? 'Highlight'
          : mark.kind === 'image'
            ? 'Image'
            : mark.kind === 'signature'
              ? 'Signature'
              : 'Drawing';

  const opacityPct = Math.round((mark.opacity ?? (mark.kind === 'highlight' ? 0.35 : 1)) * 100);
  const swatches = mark.kind === 'highlight' ? HIGHLIGHT_SWATCHES : ARCHIVAL_SWATCHES;

  return (
    <div className="property-card" aria-label={`Selected ${title} properties`}>
      <div className="property-card-header">
        <strong>{title} #{index + 1} · Page {mark.page}</strong>
        <div className="editor-addition-actions">
          <button type="button" onClick={onDuplicate} title="Duplicate" aria-label={`Duplicate addition ${index + 1}`}>
            <Copy size={13} />
          </button>
          <button type="button" onClick={onDelete} title="Delete" aria-label={`Delete selected addition ${index + 1}`}>
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      {mark.kind === 'text' && (
        <>
          <label>
            Text content
            <input
              type="text"
              maxLength={200}
              value={mark.text}
              onChange={(event) => onUpdate({ ...mark, text: event.target.value })}
            />
          </label>
          <div className="property-grid-2">
            <label>
              Font
              <select
                value={mark.font ?? 'helvetica'}
                onChange={(event) => onUpdate({ ...mark, font: event.target.value as 'helvetica' | 'times' | 'courier' })}
              >
                <option value="helvetica">Helvetica</option>
                <option value="times">Times Roman</option>
                <option value="courier">Courier</option>
              </select>
            </label>
            <label>
              Size (pt)
              <input
                type="number"
                min="8"
                max="72"
                value={mark.size ?? 18}
                onChange={(event) => onUpdate({ ...mark, size: Math.max(8, Math.min(72, Number(event.target.value) || 18)) })}
              />
            </label>
          </div>
        </>
      )}

      {mark.kind !== 'image' && (
        <div>
          <span className="field-label" style={{ fontSize: 12, marginBottom: 4 }}>
            {mark.kind === 'rectangle' || mark.kind === 'ellipse' ? 'Stroke color' : 'Color'}
          </span>
          <div className="color-swatch-row">
            {swatches.map((hex) => (
              <button
                key={hex}
                type="button"
                className={`color-swatch ${(mark.color ?? (mark.kind === 'highlight' ? '#facc15' : '#2b2630')) === hex ? 'active' : ''}`}
                style={{ backgroundColor: hex }}
                aria-label={`Color ${hex}`}
                onClick={() => onUpdate({ ...mark, color: hex })}
              />
            ))}
            <input
              type="color"
              aria-label="Custom color"
              style={{ width: 32, height: 26, padding: 1 }}
              value={mark.color ?? (mark.kind === 'highlight' ? '#facc15' : '#2b2630')}
              onChange={(event) => onUpdate({ ...mark, color: event.target.value })}
            />
          </div>
        </div>
      )}

      {(mark.kind === 'rectangle' || mark.kind === 'ellipse') && (
        <div className="property-grid-2">
          <label>
            Border width (pt)
            <input
              type="number"
              min="0"
              max="12"
              value={mark.borderWidth ?? 2}
              onChange={(event) => onUpdate({ ...mark, borderWidth: Math.max(0, Math.min(12, Number(event.target.value) || 0)) })}
            />
          </label>
          <label>
            Fill color
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input
                type="color"
                aria-label="Shape fill color"
                value={mark.fillColor ?? '#984e34'}
                onChange={(event) => onUpdate({ ...mark, fillColor: event.target.value })}
              />
              {mark.fillColor && (
                <button type="button" className="quiet-button" onClick={() => onUpdate({ ...mark, fillColor: undefined })}>
                  Clear
                </button>
              )}
            </div>
          </label>
        </div>
      )}

      {'points' in mark && (
        <label>
          Stroke thickness (pt)
          <input
            type="number"
            min="1"
            max="12"
            step="0.5"
            value={mark.thickness ?? 2}
            onChange={(event) => onUpdate({ ...mark, thickness: Math.max(1, Math.min(12, Number(event.target.value) || 2)) })}
          />
        </label>
      )}

      <label>
        Opacity ({opacityPct}%)
        <input
          type="range"
          min="10"
          max="100"
          value={opacityPct}
          onChange={(event) => onUpdate({ ...mark, opacity: Number(event.target.value) / 100 })}
        />
      </label>

      {!('points' in mark) && (
        <>
          <div className="property-grid-2">
            <label>
              Rotation ({mark.rotation ?? 0}°)
              <input
                type="number"
                min="-180"
                max="180"
                value={mark.rotation ?? 0}
                onChange={(event) => onUpdate({ ...mark, rotation: Math.max(-180, Math.min(180, Number(event.target.value) || 0)) })}
              />
            </label>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button
                type="button"
                className="secondary-button"
                style={{ width: '100%', marginTop: 0, padding: '7px 10px' }}
                onClick={() => onUpdate({ ...mark, rotation: (((mark.rotation ?? 0) + 90 + 180) % 360) - 180 })}
              >
                <RotateCw size={13} /> +90°
              </button>
            </div>
          </div>

          {mark.kind !== 'text' && (
            <div className="property-grid-2">
              <label>
                Width (pt)
                <input
                  type="number"
                  min="12"
                  max={Math.round(pageSize.width - mark.x)}
                  value={Math.round(mark.width)}
                  onChange={(event) => onUpdate({ ...mark, width: Math.max(12, Math.min(pageSize.width - mark.x, Number(event.target.value) || 12)) })}
                />
              </label>
              <label>
                Height (pt)
                <input
                  type="number"
                  min="12"
                  max={Math.round(pageSize.height - mark.y)}
                  value={Math.round(mark.height)}
                  onChange={(event) => onUpdate({ ...mark, height: Math.max(12, Math.min(pageSize.height - mark.y, Number(event.target.value) || 12)) })}
                />
              </label>
            </div>
          )}
        </>
      )}
    </div>
  );
}
