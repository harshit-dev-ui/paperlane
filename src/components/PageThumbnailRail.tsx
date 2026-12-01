import { PdfThumbnail } from './PdfThumbnail';

export type RailPageMeta = {
  pageNumber: number;
  label?: string;
  badge?: string;
  badgeTone?: 'default' | 'removed' | 'edited' | 'split';
  excluded?: boolean;
  removed?: boolean;
  rotation?: number;
};

export function PageThumbnailRail({
  file,
  pages,
  activePage,
  onSelect,
}: {
  file: File;
  pages: RailPageMeta[];
  activePage: number;
  onSelect: (pageNumber: number) => void;
}) {
  if (pages.length <= 1) return null;

  return (
    <div className="page-rail" role="listbox" aria-label="Document pages">
      {pages.map((item) => {
        const isActive = item.pageNumber === activePage;
        return (
          <button
            key={`${item.pageNumber}-${item.label ?? ''}`}
            type="button"
            role="option"
            aria-selected={isActive}
            className={`rail-thumb ${isActive ? 'active' : ''} ${item.excluded ? 'excluded' : ''} ${item.removed ? 'removed' : ''}`}
            onClick={() => onSelect(item.pageNumber)}
          >
            <span className="rail-thumb-frame">
              <span
                style={item.rotation ? {
                  display: 'block',
                  transform: `rotate(${item.rotation}deg)${item.rotation === 90 || item.rotation === 270 ? ' scale(0.72)' : ''}`,
                  transformOrigin: 'center center',
                } : undefined}
              >
                <PdfThumbnail file={file} pageNumber={item.pageNumber} width={96} alt={`Thumbnail for page ${item.pageNumber}`} />
              </span>
              {item.badge && <span className={`rail-badge ${item.badgeTone ?? ''}`}>{item.badge}</span>}
            </span>
            <span className="tabular">{item.label ?? `Page ${item.pageNumber}`}</span>
          </button>
        );
      })}
    </div>
  );
}
