import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ConfirmationResult,
  createUserWithEmailAndPassword,
  RecaptchaVerifier,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { ArrowLeft, Eye, EyeOff, Loader2, Mail, Phone, ShieldCheck } from 'lucide-react';
import {
  auth,
  BRAND_LOGO_PATH,
  db,
  googleProvider,
  handleFirestoreError,
  mapFirebaseAuthError,
  OperationType,
} from '../firebase';
import { generateLoginQrCode } from '../utils';
import { Modal } from './SharedUI';

declare global {
  interface Window {
    recaptchaVerifier?: RecaptchaVerifier;
    recaptchaWidgetId?: number;
    confirmationResult?: ConfirmationResult;
    grecaptcha?: {
      reset: (widgetId?: number) => void;
    };
  }
}

function normalizeE164Phone(rawInput: string): string {
  const cleaned = rawInput.trim().replace(/[\s()-]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+')) {
    return `+${cleaned.slice(1).replace(/\D/g, '')}`;
  }
  const digits = cleaned.replace(/\D/g, '');
  if (digits.startsWith('01') && digits.length === 11) {
    return `+88${digits}`;
  }
  if (digits.startsWith('880') && digits.length === 13) {
    return `+${digits}`;
  }
  return digits ? `+${digits}` : '';
}

/**
 * Deterministic decorative QR matrix pattern styled like the login reference,
 * with the Esomaz logo centered in the white square.
 */
function LoginQrGraphic({ code }: { code: string }) {
  const cells = useMemo(() => {
    const size = 21;
    const grid: boolean[] = [];
    let seed = 0;
    for (let i = 0; i < code.length; i++) seed += code.charCodeAt(i) * (i + 7);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const inFinderTL = r < 7 && c < 7;
        const inFinderTR = r < 7 && c >= size - 7;
        const inFinderBL = r >= size - 7 && c < 7;
        const inCenterLogo = r >= 7 && r <= 13 && c >= 7 && c <= 13;
        if (inCenterLogo) {
          grid.push(false);
          continue;
        }
        if (inFinderTL || inFinderTR || inFinderBL) {
          const lr = r >= size - 7 ? r - (size - 7) : r;
          const lc = c >= size - 7 ? c - (size - 7) : c;
          const border = lr === 0 || lr === 6 || lc === 0 || lc === 6;
          const inner = lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
          grid.push(border || inner);
        } else {
          seed = (seed * 1103515245 + 12345) & 0x7fffffff;
          grid.push(seed % 11 > 4);
        }
      }
    }
    return grid;
  }, [code]);

  return (
    <div className="relative w-44 h-44 sm:w-48 sm:h-48 rounded-2xl bg-white p-3.5 shadow-xl flex items-center justify-center">
      <div className="grid grid-cols-21 gap-[1px] w-full h-full">
        {cells.map((filled, idx) => (
          <span
            key={idx}
            className={filled ? 'bg-slate-900 rounded-[1px]' : 'bg-transparent'}
          />
        ))}
      </div>
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="w-11 h-11 rounded-xl bg-white p-1 shadow-md flex items-center justify-center">
          <img
            src={BRAND_LOGO_PATH}
            alt="Esomaz লোগো"
            className="w-full h-full object-contain rounded-lg"
          />
        </div>
      </div>
    </div>
  );
}

