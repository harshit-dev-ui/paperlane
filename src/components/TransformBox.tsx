import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { RotateCw } from 'lucide-react';

export type TransformRect = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
};

type HandleKind = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const HANDLES: { kind: HandleKind; cursor: string }[] = [
  { kind: 'nw', cursor: 'nwse-resize' },
  { kind: 'n', cursor: 'ns-resize' },
  { kind: 'ne', cursor: 'nesw-resize' },
  { kind: 'e', cursor: 'ew-resize' },
  { kind: 'se', cursor: 'nwse-resize' },
  { kind: 's', cursor: 'ns-resize' },
  { kind: 'sw', cursor: 'nesw-resize' },
  { kind: 'w', cursor: 'ew-resize' },
];

export function TransformBox({
  x,
  y,
  width,
  height,
  rotation = 0,
  pageSize,
  stageRef,
  selected,
  interactive = true,
  allowResize = true,
  allowRotate = true,
  snapRotation90 = false,
  minWidth = 18,
  minHeight = 14,
  ariaLabel,
  onSelect,
  onDoubleClick,
  onChange,
  onSnapGuides,
  children,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  pageSize: { width: number; height: number };
  stageRef: RefObject<HTMLDivElement | null>;
  selected: boolean;
  interactive?: boolean;
  allowResize?: boolean;
  allowRotate?: boolean;
  snapRotation90?: boolean;
  minWidth?: number;
  minHeight?: number;
  ariaLabel?: string;
  onSelect?: () => void;
  onDoubleClick?: () => void;
  onChange: (next: TransformRect) => void;
  onSnapGuides?: (guides: { x?: number; y?: number }) => void;
  children: ReactNode;
}) {
  const [rotatingAngle, setRotatingAngle] = useState<number | null>(null);
  const justDraggedRef = useRef(false);

  const leftPct = (x / pageSize.width) * 100;
  const topPct = ((pageSize.height - y - height) / pageSize.height) * 100;
  const widthPct = (width / pageSize.width) * 100;
  const heightPct = (height / pageSize.height) * 100;

  function beginDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!interactive || event.button !== 0) return;
    event.stopPropagation();
    onSelect?.();
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const startClientX = event.clientX;
    const startClientY = event.clientY;
    const startX = x;
    const startY = y;
    let moved = false;

    const onMove = (moveEvent: PointerEvent) => {
      const dxPx = moveEvent.clientX - startClientX;
      const dyPx = moveEvent.clientY - startClientY;
      if (!moved && Math.hypot(dxPx, dyPx) < 3) return;
      moved = true;
      justDraggedRef.current = true;

      let nextX = startX + (dxPx / rect.width) * pageSize.width;
      let nextY = startY - (dyPx / rect.height) * pageSize.height;
      nextX = Math.max(0, Math.min(pageSize.width - width, nextX));
      nextY = Math.max(0, Math.min(pageSize.height - height, nextY));

      const centerTargetX = (pageSize.width - width) / 2;
      const centerTargetY = (pageSize.height - height) / 2;
      const guides: { x?: number; y?: number } = {};
      if (!moveEvent.altKey && Math.abs(nextX - centerTargetX) <= 6) {
        nextX = centerTargetX;
        guides.x = 50;
      }
      if (!moveEvent.altKey && Math.abs(nextY - centerTargetY) <= 6) {
        nextY = centerTargetY;
        guides.y = 50;
      }
      onSnapGuides?.(guides);
      onChange({
        x: Math.round(nextX),
        y: Math.round(nextY),
        width,
        height,
        rotation,
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      onSnapGuides?.({});
      setTimeout(() => { justDraggedRef.current = false; }, 0);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  function beginResize(kind: HandleKind, event: React.PointerEvent<HTMLButtonElement>) {
    if (!interactive || !allowResize || event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const startClientX = event.clientX;
    const startClientY = event.clientY;
    const startX = x;
    const startY = y;
    const startW = width;
    const startH = height;
    const rad = (rotation * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    justDraggedRef.current = true;

    const onMove = (moveEvent: PointerEvent) => {
      const dxPt = ((moveEvent.clientX - startClientX) / rect.width) * pageSize.width;
      const dyPtDown = ((moveEvent.clientY - startClientY) / rect.height) * pageSize.height;
      // Project screen delta into box-local coordinates (x right, y down on screen)
      const localDx = dxPt * cos + dyPtDown * sin;
      const localDyDown = -dxPt * sin + dyPtDown * cos;

      let nextX = startX;
      let nextY = startY;
      let nextW = startW;
      let nextH = startH;

      if (kind.includes('e')) {
        nextW = Math.max(minWidth, Math.min(pageSize.width - startX, startW + localDx));
      }
      if (kind.includes('w')) {
        const clampedDx = Math.max(-startX, Math.min(localDx, startW - minWidth));
        nextW = startW - clampedDx;
        nextX = startX + clampedDx;
      }
      if (kind.includes('s')) {
        nextH = Math.max(minHeight, Math.min(startH + startY, startH + localDyDown));
        nextY = startY - (nextH - startH);
      }
      if (kind.includes('n')) {
        const deltaUp = -localDyDown;
        nextH = Math.max(minHeight, Math.min(pageSize.height - startY, startH + deltaUp));
      }

      nextX = Math.max(0, Math.min(pageSize.width - minWidth, nextX));
      nextY = Math.max(0, Math.min(pageSize.height - minHeight, nextY));
      nextW = Math.min(pageSize.width - nextX, nextW);
      nextH = Math.min(pageSize.height - nextY, nextH);

      onChange({
        x: Math.round(nextX),
        y: Math.round(nextY),
        width: Math.round(nextW),
        height: Math.round(nextH),
        rotation,
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setTimeout(() => { justDraggedRef.current = false; }, 0);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  function beginRotate(event: React.PointerEvent<HTMLButtonElement>) {
    if (!interactive || !allowRotate || event.button !== 0) return;
    event.stopPropagation();
    event.preventDefault();
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const centerClientX = rect.left + ((x + width / 2) / pageSize.width) * rect.width;
    const centerClientY = rect.top + ((pageSize.height - (y + height / 2)) / pageSize.height) * rect.height;
    justDraggedRef.current = true;

    const onMove = (moveEvent: PointerEvent) => {
      const rawDeg = (Math.atan2(moveEvent.clientX - centerClientX, -(moveEvent.clientY - centerClientY)) * 180) / Math.PI;
      let normalized = ((Math.round(rawDeg) % 360) + 360) % 360;
      if (normalized > 180) normalized -= 360;

      if (snapRotation90) {
        const positive = ((normalized % 360) + 360) % 360;
        const snapped = (Math.round(positive / 90) * 90) % 360;
        setRotatingAngle(snapped);
        onChange({ x, y, width, height, rotation: snapped });
        return;
      }

      if (moveEvent.shiftKey) {
        normalized = Math.round(normalized / 15) * 15;
      } else {
        for (const cardinal of [-180, -135, -90, -45, 0, 45, 90, 135, 180]) {
          if (Math.abs(normalized - cardinal) <= 4) {
            normalized = cardinal;
            break;
          }
        }
      }
      setRotatingAngle(normalized);
      onChange({ x, y, width, height, rotation: normalized });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setRotatingAngle(null);
      setTimeout(() => { justDraggedRef.current = false; }, 0);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  return (
    <div
      className={`transform-box ${selected ? 'selected' : ''} ${interactive ? 'interactive' : ''}`}
      aria-label={ariaLabel}
      style={{
        left: `${leftPct}%`,
        top: `${topPct}%`,
        width: `${widthPct}%`,
        height: `${heightPct}%`,
        transform: rotation ? `rotate(${rotation}deg)` : undefined,
        transformOrigin: 'center center',
      }}
      onPointerDown={beginDrag}
      onClick={(event) => {
        if (!interactive) return;
        event.stopPropagation();
        if (!justDraggedRef.current) onSelect?.();
      }}
      onDoubleClick={(event) => {
        if (!interactive || !onDoubleClick) return;
        event.stopPropagation();
        onDoubleClick();
      }}
    >
      {children}
      {selected && interactive && (
        <>
          {allowRotate && (
            <div className="transform-rotate-stem">
              <button
                type="button"
                className="transform-rotate-knob"
                aria-label="Rotate element"
                title="Drag to rotate"
                onPointerDown={beginRotate}
                onClick={(event) => event.stopPropagation()}
              >
                <RotateCw size={11} />
              </button>
              {rotatingAngle !== null && (
                <span className="transform-angle-badge tabular">{rotatingAngle}°</span>
              )}
            </div>
          )}
          {allowResize && HANDLES.map(({ kind, cursor }) => (
            <button
              key={kind}
              type="button"
              className={`transform-handle handle-${kind}`}
              style={{ cursor }}
              aria-label={`Resize ${kind}`}
              onPointerDown={(event) => beginResize(kind, event)}
              onClick={(event) => event.stopPropagation()}
            />
          ))}
        </>
      )}
    </div>
  );
}
