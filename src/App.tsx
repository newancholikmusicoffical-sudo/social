import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signOut,
  User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BarChart3,
  Bell,
  Bookmark,
  Film,
  Flag,
  Globe,
  HelpCircle,
  Home,
  LayoutGrid,
  LogOut,
  Megaphone,
  Menu,
  MessageCircle,
  Moon,
  PlusSquare,
  Search,
  Settings,
  Shield,
  ShoppingBag,
  Sun,
  Users,
  UsersRound,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  auth,
  BRAND_LOGO_PATH,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { useLanguage } from './i18n';
import {
  AdCampaign,
  AdPackage,
  BlockItem,
  FriendshipItem,
  GroupItem,
  MarketplaceItem,
  MonetizationConfig,
  NavTab,
  NotificationItem,
  PageItem,
  PaymentConfig,
  PostItem,
  SavedItem,
  ShortItem,
  StoryItem,
  UserPrivateInfo,
  UserProfile,
} from './types';
import { sortByNewest } from './utils';
import { AdminPanelView } from './components/AdminPanelView';
import { AdsManagerView } from './components/AdsManagerView';
import { AuthScreen, ensureUserDocuments } from './components/AuthScreen';
import { CreatorDashboardView } from './components/CreatorDashboardView';
import { FeedView } from './components/FeedView';
import { ChatView, FriendsView } from './components/FriendsAndChatView';
import { MarketplaceView } from './components/MarketplaceView';
import { PagesAndGroupsView } from './components/PagesAndGroupsView';
import { PostCard } from './components/PostCard';
import { ProfileView } from './components/ProfileView';
import { NotificationsView, SearchView } from './components/SearchAndNotificationsView';
import {
  HelpSupportView,
  LanguageSwitcherView,
  SavedView,
  SettingsPrivacyView,
} from './components/SettingsAndHelpView';
import { Modal, ToastContainer, ToastMessage, UserAvatar, VerifiedBadge } from './components/SharedUI';
import { ShortsView } from './components/ShortsView';

