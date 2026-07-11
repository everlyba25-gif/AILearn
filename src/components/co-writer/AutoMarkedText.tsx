'use client';

import { useEffect, useRef } from 'react';
import { annotate } from 'rough-notation';

/**
 * Renders auto-marked text. The `/api/co-writer/automark` API returns the
 * original Markdown with `<span data-rough-notation="<type>">…</span>` wrappers
 * inserted around key phrases. We render that HTML, then walk the spans and call
 * `rough-notation`'s `annotate()` to draw the visual underline/box/highlight.
 *
 * The source doc content is NEVER overwritten — this component only renders the
 * marked copy alongside the editor.
 */
export function AutoMarkedText({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const spans = Array.from(root.querySelectorAll<HTMLElement>('[data-rough-notation]'));
    const created = spans.map((el) =>
      annotate(el, {
        type: (el.dataset.roughNotation as any) || 'highlight',
        multiline: true,
        padding: 2,
      }),
    );
    return () => created.forEach((a) => a.remove());
  }, [html]);

  return (
    <div
      ref={ref}
      className="markdown-body"
      style={{ padding: '8px 4px', lineHeight: 1.7 }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
