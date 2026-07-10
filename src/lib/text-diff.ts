/**
 * Tiny word-level text diff used by SurgicalEdit to highlight changes between
 * the original selection and the AI-edited text. Pure + dependency-free so it is
 * unit-testable without a DOM.
 */

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Split into words + whitespace tokens so diffing preserves spacing. */
function tokenize(s: string): string[] {
  return s.split(/(\s+)/);
}

export interface WordDiff {
  original: string;
  edited: string;
}

/** Produce HTML where removed words are struck-through red and added words green. */
export function renderWordDiff(original: string, edited: string): WordDiff {
  const a = tokenize(original);
  const b = tokenize(edited);
  const setB = new Set(b.filter((w) => w.trim()));
  const originalHtml = a
    .map((w) =>
      w.trim() && !setB.has(w)
        ? `<span class="diff-removed">${esc(w)}</span>`
        : esc(w),
    )
    .join('');
  const setA = new Set(a.filter((w) => w.trim()));
  const editedHtml = b
    .map((w) =>
      w.trim() && !setA.has(w) ? `<span class="diff-added">${esc(w)}</span>` : esc(w),
    )
    .join('');
  return { original: originalHtml, edited: editedHtml };
}