export default function App() {
  const { t, setLang } = useLanguage();

  // Auth & readiness gate
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Core Firestore state
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [shorts, setShorts] = useState<ShortItem[]>([]);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [groups, setGroups] = useState<GroupItem[]>([]);
  const [marketplaceItems, setMarketplaceItems] = useState<MarketplaceItem[]>([]);
  const [adPackages, setAdPackages] = useState<AdPackage[]>([]);
  const [approvedAds, setApprovedAds] = useState<AdCampaign[]>([]);
  const [myAds, setMyAds] = useState<AdCampaign[]>([]);
  const [friendships, setFriendships] = useState<FriendshipItem[]>([]);
  const [blocks, setBlocks] = useState<BlockItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [savedItems, setSavedItems] = useState<SavedItem[]>([]);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);
  const [monetizationConfig, setMonetizationConfig] = useState<MonetizationConfig>({
    requiredFollowers: 10,
    requiredViews: 100,
    requiredPosts: 3,
  });

  // Navigation & UI state
  const [activeTab, setActiveTab] = useState<NavTab>('feed');
  const [selectedProfileUid, setSelectedProfileUid] = useState<string | null>(null);
  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [selectedChatPartner, setSelectedChatPartner] = useState<UserProfile | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showLanguageSubView, setShowLanguageSubView] = useState(false);
  const [sharedPostPreview, setSharedPostPreview] = useState<PostItem | null>(null);

  const onToast = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Auth listener + redirect completion
  useEffect(() => {
    void getRedirectResult(auth)
      .then(async (res) => {
        if (res?.user) {
          await ensureUserDocuments(res.user);
        }
      })
      .catch(() => undefined);

    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          await ensureUserDocuments(user);
        } catch {
          // Handled inside ensureUserDocuments
        }
      } else {
        setPrivateInfo(null);
        setAllUsers([]);
        setPosts([]);
        setStories([]);
        setShorts([]);
        setPages([]);
        setGroups([]);
        setMarketplaceItems([]);
        setAdPackages([]);
        setApprovedAds([]);
        setMyAds([]);
        setFriendships([]);
        setBlocks([]);
        setNotifications([]);
        setSavedItems([]);
      }
      setAuthReady(true);
    });

    return unsub;
  }, []);

  // Handle ?post=id or ?short=id deep links
  useEffect(() => {
    if (!firebaseUser) return;
    const params = new URLSearchParams(window.location.search);
    const postId = params.get('post');
    const shortId = params.get('short');
    if (shortId) {
      setActiveTab('shorts');
    } else if (postId) {
      const match = posts.find((p) => p.id === postId);
      if (match) {
        setSharedPostPreview(match);
      } else {
        void getDoc(doc(db, 'posts', postId)).then((snap) => {
          if (snap.exists()) {
            setSharedPostPreview({
              id: snap.id,
              ...(snap.data() as Omit<PostItem, 'id'>),
            });
          }
        });
      }
    }
  }, [firebaseUser, posts]);

  // Firestore listeners (only after auth is ready & user signed in)
  useEffect(() => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    setPostsLoading(true);

    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        collection(db, 'users'),
        (snap) => {
          setAllUsers(
            snap.docs.map((d) => ({
              uid: d.id,
              ...(d.data() as Omit<UserProfile, 'uid'>),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'users')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid, 'private', 'info'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as UserPrivateInfo;
            setPrivateInfo(data);
            if (data.settings?.language) {
              setLang(data.settings.language);
            }
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/private/info`)
      )
    );

    let publicPosts: PostItem[] = [];
    let myPosts: PostItem[] = [];
    const syncPosts = () => {
      const map = new Map<string, PostItem>();
      [...publicPosts, ...myPosts].forEach((p) => map.set(p.id, p));
      setPosts(sortByNewest(Array.from(map.values())));
      setPostsLoading(false);
    };

    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), where('privacy', 'in', ['public', 'friends'])),
        (snap) => {
          publicPosts = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PostItem, 'id'>),
          }));
          syncPosts();
        },
        (err) => {
          setPostsLoading(false);
          handleFirestoreError(err, OperationType.LIST, 'posts');
        }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'posts'), where('authorId', '==', uid)),
        (snap) => {
          myPosts = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PostItem, 'id'>),
          }));
          syncPosts();
        },
        (err) => {
          setPostsLoading(false);
          handleFirestoreError(err, OperationType.LIST, 'posts');
        }
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'stories'),
        (snap) => {
          setStories(
            sortByNewest(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<StoryItem, 'id'>),
              }))
            )
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'stories')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'shorts'),
        (snap) => {
          setShorts(
            sortByNewest(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<ShortItem, 'id'>),
              }))
            )
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'shorts')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'pages'),
        (snap) => {
          setPages(
            sortByNewest(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<PageItem, 'id'>),
              }))
            )
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'pages')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'groups'),
        (snap) => {
          setGroups(
            sortByNewest(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<GroupItem, 'id'>),
              }))
            )
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'groups')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'marketplace'),
        (snap) => {
          setMarketplaceItems(
            sortByNewest(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<MarketplaceItem, 'id'>),
              }))
            )
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'marketplace')
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'adPackages'),
        (snap) => {
          setAdPackages(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<AdPackage, 'id'>),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'adPackages')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'ads'), where('status', '==', 'approved')),
        (snap) => {
          setApprovedAds(
            sortByNewest(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<AdCampaign, 'id'>),
              }))
            )
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'ads')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'ads'), where('advertiserId', '==', uid)),
        (snap) => {
          setMyAds(
            sortByNewest(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<AdCampaign, 'id'>),
              }))
            )
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'ads')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'friendships'), where('users', 'array-contains', uid)),
        (snap) => {
          setFriendships(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<FriendshipItem, 'id'>),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'friendships')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'blocks'), where('blockerId', '==', uid)),
        (snap) => {
          setBlocks(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<BlockItem, 'id'>),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'blocks')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), where('userId', '==', uid)),
        (snap) => {
          setNotifications(
            sortByNewest(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<NotificationItem, 'id'>),
              }))
            )
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'savedItems'), where('userId', '==', uid)),
        (snap) => {
          setSavedItems(
            sortByNewest(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<SavedItem, 'id'>),
              }))
            )
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'savedItems')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'paymentConfig'),
        (snap) => {
          if (snap.exists()) {
            setPaymentConfig(snap.data() as PaymentConfig);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'settings/paymentConfig')
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'monetizationConfig'),
        (snap) => {
          if (snap.exists()) {
            setMonetizationConfig(snap.data() as MonetizationConfig);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'settings/monetizationConfig')
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser, setLang]);

  // Apply Dark Mode to documentElement
  useEffect(() => {
    const mode = privateInfo?.settings?.darkMode || 'light';
    const root = document.documentElement;
    if (mode === 'dark') {
      root.classList.add('dark');
    } else if (mode === 'light') {
      root.classList.remove('dark');
    } else {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.classList.toggle('dark', prefersDark);
    }
  }, [privateInfo?.settings?.darkMode]);

  const currentUser: UserProfile | null = useMemo(() => {
    if (!firebaseUser) return null;
    const found = allUsers.find((u) => u.uid === firebaseUser.uid);
    if (found) return found;
    return {
      uid: firebaseUser.uid,
      displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'ব্যবহারকারী',
      nameLower: (firebaseUser.displayName || 'user').toLowerCase(),
      photoURL: firebaseUser.photoURL || '',
      isVerified: false,
      isBanned: false,
    };
  }, [firebaseUser, allUsers]);

  const isAdmin = Boolean(
    firebaseUser?.email && firebaseUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  const friendIds = useMemo(() => {
    const set = new Set<string>();
    if (!firebaseUser) return set;
    friendships.forEach((f) => {
      if (f.status === 'accepted') {
        const other = f.users.find((id) => id !== firebaseUser.uid);
        if (other) set.add(other);
      }
    });
    return set;
  }, [friendships, firebaseUser]);

  const blockedIds = useMemo(() => new Set(blocks.map((b) => b.blockedId)), [blocks]);
  const savedIds = useMemo(() => new Set(savedItems.map((s) => s.itemId)), [savedItems]);
  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const friendUsers = useMemo(
    () => allUsers.filter((u) => friendIds.has(u.uid) && !blockedIds.has(u.uid)),
    [allUsers, friendIds, blockedIds]
  );

  const activeProfileUser = useMemo(() => {
    const targetUid = selectedProfileUid || currentUser?.uid;
    if (!targetUid) return null;
    return allUsers.find((u) => u.uid === targetUid) || currentUser;
  }, [selectedProfileUid, allUsers, currentUser]);

  // Actions
  const handleOpenProfile = (uid: string) => {
    setSelectedProfileUid(uid);
    setShowLanguageSubView(false);
    setActiveTab('profile');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartChat = (user: UserProfile) => {
    setSelectedChatPartner(user);
    setShowLanguageSubView(false);
    setActiveTab('chat');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleSave = async (post: PostItem) => {
    if (!currentUser) return;
    const saveDocId = `${currentUser.uid}_${post.id}`;
    const existing = savedItems.find((s) => s.itemId === post.id || s.id === saveDocId);
    try {
      if (existing) {
        await deleteDoc(doc(db, 'savedItems', existing.id));
        onToast('info', 'সেভড তালিকা থেকে সরানো হয়েছে।');
      } else {
        await setDoc(doc(db, 'savedItems', saveDocId), {
          userId: currentUser.uid,
          itemId: post.id,
          itemType: 'post',
          snapshot: {
            authorName: post.authorName,
            text: post.text || '',
            mediaURL: post.mediaURL || '',
          },
          createdAt: serverTimestamp(),
        });
        onToast('success', 'পোস্টটি সেভ করা হয়েছে!');
      }
    } catch {
      onToast('error', 'সেভ আপডেট করা যায়নি।');
    }
  };

  const handleRemoveSaved = async (saveId: string) => {
    try {
      await deleteDoc(doc(db, 'savedItems', saveId));
      onToast('info', 'সেভড তালিকা থেকে সরানো হয়েছে।');
    } catch {
      onToast('error', 'সরানো যায়নি।');
    }
  };

  const handleBlockUser = async (targetUid: string, targetName: string) => {
    if (!currentUser || targetUid === currentUser.uid) return;
    if (blockedIds.has(targetUid)) {
      onToast('info', 'এই ব্যবহারকারী ইতিমধ্যেই ব্লক করা আছে।');
      return;
    }
    try {
      await addDoc(collection(db, 'blocks'), {
        blockerId: currentUser.uid,
        blockedId: targetUid,
        blockedName: targetName,
        createdAt: serverTimestamp(),
      });
      onToast('info', `${targetName}-কে ব্লক করা হয়েছে।`);
    } catch {
      onToast('error', 'ব্লক করা যায়নি।');
    }
  };

  const handleUnblockUser = async (blockId: string) => {
    try {
      await deleteDoc(doc(db, 'blocks', blockId));
      onToast('success', 'আনব্লক করা হয়েছে।');
    } catch {
      onToast('error', 'আনব্লক করা যায়নি।');
    }
  };

  const handleToggleDarkMode = async () => {
    if (!currentUser) return;
    const isDark = document.documentElement.classList.contains('dark');
    const nextMode: 'light' | 'dark' = isDark ? 'light' : 'dark';
    try {
      await updateDoc(doc(db, 'users', currentUser.uid, 'private', 'info'), {
        settings: {
          ...(privateInfo?.settings || {}),
          darkMode: nextMode,
        },
        updatedAt: serverTimestamp(),
      });
    } catch {
      document.documentElement.classList.toggle('dark', nextMode === 'dark');
    }
  };

  const handleLogout = async () => {
    try {
      if (currentUser) {
        await updateDoc(doc(db, 'users', currentUser.uid), {
          isOnline: false,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }
      await signOut(auth);
      setActiveTab('feed');
      onToast('info', 'লগ আউট সম্পন্ন হয়েছে।');
    } catch {
      onToast('error', 'লগ আউট করতে সমস্যা হয়েছে।');
    }
  };

  const navigateTab = (tab: NavTab) => {
    setShowLanguageSubView(false);
    if (tab !== 'pages') setSelectedPageId(null);
    if (tab !== 'groups') setSelectedGroupId(null);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Loading gate
  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F0F2F5] dark:bg-slate-950 gap-3">
        <img
          src={BRAND_LOGO_PATH}
          alt="বন্ধুমেলা"
          className="w-16 h-16 rounded-2xl object-cover shadow-md"
        />
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
          {t('loading')}
        </p>
      </div>
    );
  }

  // Signed-out login screen
  if (!firebaseUser || !currentUser) {
    return (
      <>
        <AuthScreen onToast={onToast} />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Banned user lock screen
  if (currentUser.isBanned && !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F0F2F5] dark:bg-slate-950 p-4">
        <div className="max-w-md w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4 shadow-sm">
          <Shield className="w-12 h-12 text-rose-500 mx-auto" />
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            আপনার অ্যাকাউন্টটি সাময়িকভাবে স্থগিত করা হয়েছে
          </h1>
          <p className="text-sm text-slate-500">
            কমিউনিটি নীতিমালা ভঙ্গের কারণে অ্যাডমিন আপনার অ্যাকাউন্টটি ব্লক করেছেন। সহায়তার জন্য সাপোর্টে যোগাযোগ করুন।
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full py-2.5 rounded-full bg-[#0866FF] text-white text-sm font-bold cursor-pointer"
          >
            {t('logout')}
          </button>
        </div>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  const isWideView = activeTab === 'admin' || activeTab === 'creator' || activeTab === 'marketplace';

  const leftNavItems: { id: NavTab; label: string; icon: React.ReactNode; show?: boolean }[] = [
    { id: 'feed', label: t('home'), icon: <Home className="w-5 h-5 text-[#0866FF]" /> },
    { id: 'shorts', label: t('shorts'), icon: <Film className="w-5 h-5 text-rose-500" /> },
    { id: 'friends', label: t('friends'), icon: <Users className="w-5 h-5 text-sky-600" /> },
    { id: 'chat', label: t('messages'), icon: <MessageCircle className="w-5 h-5 text-indigo-500" /> },
    { id: 'pages', label: t('pages'), icon: <Flag className="w-5 h-5 text-amber-600" /> },
    { id: 'groups', label: t('groups'), icon: <UsersRound className="w-5 h-5 text-teal-600" /> },
    { id: 'marketplace', label: t('marketplace'), icon: <ShoppingBag className="w-5 h-5 text-emerald-600" /> },
    { id: 'ads', label: t('adsManager'), icon: <Megaphone className="w-5 h-5 text-orange-600" /> },
    { id: 'creator', label: t('creatorDashboard'), icon: <BarChart3 className="w-5 h-5 text-blue-600" /> },
    { id: 'saved', label: t('saved'), icon: <Bookmark className="w-5 h-5 text-violet-600" /> },
    { id: 'settings', label: t('settingsPrivacy'), icon: <Settings className="w-5 h-5 text-slate-600 dark:text-slate-300" /> },
    { id: 'help', label: t('helpSupport'), icon: <HelpCircle className="w-5 h-5 text-cyan-600" /> },
    { id: 'admin', label: t('adminPanel'), icon: <Shield className="w-5 h-5 text-rose-600" />, show: isAdmin },
  ];

  return (
    <div className="min-h-screen bg-[#F0F2F5] dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20 md:pb-8">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-5">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-2 sm:gap-4">
          {/* Brand + Search */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigateTab('feed')}
              className="flex items-center gap-2 shrink-0 cursor-pointer"
            >
              <img
                src={BRAND_LOGO_PATH}
                alt="বন্ধুমেলা"
                className="w-9 h-9 rounded-xl object-cover shadow-xs"
              />
              <span className="font-extrabold text-lg tracking-tight text-[#0866FF] hidden sm:inline">
                {t('brand')}
              </span>
            </button>

            <div className="relative w-40 sm:w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => {
                  if (activeTab !== 'search') setActiveTab('search');
                }}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeTab !== 'search') setActiveTab('search');
                }}
                placeholder={t('searchPlaceholder')}
                className="w-full h-9 pl-9 pr-3 rounded-full bg-slate-100 dark:bg-slate-800 text-xs sm:text-sm outline-none focus:ring-2 focus:ring-[#0866FF]/30"
              />
            </div>
          </div>

          {/* Center desktop navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {[
              { id: 'feed' as NavTab, label: t('home'), icon: <Home className="w-5 h-5" /> },
              { id: 'shorts' as NavTab, label: t('shorts'), icon: <Film className="w-5 h-5" /> },
              { id: 'friends' as NavTab, label: t('friends'), icon: <Users className="w-5 h-5" /> },
              { id: 'marketplace' as NavTab, label: t('marketplace'), icon: <ShoppingBag className="w-5 h-5" /> },
              { id: 'menu' as NavTab, label: t('menu'), icon: <LayoutGrid className="w-5 h-5" /> },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                title={item.label}
                className={`h-11 px-4 lg:px-6 rounded-xl flex items-center gap-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  activeTab === item.id
                    ? 'text-[#0866FF] bg-[#0866FF]/10'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {item.icon}
                <span className="hidden xl:inline">{item.label}</span>
              </button>
            ))}
          </nav>

          {/* Right action buttons */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigateTab('chat')}
              className={`min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                activeTab === 'chat'
                  ? 'bg-[#0866FF] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
              title={t('messages')}
              aria-label={t('messages')}
            >
              <MessageCircle className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => navigateTab('notifications')}
              className={`relative min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                activeTab === 'notifications'
                  ? 'bg-[#0866FF] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
              title={t('notifications')}
              aria-label={t('notifications')}
            >
              <Bell className="w-5 h-5" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleDarkMode}
              className="hidden sm:flex min-h-[40px] min-w-[40px] rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 items-center justify-center cursor-pointer"
              title="থিম পরিবর্তন"
              aria-label="থিম পরিবর্তন"
            >
              {privateInfo?.settings?.darkMode === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleOpenProfile(currentUser.uid)}
              className="rounded-full ring-2 ring-transparent hover:ring-[#0866FF]/40 transition-all cursor-pointer"
              title={currentUser.displayName}
            >
              <UserAvatar src={currentUser.photoURL} name={currentUser.displayName} size={36} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <div className="max-w-7xl mx-auto px-2.5 sm:px-4 pt-4 flex items-start gap-5">
        {/* Left Desktop Sidebar */}
        <aside className="hidden lg:flex flex-col w-60 shrink-0 sticky top-18 max-h-[calc(100vh-5rem)] overflow-y-auto space-y-1 pr-1">
          <button
            type="button"
            onClick={() => handleOpenProfile(currentUser.uid)}
            className="flex items-center gap-2.5 p-2.5 rounded-xl hover:bg-white dark:hover:bg-slate-900 transition-colors text-left cursor-pointer"
          >
            <UserAvatar
              src={currentUser.photoURL}
              name={currentUser.displayName}
              size={34}
              isOnline={currentUser.isOnline}
            />
            <span className="text-sm font-bold truncate flex items-center gap-1">
              <span className="truncate">{currentUser.displayName}</span>
              {currentUser.isVerified && <VerifiedBadge size={14} />}
            </span>
          </button>

          {leftNavItems
            .filter((item) => item.show !== false)
            .map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  activeTab === item.id && !showLanguageSubView
                    ? 'bg-white dark:bg-slate-900 text-[#0866FF] shadow-xs'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-900/70'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            ))}

          <button
            type="button"
            onClick={() => {
              setShowLanguageSubView(true);
              setActiveTab('settings');
            }}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
              showLanguageSubView
                ? 'bg-white dark:bg-slate-900 text-[#0866FF] shadow-xs'
                : 'text-slate-700 dark:text-slate-200 hover:bg-white/80 dark:hover:bg-slate-900/70'
            }`}
          >
            <Globe className="w-5 h-5 text-emerald-600" />
            <span>{t('language')}</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
            <span>{t('logout')}</span>
          </button>
        </aside>

        {/* Center Main Column */}
        <main className={`flex-1 min-w-0 mx-auto ${isWideView ? 'max-w-5xl' : 'max-w-2xl'}`}>
          {activeTab === 'feed' && (
            <FeedView
              currentUser={currentUser}
              allUsers={allUsers}
              posts={posts}
              stories={stories}
              shorts={shorts}
              approvedAds={approvedAds}
              friendIds={friendIds}
              blockedIds={blockedIds}
              savedIds={savedIds}
              isAdmin={isAdmin}
              loading={postsLoading}
              hideReactionCounts={privateInfo?.settings?.hideReactionCounts}
              moderationBadWords={privateInfo?.settings?.moderationBadWords}
              onOpenProfile={handleOpenProfile}
              onOpenShorts={() => navigateTab('shorts')}
              onToggleSave={handleToggleSave}
              onBlockUser={handleBlockUser}
              onToast={onToast}
            />
          )}

          {activeTab === 'shorts' && (
            <ShortsView
              shorts={shorts}
              currentUser={currentUser}
              isAdmin={isAdmin}
              onOpenProfile={handleOpenProfile}
              onToast={onToast}
            />
          )}

          {activeTab === 'friends' && (
            <FriendsView
              currentUser={currentUser}
              allUsers={allUsers}
              friendships={friendships}
              blockedIds={blockedIds}
              onOpenProfile={handleOpenProfile}
              onStartChat={handleStartChat}
              onBlockUser={handleBlockUser}
              onToast={onToast}
            />
          )}

          {activeTab === 'chat' && (
            <ChatView
              currentUser={currentUser}
              allUsers={allUsers}
              selectedPartner={selectedChatPartner}
              onSelectPartner={setSelectedChatPartner}
              onOpenProfile={handleOpenProfile}
              onToast={onToast}
            />
          )}

          {activeTab === 'search' && (
            <SearchView
              queryText={searchQuery}
              onQueryChange={setSearchQuery}
              currentUser={currentUser}
              allUsers={allUsers}
              posts={posts}
              pages={pages}
              groups={groups}
              isAdmin={isAdmin}
              onOpenProfile={handleOpenProfile}
              onStartChat={handleStartChat}
              onOpenPage={(id) => {
                setSelectedPageId(id);
                setActiveTab('pages');
              }}
              onOpenGroup={(id) => {
                setSelectedGroupId(id);
                setActiveTab('groups');
              }}
              onToast={onToast}
            />
          )}

          {activeTab === 'notifications' && (
            <NotificationsView
              currentUser={currentUser}
              notifications={notifications}
              onOpenProfile={handleOpenProfile}
              onToast={onToast}
            />
          )}

          {activeTab === 'profile' && activeProfileUser && (
            <ProfileView
              profileUser={activeProfileUser}
              currentUser={currentUser}
              allUsers={allUsers}
              posts={posts}
              shorts={shorts}
              friendships={friendships}
              isAdmin={isAdmin}
              onOpenProfile={handleOpenProfile}
              onStartChat={handleStartChat}
              onBlockUser={handleBlockUser}
              onToast={onToast}
            />
          )}

          {activeTab === 'pages' && (
            <PagesAndGroupsView
              mode="pages"
              selectedId={selectedPageId}
              onSelectId={setSelectedPageId}
              currentUser={currentUser}
              allUsers={allUsers}
              pages={pages}
              groups={groups}
              posts={posts}
              isAdmin={isAdmin}
              onOpenProfile={handleOpenProfile}
              onToast={onToast}
            />
          )}

          {activeTab === 'groups' && (
            <PagesAndGroupsView
              mode="groups"
              selectedId={selectedGroupId}
              onSelectId={setSelectedGroupId}
              currentUser={currentUser}
              allUsers={allUsers}
              pages={pages}
              groups={groups}
              posts={posts}
              isAdmin={isAdmin}
              onOpenProfile={handleOpenProfile}
              onToast={onToast}
            />
          )}

          {activeTab === 'marketplace' && (
            <MarketplaceView
              items={marketplaceItems}
              currentUser={currentUser}
              allUsers={allUsers}
              isAdmin={isAdmin}
              onStartChat={handleStartChat}
              onOpenProfile={handleOpenProfile}
              onToast={onToast}
            />
          )}

          {activeTab === 'ads' && (
            <AdsManagerView
              currentUser={currentUser}
              adPackages={adPackages}
              myAds={myAds}
              paymentConfig={paymentConfig}
              onToast={onToast}
            />
          )}

          {activeTab === 'creator' && (
            <CreatorDashboardView
              currentUser={currentUser}
              privateInfo={privateInfo}
              allUsers={allUsers}
              posts={posts}
              shorts={shorts}
              pages={pages}
              groups={groups}
              monetizationConfig={monetizationConfig}
              onOpenAdsManager={() => navigateTab('ads')}
              onOpenPage={(id) => {
                setSelectedPageId(id);
                setActiveTab('pages');
              }}
              onToast={onToast}
            />
          )}

          {activeTab === 'saved' && (
            <SavedView savedItems={savedItems} onRemove={handleRemoveSaved} />
          )}

          {activeTab === 'settings' && (
            showLanguageSubView ? (
              <LanguageSwitcherView
                currentUser={currentUser}
                privateInfo={privateInfo}
                onToast={onToast}
              />
            ) : (
              <SettingsPrivacyView
                currentUser={currentUser}
                privateInfo={privateInfo}
                blocks={blocks}
                onUnblock={handleUnblockUser}
                onOpenLanguage={() => setShowLanguageSubView(true)}
                onToast={onToast}
              />
            )
          )}

          {activeTab === 'help' && (
            <HelpSupportView
              currentUser={currentUser}
              privateInfo={privateInfo}
              onToast={onToast}
            />
          )}

          {activeTab === 'admin' && isAdmin && (
            <AdminPanelView
              currentUser={currentUser}
              allUsers={allUsers}
              posts={posts}
              shorts={shorts}
              pages={pages}
              groups={groups}
              marketplaceItems={marketplaceItems}
              adPackages={adPackages}
              paymentConfig={paymentConfig}
              monetizationConfig={monetizationConfig}
              onToast={onToast}
            />
          )}

          {activeTab === 'menu' && (
            <div className="space-y-4">
              {/* Profile card */}
              <button
                type="button"
                onClick={() => handleOpenProfile(currentUser.uid)}
                className="w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex items-center gap-3 text-left shadow-xs cursor-pointer"
              >
                <UserAvatar
                  src={currentUser.photoURL}
                  name={currentUser.displayName}
                  size={48}
                  isOnline={currentUser.isOnline}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-base font-bold flex items-center gap-1.5">
                    <span className="truncate">{currentUser.displayName}</span>
                    {currentUser.isVerified && <VerifiedBadge size={15} />}
                  </div>
                  <div className="text-xs text-slate-500">আপনার প্রোফাইল দেখুন ও এডিট করুন</div>
                </div>
              </button>

              {/* Grid of all sections */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {leftNavItems
                  .filter((item) => item.show !== false && item.id !== 'feed')
                  .map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTab(item.id)}
                      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col items-start gap-2 hover:border-[#0866FF]/40 transition-colors text-left cursor-pointer"
                    >
                      {item.icon}
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {item.label}
                      </span>
                    </button>
                  ))}

                <button
                  type="button"
                  onClick={() => {
                    setShowLanguageSubView(true);
                    setActiveTab('settings');
                  }}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col items-start gap-2 hover:border-[#0866FF]/40 transition-colors text-left cursor-pointer"
                >
                  <Globe className="w-5 h-5 text-emerald-600" />
                  <span className="text-sm font-bold">{t('language')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleDarkMode}
                  className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col items-start gap-2 hover:border-[#0866FF]/40 transition-colors text-left cursor-pointer"
                >
                  {privateInfo?.settings?.darkMode === 'dark' ? (
                    <Sun className="w-5 h-5 text-amber-400" />
                  ) : (
                    <Moon className="w-5 h-5 text-slate-600" />
                  )}
                  <span className="text-sm font-bold">
                    {privateInfo?.settings?.darkMode === 'dark' ? 'লাইট মোড' : 'ডার্ক মোড'}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-300 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                {t('logout')}
              </button>
            </div>
          )}
        </main>

        {/* Right Desktop Sidebar (on Feed) */}
        {activeTab === 'feed' && (
          <aside className="hidden xl:flex flex-col w-64 shrink-0 sticky top-18 space-y-4">
            {/* Sponsored Spotlight */}
            {approvedAds.length > 0 && (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2">
                <div className="text-xs font-bold text-slate-400">স্পন্সরড বিজ্ঞাপন</div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {approvedAds[0].title}
                </div>
                {approvedAds[0].mediaURL && (
                  <img
                    src={approvedAds[0].mediaURL}
                    alt={approvedAds[0].title}
                    className="w-full h-32 rounded-xl object-cover"
                  />
                )}
                {approvedAds[0].description && (
                  <p className="text-xs text-slate-500 line-clamp-2">{approvedAds[0].description}</p>
                )}
              </div>
            )}

            {/* Contacts / Quick Chat */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">সক্রিয় বন্ধুরা ({friendUsers.length})</span>
                <button
                  type="button"
                  onClick={() => navigateTab('friends')}
                  className="text-xs font-semibold text-[#0866FF] hover:underline cursor-pointer"
                >
                  সব দেখুন
                </button>
              </div>
              {friendUsers.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">
                  বন্ধু যুক্ত করলে এখান থেকেই সরাসরি চ্যাট করতে পারবেন।
                </p>
              ) : (
                <div className="space-y-1">
                  {friendUsers.slice(0, 10).map((friend) => (
                    <button
                      key={friend.uid}
                      type="button"
                      onClick={() => handleStartChat(friend)}
                      className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors text-left cursor-pointer"
                    >
                      <UserAvatar
                        src={friend.photoURL}
                        name={friend.displayName}
                        size={32}
                        isOnline={friend.isOnline}
                      />
                      <span className="text-xs font-semibold truncate flex items-center gap-1">
                        <span className="truncate">{friend.displayName}</span>
                        {friend.isVerified && <VerifiedBadge size={12} />}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 h-15 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center px-1">
        <button
          type="button"
          onClick={() => navigateTab('feed')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${
            activeTab === 'feed' ? 'text-[#0866FF]' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Home className="w-5 h-5" />
          <span>{t('home')}</span>
        </button>

        <button
          type="button"
          onClick={() => navigateTab('friends')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${
            activeTab === 'friends' ? 'text-[#0866FF]' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Users className="w-5 h-5" />
          <span>{t('friends')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            navigateTab('feed');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-[#0866FF] cursor-pointer"
        >
          <PlusSquare className="w-6 h-6" />
          <span>{t('postAction')}</span>
        </button>

        <button
          type="button"
          onClick={() => navigateTab('notifications')}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${
            activeTab === 'notifications' ? 'text-[#0866FF]' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <div className="relative">
            <Bell className="w-5 h-5" />
            {unreadNotifCount > 0 && (
              <span className="absolute -top-1 -right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                {unreadNotifCount > 9 ? '9+' : unreadNotifCount}
              </span>
            )}
          </div>
          <span>{t('notifications')}</span>
        </button>

        <button
          type="button"
          onClick={() => navigateTab('menu')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer ${
            activeTab === 'menu' ? 'text-[#0866FF]' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Menu className="w-5 h-5" />
          <span>{t('menu')}</span>
        </button>
      </nav>

      {/* Deep-linked Shared Post Modal */}
      <Modal
        open={Boolean(sharedPostPreview)}
        onClose={() => {
          setSharedPostPreview(null);
          if (window.location.search.includes('post=')) {
            window.history.replaceState({}, '', window.location.pathname);
          }
        }}
        title="শেয়ার করা পোস্ট"
        maxWidth="max-w-xl"
      >
        {sharedPostPreview && (
          <PostCard
            post={sharedPostPreview}
            currentUser={currentUser}
            allUsers={allUsers}
            isAdmin={isAdmin}
            isSaved={savedIds.has(sharedPostPreview.id)}
            hideReactionCounts={privateInfo?.settings?.hideReactionCounts}
            moderationBadWords={privateInfo?.settings?.moderationBadWords}
            onOpenProfile={(uid) => {
              setSharedPostPreview(null);
              handleOpenProfile(uid);
            }}
            onToggleSave={handleToggleSave}
            onBlockUser={handleBlockUser}
            onToast={onToast}
          />
        )}
      </Modal>

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
