import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import appletConfig from '../firebase-applet-config.json';
import { translateKey } from './i18n';

/**
 * Firebase configuration strictly for Authentication and lightweight Account/Index Metadata.
 * Media files (images, videos, shorts) and JSON backups are handled via Telefy Cloud (/api/telefy/*).
 */
export const firebaseConfig = {
  apiKey: appletConfig.apiKey,
  authDomain: appletConfig.authDomain,
  projectId: appletConfig.projectId,
  messagingSenderId: appletConfig.messagingSenderId,
  appId: appletConfig.appId,
  firestoreDatabaseId: appletConfig.firestoreDatabaseId,
};

export const ADMIN_EMAIL = 'newancholikmusicoffical@gmail.com';
export const BRAND_LOGO_PATH = '/assets/aistudio/logo_46607eac.png';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (!auth.currentUser) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase কনফিগারেশন বা ইন্টারনেট সংযোগ পরীক্ষা করুন (client is offline)।');
    }
  }
}
auth.onAuthStateChanged((user) => {
  if (user) {
    void testConnection();
  }
});

export function mapFirebaseAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'এই ইমেইল দিয়ে ইতিমধ্যেই অ্যাকাউন্ট তৈরি করা আছে। অনুগ্রহ করে লগইন করুন।';
    case 'auth/invalid-email':
      return 'সঠিক ইমেইল ঠিকানা লিখুন।';
    case 'auth/weak-password':
      return 'পাসওয়ার্ডটি অত্যন্ত দুর্বল। কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'ইমেইল অথবা পাসওয়ার্ড ভুল হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
    case 'auth/popup-blocked':
      return 'ব্রাউজার পপ-আপ ব্লক করেছে। রিডাইরেক্টের মাধ্যমে লগইন চেষ্টা করা হচ্ছে...';
    case 'auth/popup-closed-by-user':
      return 'লগইন উইন্ডো বন্ধ করা হয়েছে।';
    case 'auth/unauthorized-domain':
      return 'এই ডোমেইনটি Firebase Console-এ Authorized Domains তালিকায় অনুমোদিত নয়।';
    case 'auth/too-many-requests':
      return 'অতিরিক্ত চেষ্টার কারণে সাময়িকভাবে ব্লক করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।';
    case 'auth/requires-recent-login':
      return 'নিরাপত্তার জন্য এই কাজটি করতে অনুগ্রহ করে পুনরায় লগইন করুন।';
    case 'auth/invalid-phone-number':
      return 'সঠিক মোবাইল নম্বর দিন (আন্তর্জাতিক ফরম্যাট, যেমন: +8801712345678 বা +16505553434)।';
    case 'auth/missing-phone-number':
      return 'অনুগ্রহ করে মোবাইল নম্বর লিখুন।';
    case 'auth/quota-exceeded':
      return 'SMS কোটা সীমা অতিক্রম করেছে। কিছুক্ষণ পর আবার চেষ্টা করুন।';
    case 'auth/invalid-verification-code':
      return 'ভেরিফিকেশন কোডটি সঠিক নয়। অনুগ্রহ করে ৬ সংখ্যার সঠিক কোড দিন।';
    case 'auth/missing-verification-code':
      return 'SMS-এ পাওয়া ৬ সংখ্যার ভেরিফিকেশন কোডটি লিখুন।';
    case 'auth/code-expired':
      return 'ভেরিফিকেশন কোডের মেয়াদ শেষ হয়ে গেছে। অনুগ্রহ করে পুনরায় কোড পাঠান।';
    case 'auth/captcha-check-failed':
      return 'reCAPTCHA যাচাই ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
    case 'auth/operation-not-allowed':
      return 'Firebase Console → Authentication → Sign-in method থেকে Phone সাইন-ইন চালু করুন।';
    case 'auth/app-not-authorized':
      return 'এই ডোমেইনটি Firebase Phone Auth-এর জন্য অনুমোদিত নয়।';
    case 'auth/network-request-failed':
      return 'নেটওয়ার্ক সংযোগে সমস্যা হয়েছে। ইন্টারনেট সংযোগ পরীক্ষা করুন।';
    default:
      return error instanceof Error ? error.message : 'অজানা একটি ত্রুটি ঘটেছে। আবার চেষ্টা করুন।';
  }
}

export function validateMediaFile(file: File): { isImage: boolean; isVideo: boolean } {
  const cleanType = (file.type || '').toLowerCase();
  const isSvg = cleanType === 'image/svg+xml' || /\.svg$/i.test(file.name);
  const isImage = cleanType.startsWith('image/') && !isSvg;
  const isVideo = cleanType.startsWith('video/');

  if (!isImage && !isVideo) {
    throw new Error(translateKey('telefyInvalidFileType'));
  }
  if (file.size <= 0) {
    throw new Error(translateKey('telefyEmptyFile'));
  }
  const maxBytes = isVideo ? 50 * 1024 * 1024 : 10 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(
      isVideo ? translateKey('telefyFileTooLargeVideo') : translateKey('telefyFileTooLargeImage')
    );
  }
  return { isImage, isVideo };
}

