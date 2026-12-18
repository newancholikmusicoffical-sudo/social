import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  increment,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  AlertCircle,
  AtSign,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Link2,
  Loader2,
  Megaphone,
  Play,
  Plus,
  Smile,
  Tag,
  Trash2,
  Type,
  UploadCloud,
  Video,
} from 'lucide-react';
import {
  db,
  getExternalUploadProvider,
  handleFirestoreError,
  OperationType,
  uploadMediaFile,
  validateMediaFile,
} from '../firebase';
import {
  AdCampaign,
  PostItem,
  ShortItem,
  StoryItem,
  UserProfile,
} from '../types';
import { detectLinkType, formatRelativeTime, normalizeUrl, toMillis } from '../utils';
import { PostCard } from './PostCard';
import { FeedSkeleton, Modal, UserAvatar, VerifiedBadge } from './SharedUI';

const FEELINGS = [
  '😊 খুশি',
  '😍 ভালোবাসা',
  '🎮 গেমিং',
  '📺 দেখছি',
  '✈️ ভ্রমণ',
  '☕ আড্ডা',
  '🎉 উদযাপন',
];

const BG_OPTIONS = [
  { label: 'সাধারণ', value: '' },
  { label: 'নীল', value: 'bg-gradient-to-br from-[#0866FF] to-sky-500' },
  { label: 'সবুজ', value: 'bg-gradient-to-br from-emerald-600 to-teal-500' },
  { label: 'কমলা', value: 'bg-gradient-to-br from-amber-500 to-orange-600' },
  { label: 'গাঢ়', value: 'bg-gradient-to-br from-slate-800 to-slate-900' },
];

