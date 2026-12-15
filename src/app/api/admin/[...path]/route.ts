import { NextResponse } from 'next/server';
import {
  deleteAdminDocument,
  getAdminOverview,
  isAuthorizedAdminRequest,
  listAdminDocuments,
  reprocessAdminDocument,
  uploadAdminDocument,
  type ServiceResult,
} from '@/lib/server/admin-documents';

type Context = { params: Promise<{ path: string[] }> };

function toResponse(result: ServiceResult) {
  return NextResponse.json(result.body, { status: result.status });
}

async function handler(request: Request, context: Context) {
  if (!(await isAuthorizedAdminRequest(request))) {
    return NextResponse.json({ error: 'Unauthorized administrator access' }, { status: 401 });
  }

  const { path } = await context.params;
  const sub = path[0];

  if (request.method === 'GET' && sub === 'overview') {
    return toResponse(await getAdminOverview());
  }

  if (request.method === 'GET' && sub === 'documents') {
    return toResponse(await listAdminDocuments());
  }

  if (request.method === 'POST' && sub === 'upload') {
    try {
      const formData = await request.formData();
      const file = formData.get('file') as File | null;
      return toResponse(await uploadAdminDocument(file));
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Upload processing error';
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  }

  if (request.method === 'POST' && sub === 'documents' && path.length === 3 && path[2] === 'reprocess') {
    return toResponse(await reprocessAdminDocument(path[1]));
  }

  if (request.method === 'DELETE' && sub === 'documents' && path.length === 2) {
    return toResponse(await deleteAdminDocument(path[1]));
  }

  return NextResponse.json({ error: 'Endpoint not found' }, { status: 404 });
}

export const GET = handler;
export const POST = handler;
export const DELETE = handler;
export const PATCH = handler;