function mapTelefyApiError(code: string | undefined, status: number, fallbackMessage?: string): string {
  if (code === 'MISSING_ENV_VARS' || status === 503) {
    return translateKey('telefyMissingConfig');
  }
  if (code === 'AUTH_REQUIRED' || status === 401) {
    return translateKey('telefyAuthRequired');
  }
  if (code === 'FORBIDDEN' || status === 403) {
    return translateKey('telefyAdminOnly');
  }
  if (code === 'FILE_TOO_LARGE' || status === 413) {
    return translateKey('telefyFileTooLargeVideo');
  }
  if (fallbackMessage) return fallbackMessage;
  return translateKey('telefyUploadFailed');
}

export interface TelefyUploadResponse {
  fileId: string;
  url: string;
  mediaType: 'image' | 'video' | 'json';
  size: number;
  createdAt: string;
}

export async function uploadMediaFile(
  file: File,
  folder: string,
  onProgress?: (percent: number) => void
): Promise<string> {
  validateMediaFile(file);

  const user = auth.currentUser;
  if (!user) {
    throw new Error(translateKey('telefyAuthRequired'));
  }

  const idToken = await user.getIdToken();
  const formData = new FormData();
  formData.append('folder', folder);
  formData.append('file', file);

  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/telefy/upload');
    xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
    xhr.timeout = 120_000;

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
        onProgress?.(pct);
      }
    };

    xhr.onload = () => {
      let data: Partial<TelefyUploadResponse> & { error?: string; code?: string } = {};
      try {
        data = xhr.responseText ? (JSON.parse(xhr.responseText) as typeof data) : {};
      } catch {
        data = {};
      }

      if (xhr.status >= 200 && xhr.status < 300 && data.url) {
        onProgress?.(100);
        resolve(data.url);
      } else {
        reject(new Error(mapTelefyApiError(data.code, xhr.status, data.error)));
      }
    };

    xhr.onerror = () => {
      reject(new Error(translateKey('telefyNetworkError')));
    };

    xhr.ontimeout = () => {
      reject(new Error(translateKey('telefyNetworkError')));
    };

    xhr.send(formData);
  });
}

export function extractTelefyFileId(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  const match = trimmed.match(/(?:^|\/)api\/telefy\/media\/([^/?#]+)/i);
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export async function deleteTelefyMediaByUrl(url?: string | null): Promise<void> {
  const fileId = extractTelefyFileId(url);
  if (!fileId) return;
  const user = auth.currentUser;
  if (!user) return;
  try {
    const idToken = await user.getIdToken();
    await fetch(`/api/telefy/media/${encodeURIComponent(fileId)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
    });
  } catch {
    // Non-blocking cleanup so Firestore deletion is never stuck if remote media is already gone
  }
}

export async function deleteTelefyMediaBatch(urls: (string | undefined | null)[]): Promise<void> {
  const seen = new Set<string>();
  const uniqueUrls: string[] = [];
  for (const u of urls) {
    if (!u) continue;
    const fid = extractTelefyFileId(u);
    if (fid && !seen.has(fid)) {
      seen.add(fid);
      uniqueUrls.push(u);
    }
  }
  await Promise.allSettled(uniqueUrls.map((u) => deleteTelefyMediaByUrl(u)));
}

export interface TelefyConnectionStatus {
  connected: boolean;
  missingVars: string[];
  maxImageMB: number;
  maxVideoMB: number;
  authSource?: 'vercel-connect' | 'env-key' | 'none';
  connector?: string;
}

export async function fetchTelefyStatus(): Promise<TelefyConnectionStatus> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error(translateKey('telefyAuthRequired'));
  }
  const idToken = await user.getIdToken();
  const res = await fetch('/api/telefy/status', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = (await res.json()) as TelefyConnectionStatus & { error?: string; code?: string };
  if (!res.ok) {
    throw new Error(mapTelefyApiError(data.code, res.status, data.error));
  }
  return data;
}

export async function triggerTelefyBackup(payload: {
  posts: Record<string, unknown>[];
  shorts: Record<string, unknown>[];
  stories: Record<string, unknown>[];
  pages: Record<string, unknown>[];
  groups: Record<string, unknown>[];
  marketplace: Record<string, unknown>[];
  mediaRefs: string[];
}): Promise<{
  backupId: string;
  fileId: string;
  url: string;
  itemCount: number;
  createdAt: string;
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error(translateKey('telefyAuthRequired'));
  }
  const idToken = await user.getIdToken();
  const res = await fetch('/api/telefy/backup', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as {
    backupId: string;
    fileId: string;
    url: string;
    itemCount: number;
    createdAt: string;
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    throw new Error(mapTelefyApiError(data.code, res.status, data.error));
  }
  return data;
}

export async function fetchTelefyBackupPreview(fileId: string): Promise<{
  fileId: string;
  backup: {
    app?: string;
    createdAt?: string;
    counts?: Record<string, number>;
    posts?: Record<string, unknown>[];
    shorts?: Record<string, unknown>[];
    stories?: Record<string, unknown>[];
    pages?: Record<string, unknown>[];
    groups?: Record<string, unknown>[];
    marketplace?: Record<string, unknown>[];
    mediaRefs?: string[];
  };
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error(translateKey('telefyAuthRequired'));
  }
  const idToken = await user.getIdToken();
  const res = await fetch(`/api/telefy/backup?fileId=${encodeURIComponent(fileId)}`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  const data = (await res.json()) as {
    fileId: string;
    backup: Record<string, unknown>;
    error?: string;
    code?: string;
  };
  if (!res.ok) {
    throw new Error(mapTelefyApiError(data.code, res.status, data.error));
  }
  return data as ReturnType<typeof fetchTelefyBackupPreview> extends Promise<infer T> ? T : never;
}
