import fs from 'node:fs';
import path from 'node:path';
import {
  deleteTokenCacheEntry,
  getToken,
  type ConnectOptions,
} from '@vercel/connect';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

export interface TelefyUploadResult {
  fileId: string;
  url: string;
  mediaType: 'image' | 'video' | 'json';
  size: number;
  createdAt: string;
}

export interface TelefyBackupResult {
  backupId: string;
  fileId: string;
  url: string;
  itemCount: number;
  createdAt: string;
}

export interface TelefyStatus {
  connected: boolean;
  missingVars: string[];
  maxImageMB: number;
  maxVideoMB: number;
  authSource: 'vercel-connect' | 'env-key' | 'none';
  connector: string;
}

export const ADMIN_EMAIL = 'newancholikmusicoffical@gmail.com';
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024; // 20 MB
export const TELEFY_CONNECT_RESOURCE = (
  process.env.TELEFY_CONNECT_UID || 'telefy.in/32528703'
).trim();

const SAFE_FILE_ID_REGEX = /^[a-zA-Z0-9._:-]{1,180}$/;

let cachedFirebaseApiKey: string | null = null;

function getFirebaseApiKey(): string {
  if (cachedFirebaseApiKey) return cachedFirebaseApiKey;
  if (process.env.FIREBASE_WEB_API_KEY) {
    cachedFirebaseApiKey = process.env.FIREBASE_WEB_API_KEY.trim();
    return cachedFirebaseApiKey;
  }
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as { apiKey?: string };
  if (!parsed.apiKey) {
    throw new Error('Firebase Web API key is missing in firebase-applet-config.json');
  }
  cachedFirebaseApiKey = parsed.apiKey;
  return cachedFirebaseApiKey;
}

export function isValidTelefyFileId(fileId: string): boolean {
  if (!fileId || typeof fileId !== 'string') return false;
  if (!SAFE_FILE_ID_REGEX.test(fileId)) return false;
  if (fileId.includes('..')) return false;
  return true;
}

function getConnectOptions(forceRefresh = false): ConnectOptions | undefined {
  const vercelToken = (process.env.VERCEL_TOKEN || '').trim();
  const teamId = (process.env.VERCEL_TEAM_ID || '').trim();
  const opts: ConnectOptions = {};

  if (vercelToken) opts.vercelToken = vercelToken;
  if (teamId) opts.teamId = teamId;
  if (forceRefresh) opts.forceRefresh = true;

  return Object.keys(opts).length > 0 ? opts : undefined;
}

async function resolveTelefyToken(forceRefresh = false): Promise<{
  token: string;
  source: 'vercel-connect' | 'env-key' | 'none';
}> {
  try {
    const token = await getToken(
      TELEFY_CONNECT_RESOURCE,
      { subject: { type: 'app' } },
      getConnectOptions(forceRefresh)
    );
    if (token && token.trim()) {
      return { token: token.trim(), source: 'vercel-connect' };
    }
  } catch {
    // Vercel Connect is unavailable (e.g. non-Vercel local environment without OIDC/VERCEL_TOKEN); fall back to TELEFY_API_KEY if configured.
  }

  const staticKey = (process.env.TELEFY_API_KEY || '').trim();
  if (staticKey) {
    return { token: staticKey, source: 'env-key' };
  }

  return { token: '', source: 'none' };
}

export function getTelefyEnv() {
  const rawUrl = (process.env.TELEFY_API_URL || '').trim().replace(/\/+$/, '');
  const channelId = (process.env.TELEFY_BACKUP_CHANNEL_ID || '').trim();

  const missingVars: string[] = [];
  if (!rawUrl) missingVars.push('TELEFY_API_URL');
  if (!channelId) missingVars.push('TELEFY_BACKUP_CHANNEL_ID');

  let parsedUrl: URL | null = null;
  if (rawUrl) {
    try {
      const candidate = new URL(rawUrl);
      if (candidate.protocol === 'https:' || candidate.protocol === 'http:') {
        parsedUrl = candidate;
      } else {
        missingVars.push('TELEFY_API_URL (http/https required)');
      }
    } catch {
      missingVars.push('TELEFY_API_URL (invalid URL)');
    }
  }

  return {
    apiUrl: parsedUrl ? parsedUrl.toString().replace(/\/+$/, '') : '',
    channelId,
    missingVars,
    hasValidUrl: Boolean(parsedUrl),
  };
}

