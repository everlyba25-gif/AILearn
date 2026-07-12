import pool from '../../lib/db';
import type { Book, CoverageResult } from './book.models';

/**
 * Checks the coverage of a book's spine against the documents in its knowledge bases.
 * Returns the coverage results per chapter.
 */
export async function checkBookKbCoverage(book: Book): Promise<CoverageResult[]> {
  const results: CoverageResult[] = [];
  const kbs = book.knowledge_bases || [];

  if (kbs.length === 0) {
    // If no knowledge bases, all chapters have 0% coverage.
    return book.spine.chapters.map((ch) => ({
      chapterId: ch.id,
      chapterTitle: ch.title,
      coverageScore: 0,
      lowCoverage: true,
      missingKeywords: [],
    }));
  }

  let documentTexts: string[] = [];
  try {
    // Query pg database to get contents of the documents.
    const query = `
      SELECT content FROM documents 
      WHERE project_id = ANY($1::int[]) 
         OR id = ANY($2::int[])
    `;
    const numericIds = kbs.map(id => parseInt(id, 10)).filter(id => !isNaN(id));
    if (numericIds.length > 0) {
      const { rows } = await pool.query(query, [numericIds, numericIds]);
      documentTexts = rows.map((r) => String(r.content || ''));
    }
  } catch (err) {
    console.warn('[KbHealth] Failed to load documents from database, performing fallback matching:', err);
  }

  const mergedDocText = documentTexts.join(' ').toLowerCase();

  for (const ch of book.spine.chapters) {
    // Collect terms to check: keywords from the title and learning objectives.
    const terms = [
      ...ch.title.split(/\s+/),
      ...ch.learning_objectives.flatMap((o) => o.split(/\s+/)),
    ]
      .map((w) => w.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, '').trim().toLowerCase())
      .filter((w) => w.length > 3);

    if (terms.length === 0) {
      results.push({
        chapterId: ch.id,
        chapterTitle: ch.title,
        coverageScore: 100,
        lowCoverage: false,
        missingKeywords: [],
      });
      continue;
    }

    const missing: string[] = [];
    let matches = 0;
    const uniqueTerms = Array.from(new Set(terms));

    for (const t of uniqueTerms) {
      if (mergedDocText.includes(t)) {
        matches++;
      } else {
        missing.push(t);
      }
    }

    const coverageScore = Math.round((matches / uniqueTerms.length) * 100);
    const lowCoverage = coverageScore < 40;

    results.push({
      chapterId: ch.id,
      chapterTitle: ch.title,
      coverageScore,
      lowCoverage,
      missingKeywords: missing.slice(0, 5),
    });
  }

  return results;
}
