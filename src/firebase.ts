import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
} from 'firebase/firestore';
import {
  getDownloadURL,
  getStorage,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import appletConfig from '../firebase-applet-config.json';

/**
 * =====================================================================
 * FIREBASE CONFIGURATION (এখানে আপনার নিজের Firebase প্রজেক্টের কোড বসাতে পারেন)
 * =====================================================================
 * ডিফল্টভাবে এটি প্রজেক্টের firebase-applet-config.json থেকে কনফিগারেশন লোড করে।
 * নিজের Firebase প্রজেক্ট ব্যবহার করতে নিচের firebaseConfig অবজেক্টে আপনার তথ্য বসান:
 *
 * const firebaseConfig = {
 *   apiKey: "YOUR_API_KEY",
 *   authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
 *   projectId: "YOUR_PROJECT_ID",
 *   storageBucket: "YOUR_PROJECT_ID.firebasestorage.app",
 *   messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
 *   appId: "YOUR_APP_ID",
 *   firestoreDatabaseId: "(default)"
 * };
 */
export const firebaseConfig = {
  apiKey: appletConfig.apiKey,
  authDomain: appletConfig.authDomain,
  projectId: appletConfig.projectId,
  storageBucket:
    (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined) ||
    appletConfig.storageBucket,
  messagingSenderId: appletConfig.messagingSenderId,
  appId: appletConfig.appId,
  firestoreDatabaseId: appletConfig.firestoreDatabaseId,
};

export const ADMIN_EMAIL = 'newancholikmusicoffical@gmail.com';
export const BRAND_LOGO_PATH = '/assets/aistudio/2_66909bc9.png';
export const LOGIN_BG_PATH = '/src/assets/images/login_friends_bg_1797569019697.jpg';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);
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
    default:
      return error instanceof Error ? error.message : 'অজানা একটি ত্রুটি ঘটেছে। আবার চেষ্টা করুন।';
  }
}

export interface StorageErrorDetails {
  code?: string;
  message?: string;
  customData?: Record<string, unknown>;
  serverResponse?: string;
}

const STORAGE_BUCKET_REGEX = /^[a-z0-9][a-z0-9._-]{1,62}(\.firebasestorage\.app|\.appspot\.com)$/i;

export function validateStorageSetup():
  | { ok: true; bucket: string }
  | { ok: false; reason: string } {
  const envBucket = import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined;
  const bucket = (firebaseConfig.storageBucket || '').trim().replace(/^gs:\/\//i, '');
  console.debug('[Bondhumela Storage Bucket]', {
    bucket: bucket || '(empty)',
    source: envBucket ? 'VITE_FIREBASE_STORAGE_BUCKET' : 'firebase-applet-config',
  });
  if (!bucket) {
    return {
      ok: false,
      reason:
        'Firebase Storage বাকেট কনফিগার করা নেই। Firebase Console > Storage চালু করুন অথবা সরাসরি মিডিয়া URL ব্যবহার করুন।',
    };
  }
  if (!STORAGE_BUCKET_REGEX.test(bucket)) {
    return {
      ok: false,
      reason: `Storage bucket (${bucket}) ফরম্যাট সঠিক নয়। সঠিক .firebasestorage.app অথবা .appspot.com বাকেট দিন।`,
    };
  }
  if (!auth.currentUser) {
    return {
      ok: false,
      reason: 'ফাইল আপলোড করতে অনুগ্রহ করে আগে আপনার অ্যাকাউন্টে সাইন ইন করুন।',
    };
  }
  return { ok: true, bucket };
}

export function validateMediaFile(file: File): { isImage: boolean; isVideo: boolean } {
  const isImage = file.type.startsWith('image/');
  const isVideo = file.type.startsWith('video/');
  if (!isImage && !isVideo) {
    throw new Error(
      'শুধুমাত্র ছবি (JPG, PNG, WebP, GIF) অথবা ভিডিও (MP4, WebM, MOV) ফাইল আপলোড করা যাবে।'
    );
  }
  if (file.size <= 0) {
    throw new Error('নির্বাচিত ফাইলটি খালি বা ত্রুটিপূর্ণ। অনুগ্রহ করে অন্য একটি ফাইল বেছে নিন।');
  }
  const maxBytes = isVideo ? 50 * 1024 * 1024 : 10 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(
      isVideo
        ? 'ভিডিও ফাইলের সাইজ সর্বোচ্চ ৫০ মেগাবাইট হতে পারবে।'
        : 'ছবির সাইজ সর্বোচ্চ ১০ মেগাবাইট হতে পারবে।'
    );
  }
  return { isImage, isVideo };
}

