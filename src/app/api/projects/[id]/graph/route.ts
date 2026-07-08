import { NextRequest, NextResponse } from 'next/server';

const POLEDOC_URL = process.env.NEXT_PUBLIC_POLEDOC_URL || 'http://localhost:9023';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const projectId = parseInt(id);
  if (isNaN(projectId)) {
    return NextResponse.json({ error: 'Invalid project ID' }, { status: 400 });
  }

  try {
    const response = await fetch(`${POLEDOC_URL}/api/projects/${projectId}/graph`);
    if (!response.ok) {
      throw new Error(`Failed to fetch graph from backend: ${response.statusText}`);
    }
    const data = await response.json();
    return NextResponse.json(data);
  } catch (error: any) {
    console.error('Error fetching project graph:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
