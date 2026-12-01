import { useEffect, useState } from 'react';
import { BrandHeader, Logo } from './components/BrandHeader';
import { CatalogLanding } from './components/CatalogLanding';
import { ToolWorkspace } from './components/ToolWorkspace';
import { catalog } from './ui/toolCatalog';

function readToolFromHash(): string | null {
  const match = window.location.hash.match(/^#\/tool\/([^/]+)$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

export default function App() {
  const [toolId, setToolId] = useState<string | null>(readToolFromHash);
  const [handoff, setHandoff] = useState<{ targetId: string; file: File } | null>(null);

  useEffect(() => {
    const listener = () => setToolId(readToolFromHash());
    window.addEventListener('hashchange', listener);
    return () => window.removeEventListener('hashchange', listener);
  }, []);

  const tool = catalog.find((entry) => entry.id === toolId);

  function openTool(id: string) {
    setToolId(id);
    window.location.hash = `/tool/${encodeURIComponent(id)}`;
    window.scrollTo(0, 0);
  }

  function backToTools() {
    setHandoff(null);
    setToolId(null);
    window.location.hash = '';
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
