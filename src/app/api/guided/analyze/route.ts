import { NextRequest, NextResponse } from 'next/server';
import { aiService } from '@/services/ai.service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const { text } = await req.json();

    if (!text || typeof text !== 'string' || !text.trim()) {
      return NextResponse.json({ error: 'Text is required' }, { status: 400 });
    }

    const result = await aiService.analyzeDocument({ text });
    return NextResponse.json(result);

  } catch (error: any) {
    console.error('[API Guided Analyze Error]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
