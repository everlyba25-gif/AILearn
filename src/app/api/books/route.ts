import { NextRequest, NextResponse } from 'next/server';
import { bookStorage } from '@/services/book-storage.service';
import { ideationAgent } from '@/services/book/ideation-agent';

export const runtime = 'nodejs';

export async function GET() {
  const books = await bookStorage.listBooks();
  return NextResponse.json({ books });
}

export async function POST(req: NextRequest) {
  try {
    const { userIntent, knowledgeBases, language } = await req.json();
    if (!userIntent || !userIntent.trim()) {
      return NextResponse.json({ error: 'userIntent is required' }, { status: 400 });
    }

    const lang = language || 'vi';
    const kbs = knowledgeBases || [];

    // Step 1: Run Ideation Agent to propose the book structure
    const proposal = await ideationAgent.process(userIntent, kbs, lang);

    // Step 2: Create a draft book in storage
    const book = await bookStorage.createBook(proposal.title, proposal.description, kbs, lang);
    book.proposal = proposal;
    await bookStorage.saveBook(book);

    // Save inputs for later stages
    await bookStorage.saveInputs(book.id, {
      user_intent: userIntent,
      knowledge_bases: kbs,
      language: lang,
      captured_at: Date.now(),
    });

    return NextResponse.json({ book, proposal });
  } catch (error: any) {
    console.error('Failed to create book:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