async function resolveTelefyContext(forceRefresh = false) {
  const env = getTelefyEnv();
  const auth = await resolveTelefyToken(forceRefresh);
  const missingVars = [...env.missingVars];

  if (!auth.token) {
    missingVars.push(`Vercel Connect (${TELEFY_CONNECT_RESOURCE}) বা TELEFY_API_KEY`);
  }

  return {
    apiUrl: env.apiUrl,
    channelId: env.channelId,
    token: auth.token,
    authSource: auth.source,
    missingVars,
    connected: missingVars.length === 0 && env.hasValidUrl && Boolean(auth.token),
  };
}

export async function getTelefyStatus(): Promise<TelefyStatus> {
  const ctx = await resolveTelefyContext();
  return {
    connected: ctx.connected,
    missingVars: ctx.missingVars,
    maxImageMB: Math.round(MAX_IMAGE_BYTES / (1024 * 1024)),
    maxVideoMB: Math.round(MAX_VIDEO_BYTES / (1024 * 1024)),
    authSource: ctx.authSource,
    connector: TELEFY_CONNECT_RESOURCE,
  };
}

export async function verifyFirebaseToken(authHeader?: string | string[]): Promise<VerifiedFirebaseUser | null> {
  const rawHeader = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!rawHeader || !rawHeader.startsWith('Bearer ')) return null;
  const idToken = rawHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 8192) return null;

  const apiKey = getFirebaseApiKey();
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    users?: { localId?: string; email?: string; emailVerified?: boolean }[];
  };
  const user = data.users?.[0];
  if (!user?.localId) return null;
  return {
    uid: user.localId,
    email: user.email || '',
    emailVerified: Boolean(user.emailVerified),
  };
}

export function isAdminUser(user: VerifiedFirebaseUser | null): boolean {
  if (!user) return false;
  return user.email.toLowerCase() === ADMIN_EMAIL && user.emailVerified;
}

export function validateMimeAndSize(
  mimeType: string,
  size: number
): { mediaType: 'image' | 'video' | 'json' } {
  const cleanMime = (mimeType || '').toLowerCase().split(';')[0].trim();
  if (cleanMime === 'image/svg+xml') {
    throw new Error('SVG files are not allowed for security reasons.');
  }
  const isImage = cleanMime.startsWith('image/');
  const isVideo = cleanMime.startsWith('video/');
  const isJson = cleanMime === 'application/json';

  if (!isImage && !isVideo && !isJson) {
    throw new Error('Only image, video, or JSON backup payloads are allowed.');
  }
  if (size <= 0) {
    throw new Error('Uploaded file is empty.');
  }
  const maxBytes = isVideo ? MAX_VIDEO_BYTES : isJson ? MAX_BACKUP_BYTES : MAX_IMAGE_BYTES;
  if (size > maxBytes) {
    const maxMB = Math.round(maxBytes / (1024 * 1024));
    throw new Error(`File exceeds maximum allowed size of ${maxMB} MB.`);
  }
  return {
    mediaType: isVideo ? 'video' : isJson ? 'json' : 'image',
  };
}

function buildTelefyHeaders(token: string, channelId: string, extra?: Record<string, string>) {
  return {
    Authorization: `Bearer ${token}`,
    'x-api-key': token,
    'x-channel-id': channelId,
    ...(extra || {}),
  };
}

async function fetchTelefyWithTokenRefresh(
  ctx: Awaited<ReturnType<typeof resolveTelefyContext>>,
  requestFactory: (token: string) => Promise<Response>
): Promise<Response> {
  const firstRes = await requestFactory(ctx.token);
  if (firstRes.status === 401 && ctx.authSource === 'vercel-connect') {
    deleteTokenCacheEntry(
      TELEFY_CONNECT_RESOURCE,
      { subject: { type: 'app' } },
      getConnectOptions()
    );
    const refreshed = await resolveTelefyToken(true);
    if (refreshed.token) {
      return requestFactory(refreshed.token);
    }
  }
  return firstRes;
}

