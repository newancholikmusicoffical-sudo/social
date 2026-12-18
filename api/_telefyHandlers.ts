import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import Busboy from 'busboy';
import {
  deleteMediaFromTelefyCloud,
  fetchBackupFromTelefyCloud,
  fetchMediaFromTelefyCloud,
  getTelefyStatus,
  isAdminUser,
  isValidTelefyFileId,
  MAX_VIDEO_BYTES,
  pushBackupToTelefyCloud,
  uploadToTelefyCloud,
  verifyFirebaseToken,
} from './_telefyClient.ts';

type ReqWithExtras = IncomingMessage & {
  body?: unknown;
  query?: Record<string, unknown>;
  params?: Record<string, string | undefined>;
};

function readQueryString(
  query: Record<string, unknown> | undefined,
  key: string
): string | undefined {
  const val = query?.[key];
  if (typeof val === 'string') return val;
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0];
  return undefined;
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function readRawBody(req: IncomingMessage, maxBytes: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request payload exceeds allowed limit.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseMultipartWithBusboy(
  req: IncomingMessage
): Promise<{
  buffer: Buffer;
  filename: string;
  mimeType: string;
  folder: string;
}> {
  return new Promise((resolve, reject) => {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      reject(new Error('Expected multipart/form-data content type.'));
      return;
    }

    const bb = Busboy({
      headers: req.headers,
      limits: {
        files: 1,
        fields: 10,
        fileSize: MAX_VIDEO_BYTES,
      },
    });

    let fileBuffer: Buffer | null = null;
    let filename = `upload_${Date.now()}`;
    let mimeType = 'application/octet-stream';
    let folder = 'uploads';
    let fileLimitHit = false;

    bb.on('field', (name, val) => {
      if (name === 'folder' && typeof val === 'string') {
        folder = val.slice(0, 120);
      }
    });

    bb.on('file', (_fieldname, stream, info) => {
      filename = info.filename || filename;
      mimeType = info.mimeType || mimeType;
      const chunks: Buffer[] = [];
      stream.on('limit', () => {
        fileLimitHit = true;
      });
      stream.on('data', (data: Buffer) => {
        chunks.push(data);
      });
      stream.on('end', () => {
        fileBuffer = Buffer.concat(chunks);
      });
    });

    bb.on('finish', () => {
      if (fileLimitHit) {
        reject(new Error('File size exceeds 50 MB limit.'));
        return;
      }
      if (!fileBuffer || fileBuffer.byteLength === 0) {
        reject(new Error('No valid file received in upload request.'));
        return;
      }
      resolve({ buffer: fileBuffer, filename, mimeType, folder });
    });

    bb.on('error', (err) => reject(err));
    req.pipe(bb);
  });
}

async function parseJsonPayload(req: ReqWithExtras): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  const raw = await readRawBody(req, 20 * 1024 * 1024);
  if (!raw.byteLength) return {};
  return JSON.parse(raw.toString('utf8')) as Record<string, unknown>;
}

export async function handleStatusRequest(req: ReqWithExtras, res: ServerResponse) {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const user = await verifyFirebaseToken(req.headers.authorization);
  if (!user) {
    sendJson(res, 401, { error: 'Authentication required', code: 'AUTH_REQUIRED' });
    return;
  }
  if (!isAdminUser(user)) {
    sendJson(res, 403, { error: 'Admin access required', code: 'FORBIDDEN' });
    return;
  }

  sendJson(res, 200, await getTelefyStatus());
}

export async function handleUploadRequest(req: ReqWithExtras, res: ServerResponse) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  try {
    const user = await verifyFirebaseToken(req.headers.authorization);
    if (!user) {
      sendJson(res, 401, { error: 'Authentication required', code: 'AUTH_REQUIRED' });
      return;
    }

    const contentType = String(req.headers['content-type'] || '').toLowerCase();

    if (contentType.includes('application/json')) {
      const jsonBody = await parseJsonPayload(req);
      const serialized = JSON.stringify(jsonBody);
      const result = await uploadToTelefyCloud({
        buffer: Buffer.from(serialized, 'utf8'),
        filename: `post_backup_${Date.now()}.json`,
        mimeType: 'application/json',
        folder: typeof jsonBody.folder === 'string' ? jsonBody.folder : 'backups',
        uploaderUid: user.uid,
      });
      sendJson(res, 200, result);
      return;
    }

    const parsed = await parseMultipartWithBusboy(req);
    const result = await uploadToTelefyCloud({
      buffer: parsed.buffer,
      filename: parsed.filename,
      mimeType: parsed.mimeType,
      folder: parsed.folder,
      uploaderUid: user.uid,
    });
    sendJson(res, 200, result);
  } catch (err) {
    const errorObj = err as Error & { code?: string; status?: number };
    const status = errorObj.status || (errorObj.code === 'MISSING_ENV_VARS' ? 503 : 400);
    sendJson(res, status, {
      error: errorObj.message || 'Upload failed',
      code: errorObj.code || 'UPLOAD_ERROR',
    });
  }
}

