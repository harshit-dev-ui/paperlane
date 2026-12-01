import type { CSSProperties } from 'react';
import type { FormFieldWidget, ToolOptions } from '../pdf/api';
import { parseRangeGroupsSafe, selectedPagesList } from '../ui/pageRangeUtils';

export type PageSize = { width: number; height: number };

const FONT_FAMILIES: Record<'helvetica' | 'times' | 'courier', string> = {
  helvetica: 'Helvetica, Arial, sans-serif',
  times: '"Times New Roman", Times, serif',
  courier: '"Courier New", Courier, monospace',
};

export type LiveOverlayProps = {
  toolId: string;
  pageNumber: number;
  pageCount: number;
  pageSize: PageSize;
  showOriginal: boolean;
  range: string;
  removedPages: number[];
  rotation: 90 | 180 | 270;
  pageNumberStart: number;
  pageNumberPosition: NonNullable<ToolOptions['pageNumberPosition']>;
  pageNumberFont: 'helvetica' | 'times' | 'courier';
  pageNumberSize: number;
  pageNumberColor: string;
  pageNumberMargin: number;
  pageNumberPages: string;
  pageNumberPrefix: string;
  pageNumberSuffix: string;
  watermarkText: string;
  watermarkOpacity: number;
  watermarkFont: 'helvetica' | 'times' | 'courier';
  watermarkSize: number;
  watermarkRotation: number;
  watermarkPosition: NonNullable<ToolOptions['watermarkPosition']>;
  watermarkColor: string;
  watermarkPages: string;
  cropMargin: number;
  cropDifferent: boolean;
  cropMargins: { top: number; right: number; bottom: number; left: number };
  cropPages: string;
  formWidgets?: FormFieldWidget[];
  formValues?: Record<string, string>;
};

export function effectivePageRotation(
  toolId: string,
  pageNumber: number,
  pageCount: number,
  rotation: 90 | 180 | 270,
  range: string,
  showOriginal: boolean,
): number {
  if (showOriginal || toolId !== 'rotate') return 0;
  const selected = selectedPagesList(range, pageCount);
  return selected.includes(pageNumber) ? rotation : 0;
}