export async function ensureUserDocuments(user: {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  phoneNumber?: string | null;
}) {
  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'info');
  const fallbackPhoneLabel = user.phoneNumber
    ? `ব্যবহারকারী ${user.phoneNumber.slice(-4)}`
    : 'Esomaz ব্যবহারকারী';
  const displayName = (user.displayName || user.email?.split('@')[0] || fallbackPhoneLabel).trim();
  const nameLower = displayName.toLowerCase();

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        nameLower,
        username: (user.email?.split('@')[0] || user.uid.slice(0, 8)).toLowerCase().replace(/[^a-z0-9_]/g, ''),
        photoURL: user.photoURL || '',
        coverURL: '',
        bio: '',
        work: '',
        education: '',
        currentCity: '',
        relationshipStatus: '',
        linkedAccounts: {},
        isVerified: false,
        isBanned: false,
        isProfileLocked: false,
        monetizationStatus: 'none',
        totalViews: 0,
        followersCount: 0,
        friendsCount: 0,
        isOnline: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        isOnline: true,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }

  try {
    const privSnap = await getDoc(privateRef);
    if (!privSnap.exists()) {
      await setDoc(privateRef, {
        uid: user.uid,
        email: user.email || '',
        phone: user.phoneNumber || '',
        birthday: '',
        walletBalance: 0,
        settings: {
          darkMode: 'light',
          language: 'bn',
          defaultPrivacy: 'public',
          friendRequestAudience: 'everyone',
          friendsListPrivacy: 'public',
          showOnlineStatus: true,
          hideReactionCounts: false,
          twoFactorEnabled: false,
          loginAlerts: true,
          savedLogin: true,
          autoplayVideos: true,
          videoQuality: 'auto',
          soundsEnabled: true,
          dailyTimeLimitMinutes: 0,
          quietMode: false,
          captionsEnabled: true,
          reducedMotion: false,
          reviewTags: false,
          storyPrivacy: 'friends',
          shortsDefaultAudience: 'public',
          moderationBadWords: [],
          notifLikes: true,
          notifComments: true,
          notifFriendRequests: true,
          notifMessages: true,
          notifEmail: true,
          notifPush: true,
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (user.phoneNumber && !privSnap.data()?.phone) {
      await updateDoc(privateRef, {
        phone: user.phoneNumber,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private/info`);
  }
}

export function AuthScreen({
  onToast,
}: {
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [authMode, setAuthMode] = useState<'email' | 'phone'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Phone SMS OTP auth state
  const [phoneInput, setPhoneInput] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [phoneDisplayName, setPhoneDisplayName] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [sentPhoneLabel, setSentPhoneLabel] = useState('');
  const [fictionalTestMode, setFictionalTestMode] = useState(false);
  const recaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const recaptchaVerifierRef = useRef<RecaptchaVerifier | null>(null);
  const confirmationResultRef = useRef<ConfirmationResult | null>(null);

  // Sign up modal
  const [signupOpen, setSignupOpen] = useState(false);
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupLoading, setSignupLoading] = useState(false);
  const [signupError, setSignupError] = useState('');

  // Forgot password modal
  const [resetOpen, setResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  const qrCodeValue = useMemo(() => generateLoginQrCode(), []);

  const clearRecaptcha = () => {
    try {
      recaptchaVerifierRef.current?.clear();
    } catch {
      // Ignore already-cleared widget errors
    }
    recaptchaVerifierRef.current = null;
    window.recaptchaVerifier = undefined;
    window.recaptchaWidgetId = undefined;
    if (recaptchaContainerRef.current) {
      recaptchaContainerRef.current.innerHTML = '';
    }
  };

  useEffect(() => {
    auth.settings.appVerificationDisabledForTesting = fictionalTestMode;

    if (authMode !== 'phone' || otpSent) {
      clearRecaptcha();
      return () => {
        clearRecaptcha();
      };
    }

    let cancelled = false;
    const initTimer = window.setTimeout(() => {
      if (cancelled || !recaptchaContainerRef.current || recaptchaVerifierRef.current) return;
      try {
        const verifier = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
          size: 'normal',
          'expired-callback': () => {
            onToast('info', 'reCAPTCHA-র মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় যাচাই করুন।');
          },
        });
        recaptchaVerifierRef.current = verifier;
        window.recaptchaVerifier = verifier;
        void verifier
          .render()
          .then((widgetId) => {
            if (!cancelled) {
              window.recaptchaWidgetId = widgetId;
            }
          })
          .catch(() => {
            if (!cancelled) {
              clearRecaptcha();
            }
          });
      } catch {
        clearRecaptcha();
      }
    }, 50);

    return () => {
      cancelled = true;
      window.clearTimeout(initTimer);
      clearRecaptcha();
    };
  }, [authMode, otpSent, fictionalTestMode, onToast]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setAuthError('ইমেইল এবং পাসওয়ার্ড দিন।');
      return;
    }
    setLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
      await ensureUserDocuments(cred.user);
      onToast('success', 'Esomaz-এ স্বাগতম!');
    } catch (err) {
      const msg = mapFirebaseAuthError(err);
      setAuthError(msg);
      onToast('error', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setGoogleLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await ensureUserDocuments(cred.user);
      onToast('success', 'Google দিয়ে লগইন সফল হয়েছে!');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        onToast('info', 'পপ-আপ ব্লক হওয়ায় রিডাইরেক্টের মাধ্যমে লগইন শুরু হচ্ছে...');
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirErr) {
          const msg = mapFirebaseAuthError(redirErr);
          setAuthError(msg);
          onToast('error', msg);
        }
      } else {
        const msg = mapFirebaseAuthError(err);
        setAuthError(msg);
        onToast('error', msg);
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignupError('');
    const name = signupName.trim();
    const mail = signupEmail.trim();
    if (!name || !mail || signupPassword.length < 6) {
      setSignupError('পূর্ণ নাম, সঠিক ইমেইল এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।');
      return;
    }
    setSignupLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, mail, signupPassword);
      await updateProfile(cred.user, { displayName: name });
      await ensureUserDocuments({
        uid: cred.user.uid,
        displayName: name,
        email: cred.user.email,
        photoURL: cred.user.photoURL,
      });
      setSignupOpen(false);
      onToast('success', 'আপনার Esomaz অ্যাকাউন্ট তৈরি হয়েছে!');
    } catch (err) {
      const msg = mapFirebaseAuthError(err);
      setSignupError(msg);
      onToast('error', msg);
    } finally {
      setSignupLoading(false);
    }
  };

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmail = (resetEmail || email).trim();
    if (!targetEmail) {
      onToast('error', 'পাসওয়ার্ড রিসেট করার জন্য আপনার ইমেইল লিখুন।');
      return;
    }
    setResetLoading(true);
    try {
      await sendPasswordResetEmail(auth, targetEmail);
      onToast('success', 'পাসওয়ার্ড রিসেট লিংক আপনার ইমেইলে পাঠানো হয়েছে।');
      setResetOpen(false);
    } catch (err) {
      onToast('error', mapFirebaseAuthError(err));
    } finally {
      setResetLoading(false);
    }
  };

  const ensureRecaptchaVerifier = async (): Promise<RecaptchaVerifier> => {
    auth.settings.appVerificationDisabledForTesting = fictionalTestMode;
    if (!recaptchaContainerRef.current) {
      throw new Error('reCAPTCHA কন্টেইনার পাওয়া যায়নি।');
    }
    if (!recaptchaVerifierRef.current) {
      const verifier = new RecaptchaVerifier(auth, recaptchaContainerRef.current, {
        size: 'normal',
        'expired-callback': () => {
          onToast('info', 'reCAPTCHA-র মেয়াদ শেষ হয়েছে। অনুগ্রহ করে পুনরায় যাচাই করুন।');
        },
      });
      recaptchaVerifierRef.current = verifier;
      window.recaptchaVerifier = verifier;
      const widgetId = await verifier.render();
      window.recaptchaWidgetId = widgetId;
    }
    return recaptchaVerifierRef.current;
  };

  const resetRecaptchaWidget = async () => {
    try {
      if (typeof window.recaptchaWidgetId === 'number' && window.grecaptcha?.reset) {
        window.grecaptcha.reset(window.recaptchaWidgetId);
        return;
      }
      if (recaptchaVerifierRef.current) {
        const widgetId = await recaptchaVerifierRef.current.render();
        window.recaptchaWidgetId = widgetId;
        window.grecaptcha?.reset(widgetId);
      }
    } catch {
      clearRecaptcha();
    }
  };

  const handleSendPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const formattedPhone = normalizeE164Phone(phoneInput);
    if (!/^\+[1-9]\d{7,14}$/.test(formattedPhone)) {
      setAuthError('সঠিক আন্তর্জাতিক ফরম্যাটে মোবাইল নম্বর দিন (যেমন: +8801712345678 বা +16505553434)।');
      return;
    }

    setSendingOtp(true);
    try {
      const appVerifier = await ensureRecaptchaVerifier();
      const confirmationResult = await signInWithPhoneNumber(auth, formattedPhone, appVerifier);
      confirmationResultRef.current = confirmationResult;
      window.confirmationResult = confirmationResult;
      setSentPhoneLabel(formattedPhone);
      setOtpSent(true);
      onToast('success', `${formattedPhone} নম্বরে ভেরিফিকেশন কোড পাঠানো হয়েছে!`);
    } catch (err) {
      await resetRecaptchaWidget();
      const msg = mapFirebaseAuthError(err);
      setAuthError(msg);
      onToast('error', msg);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyPhoneOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const code = otpCode.trim();
    const confirmation = confirmationResultRef.current || window.confirmationResult;
    if (!confirmation) {
      setAuthError('প্রথমে আপনার মোবাইল নম্বরে SMS কোড পাঠান।');
      setOtpSent(false);
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setAuthError('SMS-এ পাওয়া ৬ সংখ্যার সঠিক কোডটি দিন।');
      return;
    }

    setVerifyingOtp(true);
    try {
      const result = await confirmation.confirm(code);
      const customName = phoneDisplayName.trim();
      if (customName && !result.user.displayName) {
        await updateProfile(result.user, { displayName: customName });
      }
      await ensureUserDocuments({
        uid: result.user.uid,
        displayName: result.user.displayName || customName || null,
        email: result.user.email,
        photoURL: result.user.photoURL,
        phoneNumber: result.user.phoneNumber || sentPhoneLabel,
      });
      clearRecaptcha();
      onToast('success', 'ফোন নম্বর দিয়ে লগইন সফল হয়েছে!');
    } catch (err) {
      const msg = mapFirebaseAuthError(err);
      setAuthError(msg);
      onToast('error', msg);
    } finally {
      setVerifyingOtp(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-white dark:bg-slate-950">
      {/* Right Login Panel placed first on mobile so users can log in immediately */}
      <div className="order-1 lg:order-2 w-full lg:w-1/2 min-h-[70vh] lg:min-h-screen bg-white dark:bg-slate-950 flex flex-col items-center justify-between px-6 py-8 sm:py-12">
        <div className="hidden lg:block" />

        <div className="w-full max-w-[400px] mx-auto">
          <div className="flex flex-col items-center text-center mb-6">
            <img
              src={BRAND_LOGO_PATH}
              alt="Esomaz"
              className="w-16 h-16 rounded-2xl object-contain shadow-sm mb-4 bg-slate-950 p-1"
            />
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Esomaz-এ লগইন করুন
            </h1>
          </div>

          {/* Auth Method Tabs */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 mb-4">
            <button
              type="button"
              onClick={() => {
                setAuthMode('email');
                setAuthError('');
              }}
              className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                authMode === 'email'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>ইমেইল ও পাসওয়ার্ড</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('phone');
                setAuthError('');
              }}
              className={`h-9 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                authMode === 'phone'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Phone className="w-3.5 h-3.5" />
              <span>ফোন নম্বর (SMS)</span>
            </button>
          </div>

          {authError && (
            <div className="mb-4 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-200">
              {authError}
            </div>
          )}

          {authMode === 'email' ? (
            <>
              <form onSubmit={handleLogin} className="space-y-3.5">
                <div>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ইমেইল ঠিকানা"
                    autoComplete="email"
                    className="w-full h-13 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 text-[15px] focus:outline-none focus:border-[#0866FF] focus:ring-2 focus:ring-[#0866FF]/15 transition"
                  />
                </div>

                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="পাসওয়ার্ড"
                    autoComplete="current-password"
                    className="w-full h-13 px-4 pr-12 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 text-[15px] focus:outline-none focus:border-[#0866FF] focus:ring-2 focus:ring-[#0866FF]/15 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label={showPass ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full h-12 rounded-full bg-[#0866FF] hover:bg-[#0756D6] active:scale-[0.99] text-white font-semibold text-[15px] transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{loading ? 'লগইন হচ্ছে...' : 'লগইন করুন'}</span>
                </button>
              </form>

              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(email);
                    setResetOpen(true);
                  }}
                  className="text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-[#0866FF] hover:underline cursor-pointer"
                >
                  পাসওয়ার্ড ভুলে গেছেন?
                </button>
              </div>
            </>
          ) : !otpSent ? (
            <form onSubmit={handleSendPhoneOtp} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  মোবাইল নম্বর (দেশের কোডসহ)
                </label>
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="+8801712345678 অথবা 01712345678"
                  autoComplete="tel"
                  required
                  className="w-full h-12 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 text-[15px] focus:outline-none focus:border-[#0866FF] focus:ring-2 focus:ring-[#0866FF]/15 transition"
                />
                <p className="mt-1.5 text-[11px] text-slate-500 leading-relaxed">
                  ফোন সাইন-ইন ব্যবহার করলে ভেরিফিকেশনের জন্য আপনার নম্বরে একটি SMS পাঠানো হতে পারে এবং স্ট্যান্ডার্ড ক্যারিয়ার SMS রেট প্রযোজ্য হতে পারে।
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-2.5 flex justify-center min-h-[82px] items-center overflow-x-auto">
                <div ref={recaptchaContainerRef} id="recaptcha-container" />
              </div>

              <label className="flex items-center gap-2 text-[11px] text-slate-500 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={fictionalTestMode}
                  onChange={(e) => {
                    setFictionalTestMode(e.target.checked);
                    clearRecaptcha();
                  }}
                  className="rounded border-slate-300 text-[#0866FF] focus:ring-[#0866FF]"
                />
                <span>ফিকশনাল টেস্ট নম্বর মোড (Firebase Console টেস্ট নম্বরের জন্য reCAPTCHA বাইপাস)</span>
              </label>

              <button
                type="submit"
                disabled={sendingOtp}
                className="w-full h-12 rounded-full bg-[#0866FF] hover:bg-[#0756D6] active:scale-[0.99] text-white font-semibold text-[15px] transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {sendingOtp && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{sendingOtp ? 'SMS কোড পাঠানো হচ্ছে...' : 'ভেরিফিকেশন কোড পাঠান'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyPhoneOtp} className="space-y-3.5">
              <div className="rounded-xl bg-[#0866FF]/5 border border-[#0866FF]/20 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0866FF] shrink-0" />
                <span>
                  <strong className="font-mono">{sentPhoneLabel}</strong> নম্বরে পাঠানো ৬ সংখ্যার SMS কোডটি নিচে লিখুন।
                </span>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  ৬ সংখ্যার ভেরিফিকেশন কোড (OTP)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  autoComplete="one-time-code"
                  required
                  className="w-full h-12 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white tracking-[0.35em] text-center font-mono text-lg font-bold focus:outline-none focus:border-[#0866FF]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  আপনার নাম (নতুন অ্যাকাউন্ট হলে ঐচ্ছিক)
                </label>
                <input
                  type="text"
                  value={phoneDisplayName}
                  onChange={(e) => setPhoneDisplayName(e.target.value)}
                  placeholder="যেমন: রাফি আহমেদ"
                  className="w-full h-11 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-[#0866FF]"
                />
              </div>

              <button
                type="submit"
                disabled={verifyingOtp || otpCode.length < 6}
                className="w-full h-12 rounded-full bg-[#0866FF] hover:bg-[#0756D6] text-white font-semibold text-[15px] transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {verifyingOtp && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{verifyingOtp ? 'যাচাই হচ্ছে...' : 'কোড যাচাই ও লগইন করুন'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  clearRecaptcha();
                  setOtpSent(false);
                  setOtpCode('');
                  setAuthError('');
                }}
                className="w-full h-10 rounded-full border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>নম্বর পরিবর্তন বা পুনরায় কোড পাঠান</span>
              </button>
            </form>
          )}

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            <span className="text-xs text-slate-400">অথবা</span>
            <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
          </div>

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={googleLoading}
              className="w-full h-11 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-medium text-sm flex items-center justify-center gap-2.5 transition disabled:opacity-60 cursor-pointer"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.3 14.8c-.2-.8-.4-1.6-.4-2.5s.1-1.7.4-2.5L1.6 7C.6 9 0 11.2 0 13.5s.6 4.5 1.6 6.5l3.7-2.9z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5L1.6 17.2C3.5 21.1 7.4 24 12 24z"
                  />
                </svg>
              )}
              <span>Google দিয়ে চালিয়ে যান</span>
            </button>

            <button
              type="button"
              onClick={() => setSignupOpen(true)}
              className="w-full h-11 rounded-full border border-[#0866FF] text-[#0866FF] hover:bg-[#0866FF]/5 font-semibold text-sm transition cursor-pointer"
            >
              নতুন অ্যাকাউন্ট তৈরি করুন
            </button>
          </div>
        </div>

        {/* Bottom Brand Mark */}
        <div className="pt-8 flex items-center justify-center gap-2 text-slate-700 dark:text-slate-300">
          <img
            src={BRAND_LOGO_PATH}
            alt="Esomaz"
            className="w-6 h-6 rounded-md object-contain bg-slate-950 p-0.5"
          />
          <span className="text-sm font-bold tracking-tight">© ২০২৬ Esomaz</span>
        </div>
      </div>

      {/* Left QR Panel (50% on desktop, stacked neatly below on mobile) */}
      <div className="order-2 lg:order-1 relative w-full lg:w-1/2 min-h-[380px] lg:min-h-screen overflow-hidden flex items-center justify-center p-8 bg-gradient-to-br from-slate-900 via-[#0866FF]/90 to-indigo-950">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.14),transparent_55%)]" />

        <div className="relative z-10 flex flex-col items-center text-center text-white max-w-xs">
          <h2 className="text-xl sm:text-2xl font-bold mb-5 drop-shadow">
            মোবাইলে লগইন করা আছে?
          </h2>
          <LoginQrGraphic code={qrCodeValue} />
          <p className="mt-5 text-xs sm:text-sm text-white/90 leading-relaxed">
            আপনার ফোনের ক্যামেরা দিয়ে QR কোড স্ক্যান করুন এবং লগইন করতে কোডটি দিন।
          </p>
          <div className="mt-2.5 text-xl sm:text-2xl font-bold tracking-wider font-mono-num drop-shadow">
            {qrCodeValue}
          </div>
        </div>
      </div>

      {/* Create New Account Modal */}
      <Modal
        open={signupOpen}
        onClose={() => setSignupOpen(false)}
        title="নতুন Esomaz অ্যাকাউন্ট তৈরি করুন"
      >
        <form onSubmit={handleSignup} className="space-y-4">
          {signupError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-200">
              {signupError}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              পূর্ণ নাম
            </label>
            <input
              type="text"
              value={signupName}
              onChange={(e) => setSignupName(e.target.value)}
              placeholder="আপনার নাম লিখুন"
              required
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:border-[#0866FF]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              ইমেইল ঠিকানা
            </label>
            <input
              type="email"
              value={signupEmail}
              onChange={(e) => setSignupEmail(e.target.value)}
              placeholder="example@email.com"
              required
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:border-[#0866FF]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)
            </label>
            <input
              type="password"
              value={signupPassword}
              onChange={(e) => setSignupPassword(e.target.value)}
              placeholder="পাসওয়ার্ড দিন"
              minLength={6}
              required
              className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:border-[#0866FF]"
            />
          </div>
          <button
            type="submit"
            disabled={signupLoading}
            className="w-full h-11 rounded-full bg-[#0866FF] hover:bg-[#0756D6] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            {signupLoading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{signupLoading ? 'তৈরি হচ্ছে...' : 'সাইন আপ করুন'}</span>
          </button>
        </form>
      </Modal>

      {/* Password Reset Modal */}
      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="পাসওয়ার্ড রিসেট করুন"
        maxWidth="max-w-md"
      >
        <form onSubmit={handlePasswordReset} className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            আপনার অ্যাকাউন্টের ইমেইল দিন। আমরা পাসওয়ার্ড রিসেট করার লিংক পাঠিয়ে দেব।
          </p>
          <input
            type="email"
            value={resetEmail}
            onChange={(e) => setResetEmail(e.target.value)}
            placeholder="আপনার ইমেইল ঠিকানা"
            required
            className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:border-[#0866FF]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResetOpen(false)}
              className="px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 text-sm font-medium"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={resetLoading}
              className="px-5 py-2 rounded-full bg-[#0866FF] text-white text-sm font-semibold flex items-center gap-2 disabled:opacity-60"
            >
              {resetLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>রিসেট লিংক পাঠান</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
