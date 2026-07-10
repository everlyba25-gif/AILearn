/**
 * Co-Writer EditAgent API — Task 2 of the Co-Writer feature.
 *
 * POST /api/co-writer/edit
 * Body: { text, instruction?, action: 'rewrite'|'shorten'|'expand', source?: 'rag'|'web', kb_name? }
 * Returns a streamed SSE response: `data: { edited_text }` chunks, terminated by
 * `data: { operation_id }` once complete.
 *
 * The EditAgent calls the shared `ai` adapter (same LLM as the rest of AILearn)
 * with a system prompt that constrains the model to emit ONLY the edited text
 * for the requested action — nothing else — so the client can diff it directly.
 */

import { NextRequest } from 'next/server';
import { ai } from '@/lib/ai/ai-adapter';
import { randomUUID } from 'crypto';

export const runtime = 'nodejs';

export type EditAction = 'rewrite' | 'shorten' | 'expand';

export interface EditRequest {
  text: string;
  instruction?: string;
  action: EditAction;
  source?: 'rag' | 'web';
  kb_name?: string;
}

const ACTION_GUIDANCE: Record<EditAction, string> = {
  rewrite:
    'Rewrite the passage to improve clarity, flow and academic precision while preserving its meaning and all facts. Keep the same language as the input.',
  shorten:
    'Condense the passage to its essential meaning. Remove redundancy and filler. Keep all key facts. Output strictly shorter than the input.',
  expand:
    'Expand the passage with additional relevant detail, examples and explanation. Keep the same language and tone. Output strictly longer than the input.',
};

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

  const { text, instruction, action, source, kb_name } = body as EditRequest;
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

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const send = (obj: unknown) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));

      try {
        const llmStream = await ai.generateStream([{ role: 'user', content: text }], systemPrompt);
        const reader = llmStream.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          send({ edited_text: value });
        }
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
