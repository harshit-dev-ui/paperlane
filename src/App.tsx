import { useEffect, useState } from 'react';
import { BrandHeader, Logo } from './components/BrandHeader';
import { CatalogLanding } from './components/CatalogLanding';
import { ToolWorkspace } from './components/ToolWorkspace';
import { applyDocumentSeo } from './ui/seo';
import { catalog } from './ui/toolCatalog';

function readToolFromLocation(): string | null {
  const hashMatch = window.location.hash.match(/^#\/tool\/([^/]+)$/);
  if (hashMatch) {
    try {
      return decodeURIComponent(hashMatch[1]);
    } catch {
      return null;
    }
  }
  const pathMatch = window.location.pathname.match(/^\/tool\/([^/]+)\/?$/);
  if (pathMatch) {
    try {
      return decodeURIComponent(pathMatch[1]);
    } catch {
      return null;
    }
  }
  return null;
}

export default function App() {
  const [toolId, setToolId] = useState<string | null>(readToolFromLocation);
  const [handoff, setHandoff] = useState<{ targetId: string; file: File } | null>(null);

  useEffect(() => {
    const listener = () => setToolId(readToolFromLocation());
    window.addEventListener('hashchange', listener);
    window.addEventListener('popstate', listener);
    return () => {
      window.removeEventListener('hashchange', listener);
      window.removeEventListener('popstate', listener);
    };
  }, []);

  const tool = catalog.find((entry) => entry.id === toolId);

  useEffect(() => {
    applyDocumentSeo(tool);
  }, [tool]);

  function openTool(id: string) {
    setToolId(id);
    window.history.pushState({}, '', `/tool/${encodeURIComponent(id)}`);
    window.scrollTo(0, 0);
  }

  function backToTools() {
    setHandoff(null);
    setToolId(null);
    window.history.pushState({}, '', '/');
    window.scrollTo(0, 0);
  }

  function handleHandoff(targetId: string, file: File) {
    setHandoff({ targetId, file });
    openTool(targetId);
  }

  return (
    <div className={`site-shell ${tool ? 'tool-shell' : ''}`}>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      {!tool && <BrandHeader onBackHome={backToTools} onOpenTool={openTool} />}
      <div id="main-content">
        {tool ? (
          <ToolWorkspace
            key={tool.id}
            tool={tool}
            initialFile={handoff?.targetId === tool.id ? handoff.file : null}
            onConsumeInitialFile={() => setHandoff(null)}
            onBack={backToTools}
            onHandoff={handleHandoff}
          />
        ) : (
          <CatalogLanding onOpen={openTool} />
        )}
      </div>
      {!tool && (
        <footer className="site-footer">
          <div className="container footer-inner">
            <Logo />
            <p>Made for documents that stay yours.</p>
            <span>Local PDF studio · Browser-only</span>
          </div>
        </footer>
      )}
    </div>
  );
}