export async function handleMediaRequest(
  req: ReqWithExtras,
  res: ServerResponse,
  explicitFileId?: string
) {
  const urlObj = new URL(req.url || '/', 'http://localhost');
  const queryFileId = readQueryString(req.query, 'fileId');
  const rawFileId =
    explicitFileId ||
    req.params?.fileId ||
    queryFileId ||
    decodeURIComponent(urlObj.pathname.split('/').pop() || '');

  if (!isValidTelefyFileId(rawFileId)) {
    sendJson(res, 400, { error: 'Invalid media fileId', code: 'INVALID_FILE_ID' });
    return;
  }

  if (req.method === 'DELETE') {
    const user = await verifyFirebaseToken(req.headers.authorization);
    if (!user) {
      sendJson(res, 401, { error: 'Authentication required', code: 'AUTH_REQUIRED' });
      return;
    }
    try {
      const deleted = await deleteMediaFromTelefyCloud(rawFileId);
      sendJson(res, 200, { ok: deleted.ok, fileId: rawFileId });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Delete failed';
      sendJson(res, 502, { error: msg, code: 'TELEFY_DELETE_FAILED' });
    }
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  try {
    const rangeHeader = Array.isArray(req.headers.range)
      ? req.headers.range[0]
      : req.headers.range;
    const upstream = await fetchMediaFromTelefyCloud(rawFileId, rangeHeader);

    if (!upstream.ok && upstream.status !== 206) {
      sendJson(res, upstream.status || 404, {
        error: 'Media not found on Telefy Cloud',
        code: 'MEDIA_NOT_FOUND',
      });
      return;
    }

    const upstreamType = (upstream.headers.get('content-type') || 'application/octet-stream')
      .toLowerCase()
      .split(';')[0]
      .trim();
    const safeContentType =
      upstreamType.startsWith('image/') && upstreamType !== 'image/svg+xml'
        ? upstreamType
        : upstreamType.startsWith('video/') || upstreamType === 'application/json'
        ? upstreamType
        : 'application/octet-stream';

    res.statusCode = upstream.status;
    res.setHeader('Content-Type', safeContentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

    const contentLength = upstream.headers.get('content-length');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) res.setHeader('Content-Range', contentRange);
    const acceptRanges = upstream.headers.get('accept-ranges');
    if (acceptRanges) res.setHeader('Accept-Ranges', acceptRanges);

    if (req.method === 'HEAD' || !upstream.body) {
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(
      upstream.body as unknown as import('node:stream/web').ReadableStream
    );
    nodeStream.on('error', () => {
      if (!res.writableEnded) res.end();
    });
    nodeStream.pipe(res);
  } catch (err) {
    const errorObj = err as Error & { status?: number };
    sendJson(res, errorObj.status || 502, {
      error: errorObj.message || 'Failed to stream media from Telefy Cloud',
      code: 'MEDIA_STREAM_ERROR',
    });
  }
}

export async function handleBackupRequest(req: ReqWithExtras, res: ServerResponse) {
  const user = await verifyFirebaseToken(req.headers.authorization);
  if (!user) {
    sendJson(res, 401, { error: 'Authentication required', code: 'AUTH_REQUIRED' });
    return;
  }
  if (!isAdminUser(user)) {
    sendJson(res, 403, { error: 'Admin access required', code: 'FORBIDDEN' });
    return;
  }

  if (req.method === 'GET') {
    try {
      const urlObj = new URL(req.url || '/', 'http://localhost');
      const queryId = readQueryString(req.query, 'fileId');
      const fileId = (queryId || urlObj.searchParams.get('fileId') || '').trim();
      if (!isValidTelefyFileId(fileId)) {
        sendJson(res, 400, { error: 'Valid backup fileId query parameter is required.' });
        return;
      }
      const backup = await fetchBackupFromTelefyCloud(fileId);
      sendJson(res, 200, { fileId, backup });
    } catch (err) {
      sendJson(res, 502, {
        error: err instanceof Error ? err.message : 'Failed to fetch backup from Telefy Cloud',
        code: 'TELEFY_RESTORE_FAILED',
      });
    }
    return;
  }

  if (req.method === 'POST') {
    try {
      const body = await parseJsonPayload(req);
      const posts = Array.isArray(body.posts) ? body.posts : [];
      const shorts = Array.isArray(body.shorts) ? body.shorts : [];
      const stories = Array.isArray(body.stories) ? body.stories : [];
      const pages = Array.isArray(body.pages) ? body.pages : [];
      const groups = Array.isArray(body.groups) ? body.groups : [];
      const marketplace = Array.isArray(body.marketplace) ? body.marketplace : [];
      const mediaRefs = Array.isArray(body.mediaRefs) ? body.mediaRefs : [];

      const itemCount =
        posts.length + shorts.length + stories.length + pages.length + groups.length + marketplace.length;

      const structuredBackup = {
        app: 'Esomaz',
        version: 1,
        createdAt: new Date().toISOString(),
        triggeredBy: user.uid,
        counts: {
          posts: posts.length,
          shorts: shorts.length,
          stories: stories.length,
          pages: pages.length,
          groups: groups.length,
          marketplace: marketplace.length,
          mediaRefs: mediaRefs.length,
        },
        posts,
        shorts,
        stories,
        pages,
        groups,
        marketplace,
        mediaRefs,
      };

      const result = await pushBackupToTelefyCloud(structuredBackup, itemCount);
      sendJson(res, 200, result);
    } catch (err) {
      const errorObj = err as Error & { code?: string; status?: number };
      sendJson(res, errorObj.status || 502, {
        error: errorObj.message || 'Backup push failed',
        code: errorObj.code || 'TELEFY_BACKUP_FAILED',
      });
    }
    return;
  }

  sendJson(res, 405, { error: 'Method not allowed' });
}