function extractFileIdFromTelefyResponse(data: Record<string, unknown>, fallbackName: string): string {
  const nestedData =
    data.data && typeof data.data === 'object' ? (data.data as Record<string, unknown>) : undefined;
  const nestedResult =
    data.result && typeof data.result === 'object' ? (data.result as Record<string, unknown>) : undefined;

  const candidate =
    data.fileId ??
    data.id ??
    data.file_id ??
    nestedData?.fileId ??
    nestedData?.id ??
    nestedData?.file_id ??
    nestedResult?.file_id ??
    nestedResult?.fileId ??
    fallbackName;

  const clean = String(candidate || '').trim();
  if (!isValidTelefyFileId(clean)) {
    throw new Error('Telefy Cloud returned an invalid file identifier.');
  }
  return clean;
}

export async function uploadToTelefyCloud(params: {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  folder?: string;
  uploaderUid?: string;
}): Promise<TelefyUploadResult> {
  const ctx = await resolveTelefyContext();
  if (!ctx.connected) {
    const err = new Error(`Telefy Cloud configuration missing: ${ctx.missingVars.join(', ')}`) as Error & {
      code?: string;
      status?: number;
    };
    err.code = 'MISSING_ENV_VARS';
    err.status = 503;
    throw err;
  }

  const { mediaType } = validateMimeAndSize(params.mimeType, params.buffer.byteLength);
  const safeName = (params.filename || `file_${Date.now()}`).replace(/[^a-zA-Z0-9._-]/g, '_');

  const upstream = await fetchTelefyWithTokenRefresh(ctx, (token) => {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(params.buffer)], { type: params.mimeType });
    form.append('file', blob, safeName);
    form.append('channelId', ctx.channelId);
    if (params.folder) form.append('folder', params.folder.slice(0, 120));
    if (params.uploaderUid) form.append('uploaderUid', params.uploaderUid);
    form.append('mediaType', mediaType);

    return fetch(`${ctx.apiUrl}/upload`, {
      method: 'POST',
      headers: buildTelefyHeaders(token, ctx.channelId),
      body: form,
    });
  });

  const text = await upstream.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = {};
  }

  if (!upstream.ok) {
    const msg =
      (typeof json.error === 'string' && json.error) ||
      (typeof json.message === 'string' && json.message) ||
      `Telefy Cloud upload failed (${upstream.status})`;
    const err = new Error(msg) as Error & { code?: string; status?: number };
    err.code = upstream.status === 413 ? 'FILE_TOO_LARGE' : 'TELEFY_UPLOAD_FAILED';
    err.status = upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502;
    throw err;
  }

  const fileId = extractFileIdFromTelefyResponse(json, safeName);
  const createdAt =
    typeof json.createdAt === 'string' ? json.createdAt : new Date().toISOString();

  return {
    fileId,
    url: `/api/telefy/media/${encodeURIComponent(fileId)}`,
    mediaType,
    size: params.buffer.byteLength,
    createdAt,
  };
}

