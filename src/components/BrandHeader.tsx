import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ShieldCheck } from 'lucide-react';
import { catalog, categories, type Category } from '../ui/toolCatalog';
import { ToolBadge } from './ToolIcon';

export function Logo() {
  return (
    <span className="brand" aria-label="Paperlane home">
      <span className="brand-mark"><span /></span>
      <span>paperlane<span className="brand-period">.</span></span>
    </span>
  );
}

const TOP_NAV_TOOLS = [
  { id: 'merge', label: 'Merge PDF' },
  { id: 'split', label: 'Split PDF' },
  { id: 'compress', label: 'Compress PDF' },
  { id: 'edit', label: 'Edit PDF' },
] as const;

const CONVERT_CATEGORIES: Category[] = ['Convert to PDF', 'Convert from PDF'];

export function BrandHeader({
  onBackHome,
  onOpenTool,
}: {
  onBackHome: () => void;
  onOpenTool: (id: string) => void;
}) {
  const [openMenu, setOpenMenu] = useState<'convert' | 'all' | null>(null);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenu(null);
    };
    const onPointerDown = (event: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
    };
  }, [openMenu]);

  function handleSelect(id: string) {
    setOpenMenu(null);
    onOpenTool(id);
  }

  return (
    <header className="site-header" ref={headerRef}>
      <div className="container header-inner">
        <button type="button" className="brand-button" onClick={() => { setOpenMenu(null); onBackHome(); }}>
          <Logo />
        </button>

        <nav aria-label="Primary">
          {TOP_NAV_TOOLS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="nav-item-btn"
              aria-label={`Open ${item.label}`}
              onClick={() => handleSelect(item.id)}
            >
              {item.label}
            </button>
          ))}

          <button
            type="button"
            className={`nav-item-btn has-menu ${openMenu === 'convert' ? 'open' : ''}`}
            aria-expanded={openMenu === 'convert'}
            aria-controls="convert-tools-menu"
            onClick={() => setOpenMenu((current) => (current === 'convert' ? null : 'convert'))}
          >
            Convert PDF <ChevronDown size={14} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={`nav-item-btn has-menu all-tools-trigger ${openMenu === 'all' ? 'open' : ''}`}
            aria-expanded={openMenu === 'all'}
            aria-controls="all-tools-mega-menu"
            onClick={() => setOpenMenu((current) => (current === 'all' ? null : 'all'))}
          >
            All PDF tools <ChevronDown size={14} aria-hidden="true" />
          </button>
        </nav>

        <span className="header-private">
          <ShieldCheck size={16} aria-hidden="true" /> Browser-only
        </span>
      </div>

      {openMenu === 'convert' && (
        <div id="convert-tools-menu" className="mega-dropdown-backdrop">
          <div className="container">
            <div className="mega-dropdown mega-dropdown-compact" role="region" aria-label="Convert PDF tools">
              {CONVERT_CATEGORIES.map((category) => (
                <div key={category} className="mega-col">
                  <p className="mega-col-title">{category}</p>
                  <ul>
                    {catalog.filter((t) => t.category === category).map((tool) => (
                      <li key={tool.id}>
                        <button type="button" className="mega-tool-link" onClick={() => handleSelect(tool.id)}>
                          <ToolBadge toolId={tool.id} category={tool.category} size={15} compact />
                          <span>{tool.title}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {openMenu === 'all' && (
        <div id="all-tools-mega-menu" className="mega-dropdown-backdrop">
          <div className="container">
            <div className="mega-dropdown" role="region" aria-label="All PDF tools menu">
              {categories.map((category) => (
                <div key={category} className="mega-col">
                  <p className="mega-col-title">{category}</p>
                  <ul>
                    {catalog.filter((t) => t.category === category).map((tool) => (
                      <li key={tool.id}>
                        <button type="button" className="mega-tool-link" onClick={() => handleSelect(tool.id)}>
                          <ToolBadge toolId={tool.id} category={tool.category} size={15} compact />
                          <span>{tool.title}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
