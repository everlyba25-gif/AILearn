import { NextRequest, NextResponse } from 'next/server';
import { aiService } from '@/services/ai.service';

export async function POST(req: NextRequest) {
  try {
    const { formula } = await req.json();

    if (!formula) {
      return NextResponse.json({ error: 'Formula is required' }, { status: 400 });
    }

    const result = await aiService.analyzeFormula(formula);
    return NextResponse.json(result);

  } catch (error: any) {
    console.error('[API Analyze Error]', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
