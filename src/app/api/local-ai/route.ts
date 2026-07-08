import { NextResponse } from 'next/server';
import { getLlamaSession } from '@/lib/ai/llama-backend';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const { prompt } = await req.json();

    if (!prompt) {
      return NextResponse.json({ error: 'Prompt is required' }, { status: 400 });
    }

    const session = await getLlamaSession();
    
    console.log('[API LocalAI] Prompting model...');
    const response = await session.prompt(prompt);
    
    return NextResponse.json({ response });
  } catch (error: any) {
    console.error('[API LocalAI Error]', error);
    return NextResponse.json({ 
      error: 'Backend AI Error', 
      message: error.message 
    }, { status: 500 });
  }
}
