import { NextRequest, NextResponse } from 'next/server';
import { aiServerService } from '@/services/ai.service.server';
import { poledocService } from '@/services/poledoc.service';
import pool from '@/lib/db';
import { updateUserMemory } from '@/services/memory.service';
import { routeIntent } from '@/services/agent/intent-router';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const { messages, mode, soulId, projectId, documentId, topicId, sessionId, cardContext } = await req.json();

    const lastMessage = messages[messages.length - 1]?.content || '';

    // Automatically route intent if mode is auto, chat or not specified
    let activeMode = mode;
    if (!mode || mode === 'auto' || mode === 'chat') {
      activeMode = await routeIntent(lastMessage, messages || []);
    }

    // 1. Fetch RAG Context if projectId is present
    let ragContext = '';
    if (projectId) {
      try {
        let allowedDocumentIds: number[] | undefined = undefined;

        if (documentId) {
          allowedDocumentIds = [parseInt(documentId, 10)];
        } else if (topicId) {
          const numericTopicId = parseInt(topicId, 10);
          if (!isNaN(numericTopicId)) {
            // Fetch all child topics/folders recursively
            const topicRows = await pool.query(
              `WITH RECURSIVE child_topics AS (
                 SELECT id FROM topics WHERE id = $1
                 UNION ALL
                 SELECT t.id FROM topics t JOIN child_topics c ON t.parent_id = c.id
               )
               SELECT id FROM child_topics`,
              [numericTopicId]
            );
            const topicIds = topicRows.rows.map(r => r.id);

            if (topicIds.length > 0) {
              const docRows = await pool.query(
                `SELECT id FROM documents WHERE topic_id = ANY($1)`,
                [topicIds]
              );
              allowedDocumentIds = docRows.rows.map(r => r.id);
            }
          }
        }

        const ragResult = await poledocService.query(
          projectId, 
          lastMessage, 
          allowedDocumentIds
        );
        if (ragResult && ragResult.sources) {
          // Extract relevant texts
          ragContext = ragResult.sources.map(s => s.content).join('\n\n');
        }
      } catch (err) {
        console.error('[RAG Retrieval Error in API chat]', err);
      }
    }

    // 2. Database Session Memory Integration
    let dbHistory = messages;
    if (sessionId) {
      const sessId = parseInt(sessionId, 10);
      if (!isNaN(sessId)) {
        // Save user message to database
        await pool.query(
          'INSERT INTO tutor_messages (session_id, role, content) VALUES ($1, $2, $3)',
          [sessId, 'user', lastMessage]
        );

        // Fetch complete message history for this session
        const { rows } = await pool.query(
          'SELECT role, content FROM tutor_messages WHERE session_id = $1 ORDER BY id ASC',
          [sessId]
        );
        if (rows.length > 0) {
          dbHistory = rows;
        }

        // Update session timestamp
        await pool.query(
          'UPDATE tutor_sessions SET updated_at = NOW() WHERE id = $1',
          [sessId]
        );
      }
    }

    // 3. Obtain LLM stream
    const llmStream = await aiServerService.chatWithTutorStream(
      dbHistory,
      activeMode,
      soulId,
      false, // isPrivate
      ragContext,
      cardContext
    );

    // 4. Transform Stream to yield tokens, capture assistant's full response, and write to DB
    const reader = llmStream.getReader();
    const encoder = new TextEncoder();
    let fullResponse = '';

    const stream = new ReadableStream({
      async start(controller) {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            fullResponse += value;

            // Stream SSE style token
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ token: value })}\n\n`));
          }

          // Once complete, save assistant message to DB
          if (sessionId) {
            const sessId = parseInt(sessionId, 10);
            if (!isNaN(sessId) && fullResponse) {
              // Parse out thinking block <think>...</think>
              let thinking = '';
              let cleanContent = fullResponse;
              const thinkMatch = fullResponse.match(/<think>([\s\S]*?)<\/think>/);
              if (thinkMatch) {
                thinking = thinkMatch[1];
                cleanContent = fullResponse.replace(/<think>[\s\S]*?<\/think>/, '').trim();
              }

              // Insert to DB
              await pool.query(
                'INSERT INTO tutor_messages (session_id, role, content, thinking, source) VALUES ($1, $2, $3, $4, $5)',
                [sessId, 'assistant', cleanContent, thinking || null, 'cloud']
              );

              // Persist learner memory in background (fail-soft — never breaks chat).
              try {
                const exchange = [
                  `User: ${lastMessage}`,
                  `Assistant: ${cleanContent}`,
                ].join('\n\n');
                await updateUserMemory(1, exchange, activeMode, soulId);
              } catch (memErr) {
                console.warn('[Memory] end-of-session update skipped:', memErr);
              }
            }
          }

          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ done: true, fullText: fullResponse, mode: activeMode })}\n\n`));
          controller.close();
        } catch (err: any) {
          console.error('[Stream Processing Error]', err);
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: err.message })}\n\n`));
          controller.close();
        }
      }
    });

    return new NextResponse(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
      },
    });

  } catch (error: any) {
    console.error('[API Chat Error]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
