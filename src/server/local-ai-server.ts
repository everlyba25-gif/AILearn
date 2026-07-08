/**
 * Standalone Local AI Server - Runs Gemma 4 E2B GGUF as a dedicated HTTP server.
 * Listens on BACKEND_PORT (default: 9022).
 * Usage: npx tsx src/server/local-ai-server.ts
 */

import http from 'http';
import path from 'path';
import { getLlamaSession } from '../lib/ai/llama-backend';

const PORT = parseInt(process.env.BACKEND_PORT || '9022', 10);

async function handleRequest(req: http.IncomingMessage, res: http.ServerResponse) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === 'POST' && pathname === '/api/local-ai') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', async () => {
      try {
        const { prompt } = JSON.parse(body);

        if (prompt === 'Ping') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ status: 'ok', response: 'Pong' }));
          return;
        }

        const session = await getLlamaSession();
        const response = await session.prompt(prompt);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ response }));
      } catch (error: any) {
        console.error('[LocalAIServer Error]', error);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Backend AI Error', message: error.message }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
}

const server = http.createServer(handleRequest);

server.listen(PORT, () => {
  console.log(`[LocalAIServer] 🚀 Backend Local AI server listening on http://localhost:${PORT}`);
  console.log(`[LocalAIServer] 📡 POST /api/local-ai - LLM Inference`);
  console.log(`[LocalAIServer] 💾 Model: public/models/gemma-4-E2B-it-Q4_K_M.gguf`);
});

process.on('SIGTERM', () => {
  console.log('[LocalAIServer] Shutting down...');
  server.close(() => process.exit(0));
});

process.on('SIGINT', () => {
  console.log('[LocalAIServer] Shutting down...');
  server.close(() => process.exit(0));
});