export function FeedView({
  currentUser,
  allUsers,
  posts,
  stories,
  shorts,
  approvedAds,
  friendIds,
  blockedIds,
  savedIds,
  isAdmin,
  loading,
  hideReactionCounts,
  moderationBadWords,
  onOpenProfile,
  onOpenShorts,
  onToggleSave,
  onBlockUser,
  onToast,
}: {
  currentUser: UserProfile;
  allUsers: UserProfile[];
  posts: PostItem[];
  stories: StoryItem[];
  shorts: ShortItem[];
  approvedAds: AdCampaign[];
  friendIds: Set<string>;
  blockedIds: Set<string>;
  savedIds: Set<string>;
  isAdmin: boolean;
  loading: boolean;
  hideReactionCounts?: boolean;
  moderationBadWords?: string[];
  onOpenProfile: (uid: string) => void;
  onOpenShorts: () => void;
  onToggleSave: (post: PostItem) => void;
  onBlockUser: (uid: string, name: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  // Unified Create Post state
  const [text, setText] = useState('');
  const [privacy, setPrivacy] = useState<'public' | 'friends' | 'only_me'>('public');
  const [feeling, setFeeling] = useState('');
  const [bgColor, setBgColor] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaUrlInput, setMediaUrlInput] = useState('');
  const [mediaMode, setMediaMode] = useState<'none' | 'image' | 'video' | 'short'>('none');
  const [mediaSource, setMediaSource] = useState<'storage' | 'url' | 'external'>('storage');
  const [mediaUploadError, setMediaUploadError] = useState('');
  const [showLinkBox, setShowLinkBox] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [isBrandedContent, setIsBrandedContent] = useState(false);
  const [brandName, setBrandName] = useState('');
  const [showBrandInput, setShowBrandInput] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [posting, setPosting] = useState(false);
  const externalProvider = useMemo(() => getExternalUploadProvider(), []);

  // @mention autocomplete
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionedIds, setMentionedIds] = useState<string[]>([]);

  // Story creation & viewer
  const [storyModalOpen, setStoryModalOpen] = useState(false);
  const [storyCaption, setStoryCaption] = useState('');
  const [storyMediaUrl, setStoryMediaUrl] = useState('');
  const [storyFile, setStoryFile] = useState<File | null>(null);
  const [storyBgColor, setStoryBgColor] = useState('bg-gradient-to-br from-[#0866FF] to-sky-500');
  const [storyProgress, setStoryProgress] = useState(0);
  const [storyUploading, setStoryUploading] = useState(false);
  const [activeStory, setActiveStory] = useState<StoryItem | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const storyCarouselRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const storyPreviewSrc = useMemo(() => {
    if (storyFile) return URL.createObjectURL(storyFile);
    return storyMediaUrl.trim();
  }, [storyFile, storyMediaUrl]);

  useEffect(() => {
    return () => {
      if (storyFile && storyPreviewSrc.startsWith('blob:')) {
        URL.revokeObjectURL(storyPreviewSrc);
      }
    };
  }, [storyFile, storyPreviewSrc]);

  const activeStories = useMemo(() => {
    return stories.filter((s) => {
      if (blockedIds.has(s.authorId)) return false;
      const exp = toMillis(s.expiresAt);
      const created = toMillis(s.createdAt);
      if (exp > 0) return exp > nowTick;
      if (created > 0) return nowTick - created < 24 * 60 * 60 * 1000;
      return true;
    });
  }, [stories, blockedIds, nowTick]);

  const mentionSuggestions = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return allUsers
      .filter(
        (u) =>
          u.uid !== currentUser.uid &&
          (u.displayName.toLowerCase().includes(q) ||
            (u.username && u.username.toLowerCase().includes(q)))
      )
      .slice(0, 6);
  }, [mentionQuery, allUsers, currentUser.uid]);

  const handleTextChange = (val: string) => {
    setText(val);
    const match = val.match(/@([^\s@]*)$/);
    if (match) {
      setMentionQuery(match[1]);
    } else {
      setMentionQuery(null);
    }
  };

  const insertMention = (user: UserProfile) => {
    const updated = text.replace(/@([^\s@]*)$/, `@${user.displayName} `);
    setText(updated);
    if (!mentionedIds.includes(user.uid)) {
      setMentionedIds((prev) => [...prev, user.uid]);
    }
    setMentionQuery(null);
  };

  const publishPost = async () => {
    if (posting) return;
    if (!text.trim() && !mediaFile && !mediaUrlInput.trim() && !linkUrl.trim()) {
      onToast('error', 'অনুগ্রহ করে কিছু লিখুন অথবা ছবি/ভিডিও/লিঙ্ক যুক্ত করুন।');
      return;
    }

    setPosting(true);
    setUploadProgress(0);
    setMediaUploadError('');

    try {
      let finalMediaUrl = mediaSource === 'url' ? mediaUrlInput.trim() : '';
      let finalMediaType: PostItem['mediaType'] = 'none';

      if (mediaSource !== 'url' && mediaFile) {
        finalMediaUrl = await uploadMediaFile(
          mediaFile,
          `posts/${currentUser.uid}`,
          (pct) => setUploadProgress(pct),
          { preferExternal: mediaSource === 'external' }
        );
        finalMediaType = mediaFile.type.startsWith('video/')
          ? mediaMode === 'short'
            ? 'short'
            : 'video'
          : 'image';
      } else if (mediaUrlInput.trim()) {
        finalMediaUrl = mediaUrlInput.trim();
        finalMediaType =
          mediaMode === 'short' ? 'short' : mediaMode === 'video' ? 'video' : 'image';
      }

      const trimmedLink = linkUrl.trim();
      const detected = trimmedLink ? detectLinkType(trimmedLink) : { linkType: '' as const };
      if (!finalMediaUrl && trimmedLink) {
        finalMediaType = 'link';
      }

      const newPostRef = await addDoc(collection(db, 'posts'), {
        authorId: currentUser.uid,
        authorName: currentUser.displayName,
        authorPhoto: currentUser.photoURL || '',
        authorVerified: Boolean(currentUser.isVerified),
        text: text.trim(),
        mediaURL: finalMediaUrl,
        mediaType: finalMediaType,
        privacy,
        feeling,
        bgColor: finalMediaType === 'none' ? bgColor : '',
        linkUrl: trimmedLink,
        linkType: detected.linkType,
        isBrandedContent,
        brandName: isBrandedContent ? brandName.trim() : '',
        mentionedUserIds: mentionedIds,
        likesCount: 0,
        commentsCount: 0,
        shareCount: 0,
        viewsCount: 0,
        reactionCounts: {},
        isAnnouncement: false,
        isShort: finalMediaType === 'short',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Notify mentioned users
      for (const uid of mentionedIds) {
        if (uid !== currentUser.uid) {
          await addDoc(collection(db, 'notifications'), {
            userId: uid,
            actorId: currentUser.uid,
            actorName: currentUser.displayName,
            actorPhoto: currentUser.photoURL || '',
            type: 'mention',
            message: 'একটি পোস্টে আপনাকে @mention করেছেন',
            targetId: newPostRef.id,
            isRead: false,
            createdAt: serverTimestamp(),
          });
        }
      }

      // If marked as short with video URL, also mirror to shorts collection
      if (finalMediaType === 'short' && finalMediaUrl) {
        await addDoc(collection(db, 'shorts'), {
          authorId: currentUser.uid,
          authorName: currentUser.displayName,
          authorPhoto: currentUser.photoURL || '',
          authorVerified: Boolean(currentUser.isVerified),
          title: text.trim() || 'নতুন শর্টস',
          videoURL: finalMediaUrl,
          sourceType: mediaFile ? 'storage' : 'url',
          likesCount: 0,
          commentsCount: 0,
          shareCount: 0,
          viewsCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      setText('');
      setFeeling('');
      setBgColor('');
      setMediaFile(null);
      setMediaUrlInput('');
      setMediaMode('none');
      setMediaSource('storage');
      setMediaUploadError('');
      setLinkUrl('');
      setShowLinkBox(false);
      setIsBrandedContent(false);
      setBrandName('');
      setShowBrandInput(false);
      setMentionedIds([]);
      setUploadProgress(0);
      onToast('success', 'আপনার পোস্ট প্রকাশিত হয়েছে!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'পোস্ট প্রকাশ করতে সমস্যা হয়েছে।';
      if (mediaFile && mediaSource !== 'url') {
        setMediaUploadError(msg);
      }
      onToast('error', msg);
    } finally {
      setPosting(false);
    }
  };

  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault();
    void publishPost();
  };

  const handleCreateStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (storyUploading) return;
    if (!storyFile && !storyMediaUrl.trim() && !storyCaption.trim()) {
      onToast('error', 'স্টোরির জন্য ছবি, ভিডিও বা টেক্সট ওভারলে দিন।');
      return;
    }
    setStoryUploading(true);
    setStoryProgress(0);
    try {
      let url = storyMediaUrl.trim();
      let mType: 'image' | 'video' | 'text' = 'text';
      if (storyFile) {
        url = await uploadMediaFile(
          storyFile,
          `stories/${currentUser.uid}`,
          (pct) => setStoryProgress(pct)
        );
        mType = storyFile.type.startsWith('video/') ? 'video' : 'image';
      } else if (url) {
        mType = /\.(mp4|webm|mov)(\?|$)/i.test(url) ? 'video' : 'image';
      }

      const expiresAt = Timestamp.fromMillis(Date.now() + 24 * 60 * 60 * 1000);
      await addDoc(collection(db, 'stories'), {
        authorId: currentUser.uid,
        authorName: currentUser.displayName,
        authorPhoto: currentUser.photoURL || '',
        authorVerified: Boolean(currentUser.isVerified),
        mediaURL: url,
        mediaType: mType,
        caption: storyCaption.trim(),
        bgColor: storyBgColor || 'bg-gradient-to-br from-[#0866FF] to-sky-500',
        expiresAt,
        createdAt: serverTimestamp(),
      });
      setStoryCaption('');
      setStoryMediaUrl('');
      setStoryFile(null);
      setStoryProgress(0);
      setStoryModalOpen(false);
      onToast('success', '২৪ ঘণ্টার স্টোরি যুক্ত হয়েছে!');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'স্টোরি তৈরি করা যায়নি।');
    } finally {
      setStoryUploading(false);
    }
  };

  const handleDeleteStory = async (story: StoryItem) => {
    try {
      await deleteDoc(doc(db, 'stories', story.id));
      setActiveStory(null);
      onToast('info', 'স্টোরি মুছে ফেলা হয়েছে।');
    } catch {
      onToast('error', 'স্টোরি মুছে ফেলা যায়নি।');
    }
  };

  const scrollStoriesCarousel = (dir: 'left' | 'right') => {
    if (!storyCarouselRef.current) return;
    storyCarouselRef.current.scrollBy({
      left: dir === 'left' ? -240 : 240,
      behavior: 'smooth',
    });
  };

  // Privacy & Block filtering + Announcements pinned first
  const visiblePosts = useMemo(() => {
    const filtered = posts.filter((p) => {
      if (blockedIds.has(p.authorId)) return false;
      if (p.authorId === currentUser.uid || isAdmin) return true;
      if (p.privacy === 'only_me') return false;
      if (p.privacy === 'friends') return friendIds.has(p.authorId);
      return true;
    });
    const announcements = filtered.filter((p) => p.isAnnouncement);
    const regular = filtered.filter((p) => !p.isAnnouncement);
    return [...announcements, ...regular];
  }, [posts, blockedIds, currentUser.uid, isAdmin, friendIds]);

  const handleAdClick = async (ad: AdCampaign) => {
    try {
      await updateDoc(doc(db, 'ads', ad.id), {
        clicks: increment(1),
        impressions: increment(1),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore non-critical counter error
    }
  };

  return (
    <div className="space-y-4">
      {/* 24-Hour Stories Carousel */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0866FF]" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              স্টোরিজ (২৪ ঘণ্টা)
            </h2>
            <span className="text-xs text-slate-500 font-mono-num">
              · সক্রিয় {activeStories.length}টি
            </span>
          </div>
          {activeStories.length > 2 && (
            <div className="hidden sm:flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollStoriesCarousel('left')}
                className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                aria-label="বামে স্ক্রল করুন"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollStoriesCarousel('right')}
                className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                aria-label="ডানে স্ক্রল করুন"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div
          ref={storyCarouselRef}
          className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1 scroll-smooth"
        >
          <button
            type="button"
            onClick={() => setStoryModalOpen(true)}
            className="shrink-0 w-28 h-44 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden flex flex-col justify-between group cursor-pointer"
          >
            <div className="h-28 w-full bg-[#0866FF]/10 flex items-center justify-center relative">
              {currentUser.photoURL ? (
                <img
                  src={currentUser.photoURL}
                  alt={currentUser.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
              ) : (
                <span className="text-2xl font-bold text-[#0866FF]">
                  {currentUser.displayName[0]}
                </span>
              )}
              <span className="absolute -bottom-4 w-8 h-8 rounded-full bg-[#0866FF] text-white border-2 border-white dark:border-slate-900 flex items-center justify-center shadow-sm">
                <Plus className="w-4 h-4" />
              </span>
            </div>
            <span className="pb-2.5 pt-4 px-2 text-xs font-bold text-slate-800 dark:text-slate-100 text-center">
              স্টোরি তৈরি করুন
            </span>
          </button>

          {activeStories.length === 0 && (
            <div className="flex-1 min-w-[200px] h-44 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center px-4">
              <p className="text-xs font-semibold text-slate-500">
                এখনো কোনো সক্রিয় স্টোরি নেই
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                ছবি, ভিডিও বা টেক্সট দিয়ে আপনার প্রথম ২৪ ঘণ্টার স্টোরি শেয়ার করুন।
              </p>
            </div>
          )}

          {activeStories.map((story) => (
            <button
              key={story.id}
              type="button"
              onClick={() => setActiveStory(story)}
              className={`shrink-0 w-28 h-44 rounded-2xl relative overflow-hidden text-left shadow-xs group cursor-pointer ${
                story.mediaType === 'text'
                  ? story.bgColor || 'bg-gradient-to-br from-[#0866FF] to-sky-500'
                  : 'bg-slate-900'
              }`}
            >
              {story.mediaType === 'image' && story.mediaURL && (
                <img
                  src={story.mediaURL}
                  alt={story.authorName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
              )}
              {story.mediaType === 'video' && story.mediaURL && (
                <>
                  <video
                    src={story.mediaURL}
                    className="w-full h-full object-cover"
                    muted
                    playsInline
                  />
                  <span className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-black/55 text-white flex items-center justify-center">
                    <Play className="w-3 h-3 fill-white" />
                  </span>
                </>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
              <div className="absolute top-2.5 left-2.5 ring-2 ring-[#0866FF] rounded-full">
                <UserAvatar src={story.authorPhoto} name={story.authorName} size={30} />
              </div>
              {story.caption && (
                <div
                  className={`absolute inset-x-2 ${
                    story.mediaType === 'text'
                      ? 'top-1/2 -translate-y-1/2 text-xs font-bold text-center line-clamp-4'
                      : 'bottom-7 text-[10px] font-medium line-clamp-2 drop-shadow'
                  } text-white`}
                >
                  {story.caption}
                </div>
              )}
              <span className="absolute bottom-2 inset-x-2 text-[11px] font-bold text-white truncate">
                {story.authorName}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Unified Facebook-Style Create Post Box */}
      <form
        onSubmit={handleCreatePost}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs space-y-3"
      >
        <div className="flex items-start gap-3">
          <UserAvatar src={currentUser.photoURL} name={currentUser.displayName} size={42} />
          <div className="flex-1 relative">
            <textarea
              value={text}
              onChange={(e) => handleTextChange(e.target.value)}
              rows={2}
              placeholder={`${currentUser.displayName}, আপনার মনে কী আছে? (@ দিয়ে কাউকে মেনশন করুন)`}
              className="w-full p-3 rounded-2xl bg-slate-100/90 dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0866FF]/20 resize-none"
            />
            {mentionQuery !== null && mentionSuggestions.length > 0 && (
              <div className="absolute left-0 right-0 mt-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl z-30 max-h-48 overflow-y-auto">
                {mentionSuggestions.map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => insertMention(u)}
                    className="w-full px-3 py-2 flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-700 text-left"
                  >
                    <UserAvatar src={u.photoURL} name={u.displayName} size={28} />
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {u.displayName}
                    </span>
                    {u.isVerified && <VerifiedBadge size={13} />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Media / Link / Brand optional panels */}
        {mediaMode !== 'none' && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-slate-50 dark:bg-slate-800/60 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span>
                {mediaMode === 'short'
                  ? 'শর্টস ভিডিও যুক্ত করুন'
                  : mediaMode === 'video'
                  ? 'ভিডিও যুক্ত করুন'
                  : 'ছবি যুক্ত করুন'}
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMediaSource('storage');
                    setMediaUploadError('');
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    mediaSource === 'storage'
                      ? 'bg-[#0866FF] text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  ফাইল আপলোড
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMediaSource('url');
                    setMediaUploadError('');
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    mediaSource === 'url'
                      ? 'bg-[#0866FF] text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  সরাসরি URL
                </button>
                {externalProvider && (
                  <button
                    type="button"
                    onClick={() => {
                      setMediaSource('external');
                      setMediaUploadError('');
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      mediaSource === 'external'
                        ? 'bg-[#0866FF] text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {externalProvider === 'cloudinary' ? 'Cloudinary' : 'ImgBB'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMediaMode('none');
                    setMediaFile(null);
                    setMediaUrlInput('');
                    setMediaUploadError('');
                  }}
                  className="text-rose-500 pl-1 cursor-pointer"
                >
                  বাদ দিন
                </button>
              </div>
            </div>

            {mediaSource === 'url' ? (
              <div className="space-y-2">
                <input
                  type="url"
                  value={mediaUrlInput}
                  onChange={(e) => setMediaUrlInput(e.target.value)}
                  placeholder={
                    mediaMode === 'image'
                      ? 'সরাসরি ছবির লিঙ্ক পেস্ট করুন (https://... .png / .jpg)'
                      : 'সরাসরি ভিডিওর লিঙ্ক পেস্ট করুন (https://... .mp4)'
                  }
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                {mediaUrlInput.trim() && mediaMode === 'image' && (
                  <img
                    src={mediaUrlInput.trim()}
                    alt="প্রিভিউ"
                    referrerPolicy="no-referrer"
                    className="max-h-40 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                  />
                )}
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <label className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer text-center hover:border-[#0866FF] inline-flex items-center justify-center gap-1.5">
                  <UploadCloud className="w-4 h-4 text-[#0866FF]" />
                  <span>
                    {mediaSource === 'external'
                      ? `${externalProvider === 'cloudinary' ? 'Cloudinary' : 'ImgBB'}-তে ফাইল বাছুন`
                      : 'ফাইল নির্বাচন করুন'}
                  </span>
                  <input
                    type="file"
                    accept={mediaMode === 'image' ? 'image/*' : 'video/*'}
                    className="hidden"
                    onChange={(e) => {
                      const chosen = e.target.files?.[0] || null;
                      setMediaUploadError('');
                      if (!chosen) {
                        setMediaFile(null);
                        return;
                      }
                      try {
                        validateMediaFile(chosen);
                        setMediaFile(chosen);
                      } catch (valErr) {
                        setMediaFile(null);
                        const msg =
                          valErr instanceof Error ? valErr.message : 'অবৈধ ফাইল নির্বাচন করা হয়েছে।';
                        setMediaUploadError(msg);
                        onToast('error', msg);
                      }
                    }}
                  />
                </label>
                <span className="text-[11px] text-slate-500">
                  {mediaMode === 'image' ? 'সর্বোচ্চ ১০ মেগাবাইট (JPG/PNG/WebP)' : 'সর্বোচ্চ ৫০ মেগাবাইট (MP4/WebM)'}
                </span>
              </div>
            )}

            {mediaFile && mediaSource !== 'url' && (
              <div className="text-xs text-[#0866FF] font-medium">
                নির্বাচিত ফাইল: {mediaFile.name} ({(mediaFile.size / (1024 * 1024)).toFixed(2)} MB)
              </div>
            )}

            {uploadProgress > 0 && uploadProgress < 100 && (
              <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className="h-full bg-[#0866FF] transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            )}

            {mediaUploadError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-2.5 text-xs text-rose-700 dark:text-rose-200 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{mediaUploadError}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMediaSource('url');
                      setMediaFile(null);
                      setMediaUploadError('');
                    }}
                    className="px-3 py-1 rounded-full bg-[#0866FF] text-white text-[11px] font-bold cursor-pointer"
                  >
                    সরাসরি URL ব্যবহার করুন
                  </button>
                  <button
                    type="button"
                    disabled={posting}
                    onClick={() => void publishPost()}
                    className="px-3 py-1 rounded-full bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-200 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                  >
                    আবার চেষ্টা করুন
                  </button>
                  {externalProvider && mediaSource !== 'external' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMediaSource('external');
                        setMediaUploadError('');
                      }}
                      className="px-3 py-1 rounded-full bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                    >
                      {externalProvider === 'cloudinary' ? 'Cloudinary ব্যবহার করুন' : 'ImgBB ব্যবহার করুন'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {showLinkBox && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-slate-50 dark:bg-slate-800/60 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
              <span>YouTube বা ওয়েব লিঙ্ক যুক্ত করুন</span>
              <button
                type="button"
                onClick={() => {
                  setShowLinkBox(false);
                  setLinkUrl('');
                }}
                className="text-rose-500"
              >
                বাদ দিন
              </button>
            </div>
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://youtube.com/watch?v=... অথবা যেকোনো ওয়েবসাইট লিঙ্ক"
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
          </div>
        )}

        {showBrandInput && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-slate-50 dark:bg-slate-800/60 flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={isBrandedContent}
                onChange={(e) => setIsBrandedContent(e.target.checked)}
              />
              <span>ব্র্যান্ডেড / স্পন্সরড কন্টেন্ট</span>
            </label>
            <input
              type="text"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="ব্র্যান্ডের নাম লিখুন..."
              className="flex-1 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
          </div>
        )}

        {/* Composer Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setMediaMode(mediaMode === 'image' ? 'none' : 'image')}
              className="px-2.5 py-2 rounded-xl text-xs font-semibold text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 flex items-center gap-1.5 cursor-pointer"
            >
              <ImageIcon className="w-4 h-4" />
              <span>ছবি</span>
            </button>
            <button
              type="button"
              onClick={() => setMediaMode(mediaMode === 'video' ? 'none' : 'video')}
              className="px-2.5 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-1.5 cursor-pointer"
            >
              <Video className="w-4 h-4" />
              <span>ভিডিও</span>
            </button>
            <button
              type="button"
              onClick={() => setMediaMode(mediaMode === 'short' ? 'none' : 'short')}
              className="px-2.5 py-2 rounded-xl text-xs font-semibold text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-950/30 flex items-center gap-1.5 cursor-pointer"
            >
              <Film className="w-4 h-4" />
              <span>শর্টস</span>
            </button>
            <button
              type="button"
              onClick={() => setShowLinkBox((v) => !v)}
              className="px-2.5 py-2 rounded-xl text-xs font-semibold text-[#0866FF] hover:bg-[#0866FF]/10 flex items-center gap-1.5 cursor-pointer"
            >
              <Link2 className="w-4 h-4" />
              <span>লিঙ্ক</span>
            </button>
            <button
              type="button"
              onClick={() => setShowBrandInput((v) => !v)}
              className="px-2.5 py-2 rounded-xl text-xs font-semibold text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30 flex items-center gap-1.5 cursor-pointer"
            >
              <Tag className="w-4 h-4" />
              <span>ব্র্যান্ড</span>
            </button>
            <button
              type="button"
              onClick={() => handleTextChange(`${text}@`)}
              className="px-2.5 py-2 rounded-xl text-xs font-semibold text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/30 flex items-center gap-1.5 cursor-pointer"
            >
              <AtSign className="w-4 h-4" />
              <span>মেনশন</span>
            </button>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <select
              value={feeling}
              onChange={(e) => setFeeling(e.target.value)}
              className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              aria-label="অনুভূতি"
            >
              <option value="">অনুভূতি</option>
              {FEELINGS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>

            {mediaMode === 'none' && !showLinkBox && (
              <select
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                aria-label="ব্যাকগ্রাউন্ড রঙ"
              >
                {BG_OPTIONS.map((b) => (
                  <option key={b.label} value={b.value}>
                    রঙ: {b.label}
                  </option>
                ))}
              </select>
            )}

            <select
              value={privacy}
              onChange={(e) => setPrivacy(e.target.value as 'public' | 'friends' | 'only_me')}
              className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              aria-label="প্রাইভেসি"
            >
              <option value="public">পাবলিক</option>
              <option value="friends">শুধু বন্ধু</option>
              <option value="only_me">শুধু আমি</option>
            </select>

            <button
              type="submit"
              disabled={posting}
              className="h-9 px-4 rounded-full bg-[#0866FF] hover:bg-[#0756D6] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {posting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>পোস্ট করুন</span>
            </button>
          </div>
        </div>
      </form>

      {/* Integrated Shorts Carousel inside Main Feed */}
      {shorts.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white text-sm">
              <Film className="w-4 h-4 text-[#0866FF]" />
              <span>শর্টস ভিডিও</span>
            </div>
            <button
              type="button"
              onClick={onOpenShorts}
              className="text-xs font-semibold text-[#0866FF] hover:underline cursor-pointer"
            >
              সব শর্টস দেখুন
            </button>
          </div>
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
            {shorts.slice(0, 8).map((sh) => (
              <button
                key={sh.id}
                type="button"
                onClick={onOpenShorts}
                className="shrink-0 w-36 h-60 rounded-2xl bg-slate-900 relative overflow-hidden group text-left cursor-pointer"
              >
                {sh.sourceType === 'youtube' ? (
                  <div className="w-full h-full bg-gradient-to-br from-slate-800 to-slate-950 flex items-center justify-center">
                    <Play className="w-8 h-8 text-white/90" />
                  </div>
                ) : (
                  <video src={sh.videoURL} muted className="w-full h-full object-cover" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/60 text-white text-[10px] font-semibold">
                  Short ভিডিও
                </span>
                <div className="absolute bottom-2.5 inset-x-2.5 text-white">
                  <div className="text-xs font-bold line-clamp-2">{sh.title || sh.authorName}</div>
                  <div className="text-[11px] text-white/75 mt-0.5 font-mono-num">
                    {sh.viewsCount || 0} ভিউ
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Posts + Approved Sponsored Ads Feed */}
      {loading ? (
        <FeedSkeleton />
      ) : visiblePosts.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center">
          <Smile className="w-10 h-10 text-[#0866FF] mx-auto mb-3 opacity-80" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
            ফিডে এখনো কোনো পোস্ট নেই
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            উপরের বক্স থেকে আপনার প্রথম পোস্ট শেয়ার করে বন্ধুমেলা যাত্রা শুরু করুন!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visiblePosts.map((post, idx) => {
            const adToInsert =
              approvedAds.length > 0 && idx > 0 && idx % 4 === 0
                ? approvedAds[Math.floor(idx / 4) % approvedAds.length]
                : null;

            return (
              <React.Fragment key={post.id}>
                <PostCard
                  post={post}
                  currentUser={currentUser}
                  allUsers={allUsers}
                  isAdmin={isAdmin}
                  hideReactionCounts={hideReactionCounts}
                  moderationBadWords={moderationBadWords}
                  approvedAds={approvedAds}
                  isSaved={savedIds.has(post.id)}
                  onOpenProfile={onOpenProfile}
                  onToggleSave={onToggleSave}
                  onBlockUser={onBlockUser}
                  onToast={onToast}
                />

                {adToInsert && (
                  <div className="rounded-2xl bg-white dark:bg-slate-900 border border-[#0866FF]/25 p-4 shadow-xs space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#0866FF]">
                        <Megaphone className="w-3.5 h-3.5" />
                        স্পন্সরড বিজ্ঞাপন · {adToInsert.advertiserName}
                      </span>
                      <span className="text-slate-400">{adToInsert.packageName || 'প্রোমোটেড'}</span>
                    </div>
                    <h4 className="text-base font-bold text-slate-900 dark:text-white">
                      {adToInsert.title}
                    </h4>
                    {adToInsert.description && (
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {adToInsert.description}
                      </p>
                    )}
                    {adToInsert.mediaURL &&
                      (adToInsert.mediaType === 'video' ? (
                        <video
                          src={adToInsert.mediaURL}
                          controls
                          className="w-full max-h-72 rounded-xl bg-black"
                        />
                      ) : (
                        <img
                          src={adToInsert.mediaURL}
                          alt={adToInsert.title}
                          referrerPolicy="no-referrer"
                          className="w-full max-h-72 object-cover rounded-xl"
                        />
                      ))}
                    {adToInsert.targetUrl && (
                      <a
                        href={normalizeUrl(adToInsert.targetUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleAdClick(adToInsert)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#0866FF] text-white text-xs font-semibold hover:bg-[#0756D6]"
                      >
                        <span>বিস্তারিত দেখুন</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      )}

      {/* Create Story Modal with Live Text Overlay Preview */}
      <Modal
        open={storyModalOpen}
        onClose={() => setStoryModalOpen(false)}
        title="২৪ ঘণ্টার স্টোরি তৈরি করুন"
      >
        <form onSubmit={handleCreateStory} className="space-y-4">
          {/* Live 9:16 Story Preview */}
          <div
            className={`relative mx-auto w-52 h-80 rounded-2xl overflow-hidden shadow-md flex items-center justify-center ${
              storyPreviewSrc ? 'bg-black' : storyBgColor
            }`}
          >
            {storyPreviewSrc &&
              (storyFile?.type.startsWith('video/') || /\.(mp4|webm|mov)(\?|$)/i.test(storyPreviewSrc) ? (
                <video
                  src={storyPreviewSrc}
                  className="w-full h-full object-cover"
                  muted
                  autoPlay
                  loop
                  playsInline
                />
              ) : (
                <img
                  src={storyPreviewSrc}
                  alt="স্টোরি প্রিভিউ"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ))}
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25 pointer-events-none" />
            <div className="absolute top-3 left-3 flex items-center gap-2">
              <UserAvatar src={currentUser.photoURL} name={currentUser.displayName} size={26} />
              <span className="text-[11px] font-bold text-white drop-shadow">
                {currentUser.displayName}
              </span>
            </div>
            {storyCaption.trim() && (
              <div
                className={`absolute inset-x-3 ${
                  storyPreviewSrc
                    ? 'bottom-5 bg-black/50 backdrop-blur-xs rounded-xl px-3 py-2 text-xs'
                    : 'top-1/2 -translate-y-1/2 text-base font-bold'
                } text-white text-center break-words`}
              >
                {storyCaption}
              </div>
            )}
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              <Type className="w-3.5 h-3.5 text-[#0866FF]" />
              টেক্সট ওভারলে / ক্যাপশন
            </label>
            <textarea
              value={storyCaption}
              onChange={(e) => setStoryCaption(e.target.value)}
              rows={2}
              maxLength={300}
              placeholder="ছবি বা ভিডিওর উপর দেখানোর জন্য লেখা লিখুন..."
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>

          {!storyPreviewSrc && (
            <div className="space-y-1.5">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                ব্যাকগ্রাউন্ড রঙ (টেক্সট স্টোরির জন্য)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {BG_OPTIONS.filter((b) => b.value).map((b) => (
                  <button
                    key={b.label}
                    type="button"
                    onClick={() => setStoryBgColor(b.value)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold text-white cursor-pointer ${b.value} ${
                      storyBgColor === b.value ? 'ring-2 ring-offset-2 ring-[#0866FF]' : ''
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
              ছবি বা ছোট ভিডিও ফাইল আপলোড করুন (ঐচ্ছিক)
            </label>
            <input
              type="file"
              accept="image/*,video/*"
              onChange={(e) => {
                const chosen = e.target.files?.[0] || null;
                if (!chosen) {
                  setStoryFile(null);
                  return;
                }
                try {
                  validateMediaFile(chosen);
                  setStoryFile(chosen);
                } catch (valErr) {
                  setStoryFile(null);
                  onToast(
                    'error',
                    valErr instanceof Error ? valErr.message : 'অবৈধ ফাইল নির্বাচন করা হয়েছে।'
                  );
                }
              }}
              className="w-full text-xs"
            />
          </div>

          <input
            type="url"
            value={storyMediaUrl}
            onChange={(e) => setStoryMediaUrl(e.target.value)}
            placeholder="অথবা সরাসরি ছবি/ভিডিওর URL পেস্ট করুন..."
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />

          {storyUploading && storyProgress > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-semibold text-[#0866FF]">
                <span>স্টোরি আপলোড হচ্ছে...</span>
                <span>{storyProgress}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className="h-full bg-[#0866FF] transition-all"
                  style={{ width: `${storyProgress}%` }}
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={storyUploading}
            className="w-full h-11 rounded-full bg-[#0866FF] text-white font-semibold text-sm disabled:opacity-60 cursor-pointer"
          >
            {storyUploading ? 'প্রকাশ হচ্ছে...' : 'স্টোরি প্রকাশ করুন (২৪ ঘণ্টা)'}
          </button>
        </form>
      </Modal>

      {/* Interactive Story Viewer Modal */}
      <Modal
        open={Boolean(activeStory)}
        onClose={() => setActiveStory(null)}
        title={activeStory?.authorName || 'স্টোরি'}
        maxWidth="max-w-md"
      >
        {activeStory && (() => {
          const currentIndex = activeStories.findIndex((s) => s.id === activeStory.id);
          const prevStory = currentIndex > 0 ? activeStories[currentIndex - 1] : null;
          const nextStory =
            currentIndex >= 0 && currentIndex < activeStories.length - 1
              ? activeStories[currentIndex + 1]
              : null;
          const expMs = toMillis(activeStory.expiresAt) || toMillis(activeStory.createdAt) + 24 * 60 * 60 * 1000;
          const remainingHours = Math.max(1, Math.ceil((expMs - nowTick) / (60 * 60 * 1000)));
          const canDelete = activeStory.authorId === currentUser.uid || isAdmin;

          return (
            <div className="space-y-3">
              {/* Top Story Header */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setActiveStory(null);
                    onOpenProfile(activeStory.authorId);
                  }}
                  className="flex items-center gap-2.5 text-left cursor-pointer"
                >
                  <UserAvatar src={activeStory.authorPhoto} name={activeStory.authorName} size={36} />
                  <div>
                    <div className="text-sm font-bold flex items-center gap-1">
                      <span>{activeStory.authorName}</span>
                      {activeStory.authorVerified && <VerifiedBadge size={13} />}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {formatRelativeTime(activeStory.createdAt)} · মেয়াদ বাকি ~{remainingHours} ঘণ্টা
                    </div>
                  </div>
                </button>

                {canDelete && (
                  <button
                    type="button"
                    onClick={() => handleDeleteStory(activeStory)}
                    className="px-3 py-1.5 rounded-full bg-rose-50 dark:bg-rose-950/40 text-rose-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    মুছুন
                  </button>
                )}
              </div>

              {/* 9:16 Immersive Frame with Text Overlay */}
              <div
                className={`relative rounded-2xl overflow-hidden min-h-[380px] max-h-[65vh] flex items-center justify-center ${
                  activeStory.mediaType === 'text'
                    ? activeStory.bgColor || 'bg-gradient-to-br from-[#0866FF] to-sky-500'
                    : 'bg-black'
                }`}
              >
                {activeStory.mediaType === 'image' && activeStory.mediaURL && (
                  <img
                    src={activeStory.mediaURL}
                    alt={activeStory.authorName}
                    referrerPolicy="no-referrer"
                    className="w-full max-h-[65vh] object-contain"
                  />
                )}
                {activeStory.mediaType === 'video' && activeStory.mediaURL && (
                  <video
                    key={activeStory.id}
                    src={activeStory.mediaURL}
                    controls
                    autoPlay
                    playsInline
                    className="w-full max-h-[65vh]"
                  />
                )}
                {activeStory.caption && (
                  <div
                    className={`${
                      activeStory.mediaType === 'text'
                        ? 'px-6 py-12 text-xl font-bold text-white text-center'
                        : 'absolute bottom-5 inset-x-4 bg-black/60 backdrop-blur-xs rounded-xl px-4 py-2.5 text-sm font-semibold text-white text-center'
                    }`}
                  >
                    {activeStory.caption}
                  </div>
                )}
              </div>

              {/* Prev / Next Navigation */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={!prevStory}
                  onClick={() => prevStory && setActiveStory(prevStory)}
                  className="px-4 py-2 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  আগের স্টোরি
                </button>
                <span className="text-xs text-slate-400 font-mono-num">
                  {currentIndex >= 0 ? `${currentIndex + 1} / ${activeStories.length}` : ''}
                </span>
                <button
                  type="button"
                  disabled={!nextStory}
                  onClick={() => nextStory && setActiveStory(nextStory)}
                  className="px-4 py-2 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                >
                  পরের স্টোরি
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}
