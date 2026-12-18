import React, { useEffect, useMemo, useState } from 'react';
import {
  deleteUser,
  sendEmailVerification,
  signOut,
  updatePassword,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Bookmark,
  Check,
  Globe,
  HelpCircle,
  Lock,
  Search,
  Settings,
  Shield,
  ShieldBan,
  Trash2,
} from 'lucide-react';
import { auth, db, handleFirestoreError, mapFirebaseAuthError, OperationType, uploadMediaFile, validateMediaFile } from '../firebase';
import { LANGUAGE_OPTIONS, useLanguage } from '../i18n';
import {
  BlockItem,
  LanguageCode,
  ReportItem,
  SavedItem,
  SupportTicket,
  UserPrivateInfo,
  UserProfile,
  UserSettings,
} from '../types';
import { sortByNewest } from '../utils';

export function SavedView({
  savedItems,
  onRemove,
}: {
  savedItems: SavedItem[];
  onRemove: (saveId: string) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex items-center gap-2.5">
        <Bookmark className="w-5 h-5 text-[#0866FF]" />
        <div>
          <h2 className="text-base font-bold">সেভড পোস্ট ও আইটেম ({savedItems.length})</h2>
          <p className="text-xs text-slate-500">আপনার বুকমার্ক করা পোস্টসমূহ</p>
        </div>
      </div>

      {savedItems.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center text-sm text-slate-500">
          এখনো কোনো পোস্ট সেভ করা হয়নি।
        </div>
      ) : (
        <div className="space-y-3">
          {savedItems.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#0866FF]">
                  {String(item.snapshot?.authorName || 'পোস্ট')}
                </div>
                <p className="text-sm text-slate-800 dark:text-slate-200 mt-1 line-clamp-3">
                  {String(item.snapshot?.text || 'মিডিয়া পোস্ট')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRemove(item.id)}
                className="p-2 rounded-full hover:bg-rose-50 text-rose-600 shrink-0"
                title="সরান"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function LanguageSwitcherView({
  currentUser,
  privateInfo,
  onToast,
}: {
  currentUser: UserProfile;
  privateInfo: UserPrivateInfo | null;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const { lang, setLang } = useLanguage();

  const selectLanguage = async (code: LanguageCode) => {
    setLang(code);
    try {
      await updateDoc(doc(db, 'users', currentUser.uid, 'private', 'info'), {
        settings: {
          ...(privateInfo?.settings || {}),
          language: code,
        },
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'ভাষা পরিবর্তন করা হয়েছে!');
    } catch {
      onToast('info', 'ভাষা পরিবর্তন হয়েছে (লোকাল)।');
    }
  };

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
      <div className="flex items-center gap-2.5">
        <Globe className="w-5 h-5 text-[#0866FF]" />
        <div>
          <h2 className="text-base font-bold">ভাষা নির্বাচন করুন (Language)</h2>
          <p className="text-xs text-slate-500">অ্যাপের ভাষা তাৎক্ষণিকভাবে পরিবর্তন হবে</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {LANGUAGE_OPTIONS.map((opt) => (
          <button
            key={opt.code}
            type="button"
            onClick={() => selectLanguage(opt.code)}
            className={`flex items-center justify-between p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
              lang === opt.code
                ? 'border-[#0866FF] bg-[#0866FF]/10 text-[#0866FF]'
                : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <div>
              <div className="text-sm font-bold">{opt.native}</div>
              <div className="text-xs text-slate-500">{opt.label}</div>
            </div>
            {lang === opt.code && <Check className="w-4 h-4" />}
          </button>
        ))}
      </div>
    </div>
  );
}

const HELP_GUIDES = [
  {
    q: 'পাসওয়ার্ড ভুলে গেলে বা পরিবর্তন করতে চাইলে কী করব?',
    a: 'সেটিংস ও প্রাইভেসি > অ্যাকাউন্ট ও সিকিউরিটি সেকশন থেকে পাসওয়ার্ড পরিবর্তন করতে পারবেন, অথবা লগইন পেজে "পাসওয়ার্ড ভুলে গেছেন?" ব্যবহার করুন।',
  },
  {
    q: 'ব্লু ব্যাজ ভেরিফিকেশন কীভাবে পাওয়া যায়?',
    a: 'মেনু > ক্রিয়েটর ড্যাশবোর্ড > ব্লু ব্যাজ ভেরিফিকেশন ট্যাবে গিয়ে NID/পাসপোর্ট তথ্য জমা দিন। অ্যাডমিন যাচাই করে অনুমোদন দেবেন।',
  },
  {
    q: 'মনিটাইজেশন ও ৫০/৫০ রেভিনিউ শেয়ার কীভাবে কাজ করে?',
    a: 'ক্রিয়েটর ড্যাশবোর্ডের মনিটাইজেশন ট্যাবে ফলোয়ার, ভিউ ও পোস্টের টার্গেট পূরণ হলে আবেদন করতে পারবেন। অনুমোদনের পর আপনার কন্টেন্টের বিজ্ঞাপনের ৫০% আয় আপনার ওয়ালেটে যুক্ত হবে।',
  },
  {
    q: 'প্রোফাইল লক বা কাউকে ব্লক করবেন কীভাবে?',
    a: 'সেটিংস ও প্রাইভেসি > অডিয়েন্স ও দৃশ্যমানতা থেকে প্রোফাইল লক করতে পারবেন এবং ব্লকিং ম্যানেজার থেকে ব্লক/আনব্লক পরিচালনা করতে পারবেন।',
  },
];

export function HelpSupportView({
  currentUser,
  privateInfo,
  onToast,
}: {
  currentUser: UserProfile;
  privateInfo: UserPrivateInfo | null;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [tab, setTab] = useState<'center' | 'inbox' | 'report' | 'policies'>('center');
  const [faqQuery, setFaqQuery] = useState('');
  const [myTickets, setMyTickets] = useState<SupportTicket[]>([]);
  const [myReports, setMyReports] = useState<ReportItem[]>([]);

  // Report a problem form
  const [category, setCategory] = useState('Bug / Technical Issue');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [screenshotUrl, setScreenshotUrl] = useState('');
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const u1 = onSnapshot(
      query(collection(db, 'supportTickets'), where('userId', '==', currentUser.uid)),
      (snap) => setMyTickets(sortByNewest(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) })))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'supportTickets')
    );
    const u2 = onSnapshot(
      query(collection(db, 'reports'), where('reporterId', '==', currentUser.uid)),
      (snap) => setMyReports(sortByNewest(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReportItem, 'id'>) })))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
    );
    return () => {
      u1();
      u2();
    };
  }, [currentUser.uid]);

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return HELP_GUIDES;
    return HELP_GUIDES.filter((g) => g.q.toLowerCase().includes(q) || g.a.toLowerCase().includes(q));
  }, [faqQuery]);

  const handleReportProblem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim() || sending) return;
    setSending(true);
    try {
      let url = screenshotUrl.trim();
      if (screenshotFile) {
        url = await uploadMediaFile(screenshotFile, `support/${currentUser.uid}`);
      }
      await addDoc(collection(db, 'supportTickets'), {
        userId: currentUser.uid,
        userName: currentUser.displayName,
        userEmail: privateInfo?.email || '',
        category,
        subject: subject.trim(),
        message: message.trim(),
        screenshotURL: url,
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSubject('');
      setMessage('');
      setScreenshotUrl('');
      setScreenshotFile(null);
      onToast('success', 'সমস্যা রিপোর্ট জমা হয়েছে! সাপোর্ট ইনবক্সে আপডেট দেখতে পাবেন।');
      setTab('inbox');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'রিপোর্ট পাঠানো যায়নি।');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="flex items-center gap-2.5">
          <HelpCircle className="w-5 h-5 text-[#0866FF]" />
          <div>
            <h2 className="text-base font-bold">হেল্প ও সাপোর্ট (Help & Support)</h2>
            <p className="text-xs text-slate-500">গাইড, সাপোর্ট ইনবক্স, সমস্যা রিপোর্ট ও নীতিমালা</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {[
            { id: 'center', label: 'হেল্প সেন্টার' },
            { id: 'inbox', label: 'সাপোর্ট ইনবক্স' },
            { id: 'report', label: 'সমস্যা রিপোর্ট করুন' },
            { id: 'policies', label: 'নীতিমালা ও নিরাপত্তা' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.id ? 'bg-[#0866FF] text-white' : 'bg-slate-100 dark:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'center' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={faqQuery}
              onChange={(e) => setFaqQuery(e.target.value)}
              placeholder="সাহায্যের বিষয় খুঁজুন..."
              className="w-full h-10 pl-10 pr-4 rounded-full bg-slate-100 dark:bg-slate-800 text-sm"
            />
          </div>
          <div className="space-y-3">
            {filteredFaqs.map((g, idx) => (
              <div key={idx} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-1">
                <div className="text-sm font-bold text-slate-900 dark:text-white">{g.q}</div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{g.a}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'inbox' && (
        <div className="space-y-3">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5">
            <h3 className="text-sm font-bold">সাপোর্ট টিকিট ({myTickets.length})</h3>
            {myTickets.length === 0 ? (
              <p className="text-xs text-slate-500">কোনো সাপোর্ট টিকিট নেই।</p>
            ) : (
              myTickets.map((t) => (
                <div key={t.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>{t.subject}</span>
                    <span className="text-[#0866FF]">{t.status}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{t.message}</p>
                  {t.adminReply && (
                    <div className="mt-1.5 p-2 rounded-lg bg-[#0866FF]/10 text-xs text-[#0866FF]">
                      অ্যাডমিন উত্তর: {t.adminReply}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5">
            <h3 className="text-sm font-bold">আপনার করা রিপোর্ট ({myReports.length})</h3>
            {myReports.length === 0 ? (
              <p className="text-xs text-slate-500">কোনো রিপোর্ট করা হয়নি।</p>
            ) : (
              myReports.map((r) => (
                <div key={r.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs">
                  <span>{r.targetType} · {r.reason}</span>
                  <span className="font-bold">{r.status}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'report' && (
        <form
          onSubmit={handleReportProblem}
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3"
        >
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          >
            <option value="Bug / Technical Issue">বাগ / কারিগরি সমস্যা</option>
            <option value="Payment Issue">পেমেন্ট সংক্রান্ত</option>
            <option value="Account Safety">অ্যাকাউন্ট নিরাপত্তা</option>
            <option value="Feature Request">নতুন ফিচারের পরামর্শ</option>
          </select>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="বিষয় লিখুন..."
            required
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            placeholder="সমস্যার বিস্তারিত বর্ণনা লিখুন..."
            required
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            <input
              type="url"
              value={screenshotUrl}
              onChange={(e) => setScreenshotUrl(e.target.value)}
              placeholder="স্ক্রিনশট URL (ঐচ্ছিক)"
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const picked = e.target.files?.[0] || null;
                if (!picked) {
                  setScreenshotFile(null);
                  return;
                }
                try {
                  validateMediaFile(picked);
                  setScreenshotFile(picked);
                } catch (err) {
                  onToast('error', err instanceof Error ? err.message : 'অবৈধ ছবি ফাইল।');
                  e.target.value = '';
                }
              }}
              className="text-xs"
            />
          </div>
          <button
            type="submit"
            disabled={sending}
            className="w-full h-11 rounded-full bg-[#0866FF] text-white font-bold text-sm"
          >
            {sending ? 'পাঠানো হচ্ছে...' : 'রিপোর্ট জমা দিন'}
          </button>
        </form>
      )}

      {tab === 'policies' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">কমিউনিটি স্ট্যান্ডার্ড ও নীতিমালা</h3>
          <p>১. Esomaz-এ বিদ্বেষমূলক বক্তব্য, স্প্যাম, প্রতারণা এবং অশালীন কন্টেন্ট সম্পূর্ণ নিষিদ্ধ।</p>
          <p>২. ১-টু-১ প্রাইভেট মেসেজ শুধুমাত্র প্রেরক ও প্রাপকের জন্য সুরক্ষিত থাকে।</p>
          <p>৩. আপনার ব্যক্তিগত তথ্য (ইমেইল, ফোন, জন্মদিন, পেমেন্ট বিবরণ) গোপন রাখা হয় এবং তৃতীয় পক্ষের সাথে শেয়ার করা হয় না।</p>
        </div>
      )}
    </div>
  );
}

export function SettingsPrivacyView({
  currentUser,
  privateInfo,
  blocks,
  onUnblock,
  onOpenLanguage,
  onToast,
}: {
  currentUser: UserProfile;
  privateInfo: UserPrivateInfo | null;
  blocks: BlockItem[];
  onUnblock: (blockId: string) => void;
  onOpenLanguage: () => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [section, setSection] = useState<'account' | 'tools' | 'preferences' | 'audience'>('account');
  const [phone, setPhone] = useState(privateInfo?.phone || '');
  const [birthday, setBirthday] = useState(privateInfo?.birthday || '');
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const settings: UserSettings = privateInfo?.settings || {};

  useEffect(() => {
    setPhone(privateInfo?.phone || '');
    setBirthday(privateInfo?.birthday || '');
  }, [privateInfo]);

  const updateSettings = async (patch: Partial<UserSettings>) => {
    const nextSettings = { ...settings, ...patch };
    try {
      await updateDoc(doc(db, 'users', currentUser.uid, 'private', 'info'), {
        settings: nextSettings,
        updatedAt: serverTimestamp(),
      });
      if (typeof patch.showOnlineStatus === 'boolean') {
        await updateDoc(doc(db, 'users', currentUser.uid), {
          isOnline: patch.showOnlineStatus,
          updatedAt: serverTimestamp(),
        });
      }
      onToast('success', 'সেটিংস সেভ করা হয়েছে।');
    } catch {
      onToast('error', 'সেটিংস আপডেট করা যায়নি।');
    }
  };

  const savePersonalDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateDoc(doc(db, 'users', currentUser.uid, 'private', 'info'), {
        phone: phone.trim(),
        birthday: birthday.trim(),
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'ব্যক্তিগত তথ্য সেভ হয়েছে!');
    } catch {
      onToast('error', 'তথ্য সেভ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser || newPassword.length < 6) {
      onToast('error', 'কমপক্ষে ৬ অক্ষরের নতুন পাসওয়ার্ড দিন।');
      return;
    }
    try {
      await updatePassword(auth.currentUser, newPassword);
      setNewPassword('');
      onToast('success', 'পাসওয়ার্ড পরিবর্তন হয়েছে!');
    } catch (err) {
      onToast('error', mapFirebaseAuthError(err));
    }
  };

  const handleVerifyEmail = async () => {
    if (!auth.currentUser) return;
    try {
      await sendEmailVerification(auth.currentUser);
      onToast('success', 'ভেরিফিকেশন ইমেইল পাঠানো হয়েছে!');
    } catch (err) {
      onToast('error', mapFirebaseAuthError(err));
    }
  };

  const toggleProfileLock = async () => {
    try {
      await updateDoc(doc(db, 'users', currentUser.uid), {
        isProfileLocked: !currentUser.isProfileLocked,
        updatedAt: serverTimestamp(),
      });
      onToast('success', !currentUser.isProfileLocked ? 'প্রোফাইল লক করা হয়েছে।' : 'প্রোফাইল আনলক করা হয়েছে।');
    } catch {
      onToast('error', 'প্রোফাইল লক আপডেট করা যায়নি।');
    }
  };

  const handleDeleteAccount = async () => {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'users', currentUser.uid, 'private', 'info')).catch(() => undefined);
      await deleteDoc(doc(db, 'users', currentUser.uid)).catch(() => undefined);
      await deleteUser(auth.currentUser);
      onToast('info', 'আপনার অ্যাকাউন্ট ডিলিট করা হয়েছে।');
    } catch (err) {
      onToast('error', mapFirebaseAuthError(err));
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="flex items-center gap-2.5">
          <Settings className="w-5 h-5 text-[#0866FF]" />
          <div>
            <h2 className="text-base font-bold">সেটিংস ও প্রাইভেসি (Settings & Privacy)</h2>
            <p className="text-xs text-slate-500">অ্যাকাউন্ট, নিরাপত্তা, প্রেফারেন্স এবং অডিয়েন্স নিয়ন্ত্রণ</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {[
            { id: 'account', label: 'অ্যাকাউন্ট ও নিরাপত্তা' },
            { id: 'tools', label: 'টুলস ও প্রাইভেসি চেকআপ' },
            { id: 'preferences', label: 'প্রেফারেন্স ও ডার্ক মোড' },
            { id: 'audience', label: 'অডিয়েন্স ও ব্লকিং' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id as typeof section)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                section === t.id ? 'bg-[#0866FF] text-white' : 'bg-slate-100 dark:bg-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {section === 'account' && (
        <div className="space-y-4">
          <form
            onSubmit={savePersonalDetails}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3"
          >
            <h3 className="text-sm font-bold">ব্যক্তিগত তথ্য ও ইমেইল ভেরিফিকেশন</h3>
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs">
              <span>ইমেইল: {privateInfo?.email || auth.currentUser?.email}</span>
              {auth.currentUser?.emailVerified ? (
                <span className="text-emerald-600 font-bold">ভেরিফায়েড ✓</span>
              ) : (
                <button
                  type="button"
                  onClick={handleVerifyEmail}
                  className="text-[#0866FF] font-bold hover:underline"
                >
                  ইমেইল ভেরিফাই করুন
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="ফোন নম্বর"
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <input
                type="date"
                value={birthday}
                onChange={(e) => setBirthday(e.target.value)}
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-5 h-9 rounded-full bg-[#0866FF] text-white text-xs font-bold"
            >
              {saving ? 'সেভ হচ্ছে...' : 'তথ্য সেভ করুন'}
            </button>
          </form>

          <form
            onSubmit={handleChangePassword}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3"
          >
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Shield className="w-4 h-4 text-[#0866FF]" />
              <span>পাসওয়ার্ড ও সিকিউরিটি</span>
            </h3>
            <div className="flex gap-2">
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)"
                className="flex-1 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <button type="submit" className="px-4 h-10 rounded-full bg-[#0866FF] text-white text-xs font-bold">
                পরিবর্তন করুন
              </button>
            </div>
            <div className="space-y-2 pt-2 text-xs">
              <label className="flex items-center justify-between cursor-pointer">
                <span>টু-ফ্যাক্টর অথেনটিকেশন (2FA)</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings.twoFactorEnabled)}
                  onChange={(e) => updateSettings({ twoFactorEnabled: e.target.checked })}
                />
              </label>
              <label className="flex items-center justify-between cursor-pointer">
                <span>লগইন সতর্কতা (Login Alerts)</span>
                <input
                  type="checkbox"
                  checked={settings.loginAlerts !== false}
                  onChange={(e) => updateSettings({ loginAlerts: e.target.checked })}
                />
              </label>
            </div>
          </form>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 p-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-bold text-rose-600">অ্যাকাউন্ট ডিলিট করুন</div>
              <div className="text-xs text-slate-500">স্থায়ীভাবে আপনার প্রোফাইল ও অ্যাকাউন্ট মুছে ফেলুন</div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                লগ আউট
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                className="px-4 py-2 rounded-full bg-rose-600 text-white text-xs font-bold"
              >
                ডিলিট অ্যাকাউন্ট
              </button>
            </div>
          </div>
        </div>
      )}

      {section === 'tools' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3 text-sm">
          <h3 className="font-bold">প্রাইভেসি চেকআপ ও ডিফল্ট অডিয়েন্স</h3>
          <div className="flex items-center justify-between">
            <span className="text-xs">ভবিষ্যৎ পোস্টের ডিফল্ট অডিয়েন্স</span>
            <select
              value={settings.defaultPrivacy || 'public'}
              onChange={(e) =>
                updateSettings({ defaultPrivacy: e.target.value as 'public' | 'friends' | 'only_me' })
              }
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            >
              <option value="public">পাবলিক</option>
              <option value="friends">শুধু বন্ধু</option>
              <option value="only_me">শুধু আমি</option>
            </select>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs text-slate-600 dark:text-slate-300">
            ফ্যামিলি ও সুপারভিশন: নিরাপদ সোশ্যাল অভিজ্ঞতার জন্য আপনার অ্যাকাউন্ট প্রাইভেসি নিয়মিত যাচাই করুন।
          </div>
        </div>
      )}

      {section === 'preferences' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3 text-xs">
          <h3 className="text-sm font-bold">প্রেফারেন্স, থিম ও নোটিফিকেশন</h3>

          <div className="flex items-center justify-between">
            <span>ডার্ক মোড (Dark Mode)</span>
            <select
              value={settings.darkMode || 'light'}
              onChange={(e) =>
                updateSettings({ darkMode: e.target.value as 'light' | 'dark' | 'system' })
              }
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="light">অফ (লাইট)</option>
              <option value="dark">অন (ডার্ক)</option>
              <option value="system">সিস্টেম ডিফল্ট</option>
            </select>
          </div>

          <div className="flex items-center justify-between">
            <span>ভাষা পরিবর্তন (Language)</span>
            <button
              type="button"
              onClick={onOpenLanguage}
              className="px-3.5 py-1.5 rounded-full bg-[#0866FF]/10 text-[#0866FF] font-bold"
            >
              ভাষা নির্বাচন করুন
            </button>
          </div>

          <label className="flex items-center justify-between cursor-pointer">
            <span>রিঅ্যাকশন সংখ্যা লুকান (Hide Reaction Count)</span>
            <input
              type="checkbox"
              checked={Boolean(settings.hideReactionCounts)}
              onChange={(e) => updateSettings({ hideReactionCounts: e.target.checked })}
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer">
            <span>ভিডিও অটোপ্লে (Autoplay)</span>
            <input
              type="checkbox"
              checked={settings.autoplayVideos !== false}
              onChange={(e) => updateSettings({ autoplayVideos: e.target.checked })}
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer">
            <span>কুইয়েট মোড (Quiet Mode)</span>
            <input
              type="checkbox"
              checked={Boolean(settings.quietMode)}
              onChange={(e) => updateSettings({ quietMode: e.target.checked })}
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer">
            <span>লাইক ও কমেন্ট নোটিফিকেশন</span>
            <input
              type="checkbox"
              checked={settings.notifLikes !== false}
              onChange={(e) => updateSettings({ notifLikes: e.target.checked, notifComments: e.target.checked })}
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer">
            <span>ফ্রেন্ড রিকোয়েস্ট ও মেসেজ নোটিফিকেশন</span>
            <input
              type="checkbox"
              checked={settings.notifMessages !== false}
              onChange={(e) => updateSettings({ notifMessages: e.target.checked, notifFriendRequests: e.target.checked })}
            />
          </label>
        </div>
      )}

      {section === 'audience' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#0866FF]" />
                <div>
                  <div className="text-sm font-bold">প্রোফাইল লকিং (Profile Locking)</div>
                  <div className="text-slate-500">লক করলে শুধু বন্ধুরা আপনার পোস্ট দেখতে পারবে</div>
                </div>
              </div>
              <button
                type="button"
                onClick={toggleProfileLock}
                className={`px-4 py-1.5 rounded-full font-bold ${
                  currentUser.isProfileLocked ? 'bg-[#0866FF] text-white' : 'bg-slate-100 dark:bg-slate-800'
                }`}
              >
                {currentUser.isProfileLocked ? 'লক করা ✓' : 'লক করুন'}
              </button>
            </div>

            <label className="flex items-center justify-between cursor-pointer pt-2 border-t border-slate-100 dark:border-slate-800">
              <span>সক্রিয় স্ট্যাটাস দেখান (Active Status)</span>
              <input
                type="checkbox"
                checked={settings.showOnlineStatus !== false}
                onChange={(e) => updateSettings({ showOnlineStatus: e.target.checked })}
              />
            </label>

            <div className="flex items-center justify-between">
              <span>কে ফ্রেন্ড রিকোয়েস্ট পাঠাতে পারবে?</span>
              <select
                value={settings.friendRequestAudience || 'everyone'}
                onChange={(e) =>
                  updateSettings({ friendRequestAudience: e.target.value as 'everyone' | 'friends_of_friends' })
                }
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="everyone">সকলে</option>
                <option value="friends_of_friends">বন্ধুদের বন্ধু</option>
              </select>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <ShieldBan className="w-4 h-4 text-rose-500" />
              <span>ব্লকিং ম্যানেজার ({blocks.length})</span>
            </h3>
            {blocks.length === 0 ? (
              <p className="text-xs text-slate-500">আপনি কাউকে ব্লক করেননি।</p>
            ) : (
              blocks.map((b) => (
                <div key={b.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs">
                  <span className="font-bold">{b.blockedName || b.blockedId}</span>
                  <button
                    type="button"
                    onClick={() => onUnblock(b.id)}
                    className="px-3 py-1 rounded-full bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 font-semibold"
                  >
                    আনব্লক করুন
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