export function mapFirebaseStorageError(error: unknown): string {
  const errObj = error as StorageErrorDetails & {
    customData?: { serverResponse?: string };
  };
  const code = errObj?.code || '';
  const message = errObj?.message || (error instanceof Error ? error.message : String(error));
  const customData = errObj?.customData;
  const serverResponse =
    errObj?.serverResponse ||
    (typeof customData?.serverResponse === 'string' ? customData.serverResponse : undefined);

  console.warn('[Bondhumela Storage Diagnostics]', {
    code,
    message,
    customData,
    serverResponse,
  });

  switch (code) {
    case 'storage/unauthorized':
      return 'Firebase Storage-এ আপলোডের অনুমতি নেই (storage/unauthorized)। অনুগ্রহ করে পুনরায় সাইন ইন করুন অথবা Firebase Console > Storage Rules পরীক্ষা করুন।';
    case 'storage/unauthenticated':
      return 'আপনার লগইন সেশন পাওয়া যাচ্ছে না (storage/unauthenticated)। অনুগ্রহ করে আবার সাইন ইন করুন।';
    case 'storage/canceled':
      return 'ফাইল আপলোড বাতিল করা হয়েছে (storage/canceled)।';
    case 'storage/quota-exceeded':
      return 'Firebase Storage-এর ফ্রি কোটা পূর্ণ হয়েছে (storage/quota-exceeded)। বিলিং/প্ল্যান আপগ্রেড করুন অথবা সরাসরি মিডিয়া URL ব্যবহার করুন।';
    case 'storage/invalid-argument':
      return 'ফাইল বা Storage বাকেটের তথ্য সঠিক নয় (storage/invalid-argument)। বৈধ ছবি বা ভিডিও ফাইল দিন।';
    case 'storage/retry-limit-exceeded':
      return 'নেটওয়ার্ক সমস্যার কারণে আপলোড সম্পন্ন হয়নি (storage/retry-limit-exceeded)। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
    case 'storage/bucket-not-found':
    case 'storage/project-not-found':
    case 'storage/unknown':
      return 'Firebase Storage চালু নেই অথবা বাকেট পাওয়া যায়নি (storage/unknown)। Firebase Console > Build > Storage > Get started চালু করুন, অথবা "সরাসরি URL" অপশন ব্যবহার করুন।';
    default:
      return message.includes('Firebase Storage')
        ? `Firebase Storage আপলোড ব্যর্থ হয়েছে (${code || 'error'})। Firebase Console-এ Storage চালু আছে কিনা দেখুন অথবা "সরাসরি URL" ব্যবহার করুন।`
        : message;
  }
}

export function getExternalUploadProvider(): 'cloudinary' | 'imgbb' | null {
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;
  if (cloudName && uploadPreset) return 'cloudinary';
  if (import.meta.env.VITE_IMGBB_API_KEY) return 'imgbb';
  return null;
}

