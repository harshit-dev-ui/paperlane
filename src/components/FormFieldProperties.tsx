import { useEffect, useState } from 'react';
import { ChevronDown, Check, Copy, RotateCw, Trash2 } from 'lucide-react';
import type { NewFormFieldSpec } from '../pdf/api';

function ClampedNumberInput({
  value,
  min,
  max,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  onCommit: (next: number) => void;
}) {
  const [draft, setDraft] = useState(String(Math.round(value)));
  useEffect(() => {
    setDraft(String(Math.round(value)));
  }, [value]);

  return (
    <input
      type="number"
      min={min}
      max={max}
      value={draft}
      onChange={(event) => {
        const raw = event.target.value;
        setDraft(raw);
        if (raw.trim() === '') return;
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
          onCommit(Math.round(parsed));
        }
      }}
      onBlur={() => {
        const parsed = Number(draft);
        const clamped = Number.isFinite(parsed) ? Math.max(min, Math.min(max, Math.round(parsed))) : Math.round(value);
        setDraft(String(clamped));
        onCommit(clamped);
      }}
    />
  );
}

export function FormFieldWidgetContent({ field, pageWidth = 612 }: { field: NewFormFieldSpec; pageWidth?: number }) {
  const type = field.fieldType ?? 'text';
  const bg = field.backgroundColor ?? '#fff8ef';
  const border = field.borderColor ?? '#984e34';
  const color = field.textColor ?? '#2b2630';
  const bw = field.borderWidth ?? 1;
  const fontSize = field.fontSize ?? 12;

  if (type === 'checkbox') {
    return (
      <div
        className="field-widget-preview checkbox"
        style={{
          background: bg,
          border: `${Math.max(1, bw)}px solid ${border}`,
          color,
        }}
      >
        {field.checked ? <Check size={14} strokeWidth={2.8} /> : null}
      </div>
    );
  }

  return (
    <div
      className="field-widget-preview"
      style={{
        background: bg,
        border: `${Math.max(1, bw)}px solid ${border}`,
        color,
        fontSize: `clamp(8px, ${(fontSize / pageWidth) * 100}cqw, 18px)`,
      }}
    >
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {field.defaultValue || field.name}
        {field.required ? <span className="field-required-star"> *</span> : null}
      </span>
      {type === 'dropdown' ? <ChevronDown size={13} aria-hidden="true" style={{ flex: 'none' }} /> : null}
    </div>
  );
}

