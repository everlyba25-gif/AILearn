/**
 * Minimal, dependency-free YAML-frontmatter parser/writer.
 *
 * Tutor Soul personality files are stored as Markdown (`.md`) so users can edit
 * them comfortably. Each file has a YAML frontmatter block (the machine fields:
 * id/name/system_prompt/memory_path/...) followed by a Markdown body (a friendly
 * human description of the tutor). This module isolates the frontmatter I/O so
 * the rest of the module only deals with `SoulConfig` objects.
 *
 * Supported frontmatter values are limited to strings / numbers / booleans /
 * null — sufficient for soul metadata and avoids pulling in a full YAML parser.
 */

const FENCE = '---';

export interface FrontmatterResult {
  data: Record<string, unknown>;
  body: string;
}

/** Parse a `---\nkey: value\n---\nbody` document. Returns empty data if no fence. */
export function parseFrontmatter(raw: string): FrontmatterResult {
  const text = raw.startsWith('﻿') ? raw.slice(1) : raw;
  const lines = text.split(/\r?\n/);
  if (lines[0]?.trim() !== FENCE) {
    return { data: {}, body: raw };
  }

  // Find the closing fence on its own line.
  let end = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i]?.trim() === FENCE) {
      end = i;
      break;
    }
  }
  if (end === -1) {
    return { data: {}, body: raw };
  }

  const data: Record<string, unknown> = {};
  for (let i = 1; i < end; i++) {
    const line = lines[i];
    if (!line || line.trim() === '') continue;
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim();
    let value = line.slice(colon + 1).trim();
    if (value === '') {
      data[key] = '';
      continue;
    }
    // Strip surrounding quotes if present.
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1).replace(/\\"/g, '"').replace(/\\'/g, "'");
    }
    data[key] = value;
  }

  const body = lines.slice(end + 1).join('\n').replace(/^\n+/, '').replace(/\s+$/, '');
  return { data, body };
}

/** Serialize a flat record + markdown body back into a frontmatter document. */
export function serializeFrontmatter(
  data: Record<string, unknown>,
  body: string
): string {
  const lines: string[] = [FENCE];
  for (const [key, value] of Object.entries(data)) {
    const str = value === undefined || value === null ? '' : String(value);
    // Quote values that contain ':' or would be ambiguous, to keep parsing safe.
    const needsQuote = /[:#\n]/.test(str) || str === '';
    lines.push(`${key}: ${needsQuote ? `"${str.replace(/"/g, '\\"')}"` : str}`);
  }
  lines.push(FENCE);
  const trimmedBody = body.replace(/^\n+/, '').replace(/\s+$/, '');
  return `${lines.join('\n')}\n\n${trimmedBody}\n`;
}
