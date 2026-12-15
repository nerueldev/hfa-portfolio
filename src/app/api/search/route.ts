import { NextResponse } from 'next/server';
import { z } from 'zod';
import { searchVectorChunks, toSearchResults } from '@/lib/server/rag';

const querySchema = z.object({ q: z.string().min(2).max(2000) });

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = querySchema.safeParse({ q: url.searchParams.get('q') ?? '' });
  if (!parsed.success) {
    return NextResponse.json({ error: '검색어는 2자 이상 2000자 이하여야 합니다.' }, { status: 400 });
  }

  try {
    const matches = await searchVectorChunks({ query: parsed.data.q, topK: 20 });
    return NextResponse.json({ results: toSearchResults(matches) });
  } catch (e) {
    console.error('Search request failed:', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: '검색 서비스를 사용할 수 없습니다.' }, { status: 503 });
  }
}