export function FormFieldInspector({
  field,
  pageSize,
  existingNames,
  onUpdate,
  onDuplicate,
  onDelete,
}: {
  field: NewFormFieldSpec;
  pageSize: { width: number; height: number };
  existingNames: string[];
  onUpdate: (patch: Partial<NewFormFieldSpec>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const type = field.fieldType ?? 'text';
  const rot = field.rotation ?? 0;

  return (
    <div className="property-card" aria-label={`Properties for ${field.name}`}>
      <div className="property-card-header">
        <strong>Selected field: {field.name}</strong>
        <div className="editor-addition-actions">
          <button type="button" onClick={onDuplicate} title="Duplicate field" aria-label={`Duplicate field ${field.name}`}>
            <Copy size={13} />
          </button>
          <button type="button" onClick={onDelete} title="Delete field" aria-label={`Delete field ${field.name}`}>
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      <div className="property-grid-2">
        <label>
          Field name
          <input
            type="text"
            value={field.name}
            onChange={(event) => {
              const next = event.target.value;
              if (!next.trim() || existingNames.includes(next.trim())) return;
              onUpdate({ name: next.trim() });
            }}
          />
        </label>
        <label>
          Field type
          <select
            aria-label="Selected field type"
            value={type}
            onChange={(event) => {
              const nextType = event.target.value as 'text' | 'checkbox' | 'dropdown';
              if (nextType === 'checkbox') {
                onUpdate({ fieldType: 'checkbox', width: Math.min(field.width, 28), height: Math.min(field.height, 28) });
              } else {
                onUpdate({ fieldType: nextType, width: Math.max(field.width, 120), height: Math.max(field.height, 24) });
              }
            }}
          >
            <option value="text">Text field</option>
            <option value="checkbox">Checkbox</option>
            <option value="dropdown">Dropdown</option>
          </select>
        </label>
      </div>

      {type === 'checkbox' ? (
        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={Boolean(field.checked)}
            onChange={(event) => onUpdate({ checked: event.target.checked })}
          />
          Checked by default
        </label>
      ) : type === 'dropdown' ? (
        <>
          <label>
            Dropdown options (comma-separated)
            <input
              type="text"
              value={(field.options ?? ['Option 1', 'Option 2']).join(', ')}
              onChange={(event) => {
                const opts = event.target.value.split(',').map((s) => s.trim()).filter(Boolean);
                onUpdate({ options: opts });
              }}
            />
          </label>
          <label>
            Default selected value
            <input
              type="text"
              placeholder="Optional"
              value={field.defaultValue ?? ''}
              onChange={(event) => onUpdate({ defaultValue: event.target.value })}
            />
          </label>
        </>
      ) : (
        <label>
          Default text
          <input
            type="text"
            placeholder="Optional placeholder or value"
            value={field.defaultValue ?? ''}
            onChange={(event) => onUpdate({ defaultValue: event.target.value })}
          />
        </label>
      )}

      <div className="property-grid-2">
        <label>
          Width (pt)
          <ClampedNumberInput
            min={14}
            max={Math.round(pageSize.width - field.x)}
            value={field.width}
            onCommit={(width) => onUpdate({ width })}
          />
        </label>
        <label>
          Height (pt)
          <ClampedNumberInput
            min={14}
            max={Math.round(pageSize.height - field.y)}
            value={field.height}
            onCommit={(height) => onUpdate({ height })}
          />
        </label>
      </div>

      <div className="property-grid-2">
        <label>
          X position (pt)
          <ClampedNumberInput
            min={0}
            max={Math.round(pageSize.width - field.width)}
            value={field.x}
            onCommit={(x) => onUpdate({ x })}
          />
        </label>
        <label>
          Y position (pt)
          <ClampedNumberInput
            min={0}
            max={Math.round(pageSize.height - field.height)}
            value={field.y}
            onCommit={(y) => onUpdate({ y })}
          />
        </label>
      </div>

      <div>
        <span className="field-label" style={{ fontSize: 12, marginBottom: 4 }}>Rotation</span>
        <div className="rotation-chip-row" role="group" aria-label="Field rotation">
          {([0, 90, 180, 270] as const).map((angle) => (
            <button
              key={angle}
              type="button"
              className={rot === angle ? 'active' : ''}
              aria-pressed={rot === angle}
              onClick={() => onUpdate({ rotation: angle })}
            >
              {angle === 0 ? <RotateCw size={11} style={{ marginRight: 2 }} /> : null}
              {angle}°
            </button>
          ))}
        </div>
      </div>

      <div className="property-grid-2">
        {type !== 'checkbox' && (
          <label>
            Font size (pt)
            <input
              type="number"
              min="6"
              max="48"
              value={field.fontSize ?? 12}
              onChange={(event) => onUpdate({ fontSize: Math.max(6, Math.min(48, Number(event.target.value) || 12)) })}
            />
          </label>
        )}
        <label>
          Border width (pt)
          <input
            type="number"
            min="0"
            max="6"
            value={field.borderWidth ?? 1}
            onChange={(event) => onUpdate({ borderWidth: Math.max(0, Math.min(6, Number(event.target.value) || 0)) })}
          />
        </label>
      </div>

      <div className="property-grid-2">
        <label>
          Fill color
          <input
            type="color"
            value={field.backgroundColor ?? '#ffffff'}
            onChange={(event) => onUpdate({ backgroundColor: event.target.value })}
          />
        </label>
        <label>
          Border color
          <input
            type="color"
            value={field.borderColor ?? '#302734'}
            onChange={(event) => onUpdate({ borderColor: event.target.value })}
          />
        </label>
      </div>

      <div className="property-grid-2">
        <label className="checkbox-inline">
          <input type="checkbox" checked={Boolean(field.required)} onChange={(event) => onUpdate({ required: event.target.checked })} />
          Required
        </label>
        <label className="checkbox-inline">
          <input type="checkbox" checked={Boolean(field.readOnly)} onChange={(event) => onUpdate({ readOnly: event.target.checked })} />
          Read-only
        </label>
      </div>
      {type === 'text' && (
        <label className="checkbox-inline">
          <input type="checkbox" checked={Boolean(field.multiline)} onChange={(event) => onUpdate({ multiline: event.target.checked })} />
          Multiline text
        </label>
      )}
    </div>
  );
}
