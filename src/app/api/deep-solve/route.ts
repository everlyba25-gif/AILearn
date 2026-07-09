import { NextRequest, NextResponse } from 'next/server';
import { runDeepSolve, type DeepSolveResult } from '@/services/deep-solve.service';
import { poledocService } from '@/services/poledoc.service';
import pool from '@/lib/db';
import { updateUserMemory } from '@/services/memory.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Deep Solve endpoint: runs the Plan -> Investigate -> Solve -> Verify pipeline
 * and streams each completed step (with its citations) as an SSE event.
 */
export async function POST(req: NextRequest) {
  try {
    const {
      problem,
      mode,
      projectId,
      documentId,
      topicId,
      sessionId,
    } = await req.json();

    if (!problem || typeof problem !== 'string') {
      return NextResponse.json({ error: 'Problem is required' }, { status: 400 });
    }

    // 1. Optional RAG retrieval for citations / investigate context
    let ragSources: any = null;
    let ragContext = '';
    if (projectId) {
      try {
        let allowedDocumentIds: number[] | undefined = undefined;
        if (documentId) {
          allowedDocumentIds = [parseInt(documentId, 10)];
        } else if (topicId) {
          const numericTopicId = parseInt(topicId, 10);
          if (!isNaN(numericTopicId)) {
            const topicRows = await pool.query(
              `WITH RECURSIVE child_topics AS (
                 SELECT id FROM topics WHERE id = $1
                 UNION ALL
                 SELECT t.id FROM topics t JOIN child_topics c ON t.parent_id = c.id
               )
               SELECT id FROM child_topics`,
              [numericTopicId]
            );
            const topicIds = topicRows.rows.map((r: any) => r.id);
            if (topicIds.length > 0) {
              const docRows = await pool.query(
                `SELECT id FROM documents WHERE topic_id = ANY($1)`,
                [topicIds]
              );
              allowedDocumentIds = docRows.rows.map((r: any) => r.id);
            }
          }
        }

        const ragResult = await poledocService.query(projectId, problem, allowedDocumentIds);
        if (ragResult && ragResult.sources) {
          ragSources = ragResult.sources;
          ragContext = ragResult.sources.map((s) => s.content).join('\n\n');
        }
      } catch (err) {
        console.error('[DeepSolve RAG Error]', err);
      }
    }

    // 2. Persist user message if a session exists
    if (sessionId) {
      const sessId = parseInt(sessionId, 10);
      if (!isNaN(sessId)) {
        try {
          await pool.query(
            'INSERT INTO tutor_messages (session_id, role, content) VALUES ($1, $2, $3)',
            [sessId, 'user', problem]
          );
          await pool.query('UPDATE tutor_sessions SET updated_at = NOW() WHERE id = $1', [sessId]);
        } catch (err) {
          console.error('[DeepSolve DB Error]', err);
        }
      }
    }

    // 3. Run the pipeline
    const result: DeepSolveResult = await runDeepSolve(problem, ragSources);

    // 4. Stream each completed step
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const steps = [result.plan, result.investigate, result.solve, result.verify];
        for (const step of steps) {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ step })}\n\n`)
          );
        }

        // Persist the final assistant message (the solve step carries the answer)
        if (sessionId) {
          const sessId = parseInt(sessionId, 10);
          if (!isNaN(sessId)) {
            try {
              await pool.query(
                'INSERT INTO tutor_messages (session_id, role, content, source) VALUES ($1, $2, $3, $4)',
                [sessId, 'assistant', result.solve.content, 'deep-solve']
              );

              // Persist learner memory in background (fail-soft — never breaks solve).
              try {
                const exchange = [
                  `User: ${problem}`,
                  `Assistant: ${result.solve.content}`,
                ].join('\n\n');
                await updateUserMemory(1, exchange, mode);
              } catch (memErr) {
                console.warn('[Memory] end-of-session update skipped:', memErr);
              }
            } catch (err) {
              console.error('[DeepSolve DB Save Error]', err);
            }
          }
        }

        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify({ done: true, full: result })}\n\n`)
        );
        controller.close();
      },
    });

    return new NextResponse(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
      },
    });
  } catch (error: any) {
    console.error('[API DeepSolve Error]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