export function LiveOverlays(props: LiveOverlayProps) {
  const {
    toolId, pageNumber, pageCount, pageSize, showOriginal,
    range, removedPages,
    pageNumberStart, pageNumberPosition, pageNumberFont, pageNumberSize, pageNumberColor, pageNumberMargin, pageNumberPages, pageNumberPrefix, pageNumberSuffix,
    watermarkText, watermarkOpacity, watermarkFont, watermarkSize, watermarkRotation, watermarkPosition, watermarkColor, watermarkPages,
    cropMargin, cropDifferent, cropMargins, cropPages,
    formWidgets, formValues,
  } = props;

  if (showOriginal) return null;

  const { width, height } = pageSize;

  if (toolId === 'watermark' && watermarkText.trim()) {
    const selected = selectedPagesList(watermarkPages, pageCount);
    if (!selected.includes(pageNumber)) return null;
    const [vertical, horizontal] = watermarkPosition === 'center' ? ['middle', 'center'] : watermarkPosition.split('-');
    const marginX = (20 / width) * 100;
    const marginY = (20 / height) * 100;
    const style: CSSProperties = {
      fontFamily: FONT_FAMILIES[watermarkFont],
      fontSize: `${(watermarkSize / width) * 100}cqw`,
      color: watermarkColor,
      opacity: Math.max(0.01, Math.min(1, watermarkOpacity / 100)),
      left: horizontal === 'left' ? `${marginX}%` : horizontal === 'right' ? `${100 - marginX}%` : '50%',
      top: vertical === 'top' ? `${marginY}%` : vertical === 'bottom' ? `${100 - marginY}%` : '50%',
      transform: `translate(${horizontal === 'left' ? '0%' : horizontal === 'right' ? '-100%' : '-50%'}, ${vertical === 'top' ? '0%' : vertical === 'bottom' ? '-100%' : '-50%'}) rotate(${-watermarkRotation}deg)`,
      transformOrigin: 'center center',
    };
    return <div className="live-overlay-layer" aria-hidden="true">
      <span className="live-watermark" style={style}>{watermarkText.trim()}</span>
    </div>;
  }

  if (toolId === 'page-numbers') {
    const selected = selectedPagesList(pageNumberPages, pageCount);
    const indexInSelected = selected.indexOf(pageNumber);
    if (indexInSelected === -1) return null;
    const label = `${pageNumberPrefix}${pageNumberStart + indexInSelected}${pageNumberSuffix}`;
    const leftPct = (pageNumberMargin / width) * 100;
    const rightPct = (pageNumberMargin / width) * 100;
    const topPct = (pageNumberMargin / height) * 100;
    const bottomPct = (pageNumberMargin / height) * 100;
    const isTop = pageNumberPosition.startsWith('top');
    const isLeft = pageNumberPosition.endsWith('left');
    const isRight = pageNumberPosition.endsWith('right');
    const style: CSSProperties = {
      fontFamily: FONT_FAMILIES[pageNumberFont],
      fontSize: `${(pageNumberSize / width) * 100}cqw`,
      color: pageNumberColor,
      left: isLeft ? `${leftPct}%` : isRight ? undefined : '50%',
      right: isRight ? `${rightPct}%` : undefined,
      top: isTop ? `${topPct}%` : undefined,
      bottom: !isTop ? `${bottomPct}%` : undefined,
      transform: !isLeft && !isRight ? 'translateX(-50%)' : undefined,
    };
    return <div className="live-overlay-layer" aria-hidden="true">
      <span className="live-page-number" style={style}>{label}</span>
    </div>;
  }

  if (toolId === 'crop') {
    const selected = selectedPagesList(cropPages, pageCount);
    if (!selected.includes(pageNumber)) return null;
    const sides = cropDifferent ? cropMargins : { top: cropMargin, right: cropMargin, bottom: cropMargin, left: cropMargin };
    const top = Math.max(0, sides.top);
    const right = Math.max(0, sides.right);
    const bottom = Math.max(0, sides.bottom);
    const left = Math.max(0, sides.left);
    const topPct = Math.min(100, (top / height) * 100);
    const bottomPct = Math.min(100, (bottom / height) * 100);
    const leftPct = Math.min(100, (left / width) * 100);
    const rightPct = Math.min(100, (right / width) * 100);
    const outW = Math.max(0, Math.round(width - left - right));
    const outH = Math.max(0, Math.round(height - top - bottom));
    return <div className="live-overlay-layer" aria-hidden="true">
      {topPct > 0 && <div className="live-crop-mask" style={{ top: 0, left: 0, right: 0, height: `${topPct}%` }} />}
      {bottomPct > 0 && <div className="live-crop-mask" style={{ bottom: 0, left: 0, right: 0, height: `${bottomPct}%` }} />}
      {leftPct > 0 && <div className="live-crop-mask" style={{ top: `${topPct}%`, bottom: `${bottomPct}%`, left: 0, width: `${leftPct}%` }} />}
      {rightPct > 0 && <div className="live-crop-mask" style={{ top: `${topPct}%`, bottom: `${bottomPct}%`, right: 0, width: `${rightPct}%` }} />}
      <div className="live-crop-box" style={{ top: `${topPct}%`, bottom: `${bottomPct}%`, left: `${leftPct}%`, right: `${rightPct}%` }} />
      <span className="live-crop-dimensions tabular">Kept area: {outW} × {outH} pt</span>
    </div>;
  }

  if (toolId === 'remove') {
    if (!removedPages.includes(pageNumber)) return null;
    return <div className="live-overlay-layer" aria-hidden="true">
      <span className="live-status-stamp removed">Marked for removal</span>
    </div>;
  }

  if (toolId === 'extract') {
    const groups = parseRangeGroupsSafe(range, pageCount);
    if (!groups) return null;
    const included = groups.flat().includes(pageNumber);
    return <div className="live-overlay-layer" aria-hidden="true">
      <span className={`live-status-stamp ${included ? 'included' : 'excluded'}`}>
        {included ? 'Included in extract' : 'Excluded'}
      </span>
    </div>;
  }

  if (toolId === 'split') {
    const groups = parseRangeGroupsSafe(range, pageCount);
    if (!groups) return null;
    const partIndex = groups.findIndex((group) => group.includes(pageNumber));
    return <div className="live-overlay-layer" aria-hidden="true">
      <span className={`live-status-stamp ${partIndex >= 0 ? 'included' : 'excluded'}`}>
        {partIndex >= 0 ? `Split Part ${partIndex + 1}` : 'Not in split range'}
      </span>
    </div>;
  }

  if (toolId === 'forms' && formWidgets?.length && formValues) {
    const widgetsOnPage = formWidgets.filter((widget) => widget.page === pageNumber);
    if (!widgetsOnPage.length) return null;
    return <div className="live-overlay-layer" aria-hidden="true">
      {widgetsOnPage.map((widget, idx) => (
        <span
          key={`${widget.name}-${idx}`}
          className="form-field-preview existing"
          style={{
            left: `${(widget.x / width) * 100}%`,
            top: `${((height - widget.y - widget.height) / height) * 100}%`,
            width: `${(widget.width / width) * 100}%`,
            height: `${(widget.height / height) * 100}%`,
          }}
        >
          {(formValues[widget.name] ?? '') || widget.name}
        </span>
      ))}
    </div>;
  }

  return null;
}
