import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  increment,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Copy,
  Eye,
  Film,
  Heart,
  Loader2,
  MessageCircle,
  Plus,
  Send,
  Share2,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { db, deleteTelefyMediaByUrl, uploadMediaFile, validateMediaFile } from '../firebase';
import { PostComment, ShortItem, UserProfile } from '../types';
import { extractYouTubeId, formatRelativeTime, sortByNewest } from '../utils';
import { Modal, UserAvatar, VerifiedBadge } from './SharedUI';

export function ShortsView({
  shorts,
  currentUser,
  isAdmin,
  onOpenProfile,
  onToast,
}: {
  shorts: ShortItem[];
  currentUser: UserProfile;
  isAdmin: boolean;
  onOpenProfile: (uid: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [uploadOpen, setUploadOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [muted, setMuted] = useState(true);
  const [activeCommentShort, setActiveCommentShort] = useState<ShortItem | null>(null);

  const handleUploadShort = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading) return;
    if (!videoFile && !videoUrl.trim()) {
      onToast('error', 'অনুগ্রহ করে ভিডিও ফাইল সিলেক্ট করুন অথবা ভিডিও URL দিন।');
      return;
    }

    setUploading(true);
    setProgress(0);
    try {
      let finalUrl = videoUrl.trim();
      let sourceType: 'storage' | 'url' | 'youtube' = 'url';

      if (videoFile) {
        if (videoFile.size > 50 * 1024 * 1024) {
          throw new Error('শর্টস ভিডিওর সাইজ সর্বোচ্চ ৫০ মেগাবাইট হতে পারবে।');
        }
        finalUrl = await uploadMediaFile(
          videoFile,
          `shorts/${currentUser.uid}`,
          (pct) => setProgress(pct)
        );
        sourceType = 'storage';
      } else if (extractYouTubeId(finalUrl)) {
        sourceType = 'youtube';
      }

      await addDoc(collection(db, 'shorts'), {
        authorId: currentUser.uid,
        authorName: currentUser.displayName,
        authorPhoto: currentUser.photoURL || '',
        authorVerified: Boolean(currentUser.isVerified),
        title: title.trim() || 'নতুন শর্টস',
        videoURL: finalUrl,
        sourceType,
        likesCount: 0,
        commentsCount: 0,
        shareCount: 0,
        viewsCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setTitle('');
      setVideoFile(null);
      setVideoUrl('');
      setProgress(0);
      setUploadOpen(false);
      onToast('success', 'শর্টস ভিডিও আপলোড সম্পন্ন হয়েছে!');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'শর্টস আপলোড করা যায়নি।');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#0866FF]/10 text-[#0866FF] flex items-center justify-center">
            <Film className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">শর্টস (Shorts)</h2>
            <p className="text-xs text-slate-500">৯:১৬ ভার্টিক্যাল ছোট ভিডিও ফিড</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setUploadOpen(true)}
          className="px-4 py-2 rounded-full bg-[#0866FF] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#0756D6] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>শর্টস আপলোড</span>
        </button>
      </div>

      {shorts.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center">
          <Film className="w-10 h-10 text-[#0866FF] mx-auto mb-3 opacity-80" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
            এখনো কোনো শর্টস ভিডিও নেই
          </h3>
          <p className="text-sm text-slate-500 mb-4">প্রথম শর্টস ভিডিও আপলোড করে শুরু করুন!</p>
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="px-5 py-2 rounded-full bg-[#0866FF] text-white text-sm font-semibold"
          >
            শর্টস আপলোড করুন
          </button>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-6">
          {shorts.map((short) => (
            <ShortCard
              key={short.id}
              short={short}
              currentUser={currentUser}
              isAdmin={isAdmin}
              muted={muted}
              onToggleMute={() => setMuted((m) => !m)}
              onOpenComments={() => setActiveCommentShort(short)}
              onOpenProfile={onOpenProfile}
              onToast={onToast}
            />
          ))}
        </div>
      )}

      {/* Upload Short Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="শর্টস ভিডিও আপলোড করুন"
      >
        <form onSubmit={handleUploadShort} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              শিরোনাম / ক্যাপশন
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="ভিডিও সম্পর্কে লিখুন..."
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              ভিডিও ফাইল আপলোড (সর্বোচ্চ ৫০ মেগাবাইট)
            </label>
            <input
              type="file"
              accept="video/*"
              onChange={(e) => {
                const chosen = e.target.files?.[0] || null;
                if (!chosen) {
                  setVideoFile(null);
                  return;
                }
                try {
                  validateMediaFile(chosen);
                  setVideoFile(chosen);
                } catch (err) {
                  setVideoFile(null);
                  onToast('error', err instanceof Error ? err.message : 'অবৈধ ভিডিও ফাইল।');
                }
              }}
              className="w-full text-xs"
            />
          </div>

          <div className="text-center text-xs text-slate-400">অথবা</div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              সরাসরি ভিডিও URL (.mp4 বা YouTube Shorts লিঙ্ক)
            </label>
            <input
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://youtube.com/shorts/... বা https://.../video.mp4"
              className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>

          {progress > 0 && progress < 100 && (
            <div className="space-y-1">
              <div className="flex justify-between text-xs font-mono-num">
                <span>আপলোড হচ্ছে...</span>
                <span>{progress}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div className="h-full bg-[#0866FF]" style={{ width: `${progress}%` }} />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={uploading}
            className="w-full h-11 rounded-full bg-[#0866FF] text-white font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {uploading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{uploading ? 'আপলোড হচ্ছে...' : 'শর্টস প্রকাশ করুন'}</span>
          </button>
        </form>
      </Modal>

      {/* Short Comments Modal */}
      <ShortCommentsModal
        short={activeCommentShort}
        currentUser={currentUser}
        isAdmin={isAdmin}
        onClose={() => setActiveCommentShort(null)}
        onToast={onToast}
      />
    </div>
  );
}

function ShortCard({
  short,
  currentUser,
  isAdmin,
  muted,
  onToggleMute,
  onOpenComments,
  onOpenProfile,
  onToast,
}: {
  short: ShortItem;
  currentUser: UserProfile;
  isAdmin: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onOpenComments: () => void;
  onOpenProfile: (uid: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [liked, setLiked] = useState(false);

  useEffect(() => {
    const likeRef = doc(db, 'shorts', short.id, 'likes', currentUser.uid);
    const unsub = onSnapshot(likeRef, (s) => setLiked(s.exists()), () => undefined);
    return unsub;
  }, [short.id, currentUser.uid]);

  useEffect(() => {
    updateDoc(doc(db, 'shorts', short.id), {
      viewsCount: increment(1),
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  }, [short.id]);

  const toggleLike = async () => {
    const likeRef = doc(db, 'shorts', short.id, 'likes', currentUser.uid);
    const shortRef = doc(db, 'shorts', short.id);
    try {
      if (liked) {
        await deleteDoc(likeRef);
        await updateDoc(shortRef, { likesCount: increment(-1), updatedAt: serverTimestamp() });
      } else {
        await setDoc(likeRef, {
          userId: currentUser.uid,
          userName: currentUser.displayName,
          userPhoto: currentUser.photoURL || '',
          userVerified: Boolean(currentUser.isVerified),
          type: 'like',
          createdAt: serverTimestamp(),
        });
        await updateDoc(shortRef, { likesCount: increment(1), updatedAt: serverTimestamp() });
      }
    } catch {
      onToast('error', 'লাইক আপডেট করা যায়নি।');
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/?short=${short.id}`);
      await updateDoc(doc(db, 'shorts', short.id), {
        shareCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'শর্টস লিঙ্ক কপি হয়েছে!');
    } catch {
      onToast('info', short.videoURL);
    }
  };

  const handleDelete = async () => {
    try {
      await deleteDoc(doc(db, 'shorts', short.id));
      await deleteTelefyMediaByUrl(short.videoURL);
      onToast('success', 'শর্টস মুছে ফেলা হয়েছে।');
    } catch {
      onToast('error', 'মুছে ফেলা যায়নি।');
    }
  };

  const ytId = extractYouTubeId(short.videoURL);

  return (
    <div className="relative w-full max-w-[380px] aspect-[9/16] rounded-3xl bg-black overflow-hidden shadow-xl border border-slate-200 dark:border-slate-800">
      {ytId ? (
        <iframe
          src={`https://www.youtube.com/embed/${ytId}`}
          title={short.title || 'YouTube Short'}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="w-full h-full"
        />
      ) : (
        <video
          src={short.videoURL}
          controls
          loop
          muted={muted}
          playsInline
          className="w-full h-full object-cover"
        />
      )}

      {/* Top Controls */}
      <div className="absolute top-3 right-3 flex items-center gap-2">
        {!ytId && (
          <button
            type="button"
            onClick={onToggleMute}
            className="w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center backdrop-blur-xs cursor-pointer"
            aria-label={muted ? 'শব্দ চালু করুন' : 'মিউট করুন'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        )}
        {(short.authorId === currentUser.uid || isAdmin) && (
          <button
            type="button"
            onClick={handleDelete}
            className="w-9 h-9 rounded-full bg-rose-600/85 text-white flex items-center justify-center cursor-pointer"
            aria-label="শর্টস ডিলিট"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Bottom Info */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-4 flex items-end justify-between gap-3 pointer-events-none">
        <div className="text-white min-w-0 pointer-events-auto">
          <button
            type="button"
            onClick={() => onOpenProfile(short.authorId)}
            className="flex items-center gap-2 mb-1.5 cursor-pointer"
          >
            <UserAvatar src={short.authorPhoto} name={short.authorName} size={34} />
            <span className="font-bold text-sm truncate">{short.authorName}</span>
            {short.authorVerified && <VerifiedBadge size={14} />}
          </button>
          {short.title && <p className="text-xs text-white/90 line-clamp-2">{short.title}</p>}
          <div className="flex items-center gap-2 text-[11px] text-white/75 mt-1 font-mono-num">
            <span className="inline-flex items-center gap-1">
              <Eye className="w-3 h-3" /> {short.viewsCount || 1}
            </span>
            <span>·</span>
            <span>{formatRelativeTime(short.createdAt)}</span>
          </div>
        </div>

        {/* Right Side Action Stack */}
        <div className="flex flex-col items-center gap-3 text-white pointer-events-auto">
          <button type="button" onClick={toggleLike} className="flex flex-col items-center gap-0.5 cursor-pointer">
            <div className={`w-10 h-10 rounded-full bg-black/50 flex items-center justify-center ${liked ? 'text-rose-500' : 'text-white'}`}>
              <Heart className={`w-5 h-5 ${liked ? 'fill-current' : ''}`} />
            </div>
            <span className="text-[11px] font-mono-num">{short.likesCount || 0}</span>
          </button>

          <button type="button" onClick={onOpenComments} className="flex flex-col items-center gap-0.5 cursor-pointer">
            <div className="w-10 h-10 rounded-full bg-black/50 flex items-center justify-center">
              <MessageCircle className="w-5 h-5" />
            </div>
            <span className="text-[11px] font-mono-num">{short.commentsCount || 0}</span>
          </button>

          <button type="button" onClick={handleShare} className="flex flex-col items-center gap-0.5 cursor-pointer">
            <div className="w-10 h-10 rounded-full bg-black/50 flex items-center justify-center">
              {short.sourceType === 'youtube' ? <Copy className="w-4 h-4" /> : <Share2 className="w-5 h-5" />}
            </div>
            <span className="text-[11px] font-mono-num">{short.shareCount || 0}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function ShortCommentsModal({
  short,
  currentUser,
  isAdmin,
  onClose,
  onToast,
}: {
  short: ShortItem | null;
  currentUser: UserProfile;
  isAdmin: boolean;
  onClose: () => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [comments, setComments] = useState<PostComment[]>([]);
  const [text, setText] = useState('');

  useEffect(() => {
    if (!short) return;
    const unsub = onSnapshot(collection(db, 'shorts', short.id, 'comments'), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PostComment, 'id'>) }));
      setComments(sortByNewest(list).reverse());
    });
    return unsub;
  }, [short]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!short || !text.trim()) return;
    try {
      await addDoc(collection(db, 'shorts', short.id, 'comments'), {
        postId: short.id,
        authorId: currentUser.uid,
        authorName: currentUser.displayName,
        authorPhoto: currentUser.photoURL || '',
        authorVerified: Boolean(currentUser.isVerified),
        text: text.trim(),
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'shorts', short.id), {
        commentsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      setText('');
    } catch {
      onToast('error', 'কমেন্ট পাঠানো যায়নি।');
    }
  };

  return (
    <Modal open={Boolean(short)} onClose={onClose} title="শর্টস কমেন্ট">
      {short && (
        <div className="space-y-4">
          <div className="max-h-64 overflow-y-auto space-y-2.5">
            {comments.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-4">কোনো কমেন্ট নেই।</p>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="flex items-start justify-between gap-2 bg-slate-50 dark:bg-slate-800 p-2.5 rounded-xl">
                  <div className="flex items-start gap-2">
                    <UserAvatar src={c.authorPhoto} name={c.authorName} size={28} />
                    <div>
                      <div className="text-xs font-bold">{c.authorName}</div>
                      <p className="text-sm">{c.text}</p>
                    </div>
                  </div>
                  {(c.authorId === currentUser.uid || isAdmin) && (
                    <button
                      type="button"
                      onClick={() => deleteDoc(doc(db, 'shorts', short.id, 'comments', c.id))}
                      className="text-xs text-rose-500"
                    >
                      ডিলিট
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleSend} className="flex gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="কমেন্ট লিখুন..."
              className="flex-1 h-10 px-3.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <button type="submit" className="w-10 h-10 rounded-full bg-[#0866FF] text-white flex items-center justify-center">
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </Modal>
  );
}
