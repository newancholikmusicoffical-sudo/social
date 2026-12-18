import React, { useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Flag,
  Globe,
  Link2,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Pin,
  Repeat2,
  Send,
  Share2,
  ShieldBan,
  ThumbsUp,
  Trash2,
  Users,
} from 'lucide-react';
import { db, deleteTelefyMediaBatch, handleFirestoreError, OperationType } from '../firebase';
import {
  AdCampaign,
  PostComment,
  PostItem,
  PostReaction,
  ReactionType,
  UserProfile,
} from '../types';
import {
  extractYouTubeId,
  formatRelativeTime,
  normalizeUrl,
  REACTION_META,
  sortByNewest,
} from '../utils';
import { Modal, UserAvatar, VerifiedBadge } from './SharedUI';

interface PostCardProps {
  post: PostItem;
  currentUser: UserProfile;
  allUsers: UserProfile[];
  isAdmin: boolean;
  hideReactionCounts?: boolean;
  moderationBadWords?: string[];
  approvedAds?: AdCampaign[];
  isSaved?: boolean;
  onOpenProfile: (uid: string) => void;
  onToggleSave?: (post: PostItem) => void;
  onBlockUser?: (uid: string, name: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function PostCard({
  post,
  currentUser,
  allUsers,
  isAdmin,
  hideReactionCounts,
  moderationBadWords = [],
  approvedAds = [],
  isSaved = false,
  onOpenProfile,
  onToggleSave,
  onBlockUser,
  onToast,
}: PostCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [reactionPickerOpen, setReactionPickerOpen] = useState(false);
  const [myReaction, setMyReaction] = useState<ReactionType | null>(null);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<PostComment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const [commentSending, setCommentSending] = useState(false);

  // Likes list modal
  const [likesModalOpen, setLikesModalOpen] = useState(false);
  const [likesList, setLikesList] = useState<PostReaction[]>([]);
  const [likesLoading, setLikesLoading] = useState(false);

  // Share modal
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareCaption, setShareCaption] = useState('');
  const [sharing, setSharing] = useState(false);

  // Edit modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editText, setEditText] = useState(post.text || '');
  const [savingEdit, setSavingEdit] = useState(false);

  // Report modal
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');

  const viewTrackedRef = useRef(false);
  const longPressTimer = useRef<number | null>(null);

  const authorProfile = allUsers.find((u) => u.uid === post.authorId);
  const isAuthorVerified = Boolean(post.authorVerified || authorProfile?.isVerified);
  const isAuthorMonetized = authorProfile?.monetizationStatus === 'approved';
  const canModify = post.authorId === currentUser.uid || isAdmin;

  // Listen to current user's reaction on this post
  useEffect(() => {
    const reactRef = doc(db, 'posts', post.id, 'reactions', currentUser.uid);
    const unsub = onSnapshot(
      reactRef,
      (snap) => {
        if (snap.exists()) {
          setMyReaction((snap.data().type as ReactionType) || 'like');
        } else {
          setMyReaction(null);
        }
      },
      () => {
        setMyReaction(null);
      }
    );
    return unsub;
  }, [post.id, currentUser.uid]);

  // Increment real view counter once per mount session + record 50/50 monetized ad impression if applicable
  useEffect(() => {
    if (viewTrackedRef.current) return;
    viewTrackedRef.current = true;
    const postRef = doc(db, 'posts', post.id);
    updateDoc(postRef, {
      viewsCount: increment(1),
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);

    if (isAuthorMonetized && approvedAds.length > 0 && post.authorId !== currentUser.uid) {
      const adRevenueAmount = 1.0; // BDT 1.00 simulated CPM unit split 50/50
      addDoc(collection(db, 'adminRevenue'), {
        sourceType: 'ad_impression',
        creatorId: post.authorId,
        postId: post.id,
        totalAmount: adRevenueAmount,
        creatorShare: adRevenueAmount * 0.5,
        platformShare: adRevenueAmount * 0.5,
        createdAt: serverTimestamp(),
      }).catch(() => undefined);
    }
  }, [post.id, post.authorId, isAuthorMonetized, approvedAds.length, currentUser.uid]);

  // Load comments when expanded
  useEffect(() => {
    if (!commentsOpen) return;
    const q = collection(db, 'posts', post.id, 'comments');
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostComment, 'id'>) }));
        setComments(sortByNewest(list).reverse());
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `posts/${post.id}/comments`)
    );
    return unsub;
  }, [commentsOpen, post.id]);

  const handleReact = async (type: ReactionType) => {
    setReactionPickerOpen(false);
    const reactRef = doc(db, 'posts', post.id, 'reactions', currentUser.uid);
    const postRef = doc(db, 'posts', post.id);
    try {
      if (myReaction === type) {
        await deleteDoc(reactRef);
        await updateDoc(postRef, {
          likesCount: increment(-1),
          [`reactionCounts.${type}`]: increment(-1),
          updatedAt: serverTimestamp(),
        });
      } else if (myReaction) {
        await updateDoc(reactRef, {
          type,
          userName: currentUser.displayName,
          userPhoto: currentUser.photoURL || '',
          userVerified: Boolean(currentUser.isVerified),
          createdAt: serverTimestamp(),
        });
        await updateDoc(postRef, {
          [`reactionCounts.${myReaction}`]: increment(-1),
          [`reactionCounts.${type}`]: increment(1),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(reactRef, {
          userId: currentUser.uid,
          userName: currentUser.displayName,
          userPhoto: currentUser.photoURL || '',
          userVerified: Boolean(currentUser.isVerified),
          type,
          createdAt: serverTimestamp(),
        });
        await updateDoc(postRef, {
          likesCount: increment(1),
          [`reactionCounts.${type}`]: increment(1),
          updatedAt: serverTimestamp(),
        });
        if (post.authorId !== currentUser.uid) {
          await addDoc(collection(db, 'notifications'), {
            userId: post.authorId,
            actorId: currentUser.uid,
            actorName: currentUser.displayName,
            actorPhoto: currentUser.photoURL || '',
            type: 'like',
            message: `আপনার পোস্টে ${REACTION_META[type].labelBn} রিঅ্যাকশন দিয়েছেন`,
            targetId: post.id,
            isRead: false,
            createdAt: serverTimestamp(),
          });
        }
      }
    } catch (err) {
      onToast('error', 'রিঅ্যাকশন আপডেট করা যায়নি।');
      handleFirestoreError(err, OperationType.WRITE, `posts/${post.id}/reactions`);
    }
  };

  const openLikesList = async () => {
    setLikesModalOpen(true);
    setLikesLoading(true);
    try {
      const snap = await getDocs(collection(db, 'posts', post.id, 'reactions'));
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostReaction, 'id'>) }));
      setLikesList(list);
    } catch (err) {
      onToast('error', 'রিঅ্যাকশন তালিকা লোড করা যায়নি।');
      handleFirestoreError(err, OperationType.LIST, `posts/${post.id}/reactions`);
    } finally {
      setLikesLoading(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentText.trim();
    if (!trimmed || commentSending) return;

    // Moderation Assist bad words check
    const lowered = trimmed.toLowerCase();
    if (moderationBadWords.some((w) => w.trim() && lowered.includes(w.trim().toLowerCase()))) {
      onToast('error', 'আপনার কমেন্টে নিষিদ্ধ শব্দ পাওয়া গেছে (মডারেশন অ্যাসিস্ট)।');
      return;
    }

    setCommentSending(true);
    try {
      await addDoc(collection(db, 'posts', post.id, 'comments'), {
        postId: post.id,
        authorId: currentUser.uid,
        authorName: currentUser.displayName,
        authorPhoto: currentUser.photoURL || '',
        authorVerified: Boolean(currentUser.isVerified),
        text: trimmed,
        parentCommentId: replyTo?.id || null,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'posts', post.id), {
        commentsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      if (post.authorId !== currentUser.uid) {
        await addDoc(collection(db, 'notifications'), {
          userId: post.authorId,
          actorId: currentUser.uid,
          actorName: currentUser.displayName,
          actorPhoto: currentUser.photoURL || '',
          type: 'comment',
          message: `আপনার পোস্টে কমেন্ট করেছেন: "${trimmed.slice(0, 40)}"`,
          targetId: post.id,
          isRead: false,
          createdAt: serverTimestamp(),
        });
      }
      setCommentText('');
      setReplyTo(null);
    } catch (err) {
      onToast('error', 'কমেন্ট পাঠানো যায়নি।');
      handleFirestoreError(err, OperationType.CREATE, `posts/${post.id}/comments`);
    } finally {
      setCommentSending(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await deleteDoc(doc(db, 'posts', post.id, 'comments', commentId));
      await updateDoc(doc(db, 'posts', post.id), {
        commentsCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'কমেন্ট মুছে ফেলা হয়েছে।');
    } catch {
      onToast('error', 'কমেন্ট মুছতে সমস্যা হয়েছে।');
    }
  };

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/?post=${post.id}`;
    try {
      await navigator.clipboard.writeText(url);
      onToast('success', 'পোস্টের লিঙ্ক কপি করা হয়েছে!');
      setShareModalOpen(false);
    } catch {
      onToast('info', url);
    }
  };

  const handleShareToFeed = async () => {
    setSharing(true);
    try {
      await addDoc(collection(db, 'posts'), {
        authorId: currentUser.uid,
        authorName: currentUser.displayName,
        authorPhoto: currentUser.photoURL || '',
        authorVerified: Boolean(currentUser.isVerified),
        text: shareCaption.trim(),
        mediaURL: '',
        mediaType: 'none',
        privacy: 'public',
        sharedPost: {
          originalPostId: post.id,
          originalAuthorId: post.authorId,
          originalAuthorName: post.authorName,
          originalContent: post.text || '',
          originalMediaURL: post.mediaURL || '',
          originalMediaType: post.mediaType || 'none',
        },
        likesCount: 0,
        commentsCount: 0,
        shareCount: 0,
        viewsCount: 0,
        reactionCounts: {},
        isAnnouncement: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'posts', post.id), {
        shareCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      if (post.authorId !== currentUser.uid) {
        await addDoc(collection(db, 'notifications'), {
          userId: post.authorId,
          actorId: currentUser.uid,
          actorName: currentUser.displayName,
          actorPhoto: currentUser.photoURL || '',
          type: 'share',
          message: 'আপনার পোস্টটি তার ফিডে শেয়ার করেছেন',
          targetId: post.id,
          isRead: false,
          createdAt: serverTimestamp(),
        });
      }
      setShareCaption('');
      setShareModalOpen(false);
      onToast('success', 'পোস্টটি আপনার ফিডে শেয়ার করা হয়েছে!');
    } catch (err) {
      onToast('error', 'পোস্ট শেয়ার করা যায়নি।');
      handleFirestoreError(err, OperationType.CREATE, 'posts');
    } finally {
      setSharing(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEdit(true);
    try {
      await updateDoc(doc(db, 'posts', post.id), {
        text: editText.trim(),
        updatedAt: serverTimestamp(),
      });
      setEditModalOpen(false);
      onToast('success', 'পোস্ট আপডেট করা হয়েছে।');
    } catch {
      onToast('error', 'পোস্ট এডিট করা যায়নি।');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeletePost = async () => {
    setMenuOpen(false);
    try {
      await deleteDoc(doc(db, 'posts', post.id));
      await deleteTelefyMediaBatch([post.mediaURL, ...(post.mediaURLs || [])]);
      onToast('success', 'পোস্টটি ডিলিট করা হয়েছে।');
    } catch {
      onToast('error', 'পোস্ট ডিলিট করা যায়নি।');
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportReason.trim()) return;
    try {
      await addDoc(collection(db, 'reports'), {
        reporterId: currentUser.uid,
        reporterName: currentUser.displayName,
        targetType: 'post',
        targetId: post.id,
        reason: reportReason.trim(),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setReportModalOpen(false);
      setReportReason('');
      onToast('success', 'রিপোর্ট জমা দেওয়া হয়েছে। অ্যাডমিন টিম এটি যাচাই করবে।');
    } catch {
      onToast('error', 'রিপোর্ট জমা দেওয়া যায়নি।');
    }
  };

  // Render @mentions as clickable profile buttons
  const renderRichText = (text: string) => {
    const parts = text.split(/(@[^\s@]+(?:\s[^\s@]+)?)/g);
    return parts.map((part, idx) => {
      if (part.startsWith('@')) {
        const cleanName = part.slice(1).trim().toLowerCase();
        const matched = allUsers.find(
          (u) =>
            u.displayName.toLowerCase() === cleanName ||
            (u.username && u.username.toLowerCase() === cleanName) ||
            u.displayName.toLowerCase().startsWith(cleanName)
        );
        if (matched) {
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onOpenProfile(matched.uid)}
              className="text-[#0866FF] font-semibold hover:underline cursor-pointer"
            >
              @{matched.displayName}
            </button>
          );
        }
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const ytId = post.linkUrl ? extractYouTubeId(post.linkUrl) : null;
  const activeMonetizedAd = isAuthorMonetized && approvedAds.length > 0 ? approvedAds[0] : null;
  const topReactions = Object.entries(post.reactionCounts || {})
    .filter(([, count]) => (count || 0) > 0)
    .sort((a, b) => (b[1] || 0) - (a[1] || 0))
    .slice(0, 3);

  const rootComments = comments.filter((c) => !c.parentCommentId);
  const getReplies = (parentId: string) => comments.filter((c) => c.parentCommentId === parentId);

  return (
    <article className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-visible">
      {/* Announcement Banner */}
      {post.isAnnouncement && (
        <div className="flex items-center gap-2 px-4 py-2 bg-[#0866FF]/10 border-b border-[#0866FF]/15 text-[#0866FF] text-xs font-semibold rounded-t-2xl">
          <Pin className="w-3.5 h-3.5" />
          <span>অ্যাডমিন ঘোষণা (পিন করা হয়েছে)</span>
        </div>
      )}

      {/* Header */}
      <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-2">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onOpenProfile(post.authorId)}
            className="shrink-0 cursor-pointer"
          >
            <UserAvatar
              src={post.authorPhoto || authorProfile?.photoURL}
              name={post.authorName}
              size={42}
              isOnline={authorProfile?.isOnline}
            />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[15px] leading-snug">
              <button
                type="button"
                onClick={() => onOpenProfile(post.authorId)}
                className="font-bold text-slate-900 dark:text-white hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span className="truncate max-w-[180px] sm:max-w-xs">{post.authorName}</span>
                {isAuthorVerified && <VerifiedBadge size={14} />}
              </button>
              {post.feeling && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  — {post.feeling} অনুভব করছেন
                </span>
              )}
              {post.communityName && (
                <span className="text-xs text-[#0866FF] font-medium">
                  · {post.communityName}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              <span>{formatRelativeTime(post.createdAt)}</span>
              <span aria-hidden="true">·</span>
              {post.privacy === 'only_me' ? (
                <Lock className="w-3 h-3" />
              ) : post.privacy === 'friends' ? (
                <Users className="w-3 h-3" />
              ) : (
                <Globe className="w-3 h-3" />
              )}
              {post.isBrandedContent && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#0866FF] font-medium">
                    স্পনসরড পার্টনারশিপ{post.brandName ? ` (${post.brandName})` : ''}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="পোস্ট মেনু"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
          {menuOpen && (
            <div className="absolute right-0 mt-1 w-48 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-lg py-1.5 z-30">
              {onToggleSave && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleSave(post);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3.5 py-2 text-left text-sm flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                >
                  <Bookmark className="w-4 h-4" />
                  <span>{isSaved ? 'সেভ থেকে সরান' : 'পোস্ট সেভ করুন'}</span>
                </button>
              )}
              {canModify && (
                <button
                  type="button"
                  onClick={() => {
                    setEditText(post.text || '');
                    setEditModalOpen(true);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3.5 py-2 text-left text-sm flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                >
                  <Pencil className="w-4 h-4" />
                  <span>এডিট করুন</span>
                </button>
              )}
              {canModify && (
                <button
                  type="button"
                  onClick={handleDeletePost}
                  className="w-full px-3.5 py-2 text-left text-sm flex items-center gap-2.5 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>ডিলিট করুন</span>
                </button>
              )}
              {post.authorId !== currentUser.uid && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setReportModalOpen(true);
                      setMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left text-sm flex items-center gap-2.5 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    <Flag className="w-4 h-4" />
                    <span>রিপোর্ট করুন</span>
                  </button>
                  {onBlockUser && (
                    <button
                      type="button"
                      onClick={() => {
                        onBlockUser(post.authorId, post.authorName);
                        setMenuOpen(false);
                      }}
                      className="w-full px-3.5 py-2 text-left text-sm flex items-center gap-2.5 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600"
                    >
                      <ShieldBan className="w-4 h-4" />
                      <span>ব্লক করুন</span>
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Text Content (with optional colored background for short posts) */}
      {post.text && (
        <div
          className={
            post.bgColor && post.mediaType === 'none' && !post.sharedPost
              ? `mx-4 my-2 rounded-2xl px-6 py-10 text-center text-lg sm:text-xl font-bold text-white ${post.bgColor}`
              : 'px-4 py-1.5 text-[15px] leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words'
          }
        >
          {renderRichText(post.text)}
        </div>
      )}

      {/* Media: Image / Multi-image */}
      {post.mediaType === 'image' && (post.mediaURL || (post.mediaURLs && post.mediaURLs.length > 0)) && (
        <div className="mt-2 bg-slate-100 dark:bg-slate-950">
          {post.mediaURLs && post.mediaURLs.length > 1 ? (
            <div className="grid grid-cols-2 gap-1">
              {post.mediaURLs.slice(0, 4).map((url, idx) => (
                <img
                  key={idx}
                  src={url}
                  alt={`পোস্টের ছবি ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-56 object-cover"
                />
              ))}
            </div>
          ) : (
            <img
              src={post.mediaURL || post.mediaURLs?.[0]}
              alt="পোস্টের ছবি"
              referrerPolicy="no-referrer"
              className="w-full max-h-[520px] object-cover"
            />
          )}
        </div>
      )}

      {/* Media: Video */}
      {(post.mediaType === 'video' || post.mediaType === 'short') && post.mediaURL && (
        <div className="mt-2 bg-black">
          <video
            src={post.mediaURL}
            controls
            playsInline
            preload="metadata"
            className="w-full max-h-[500px] mx-auto"
          />
        </div>
      )}

      {/* Link Preview: YouTube / Video / Web */}
      {post.linkUrl && (
        <div className="mt-2 mx-4 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800">
          {ytId ? (
            <div className="aspect-video w-full bg-black">
              <iframe
                src={`https://www.youtube.com/embed/${ytId}`}
                title="YouTube ভিডিও"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full"
              />
            </div>
          ) : post.linkType === 'video' ? (
            <video src={normalizeUrl(post.linkUrl)} controls className="w-full max-h-[420px] bg-black" />
          ) : (
            <a
              href={normalizeUrl(post.linkUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-3 p-3.5 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#0866FF]/10 text-[#0866FF] flex items-center justify-center shrink-0">
                  <Link2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#0866FF] uppercase tracking-wide truncate">
                    {(() => {
                      try {
                        return new URL(normalizeUrl(post.linkUrl)).hostname.replace(/^www\./, '');
                      } catch {
                        return 'ওয়েব লিঙ্ক';
                      }
                    })()}
                  </div>
                  <div className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                    {post.linkUrl}
                  </div>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
            </a>
          )}
        </div>
      )}

      {/* Shared Post Embed */}
      {post.sharedPost && (
        <div className="mt-2 mx-4 rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-slate-50/70 dark:bg-slate-800/40">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 mb-1">
            <Repeat2 className="w-3.5 h-3.5 text-[#0866FF]" />
            <button
              type="button"
              onClick={() => onOpenProfile(post.sharedPost!.originalAuthorId)}
              className="hover:underline cursor-pointer"
            >
              {post.sharedPost.originalAuthorName}
            </button>
          </div>
          {post.sharedPost.originalContent && (
            <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
              {post.sharedPost.originalContent}
            </p>
          )}
          {post.sharedPost.originalMediaURL && post.sharedPost.originalMediaType === 'image' && (
            <img
              src={post.sharedPost.originalMediaURL}
              alt="শেয়ার করা ছবি"
              referrerPolicy="no-referrer"
              className="mt-2 w-full max-h-72 object-cover rounded-lg"
            />
          )}
        </div>
      )}

      {/* Monetized Creator In-Post Ad Display (50/50 Revenue Share) */}
      {activeMonetizedAd && (
        <div className="mt-3 mx-4 rounded-xl border border-[#0866FF]/20 bg-[#0866FF]/5 p-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-[#0866FF]">স্পন্সরড বিজ্ঞাপন · ৫০/৫০ ক্রিয়েটর রেভিনিউ</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {activeMonetizedAd.title}
            </div>
            {activeMonetizedAd.description && (
              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">
                {activeMonetizedAd.description}
              </p>
            )}
          </div>
          {activeMonetizedAd.targetUrl && (
            <a
              href={normalizeUrl(activeMonetizedAd.targetUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 px-3 py-1.5 rounded-full bg-[#0866FF] text-white text-xs font-semibold hover:bg-[#0756D6]"
            >
              দেখুন
            </a>
          )}
        </div>
      )}

      {/* Stats Row (Clickable Likes List + Comments + Shares + Views) */}
      <div className="flex items-center justify-between px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400">
        <button
          type="button"
          onClick={openLikesList}
          className="flex items-center gap-1.5 hover:underline cursor-pointer"
        >
          {topReactions.length > 0 ? (
            <span className="inline-flex items-center -space-x-1">
              {topReactions.map(([key]) => (
                <span key={key} className="text-sm leading-none">
                  {REACTION_META[key as ReactionType]?.emoji || '👍'}
                </span>
              ))}
            </span>
          ) : (
            <span className="text-sm">👍</span>
          )}
          {!hideReactionCounts && (
            <span className="font-mono-num font-medium">
              {post.likesCount || 0}
            </span>
          )}
        </button>

        <div className="flex items-center gap-3 font-mono-num">
          <button
            type="button"
            onClick={() => setCommentsOpen((v) => !v)}
            className="hover:underline cursor-pointer"
          >
            {post.commentsCount || 0} কমেন্ট
          </button>
          <span>{post.shareCount || 0} শেয়ার</span>
          <span className="inline-flex items-center gap-1">
            <Eye className="w-3.5 h-3.5" />
            {post.viewsCount || 1}
          </span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="relative grid grid-cols-3 border-t border-slate-100 dark:border-slate-800 px-2 py-1">
        <div
          className="relative"
          onMouseEnter={() => setReactionPickerOpen(true)}
          onMouseLeave={() => setReactionPickerOpen(false)}
        >
          {reactionPickerOpen && (
            <div className="absolute bottom-full left-0 mb-1.5 flex items-center gap-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-1.5 shadow-xl z-30">
              {(Object.keys(REACTION_META) as ReactionType[]).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleReact(type)}
                  title={REACTION_META[type].labelBn}
                  className="w-9 h-9 rounded-full hover:scale-125 transition-transform flex items-center justify-center text-xl cursor-pointer"
                >
                  {REACTION_META[type].emoji}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => handleReact(myReaction || 'like')}
            onTouchStart={() => {
              longPressTimer.current = window.setTimeout(() => setReactionPickerOpen(true), 450);
            }}
            onTouchEnd={() => {
              if (longPressTimer.current) clearTimeout(longPressTimer.current);
            }}
            className={`w-full min-h-[42px] rounded-xl flex items-center justify-center gap-2 text-sm font-semibold transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
              myReaction ? REACTION_META[myReaction].color : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {myReaction ? (
              <span className="text-base leading-none">{REACTION_META[myReaction].emoji}</span>
            ) : (
              <ThumbsUp className="w-4 h-4" />
            )}
            <span>{myReaction ? REACTION_META[myReaction].labelBn : 'লাইক'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setCommentsOpen((v) => !v)}
          className="w-full min-h-[42px] rounded-xl flex items-center justify-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <MessageCircle className="w-4 h-4" />
          <span>কমেন্ট</span>
        </button>

        <button
          type="button"
          onClick={() => setShareModalOpen(true)}
          className="w-full min-h-[42px] rounded-xl flex items-center justify-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Share2 className="w-4 h-4" />
          <span>শেয়ার করুন</span>
        </button>
      </div>

      {/* Comments & Nested Replies */}
      {commentsOpen && (
        <div className="border-t border-slate-100 dark:border-slate-800 px-4 py-3 space-y-3 bg-slate-50/50 dark:bg-slate-900/50 rounded-b-2xl">
          {replyTo && (
            <div className="flex items-center justify-between text-xs text-[#0866FF] bg-[#0866FF]/10 px-3 py-1.5 rounded-lg">
              <span>{replyTo.authorName}-এর কমেন্টে রিপ্লাই দিচ্ছেন</span>
              <button type="button" onClick={() => setReplyTo(null)} className="font-bold">
                বাতিল
              </button>
            </div>
          )}

          <form onSubmit={handleAddComment} className="flex items-center gap-2">
            <UserAvatar src={currentUser.photoURL} name={currentUser.displayName} size={32} />
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={replyTo ? 'রিপ্লাই লিখুন...' : 'একটি কমেন্ট লিখুন...'}
              className="flex-1 h-10 px-3.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:border-[#0866FF]"
            />
            <button
              type="submit"
              disabled={commentSending || !commentText.trim()}
              className="min-h-[40px] min-w-[40px] rounded-full bg-[#0866FF] text-white flex items-center justify-center disabled:opacity-50 cursor-pointer"
              aria-label="কমেন্ট পাঠান"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

          {rootComments.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-2">
              এখনো কোনো কমেন্ট নেই। প্রথম কমেন্ট করুন!
            </p>
          ) : (
            <div className="space-y-2.5">
              {rootComments.map((c) => {
                const replies = getReplies(c.id);
                const canDeleteComment =
                  c.authorId === currentUser.uid || post.authorId === currentUser.uid || isAdmin;
                return (
                  <div key={c.id} className="space-y-1.5">
                    <div className="flex items-start gap-2">
                      <button type="button" onClick={() => onOpenProfile(c.authorId)}>
                        <UserAvatar src={c.authorPhoto} name={c.authorName} size={30} />
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="inline-block rounded-2xl bg-slate-100 dark:bg-slate-800 px-3.5 py-2 max-w-full">
                          <div className="flex items-center gap-1 text-xs font-bold text-slate-900 dark:text-white">
                            <button
                              type="button"
                              onClick={() => onOpenProfile(c.authorId)}
                              className="hover:underline"
                            >
                              {c.authorName}
                            </button>
                            {c.authorVerified && <VerifiedBadge size={12} />}
                          </div>
                          <p className="text-sm text-slate-800 dark:text-slate-200 break-words">
                            {c.text}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 px-2 mt-0.5 text-[11px] text-slate-500">
                          <span>{formatRelativeTime(c.createdAt)}</span>
                          <button
                            type="button"
                            onClick={() => setReplyTo(c)}
                            className="font-semibold hover:underline cursor-pointer"
                          >
                            রিপ্লাই
                          </button>
                          {canDeleteComment && (
                            <button
                              type="button"
                              onClick={() => handleDeleteComment(c.id)}
                              className="text-rose-500 font-semibold hover:underline cursor-pointer"
                            >
                              ডিলিট
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {replies.length > 0 && (
                      <div className="ml-9 space-y-1.5 pl-3 border-l border-slate-200 dark:border-slate-700">
                        {replies.map((r) => (
                          <div key={r.id} className="flex items-start gap-2">
                            <UserAvatar src={r.authorPhoto} name={r.authorName} size={24} />
                            <div className="flex-1 min-w-0">
                              <div className="inline-block rounded-2xl bg-slate-100 dark:bg-slate-800 px-3 py-1.5">
                                <div className="flex items-center gap-1 text-xs font-bold text-slate-900 dark:text-white">
                                  <span>{r.authorName}</span>
                                  {r.authorVerified && <VerifiedBadge size={11} />}
                                </div>
                                <p className="text-xs text-slate-800 dark:text-slate-200 break-words">
                                  {r.text}
                                </p>
                              </div>
                              <div className="flex items-center gap-2 px-2 mt-0.5 text-[11px] text-slate-500">
                                <span>{formatRelativeTime(r.createdAt)}</span>
                                {(r.authorId === currentUser.uid ||
                                  post.authorId === currentUser.uid ||
                                  isAdmin) && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteComment(r.id)}
                                    className="text-rose-500 hover:underline"
                                  >
                                    ডিলিট
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Likes List Modal */}
      <Modal
        open={likesModalOpen}
        onClose={() => setLikesModalOpen(false)}
        title="যারা রিঅ্যাক্ট করেছেন"
      >
        {likesLoading ? (
          <p className="text-sm text-slate-500 text-center py-6">লোড হচ্ছে...</p>
        ) : likesList.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-6">এখনো কেউ রিঅ্যাক্ট করেননি।</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {likesList.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setLikesModalOpen(false);
                  onOpenProfile(r.userId);
                }}
                className="w-full flex items-center justify-between py-2.5 px-1 hover:bg-slate-50 dark:hover:bg-slate-800/60 rounded-xl transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <UserAvatar src={r.userPhoto} name={r.userName} size={38} />
                  <div className="flex items-center gap-1.5 font-semibold text-sm text-slate-900 dark:text-white">
                    <span>{r.userName}</span>
                    {r.userVerified && <VerifiedBadge size={14} />}
                  </div>
                </div>
                <span className="text-lg">{REACTION_META[r.type]?.emoji || '👍'}</span>
              </button>
            ))}
          </div>
        )}
      </Modal>

      {/* Share Modal */}
      <Modal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        title="পোস্ট শেয়ার করুন"
      >
        <div className="space-y-4">
          <button
            type="button"
            onClick={handleCopyLink}
            className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-[#0866FF]/10 text-[#0866FF] flex items-center justify-center">
                <Copy className="w-4 h-4" />
              </div>
              <div className="text-left">
                <div className="text-sm font-bold text-slate-900 dark:text-white">লিঙ্ক কপি করুন</div>
                <div className="text-xs text-slate-500">পোস্টের সরাসরি লিঙ্ক কপি করুন</div>
              </div>
            </div>
            <Check className="w-4 h-4 text-slate-400" />
          </button>

          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
            <div className="text-sm font-bold text-slate-900 dark:text-white">ফিডে শেয়ার করুন</div>
            <textarea
              value={shareCaption}
              onChange={(e) => setShareCaption(e.target.value)}
              rows={3}
              placeholder="এই পোস্ট সম্পর্কে কিছু লিখুন (ঐচ্ছিক)..."
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:border-[#0866FF]"
            />
            <button
              type="button"
              onClick={handleShareToFeed}
              disabled={sharing}
              className="w-full h-11 rounded-full bg-[#0866FF] text-white font-semibold text-sm hover:bg-[#0756D6] disabled:opacity-60 cursor-pointer"
            >
              {sharing ? 'শেয়ার হচ্ছে...' : 'এখনই ফিডে শেয়ার করুন'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Edit Post Modal */}
      <Modal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="পোস্ট এডিট করুন"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <textarea
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            rows={4}
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:border-[#0866FF]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditModalOpen(false)}
              className="px-4 py-2 rounded-full border border-slate-200 dark:border-slate-700 text-sm"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="px-5 py-2 rounded-full bg-[#0866FF] text-white text-sm font-semibold"
            >
              {savingEdit ? 'সেভ হচ্ছে...' : 'সেভ করুন'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Report Modal */}
      <Modal
        open={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
        title="পোস্ট রিপোর্ট করুন"
      >
        <form onSubmit={handleSubmitReport} className="space-y-4">
          <p className="text-xs text-slate-500">কেন এই পোস্টটি রিপোর্ট করতে চান তা সংক্ষেপে লিখুন:</p>
          <textarea
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            rows={3}
            required
            placeholder="যেমন: স্প্যাম, ভুয়া তথ্য, অশালীন কন্টেন্ট..."
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <button
            type="submit"
            className="w-full h-11 rounded-full bg-rose-600 text-white font-semibold text-sm hover:bg-rose-700"
          >
            রিপোর্ট জমা দিন
          </button>
        </form>
      </Modal>
    </article>
  );
}