export async function fetchMediaFromTelefyCloud(
  fileId: string,
  rangeHeader?: string
): Promise<Response> {
  if (!isValidTelefyFileId(fileId)) {
    const err = new Error('Invalid media fileId') as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const ctx = await resolveTelefyContext();
  if (!ctx.connected) {
    const err = new Error('Telefy Cloud is not configured on the server.') as Error & {
      status?: number;
    };
    err.status = 503;
    throw err;
  }

  const encodedId = encodeURIComponent(fileId);
  let upstream = await fetchTelefyWithTokenRefresh(ctx, (token) =>
    fetch(`${ctx.apiUrl}/media/${encodedId}`, {
      method: 'GET',
      headers: buildTelefyHeaders(
        token,
        ctx.channelId,
        rangeHeader ? { Range: rangeHeader } : undefined
      ),
    })
  );

  if (upstream.status === 404) {
    upstream = await fetchTelefyWithTokenRefresh(ctx, (token) =>
      fetch(`${ctx.apiUrl}/files/${encodedId}`, {
        method: 'GET',
        headers: buildTelefyHeaders(
          token,
          ctx.channelId,
          rangeHeader ? { Range: rangeHeader } : undefined
        ),
      })
    );
  }

  return upstream;
}

export async function deleteMediaFromTelefyCloud(fileId: string): Promise<{ ok: boolean }> {
  if (!isValidTelefyFileId(fileId)) {
    const err = new Error('Invalid media fileId') as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const ctx = await resolveTelefyContext();
  if (!ctx.connected) {
    return { ok: false };
  }

  const encodedId = encodeURIComponent(fileId);
  let upstream = await fetchTelefyWithTokenRefresh(ctx, (token) =>
    fetch(`${ctx.apiUrl}/media/${encodedId}`, {
      method: 'DELETE',
      headers: buildTelefyHeaders(token, ctx.channelId),
    })
  );

  if (upstream.status === 404 || upstream.status === 405) {
    upstream = await fetchTelefyWithTokenRefresh(ctx, (token) =>
      fetch(`${ctx.apiUrl}/files/${encodedId}`, {
        method: 'DELETE',
        headers: buildTelefyHeaders(token, ctx.channelId),
      })
    );
  }

  return { ok: upstream.ok };
}

export async function pushBackupToTelefyCloud(
  payload: Record<string, unknown>,
  itemCount: number
): Promise<TelefyBackupResult> {
  const ctx = await resolveTelefyContext();
  if (!ctx.connected) {
    const err = new Error(`Telefy Cloud configuration missing: ${ctx.missingVars.join(', ')}`) as Error & {
      code?: string;
      status?: number;
    };
    err.code = 'MISSING_ENV_VARS';
    err.status = 503;
    throw err;
  }

  const bodyString = JSON.stringify(payload);
  const sizeBytes = Buffer.byteLength(bodyString, 'utf8');
  validateMimeAndSize('application/json', sizeBytes);

  const backupEndpointRes = await fetchTelefyWithTokenRefresh(ctx, (token) =>
    fetch(`${ctx.apiUrl}/backup`, {
      method: 'POST',
      headers: buildTelefyHeaders(token, ctx.channelId, {
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify({
        channelId: ctx.channelId,
        itemCount,
        payload,
      }),
    })
  );

  if (backupEndpointRes.ok) {
    const data = (await backupEndpointRes.json().catch(() => ({}))) as Record<string, unknown>;
    const fileId = extractFileIdFromTelefyResponse(
      data,
      `backup_${Date.now()}.json`
    );
    const backupId =
      typeof data.backupId === 'string' && data.backupId ? data.backupId : fileId;
    return {
      backupId,
      fileId,
      url: `/api/telefy/media/${encodeURIComponent(fileId)}`,
      itemCount,
      createdAt:
        typeof data.createdAt === 'string' ? data.createdAt : new Date().toISOString(),
    };
  }

  if (backupEndpointRes.status === 404 || backupEndpointRes.status === 405) {
    const uploaded = await uploadToTelefyCloud({
      buffer: Buffer.from(bodyString, 'utf8'),
      filename: `esomaz_backup_${Date.now()}.json`,
      mimeType: 'application/json',
      folder: 'backups',
    });
    return {
      backupId: uploaded.fileId,
      fileId: uploaded.fileId,
      url: uploaded.url,
      itemCount,
      createdAt: uploaded.createdAt,
    };
  }

  const errText = await backupEndpointRes.text().catch(() => '');
  throw new Error(errText || `Telefy backup failed (${backupEndpointRes.status})`);
}

export async function fetchBackupFromTelefyCloud(fileId: string): Promise<unknown> {
  if (!isValidTelefyFileId(fileId)) {
    throw new Error('Invalid backup fileId');
  }
  const ctx = await resolveTelefyContext();
  if (!ctx.connected) {
    throw new Error('Telefy Cloud is not configured on the server.');
  }

  const encodedId = encodeURIComponent(fileId);
  let upstream = await fetchTelefyWithTokenRefresh(ctx, (token) =>
    fetch(`${ctx.apiUrl}/backup/${encodedId}`, {
      method: 'GET',
      headers: buildTelefyHeaders(token, ctx.channelId),
    })
  );

  if (!upstream.ok) {
    upstream = await fetchMediaFromTelefyCloud(fileId);
  }

  if (!upstream.ok) {
    throw new Error(`Unable to fetch backup (${upstream.status})`);
  }

  return upstream.json();
}
