import { NextRequest, NextResponse } from 'next/server';
import { runWebSearch, extractUrls, WebSearchOutput, ExtractedContent } from '@/services/web-search.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface WebSearchBody {
  query?: string;
  urls?: string[];
  limit?: number;
  platform?: string;
}

/**
 * Web search endpoint. Server-only. SSRF guarding happens inside the service.
 * Request:  { query?: string, urls?: string[], limit?: number, platform?: string }
 * Response: { results: SearchResult[], contents: ExtractedContent[] }
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as WebSearchBody;
    const query = (body.query || '').toString().trim();
    const urls = Array.isArray(body.urls) ? body.urls.map((u) => String(u).trim()).filter(Boolean) : [];
    const limit = Math.min(Math.max(Number(body.limit) || 5, 1), 10);

    if (!query && urls.length === 0) {
      return NextResponse.json({ error: 'Provide "query" or "urls".' }, { status: 400 });
    }

    let output: WebSearchOutput;
    if (query) {
      output = await runWebSearch(query, { limit });
    } else {
      const contents: ExtractedContent[] = await extractUrls(urls);
      output = { results: [], contents };
    }

    return NextResponse.json(output);
  } catch (err: any) {
    console.error('[API WebSearch Error]', err);
    return NextResponse.json({ error: err?.message || 'Web search failed' }, { status: 500 });
  }
}
