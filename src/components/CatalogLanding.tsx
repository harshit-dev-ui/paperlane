import { useMemo, useState } from 'react';
import { ArrowRight, Layers3, Pencil, Search, ShieldCheck } from 'lucide-react';
import { supportedTools, type ToolId } from '../pdf/api';
import { catalog, categories, type CatalogTool, type Category } from '../ui/toolCatalog';
import { ToolBadge } from './ToolIcon';

function ToolCard({ tool, onOpen }: { tool: CatalogTool; onOpen: (id: string) => void }) {
  const ready = supportedTools.includes(tool.id as ToolId);
  return (
    <button
      type="button"
      className="tool-box-card"
      onClick={() => onOpen(tool.id)}
      aria-label={`${tool.title}, ${ready ? 'ready to use' : 'planned'}`}
    >
      <div className="tool-box-head">
        <ToolBadge toolId={tool.id} category={tool.category} size={22} />
        {!ready && <span className="status-label planned">Planned</span>}
      </div>
      <strong className="tool-box-title">{tool.title}</strong>
      <span className="tool-box-desc">{tool.description}</span>
    </button>
  );
}

export function CatalogLanding({ onOpen }: { onOpen: (id: string) => void }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<Category | 'All tools'>('All tools');
  const [showPlanned, setShowPlanned] = useState(false);

  const normalized = search.trim().toLowerCase();
  const visible = useMemo(
    () =>
      catalog.filter(
        (tool) =>
          (category === 'All tools' || tool.category === category) &&
          (showPlanned || supportedTools.includes(tool.id as ToolId)) &&
          (!normalized || `${tool.title} ${tool.description} ${tool.category}`.toLowerCase().includes(normalized)),
      ),
    [category, normalized, showPlanned],
  );

  return (
    <main id="tools" className="container catalog-main">
      <section className="landing-banner" aria-labelledby="hero-title">
        <div className="landing-banner-copy">
          <h1 id="hero-title">Every tool you need to work with PDFs, live in your browser.</h1>
          <p>Edit text, insert draggable fields, merge, split, compress, and convert documents locally — nothing is uploaded.</p>
        </div>
        <div className="landing-banner-actions">
          <button type="button" className="intro-primary-cta" onClick={() => onOpen('edit')}>
            <Pencil size={16} aria-hidden="true" /> Open PDF Editor
          </button>
          <button type="button" className="intro-secondary-cta" onClick={() => onOpen('merge')} aria-label="Start merging PDFs">
            <Layers3 size={16} aria-hidden="true" /> Merge PDFs <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      </section>

      <div className="catalog-layout">
        <aside className="catalog-sidebar" aria-label="Tool categories">
          <div className="sidebar-section">
            <p className="sidebar-title">Categories</p>
            <div className="category-filter" role="group" aria-label="Filter PDF tools by category">
              {(['All tools', ...categories] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`filter-chip ${category === item ? 'active' : ''}`}
                  onClick={() => setCategory(item)}
                  aria-pressed={category === item}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="sidebar-note">
            <ShieldCheck size={18} aria-hidden="true" />
            <span>Files stay on your device. Zero server uploads.</span>
          </div>
        </aside>

        <section className="catalog-content" aria-labelledby="catalog-title">
          <div className="catalog-toolbar">
            <div className="section-heading">
              <div>
                <h2 id="catalog-title">{category === 'All tools' ? 'Choose a tool' : category}</h2>
                <p>{showPlanned ? 'Available now and upcoming tools' : 'Ready to use in your browser'}</p>
              </div>
              <span className="tool-count tabular">{visible.length} {visible.length === 1 ? 'tool' : 'tools'}</span>
            </div>

            <label className="catalog-search">
              <Search size={18} aria-hidden="true" />
              <span className="sr-only">Search PDF tools</span>
              <input
                type="search"
                placeholder="Search tools, e.g. edit, split, or watermark"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
          </div>

          {visible.length ? (
            <div className="tool-boxes-grid">
              {visible.map((tool) => (
                <ToolCard key={tool.id} tool={tool} onOpen={onOpen} />
              ))}
            </div>
          ) : (
            <div className="empty-search">
              <Search size={26} />
              <h3>No matching tools</h3>
              <p>Try a different search or category.</p>
              <button type="button" className="text-button" onClick={() => { setSearch(''); setCategory('All tools'); }}>
                Clear filters
              </button>
            </div>
          )}

          <button
            type="button"
            className="planned-toggle"
            onClick={() => setShowPlanned((current) => !current)}
            aria-expanded={showPlanned}
          >
            {showPlanned ? 'Show ready tools only' : 'Explore upcoming tools'}
            <span aria-hidden="true">{showPlanned ? '−' : '+'}</span>
          </button>
        </section>
      </div>
    </main>
  );
}
