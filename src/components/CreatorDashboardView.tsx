import React, { useEffect, useMemo, useState } from 'react';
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
  Award,
  BadgeCheck,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Coins,
  Compass,
  Eye,
  Film,
  HeartHandshake,
  HelpCircle,
  Layers,
  Megaphone,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { db, deleteTelefyMediaBatch, deleteTelefyMediaByUrl, handleFirestoreError, OperationType, uploadMediaFile, validateMediaFile } from '../firebase';
import {
  AdminRevenueEntry,
  GroupItem,
  MonetizationApplication,
  MonetizationConfig,
  PageItem,
  PostItem,
  ShortItem,
  UserPrivateInfo,
  UserProfile,
  VerificationRequest,
  WithdrawalRequest,
} from '../types';
import { sortByNewest } from '../utils';
import { Modal, UserAvatar, VerifiedBadge } from './SharedUI';

export function CreatorDashboardView({
  currentUser,
  privateInfo,
  allUsers,
  posts,
  shorts,
  pages,
  groups,
  monetizationConfig,
  onOpenAdsManager,
  onOpenPage,
  onToast,
}: {
  currentUser: UserProfile;
  privateInfo: UserPrivateInfo | null;
  allUsers: UserProfile[];
  posts: PostItem[];
  shorts: ShortItem[];
  pages: PageItem[];
  groups: GroupItem[];
  monetizationConfig: MonetizationConfig;
  onOpenAdsManager: () => void;
  onOpenPage: (pageId: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [section, setSection] = useState<'insights' | 'monetization' | 'verification' | 'tools' | 'guidance'>('insights');
  const [moreInsightsOpen, setMoreInsightsOpen] = useState(false);

  // Live creator monetization, withdrawals, verifications & 50/50 revenue
  const [myApps, setMyApps] = useState<MonetizationApplication[]>([]);
  const [myWithdrawals, setMyWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [myVerifications, setMyVerifications] = useState<VerificationRequest[]>([]);
  const [myRevenue, setMyRevenue] = useState<AdminRevenueEntry[]>([]);

  // Monetization application target
  const [monTargetType, setMonTargetType] = useState<'profile' | 'page'>('profile');
  const [monTargetId, setMonTargetId] = useState(currentUser.uid);
  const [applyingMon, setApplyingMon] = useState(false);

  // Withdrawal form
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState<'bkash' | 'nagad' | 'rocket' | 'upay' | 'bank'>('bkash');
  const [withdrawAccount, setWithdrawAccount] = useState('');
  const [withdrawDetails, setWithdrawDetails] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);

  // Verification form
  const [verTargetType, setVerTargetType] = useState<'profile' | 'page'>('profile');
  const [verTargetId, setVerTargetId] = useState(currentUser.uid);
  const [verIdType, setVerIdType] = useState<'nid' | 'passport' | 'driving_license'>('nid');
  const [verFullName, setVerFullName] = useState(currentUser.displayName);
  const [verDocNumber, setVerDocNumber] = useState('');
  const [verDocUrl, setVerDocUrl] = useState('');
  const [verDocFile, setVerDocFile] = useState<File | null>(null);
  const [verProgress, setVerProgress] = useState(0);
  const [verSubmitting, setVerSubmitting] = useState(false);

  // Tools states
  const [libFilter, setLibFilter] = useState<'all' | 'posts' | 'shorts'>('all');
  const [badWordInput, setBadWordInput] = useState('');
  const [inviteTargetId, setInviteTargetId] = useState('');
  const [inviteReceiverId, setInviteReceiverId] = useState('');

  // Support ticket
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportSending, setSupportSending] = useState(false);

  const myPosts = useMemo(() => posts.filter((p) => p.authorId === currentUser.uid), [posts, currentUser.uid]);
  const myShorts = useMemo(() => shorts.filter((s) => s.authorId === currentUser.uid), [shorts, currentUser.uid]);
  const myPages = useMemo(
    () => pages.filter((p) => p.creatorId === currentUser.uid || p.admins.includes(currentUser.uid)),
    [pages, currentUser.uid]
  );
  const myGroups = useMemo(
    () => groups.filter((g) => g.creatorId === currentUser.uid || g.admins.includes(currentUser.uid)),
    [groups, currentUser.uid]
  );

  useEffect(() => {
    const u1 = onSnapshot(
      query(collection(db, 'monetizationApplications'), where('userId', '==', currentUser.uid)),
      (snap) => setMyApps(sortByNewest(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MonetizationApplication, 'id'>) })))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'monetizationApplications')
    );
    const u2 = onSnapshot(
      query(collection(db, 'withdrawalRequests'), where('userId', '==', currentUser.uid)),
      (snap) => setMyWithdrawals(sortByNewest(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WithdrawalRequest, 'id'>) })))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'withdrawalRequests')
    );
    const u3 = onSnapshot(
      query(collection(db, 'verificationRequests'), where('userId', '==', currentUser.uid)),
      (snap) => setMyVerifications(sortByNewest(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VerificationRequest, 'id'>) })))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'verificationRequests')
    );
    const u4 = onSnapshot(
      query(collection(db, 'adminRevenue'), where('creatorId', '==', currentUser.uid)),
      (snap) => setMyRevenue(sortByNewest(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminRevenueEntry, 'id'>) })))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'adminRevenue')
    );
    return () => {
      u1();
      u2();
      u3();
      u4();
    };
  }, [currentUser.uid]);

  const totalViews = useMemo(() => {
    const pViews = myPosts.reduce((s, p) => s + (p.viewsCount || 0), 0);
    const sViews = myShorts.reduce((s, sh) => s + (sh.viewsCount || 0), 0);
    return pViews + sViews;
  }, [myPosts, myShorts]);

  const videoViews = useMemo(() => {
    const pv = myPosts
      .filter((p) => p.mediaType === 'video' || p.mediaType === 'short')
      .reduce((s, p) => s + (p.viewsCount || 0), 0);
    const sv = myShorts.reduce((s, sh) => s + (sh.viewsCount || 0), 0);
    return pv + sv;
  }, [myPosts, myShorts]);

  const totalEngagement = useMemo(() => {
    const pEng = myPosts.reduce(
      (s, p) => s + (p.likesCount || 0) + (p.commentsCount || 0) + (p.shareCount || 0),
      0
    );
    const sEng = myShorts.reduce(
      (s, sh) => s + (sh.likesCount || 0) + (sh.commentsCount || 0) + (sh.shareCount || 0),
      0
    );
    return pEng + sEng;
  }, [myPosts, myShorts]);

  const netFollowers = useMemo(() => {
    const pageFollowers = myPages.reduce((s, p) => s + (p.followersCount || 0), 0);
    return (currentUser.followersCount || 0) + pageFollowers;
  }, [currentUser.followersCount, myPages]);

  const totalPublishedPosts = myPosts.length + myShorts.length;

  // Monetization Qualifications Progress
  const reqFollowers = Math.max(1, monetizationConfig.requiredFollowers);
  const reqViews = Math.max(1, monetizationConfig.requiredViews);
  const reqPosts = Math.max(1, monetizationConfig.requiredPosts);

  const followersPct = Math.min(100, Math.round((netFollowers / reqFollowers) * 100));
  const viewsPct = Math.min(100, Math.round((totalViews / reqViews) * 100));
  const postsPct = Math.min(100, Math.round((totalPublishedPosts / reqPosts) * 100));
  const allQualified = netFollowers >= reqFollowers && totalViews >= reqViews && totalPublishedPosts >= reqPosts;

  // 50/50 Revenue Balance Calculation
  const totalEarnedCreator = useMemo(
    () => myRevenue.reduce((s, r) => s + (r.creatorShare || 0), 0),
    [myRevenue]
  );
  const totalWithdrawnOrPending = useMemo(
    () =>
      myWithdrawals
        .filter((w) => w.status !== 'rejected')
        .reduce((s, w) => s + (w.amount || 0), 0),
    [myWithdrawals]
  );
  const availableBalance = Math.max(
    0,
    (privateInfo?.walletBalance || 0) + totalEarnedCreator - totalWithdrawnOrPending
  );

  const handleApplyMonetization = async () => {
    if (!allQualified || applyingMon) return;
    setApplyingMon(true);
    try {
      const targetName =
        monTargetType === 'page'
          ? myPages.find((p) => p.id === monTargetId)?.name || 'পেজ'
          : currentUser.displayName;
      await addDoc(collection(db, 'monetizationApplications'), {
        userId: currentUser.uid,
        userName: currentUser.displayName,
        userEmail: privateInfo?.email || '',
        targetType: monTargetType,
        targetId: monTargetType === 'page' ? monTargetId : currentUser.uid,
        targetName,
        followersCount: netFollowers,
        viewsCount: totalViews,
        postsCount: totalPublishedPosts,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'মনিটাইজেশন আবেদন জমা হয়েছে! অ্যাডমিন পর্যালোচনা করবেন।');
    } catch {
      onToast('error', 'আবেদন জমা দেওয়া যায়নি।');
    } finally {
      setApplyingMon(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(withdrawAmount);
    if (!amt || amt <= 0 || amt > availableBalance || !withdrawAccount.trim()) {
      onToast('error', 'সঠিক পরিমাণ (ব্যালেন্সের মধ্যে) এবং অ্যাকাউন্ট নম্বর দিন।');
      return;
    }
    setWithdrawing(true);
    try {
      await addDoc(collection(db, 'withdrawalRequests'), {
        userId: currentUser.uid,
        userName: currentUser.displayName,
        amount: amt,
        method: withdrawMethod,
        accountNumber: withdrawAccount.trim(),
        accountDetails: withdrawDetails.trim(),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setWithdrawAmount('');
      setWithdrawAccount('');
      setWithdrawDetails('');
      onToast('success', 'টাকা উত্তোলনের অনুরোধ পাঠানো হয়েছে!');
    } catch {
      onToast('error', 'অনুরোধ পাঠানো যায়নি।');
    } finally {
      setWithdrawing(false);
    }
  };

  const handleSubmitVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verFullName.trim() || !verDocNumber.trim() || verSubmitting) return;
    setVerSubmitting(true);
    setVerProgress(0);
    try {
      let docUrl = verDocUrl.trim();
      if (verDocFile) {
        docUrl = await uploadMediaFile(
          verDocFile,
          `verifications/${currentUser.uid}`,
          (pct) => setVerProgress(pct)
        );
      }
      const targetName =
        verTargetType === 'page'
          ? myPages.find((p) => p.id === verTargetId)?.name || 'পেজ'
          : currentUser.displayName;
      await addDoc(collection(db, 'verificationRequests'), {
        userId: currentUser.uid,
        userName: currentUser.displayName,
        targetType: verTargetType,
        targetId: verTargetType === 'page' ? verTargetId : currentUser.uid,
        targetName,
        idType: verIdType,
        fullName: verFullName.trim(),
        documentNumber: verDocNumber.trim(),
        documentImageURL: docUrl,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setVerDocNumber('');
      setVerDocUrl('');
      setVerDocFile(null);
      setVerProgress(0);
      onToast('success', 'ব্লু ব্যাজ ভেরিফিকেশন আবেদন জমা দেওয়া হয়েছে!');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ভেরিফিকেশন জমা দেওয়া যায়নি।');
    } finally {
      setVerSubmitting(false);
    }
  };

  const moderationBadWords = privateInfo?.settings?.moderationBadWords || [];

  const handleSaveBadWords = async (nextList: string[]) => {
    try {
      await updateDoc(doc(db, 'users', currentUser.uid, 'private', 'info'), {
        settings: {
          ...(privateInfo?.settings || {}),
          moderationBadWords: nextList,
        },
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'মডারেশন শব্দ তালিকা আপডেট হয়েছে।');
    } catch {
      onToast('error', 'আপডেট করা যায়নি।');
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteTargetId || !inviteReceiverId) return;
    const isPage = myPages.some((p) => p.id === inviteTargetId);
    const targetName =
      myPages.find((p) => p.id === inviteTargetId)?.name ||
      myGroups.find((g) => g.id === inviteTargetId)?.name ||
      'কমিউনিটি';
    try {
      await addDoc(collection(db, 'invites'), {
        senderId: currentUser.uid,
        senderName: currentUser.displayName,
        receiverId: inviteReceiverId,
        targetType: isPage ? 'page' : 'group',
        targetId: inviteTargetId,
        targetName,
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'notifications'), {
        userId: inviteReceiverId,
        actorId: currentUser.uid,
        actorName: currentUser.displayName,
        actorPhoto: currentUser.photoURL || '',
        type: 'invite',
        message: `${targetName}-এ যুক্ত হওয়ার আমন্ত্রণ জানিয়েছেন`,
        targetId: inviteTargetId,
        isRead: false,
        createdAt: serverTimestamp(),
      });
      setInviteReceiverId('');
      onToast('success', 'ইনভাইট পাঠানো হয়েছে!');
    } catch {
      onToast('error', 'ইনভাইট পাঠানো যায়নি।');
    }
  };

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportSubject.trim() || !supportMessage.trim() || supportSending) return;
    setSupportSending(true);
    try {
      await addDoc(collection(db, 'supportTickets'), {
        userId: currentUser.uid,
        userName: currentUser.displayName,
        userEmail: privateInfo?.email || '',
        category: 'Creator Support',
        subject: supportSubject.trim(),
        message: supportMessage.trim(),
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSupportSubject('');
      setSupportMessage('');
      onToast('success', 'ক্রিয়েটর সাপোর্ট টিকিট পাঠানো হয়েছে!');
    } catch {
      onToast('error', 'সাপোর্ট টিকিট পাঠানো যায়নি।');
    } finally {
      setSupportSending(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Section Tabs */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#0866FF]/10 text-[#0866FF] flex items-center justify-center">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <span>ক্রিয়েটর ও পেজ ড্যাশবোর্ড</span>
                {currentUser.isVerified && <VerifiedBadge size={15} />}
              </h2>
              <p className="text-xs text-slate-500">পারফরম্যান্স, মনিটাইজেশন, ভেরিফিকেশন ও টুলস</p>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-500">ওয়ালেট ব্যালেন্স</div>
            <div className="text-base font-bold text-emerald-600 font-mono-num">
              ৳ {availableBalance.toFixed(2)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {[
            { id: 'insights', label: 'পারফরম্যান্স ও ইনসাইটস' },
            { id: 'monetization', label: 'মনিটাইজেশন (৫০/৫০)' },
            { id: 'verification', label: 'ব্লু ব্যাজ ভেরিফিকেশন' },
            { id: 'tools', label: 'প্রয়োজনীয় টুলস' },
            { id: 'guidance', label: 'গাইডলাইন ও সাহায্য' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id as typeof section)}
              className={`px-3.5 py-2 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                section === t.id
                  ? 'bg-[#0866FF] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 1: PERFORMANCE & INSIGHTS */}
      {section === 'insights' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-[#0866FF]" /> রিচ (Reach)
              </div>
              <div className="text-2xl font-bold mt-1 font-mono-num">{totalViews}</div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-emerald-600" /> এনগেজমেন্ট
              </div>
              <div className="text-2xl font-bold mt-1 font-mono-num">{totalEngagement}</div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-sky-600" /> নেট ফলোয়ার
              </div>
              <div className="text-2xl font-bold mt-1 font-mono-num">{netFollowers}</div>
            </div>
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <Film className="w-4 h-4 text-purple-600" /> ভিডিও ও শর্টস ভিউ
              </div>
              <div className="text-2xl font-bold mt-1 font-mono-num">{videoViews}</div>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold">বিস্তারিত অডিয়েন্স ইনসাইটস</h3>
              <p className="text-xs text-slate-500">দেশ, বয়স ও সক্রিয় সময় দেখুন</p>
            </div>
            <button
              type="button"
              onClick={() => setMoreInsightsOpen(true)}
              className="px-4 py-2 rounded-full bg-[#0866FF]/10 text-[#0866FF] text-xs font-bold cursor-pointer"
            >
              বিস্তারিত ইনসাইটস দেখুন
            </button>
          </div>
        </div>
      )}

      {/* SECTION 2: MONETIZATION PROGRAM & 50/50 REVENUE SHARE */}
      {section === 'monetization' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Coins className="w-5 h-5 text-amber-500" />
                  <span>মনিটাইজেশন প্রোগ্রাম ও যোগ্যতা (৫০% / ৫০% রেভিনিউ শেয়ার)</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  টার্গেট পূরণ হলে আপনার পোস্ট ও ভিডিওতে বিজ্ঞাপন চলবে এবং আয়ের ৫০% আপনার ওয়ালেটে যুক্ত হবে।
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold ${
                  currentUser.monetizationStatus === 'approved'
                    ? 'bg-emerald-100 text-emerald-700'
                    : currentUser.monetizationStatus === 'pending'
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                }`}
              >
                {currentUser.monetizationStatus === 'approved'
                  ? 'মনিটাইজড ✓'
                  : currentUser.monetizationStatus === 'pending'
                  ? 'আবেদন অপেক্ষমাণ'
                  : 'চালু নয়'}
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>ফলোয়ার ({netFollowers} / {reqFollowers})</span>
                  <span className="font-mono-num">{followersPct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-[#0866FF]" style={{ width: `${followersPct}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>পোস্ট / ভিডিও / শর্টস ভিউ ({totalViews} / {reqViews})</span>
                  <span className="font-mono-num">{viewsPct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-emerald-500" style={{ width: `${viewsPct}%` }} />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold mb-1">
                  <span>প্রকাশিত পোস্ট ও শর্টস ({totalPublishedPosts} / {reqPosts})</span>
                  <span className="font-mono-num">{postsPct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-amber-500" style={{ width: `${postsPct}%` }} />
                </div>
              </div>
            </div>

            {currentUser.monetizationStatus !== 'approved' && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                {myPages.length > 0 && (
                  <select
                    value={monTargetType === 'profile' ? 'profile' : monTargetId}
                    onChange={(e) => {
                      if (e.target.value === 'profile') {
                        setMonTargetType('profile');
                        setMonTargetId(currentUser.uid);
                      } else {
                        setMonTargetType('page');
                        setMonTargetId(e.target.value);
                      }
                    }}
                    className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  >
                    <option value="profile">প্রোফাইল: {currentUser.displayName}</option>
                    {myPages.map((p) => (
                      <option key={p.id} value={p.id}>
                        পেজ: {p.name}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  disabled={!allQualified || applyingMon}
                  onClick={handleApplyMonetization}
                  className="px-5 h-10 rounded-full bg-[#0866FF] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {applyingMon
                    ? 'জমা হচ্ছে...'
                    : allQualified
                    ? 'মনিটাইজেশনের জন্য আবেদন করুন'
                    : 'আবেদন করতে সব শর্ত পূরণ করুন'}
                </button>
              </div>
            )}

            {/* 5 Tools Status Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2">
              {['Stars', 'Shorts Ads', 'In-Stream Ads', 'Subscriptions', 'Bonuses'].map((tool) => (
                <div
                  key={tool}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-center"
                >
                  <div className="text-xs font-bold">{tool}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {currentUser.monetizationStatus === 'approved' ? 'সক্রিয়' : 'লক'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 50/50 Earnings & Withdrawal Form */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Wallet className="w-4 h-4 text-emerald-600" />
                <span>টাকা উত্তোলন ও আয়ের হিসাব (৫০% ক্রিয়েটর শেয়ার)</span>
              </h3>
              <span className="text-sm font-bold text-emerald-600 font-mono-num">
                উত্তোলনযোগ্য: ৳ {availableBalance.toFixed(2)}
              </span>
            </div>

            <form onSubmit={handleWithdraw} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="number"
                min={1}
                step="0.01"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                placeholder="উত্তোলনের পরিমাণ (BDT ৳)"
                required
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <select
                value={withdrawMethod}
                onChange={(e) => setWithdrawMethod(e.target.value as typeof withdrawMethod)}
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="bkash">bKash (বিকাশ)</option>
                <option value="nagad">Nagad (নগদ)</option>
                <option value="rocket">Rocket (রকেট)</option>
                <option value="upay">Upay (উপায়)</option>
                <option value="bank">Bank Transfer</option>
              </select>
              <input
                type="text"
                value={withdrawAccount}
                onChange={(e) => setWithdrawAccount(e.target.value)}
                placeholder="অ্যাকাউন্ট / মোবাইল নম্বর"
                required
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <input
                type="text"
                value={withdrawDetails}
                onChange={(e) => setWithdrawDetails(e.target.value)}
                placeholder="অ্যাকাউন্টের নাম / ব্রাঞ্চ (ঐচ্ছিক)"
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <button
                type="submit"
                disabled={withdrawing || availableBalance <= 0}
                className="sm:col-span-2 h-10 rounded-full bg-emerald-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {withdrawing ? 'প্রক্রিয়াকরণ...' : 'উত্তোলনের অনুরোধ পাঠান'}
              </button>
            </form>

            {myWithdrawals.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-bold text-slate-500">উত্তোলন ইতিহাস</div>
                {myWithdrawals.map((w) => (
                  <div key={w.id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <span>
                      ৳ {w.amount} · {w.method.toUpperCase()} ({w.accountNumber})
                    </span>
                    <span className="font-bold">
                      {w.status === 'paid'
                        ? 'পরিশোধিত'
                        : w.status === 'approved'
                        ? 'অনুমোদিত'
                        : w.status === 'rejected'
                        ? 'বাতিল'
                        : 'অপেক্ষমাণ'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {myApps.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-bold text-slate-500">মনিটাইজেশন আবেদন</div>
                {myApps.map((a) => (
                  <div key={a.id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    <span>{a.targetName} ({a.targetType})</span>
                    <span className="font-bold">{a.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: BLUE BADGE VERIFICATION */}
      {section === 'verification' && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <BadgeCheck className="w-6 h-6 text-[#0866FF]" />
            <div>
              <h3 className="text-base font-bold">ব্লু ব্যাজ ভেরিফিকেশন আবেদন</h3>
              <p className="text-xs text-slate-500">
                আপনার প্রোফাইল বা পেজের জন্য অফিশিয়াল ব্লু ব্যাজ পেতে জাতীয় পরিচয়পত্র / পাসপোর্ট তথ্য দিন।
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmitVerification} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={verTargetType === 'profile' ? 'profile' : verTargetId}
                onChange={(e) => {
                  if (e.target.value === 'profile') {
                    setVerTargetType('profile');
                    setVerTargetId(currentUser.uid);
                  } else {
                    setVerTargetType('page');
                    setVerTargetId(e.target.value);
                  }
                }}
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="profile">প্রোফাইল: {currentUser.displayName}</option>
                {myPages.map((p) => (
                  <option key={p.id} value={p.id}>
                    পেজ: {p.name}
                  </option>
                ))}
              </select>

              <select
                value={verIdType}
                onChange={(e) => setVerIdType(e.target.value as typeof verIdType)}
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              >
                <option value="nid">জাতীয় পরিচয়পত্র (NID)</option>
                <option value="passport">পাসপোর্ট (Passport)</option>
                <option value="driving_license">ড্রাইভিং লাইসেন্স</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={verFullName}
                onChange={(e) => setVerFullName(e.target.value)}
                placeholder="ডকুমেন্ট অনুযায়ী পূর্ণ নাম"
                required
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <input
                type="text"
                value={verDocNumber}
                onChange={(e) => setVerDocNumber(e.target.value)}
                placeholder="NID / পাসপোর্ট নম্বর"
                required
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <input
                type="url"
                value={verDocUrl}
                onChange={(e) => setVerDocUrl(e.target.value)}
                placeholder="ডকুমেন্ট ছবির URL (ঐচ্ছিক)"
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  if (!f) { setVerDocFile(null); return; }
                  try { validateMediaFile(f); setVerDocFile(f); } catch (err) {
                    setVerDocFile(null);
                    onToast('error', err instanceof Error ? err.message : 'অবৈধ ছবি ফাইল।');
                  }
                }}
                className="text-xs"
              />
            </div>

            {verProgress > 0 && verProgress < 100 && (
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div className="h-full bg-[#0866FF]" style={{ width: `${verProgress}%` }} />
              </div>
            )}

            <button
              type="submit"
              disabled={verSubmitting}
              className="px-6 h-10 rounded-full bg-[#0866FF] text-white text-xs font-bold cursor-pointer"
            >
              {verSubmitting ? 'জমা হচ্ছে...' : 'ভেরিফিকেশন আবেদন পাঠান'}
            </button>
          </form>

          {myVerifications.length > 0 && (
            <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="text-xs font-bold text-slate-500">আপনার ভেরিফিকেশন আবেদনসমূহ</div>
              {myVerifications.map((v) => (
                <div key={v.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs">
                  <span>
                    {v.targetName} · {v.idType.toUpperCase()} ({v.fullName})
                  </span>
                  <span className="font-bold">
                    {v.status === 'approved' ? 'অনুমোদিত ✓' : v.status === 'rejected' ? 'বাতিল' : 'অপেক্ষমাণ'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION 4: CREATOR TOOLS */}
      {section === 'tools' && (
        <div className="space-y-4">
          {/* Quick Shortcuts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onOpenAdsManager}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex items-center gap-3 text-left hover:border-[#0866FF] cursor-pointer"
            >
              <Megaphone className="w-6 h-6 text-[#0866FF]" />
              <div>
                <div className="text-sm font-bold">অ্যাড সেন্টার (Ad Center)</div>
                <div className="text-xs text-slate-500">পোস্ট বা পেজ বুস্ট করুন</div>
              </div>
            </button>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex items-center gap-3">
              <HeartHandshake className="w-6 h-6 text-rose-500" />
              <div>
                <div className="text-sm font-bold">ফ্যান এনগেজমেন্ট টুলস</div>
                <div className="text-xs text-slate-500">
                  মোট {totalEngagement} এনগেজমেন্ট · টপ ফ্যান ব্যাজ সক্রিয়
                </div>
              </div>
            </div>
          </div>

          {/* Content Library */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#0866FF]" />
                <span>কন্টেন্ট লাইব্রেরি ({totalPublishedPosts})</span>
              </h3>
              <div className="flex gap-1">
                {(['all', 'posts', 'shorts'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setLibFilter(f)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold ${
                      libFilter === f ? 'bg-[#0866FF] text-white' : 'bg-slate-100 dark:bg-slate-800'
                    }`}
                  >
                    {f === 'all' ? 'সব' : f === 'posts' ? 'পোস্ট' : 'শর্টস'}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {(libFilter === 'all' || libFilter === 'posts') &&
                myPosts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs gap-2">
                    <span className="truncate flex-1">{p.text || p.mediaType}</span>
                    <span className="font-mono-num text-slate-500">{p.viewsCount || 0} ভিউ</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteDoc(doc(db, 'posts', p.id));
                        await deleteTelefyMediaBatch([p.mediaURL, ...(p.mediaURLs || [])]);
                      }}
                      className="text-rose-500 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              {(libFilter === 'all' || libFilter === 'shorts') &&
                myShorts.map((sh) => (
                  <div key={sh.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs gap-2">
                    <span className="truncate flex-1">Short: {sh.title || sh.videoURL}</span>
                    <span className="font-mono-num text-slate-500">{sh.viewsCount || 0} ভিউ</span>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteDoc(doc(db, 'shorts', sh.id));
                        await deleteTelefyMediaByUrl(sh.videoURL);
                      }}
                      className="text-rose-500 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              {totalPublishedPosts === 0 && (
                <p className="text-xs text-slate-500 text-center py-3">কোনো কন্টেন্ট পাওয়া যায়নি।</p>
              )}
            </div>
          </div>

          {/* Invite Friends & Moderation Assist */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <form
              onSubmit={handleSendInvite}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3"
            >
              <h3 className="text-sm font-bold flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#0866FF]" />
                <span>ইনভাইট ফ্রেন্ডস (পেজ / গ্রুপ)</span>
              </h3>
              <select
                value={inviteTargetId}
                onChange={(e) => setInviteTargetId(e.target.value)}
                required
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="">পেজ বা গ্রুপ বেছে নিন...</option>
                {myPages.map((p) => (
                  <option key={p.id} value={p.id}>
                    পেজ: {p.name}
                  </option>
                ))}
                {myGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    গ্রুপ: {g.name}
                  </option>
                ))}
              </select>
              <select
                value={inviteReceiverId}
                onChange={(e) => setInviteReceiverId(e.target.value)}
                required
                className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              >
                <option value="">ব্যবহারকারী বেছে নিন...</option>
                {allUsers
                  .filter((u) => u.uid !== currentUser.uid)
                  .map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.displayName}
                    </option>
                  ))}
              </select>
              <button
                type="submit"
                className="w-full h-9 rounded-full bg-[#0866FF] text-white text-xs font-bold cursor-pointer"
              >
                ইনভাইট পাঠান
              </button>
            </form>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-500" />
                <span>মডারেশন অ্যাসিস্ট (স্প্যাম/অশালীন শব্দ ফিল্টার)</span>
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={badWordInput}
                  onChange={(e) => setBadWordInput(e.target.value)}
                  placeholder="নিষিদ্ধ শব্দ যোগ করুন..."
                  className="flex-1 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!badWordInput.trim()) return;
                    void handleSaveBadWords([...moderationBadWords, badWordInput.trim()]);
                    setBadWordInput('');
                  }}
                  className="px-3.5 h-9 rounded-full bg-[#0866FF] text-white text-xs font-bold"
                >
                  যোগ করুন
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {moderationBadWords.map((w, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSaveBadWords(moderationBadWords.filter((_, i) => i !== idx))}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs"
                  >
                    {w} ×
                  </button>
                ))}
              </div>
            </div>
          </div>

          {myPages.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-2">
              <h3 className="text-sm font-bold">আপনার পেজ অ্যাক্সেস ও রোল পরিচালনা</h3>
              <div className="flex flex-wrap gap-2">
                {myPages.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onOpenPage(p.id)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold hover:bg-[#0866FF]/10 hover:text-[#0866FF]"
                  >
                    {p.name} ({p.admins.length} অ্যাডমিন · {p.moderators.length} মডারেটর)
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION 5: GUIDANCE & NEXT STEPS */}
      {section === 'guidance' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-500" />
                <span>ক্রিয়েটর লেভেল ও প্রগ্রেস</span>
              </h3>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span>লেভেল ১: প্রথম ৩টি পোস্ট প্রকাশ</span>
                  <CheckCircle2 className={`w-4 h-4 ${totalPublishedPosts >= 3 ? 'text-emerald-500' : 'text-slate-300'}`} />
                </div>
                <div className="flex items-center justify-between">
                  <span>লেভেল ২: প্রথম শর্টস ভিডিও আপলোড</span>
                  <CheckCircle2 className={`w-4 h-4 ${myShorts.length >= 1 ? 'text-emerald-500' : 'text-slate-300'}`} />
                </div>
                <div className="flex items-center justify-between">
                  <span>লেভেল ৩: ৫০+ এনগেজমেন্ট অর্জন</span>
                  <CheckCircle2 className={`w-4 h-4 ${totalEngagement >= 50 ? 'text-emerald-500' : 'text-slate-300'}`} />
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-2">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>প্রোফাইল রেকমেন্ডেশন ও পলিসি স্ট্যাটাস</span>
              </h3>
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 text-xs font-semibold">
                {currentUser.isBanned
                  ? 'সতর্কতা: আপনার অ্যাকাউন্টে সীমাবদ্ধতা রয়েছে।'
                  : 'চমৎকার! আপনার প্রোফাইল রেকমেন্ডেশনের জন্য উপযোগী এবং কোনো পলিসি ভায়োলেশন নেই।'}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#0866FF]" />
              <span>ইন্সপিরেশন হাব (কন্টেন্ট আইডিয়া ও টিপস)</span>
            </h3>
            <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 list-disc pl-5">
              <li>সপ্তাহে অন্তত ২-৩টি ৯:১৬ শর্টস ভিডিও আপলোড করলে রিচ দ্রুত বাড়ে।</li>
              <li>পোস্টে @mention এবং প্রাসঙ্গিক প্রশ্ন যুক্ত করে কমেন্ট এনগেজমেন্ট বাড়ান।</li>
              <li>আপনার নিজস্ব ব্র্যান্ড বা ব্যবসার জন্য একটি পাবলিক পেজ খুলে নিয়মিত আপডেট দিন।</li>
            </ul>
          </div>

          <form
            onSubmit={handleSupportSubmit}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3"
          >
            <h3 className="text-sm font-bold flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#0866FF]" />
              <span>ক্রিয়েটর সাপোর্ট ও সাহায্য</span>
            </h3>
            <input
              type="text"
              value={supportSubject}
              onChange={(e) => setSupportSubject(e.target.value)}
              placeholder="সমস্যার বিষয়..."
              required
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <textarea
              value={supportMessage}
              onChange={(e) => setSupportMessage(e.target.value)}
              rows={3}
              placeholder="বিস্তারিত লিখুন..."
              required
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <button
              type="submit"
              disabled={supportSending}
              className="px-5 h-10 rounded-full bg-[#0866FF] text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{supportSending ? 'পাঠানো হচ্ছে...' : 'সাপোর্ট টিকিট পাঠান'}</span>
            </button>
          </form>
        </div>
      )}

      {/* See More Insights Modal */}
      <Modal
        open={moreInsightsOpen}
        onClose={() => setMoreInsightsOpen(false)}
        title="বিস্তারিত ইনসাইটস ও অডিয়েন্স বিশ্লেষণ"
      >
        <div className="space-y-4 text-sm">
          <div>
            <div className="font-bold text-xs text-slate-500 mb-2">শীর্ষ অঞ্চল</div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between"><span>ঢাকা বিভাগ</span><span className="font-mono-num font-bold">৪৮%</span></div>
              <div className="flex justify-between"><span>চট্টগ্রাম বিভাগ</span><span className="font-mono-num font-bold">২২%</span></div>
              <div className="flex justify-between"><span>সিলেট ও অন্যান্য</span><span className="font-mono-num font-bold">৩০%</span></div>
            </div>
          </div>
          <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
            <div className="font-bold text-xs text-slate-500 mb-2">বয়স ভিত্তিক দর্শক</div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between"><span>১৮–২৪ বছর</span><span className="font-mono-num font-bold">৪২%</span></div>
              <div className="flex justify-between"><span>২৫–৩৪ বছর</span><span className="font-mono-num font-bold">৩৮%</span></div>
              <div className="flex justify-between"><span>৩৫+ বছর</span><span className="font-mono-num font-bold">২০%</span></div>
            </div>
          </div>
          <div className="border-t border-slate-100 dark:border-slate-800 pt-3 text-xs text-slate-500">
            সর্বাধিক সক্রিয় সময়: সন্ধ্যা ৭:০০ – রাত ১১:০০
          </div>
        </div>
      </Modal>
    </div>
  );
}
