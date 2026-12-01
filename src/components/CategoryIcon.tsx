import type { ReactNode } from 'react';
import type { Category } from '../ui/toolCatalog';

const shape: Record<Category, ReactNode> = {
  'Organize PDF': <><rect x="4" y="5" width="11" height="14" rx="2"/><path d="M9 2h10a2 2 0 0 1 2 2v13"/><path d="M7 9h5M7 13h5"/></>,
  'Optimize PDF': <><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/><circle cx="12" cy="12" r="4"/></>,
  'Convert to PDF': <><path d="M4 4h9l6 6v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M13 4v6h6M8 15h8M12 12v7"/></>,
  'Convert from PDF': <><path d="M4 4h9l6 6v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"/><path d="M13 4v6h6M8 15h8M12 19v-7"/></>,
  'Edit PDF': <><path d="M4 20h16M6 17l10-10 3 3-10 10H6zM14 9l3 3"/><path d="m16 4 1-1 4 4-1 1"/></>,
  'PDF security': <><path d="M12 2 4 5v6c0 5 3.5 8.5 8 11 4.5-2.5 8-6 8-11V5z"/><path d="m9 12 2 2 4-4"/></>,
};

export function CategoryIcon({ category, size = 24 }: { category: Category; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{shape[category]}</svg>;
}
