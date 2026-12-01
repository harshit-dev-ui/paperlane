// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { sanitizeLocalHtml } from './htmlToPdf';

describe('local HTML intake', () => {
  it('removes active content and external resources before rendering', () => {
    const safe = sanitizeLocalHtml('<h1>Hello</h1><script>alert(1)</script><img src="https://example.com/track"><a href="https://example.com">link</a><p style="background:url(https://example.com/x)">Text</p>');
    expect(safe.innerHTML).toContain('Hello');
    expect(safe.innerHTML).toContain('Text');
    expect(safe.querySelector('script')).toBeNull();
    expect(safe.querySelector('img')).toBeNull();
    expect(safe.querySelector('a')?.getAttribute('href')).toBeNull();
    expect(safe.querySelector('[style]')).toBeNull();
  });

  it('rejects empty and non-HTML documents', () => {
    expect(() => sanitizeLocalHtml('<script>bad()</script>')).toThrow(/visible content/i);
    expect(() => sanitizeLocalHtml('')).toThrow(/visible content/i);
  });
});
