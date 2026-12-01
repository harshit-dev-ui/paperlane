import { useEffect, useRef, useState } from 'react';
import { renderPdfPage } from '../pdf/api';

const thumbnailCache = new WeakMap<File, Map<string, Promise<Blob>>>();
const renderQueue: Array<() => void> = [];
let activeRenders = 0;

function pumpQueue() {
  while (activeRenders < 3 && renderQueue.length) {
    const task = renderQueue.shift()!;
    activeRenders++;
    task();
  }
}

function queuedThumbnail(file: File, pageNumber: number, width: number): Promise<Blob> {
  let pages = thumbnailCache.get(file);
  if (!pages) { pages = new Map(); thumbnailCache.set(file, pages); }
  const key = `${pageNumber}:${width}`;
  const existing = pages.get(key);
  if (existing) return existing;
  const promise = new Promise<Blob>((resolve, reject) => {
    renderQueue.push(() => {
      renderPdfPage(file, pageNumber, width).then(resolve, reject).finally(() => {
        activeRenders--;
        pumpQueue();
      });
    });
    pumpQueue();
  });
  pages.set(key, promise);
  return promise;
}

export function PdfThumbnail({ file, pageNumber, width = 122, alt }: { file: File; pageNumber: number; width?: number; alt?: string }) {
  const [url, setUrl] = useState<string>();
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } }, { rootMargin: '180px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    let objectUrl: string | undefined;
    setUrl(undefined);
    setFailed(false);
    queuedThumbnail(file, pageNumber, width)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [file, pageNumber, width, visible]);

  return <div className="thumbnail" ref={ref} style={{ width }}>
    {url ? <img src={url} alt={alt ?? `Page ${pageNumber} preview`} draggable={false} onDragStart={(event) => event.preventDefault()} /> : <span>{failed ? 'Preview unavailable' : 'Loading preview…'}</span>}
  </div>;
}