export async function uploadMediaToExternalHost(
  file: File,
  onProgress?: (percent: number) => void
): Promise<string> {
  const { isImage, isVideo } = validateMediaFile(file);
  const cloudName = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME as string | undefined;
  const uploadPreset = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET as string | undefined;
  const imgbbKey = import.meta.env.VITE_IMGBB_API_KEY as string | undefined;

  let lastExternalError: Error | null = null;

  if (cloudName && uploadPreset) {
    try {
      onProgress?.(20);
      const formData = new FormData();
      formData.append('file', file);
      formData.append('upload_preset', uploadPreset);
      const resourceType = isVideo ? 'video' : 'image';
      const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`, {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as { secure_url?: string; error?: { message?: string } };
      if (!res.ok || !data.secure_url) {
        throw new Error(data.error?.message || 'Cloudinary আপলোড ব্যর্থ হয়েছে।');
      }
      onProgress?.(100);
      return data.secure_url;
    } catch (err) {
      lastExternalError = err instanceof Error ? err : new Error(String(err));
    }
  }

  if (imgbbKey && isImage) {
    try {
      onProgress?.(20);
      const formData = new FormData();
      formData.append('image', file);
      const res = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(imgbbKey)}`, {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as {
        data?: { display_url?: string; url?: string };
        error?: { message?: string };
      };
      const resolvedUrl = data.data?.display_url || data.data?.url;
      if (!res.ok || !resolvedUrl) {
        throw new Error(data.error?.message || 'ImgBB ছবি আপলোড ব্যর্থ হয়েছে।');
      }
      onProgress?.(100);
      return resolvedUrl;
    } catch (err) {
      lastExternalError = err instanceof Error ? err : new Error(String(err));
    }
  }

  if (lastExternalError) {
    throw lastExternalError;
  }

  throw new Error(
    isVideo
      ? 'ব্যাকআপ ভিডিও হোস্টিং কনফিগার করা নেই (VITE_CLOUDINARY_* প্রয়োজন) অথবা সরাসরি ভিডিও URL দিন।'
      : 'ব্যাকআপ হোস্টিং কনফিগার করা নেই। সরাসরি মিডিয়া URL পেস্ট করুন।'
  );
}

export async function uploadMediaFile(
  file: File,
  folder: string,
  onProgress?: (percent: number) => void,
  options?: { preferExternal?: boolean }
): Promise<string> {
  const { isImage } = validateMediaFile(file);

  if (options?.preferExternal) {
    return uploadMediaToExternalHost(file, onProgress);
  }

  const setup = validateStorageSetup();
  if (!setup.ok) {
    const external = getExternalUploadProvider();
    if (external && (external === 'cloudinary' || isImage)) {
      try {
        return await uploadMediaToExternalHost(file, onProgress);
      } catch {
        // Fall through to Storage setup error
      }
    }
    throw new Error(setup.reason);
  }

  try {
    const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const storageRef = ref(storage, `${folder}/${safeName}`);
    const uploadTask = uploadBytesResumable(storageRef, file, {
      contentType: file.type || undefined,
    });

    return await new Promise<string>((resolve, reject) => {
      const timeout = setTimeout(() => {
        uploadTask.cancel();
        reject(
          new Error(
            'Firebase Storage আপলোডে সময় বেশি লাগছে। Firebase Console > Storage চালু আছে কিনা দেখুন অথবা সরাসরি মিডিয়া URL ব্যবহার করুন।'
          )
        );
      }, 25000);

      uploadTask.on(
        'state_changed',
        (snapshot) => {
          const pct = Math.round((snapshot.bytesTransferred / Math.max(1, snapshot.totalBytes)) * 100);
          onProgress?.(pct);
        },
        (err) => {
          clearTimeout(timeout);
          reject(err);
        },
        async () => {
          clearTimeout(timeout);
          try {
            const url = await getDownloadURL(uploadTask.snapshot.ref);
            onProgress?.(100);
            resolve(url);
          } catch (downloadErr) {
            reject(downloadErr);
          }
        }
      );
    });
  } catch (err) {
    const mappedMessage = mapFirebaseStorageError(err);
    const code = (err as StorageErrorDetails)?.code || '';
    const external = getExternalUploadProvider();
    if (
      external &&
      (external === 'cloudinary' || isImage) &&
      (code === 'storage/unknown' || code === 'storage/bucket-not-found')
    ) {
      try {
        return await uploadMediaToExternalHost(file, onProgress);
      } catch {
        // Only show Storage banner if fallback also fails
      }
    }
    throw new Error(mappedMessage);
  }
}
