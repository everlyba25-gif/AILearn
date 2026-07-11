/**
 * Co-Writer EditAgent API — Task 2 of the Co-Writer feature.
 *
 * POST /api/co-writer/edit
 * Body: {
 *   text, instruction?, action: 'rewrite'|'shorten'|'expand',
 *   source?: 'rag'|'web', projectId?, documentIds?, kb_name?
 * }
 * Returns a streamed SSE response: `data: { edited_text }` chunk, terminated by
 * `data: { operation_id }` once complete.
 *
 * The EditAgent calls the shared `ai` adapter (same LLM as the rest of AILearn)
 * with a system prompt that constrains the model to emit ONLY the edited text
 * for the requested action — nothing else — so the client can diff it directly.
 *
 * Grounding (#1): when `source` is 'rag' (with a `projectId`) or 'web', the
 * route fetches real context (Poledoc RAG / web search) and injects it into the
 * user prompt as "Reference Context". Fail-soft: any retrieval error is logged
 * and the edit proceeds without context.
 *
 * Output cleanup (#5): the full LLM output is buffered, a single surrounding
 * markdown fence is stripped (ported from DeepTutor's _strip_markdown_fence),
 * then the cleaned text is streamed — so the diff never contains fence markers.
 */

import { NextRequest } from 'next/server';
import { ai } from '@/lib/ai/ai-adapter';
import { poledocService } from '@/services/poledoc.service';
import { runWebSearch } from '@/services/web-search.service';
import { coWriterStorage, type CoWriterOp } from '@/services/co-writer-storage.service';
import { randomUUID } from 'crypto';

export const runtime = 'nodejs';

export type EditAction = 'rewrite' | 'shorten' | 'expand';

export interface EditRequest {
  text: string;
  instruction?: string;
  action: EditAction;
  source?: 'rag' | 'web';
  /** Poledoc project id — required for RAG grounding. */
  projectId?: number;
  /** Optional document filter for RAG grounding. */
  documentIds?: number[];
  kb_name?: string;
  /** Optional document id to tag the operation in history (item #4). */
  docId?: string;
}

const ACTION_GUIDANCE: Record<EditAction, string> = {
  rewrite:
    'Rewrite the passage to improve clarity, flow and academic precision while preserving its meaning and all facts. Keep the same language as the input.',
  shorten:
    'Condense the passage to its essential meaning. Remove redundancy and filler. Keep all key facts. Output strictly shorter than the input.',
  expand:
    'Expand the passage with additional relevant detail, examples and explanation. Keep the same language and tone. Output strictly longer than the input.',
};

/**
 * Strip a single surrounding markdown code fence from LLM output, e.g.:
 *   ```markdown\n<text>\n```   →   <text>
 * Ported from DeepTutor's `_strip_markdown_fence`. Pure + unit-tested.
 */
export function stripMarkdownFence(text: string): string {
  const cleaned = text.trim();
  if (cleaned.startsWith('```') && cleaned.endsWith('```')) {
    const lines = cleaned.split('\n');
    if (lines.length >= 3) {
      return lines.slice(1, -1).join('\n').trim();
    }
  }
  return cleaned;
}

/** Build the system prompt for an edit operation (pure, unit-tested). */
export function buildEditSystemPrompt(req: EditRequest): string {
  const guidance = ACTION_GUIDANCE[req.action] ?? ACTION_GUIDANCE.rewrite;
  const sourceNote =
    req.source === 'rag'
      ? '\nUse the provided knowledge-base context to ground the edit.'
      : req.source === 'web'
        ? '\nYou may draw on general web knowledge to enrich the edit.'
        : '';
  const instr = req.instruction ? `\nUser instruction: ${req.instruction}` : '';
  return [
    'You are an expert co-writer editing a Markdown passage.',
    guidance + sourceNote + instr,
    'OUTPUT RULE: Respond with ONLY the edited passage as plain Markdown. Do NOT wrap it in code fences, do NOT add commentary, headings or explanations before/after it.',
  ].join('\n');
}

/**
 * Fetch grounding context for the edit. Returns the joined context text and a
 * short label, or empty strings if no source was requested / retrieval failed.
 * Fail-soft: any error is logged and an empty context is returned.
 */
async function fetchGroundingContext(req: EditRequest): Promise<{ context: string; label: string }> {
  if (req.source === 'rag') {
    if (req.projectId == null) return { context: '', label: '' };
    try {
      const rag = await poledocService.query(
        req.projectId,
        req.instruction?.trim() || req.text,
        req.documentIds,
      );
      if (rag?.sources?.length) {
        return {
          context: rag.sources.map((s) => s.content).join('\n\n'),
          label: 'Knowledge Base',
        };
      }
    } catch (err) {
      console.error('[co-writer RAG retrieval failed, continuing without context]', err);
    }
    return { context: '', label: '' };
  }

  if (req.source === 'web') {
    try {
      const web = await runWebSearch(req.instruction?.trim() || req.text, { limit: 5, extract: true });
      const parts: string[] = [
        ...web.results.map((r) => `- ${r.title} (${r.url}): ${r.snippet}`),
        ...web.contents
          .filter((c) => c.content)
          .map((c) => `Content from ${c.url}:\n${c.content}`),
      ];
      if (parts.length) {
        return { context: parts.join('\n\n'), label: 'Web' };
      }
    } catch (err) {
      console.error('[co-writer web search failed, continuing without context]', err);
    }
    return { context: '', label: '' };
  }

  return { context: '', label: '' };
}

export async function POST(req: NextRequest) {
  let body: Partial<EditRequest>;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { text, instruction, action, source, projectId, documentIds, kb_name, docId } = body as EditRequest;
  if (typeof text !== 'string' || !text.trim()) {
    return new Response(JSON.stringify({ error: '`text` is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }
  if (!['rewrite', 'shorten', 'expand'].includes(action)) {
    return new Response(
      JSON.stringify({ error: '`action` must be rewrite | shorten | expand' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } },
    );
  }

  const operation_id = randomUUID();
  const systemPrompt = buildEditSystemPrompt({ text, instruction, action, source, kb_name });

  // Fetch grounding context (fail-soft) and inject it into the user prompt.
  const { context, label } = await fetchGroundingContext({ text, instruction, action, source, projectId, documentIds, kb_name });
  const userContent = context
    ? `Reference Context (${label}):\n${context}\n\n${text}`
    : text;

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (obj: unknown) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));

      try {
        const llmStream = await ai.generateStream([{ role: 'user', content: userContent }], systemPrompt);
        const reader = llmStream.getReader();

        // Buffer the full output so we can strip a surrounding fence (#5)
        // before the client diffs it.
        let full = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          full += value;
        }

        const edited = stripMarkdownFence(full);
        send({ edited_text: edited });

        // Record the operation for history (item #4). Fail-soft inside storage.
        const op: CoWriterOp = {
          operation_id,
          doc_id: docId ?? null,
          action,
          source: source ?? null,
          instruction: instruction ?? null,
          original: text,
          edited,
          created_at: new Date().toISOString(),
        };
        await coWriterStorage.recordOperation(op);

        send({ operation_id, done: true });
      } catch (err) {
        send({ error: err instanceof Error ? err.message : 'Edit failed' });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
