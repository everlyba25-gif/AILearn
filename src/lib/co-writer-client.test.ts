import { describe, it, expect, vi, beforeEach } from 'vitest';
import { coWriterClient } from './co-writer-client';

/** Build a fake SSE Response whose body yields the given events. */
function fakeSSEResponse(events: object[]): Response {
  const text = events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });
  return new Response(stream, { status: 200 });
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('coWriterClient.edit (SSE streaming, Task 2)', () => {
  it('accumulates edited_text chunks and returns operation_id', async () => {
    const chunks: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        fakeSSEResponse([
          { edited_text: 'The ' },
          { edited_text: 'quick ' },
          { edited_text: 'fox.' },
          { operation_id: 'op-123', done: true },
        ]),
      ),
    );

    const result = await coWriterClient.edit(
      { text: 'The slow fox.', action: 'rewrite' },
      (chunk) => chunks.push(chunk),
    );

    expect(chunks.join('')).toBe('The quick fox.');
    expect(result.operation_id).toBe('op-123');
  });

  it('throws when the stream carries an error event', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(fakeSSEResponse([{ error: 'boom' }])),
    );
    await expect(
      coWriterClient.edit({ text: 'x', action: 'expand' }, () => {}),
    ).rejects.toThrow('boom');
  });
});
