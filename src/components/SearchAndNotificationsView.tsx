import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { Bell, CheckCheck, MessageCircle, Search, Users } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { GroupItem, NotificationItem, PageItem, PostItem, UserProfile } from '../types';
import { formatRelativeTime, sortByNewest } from '../utils';
import { PostCard } from './PostCard';
import { UserAvatar, VerifiedBadge } from './SharedUI';

export function SearchView({
  queryText,
  onQueryChange,
  currentUser,
  allUsers,
  posts,
  pages,
  groups,
  isAdmin,
  onOpenProfile,
  onStartChat,
  onOpenPage,
  onOpenGroup,
  onToast,
}: {
  queryText: string;
  onQueryChange: (val: string) => void;
  currentUser: UserProfile;
  allUsers: UserProfile[];
  posts: PostItem[];
  pages: PageItem[];
  groups: GroupItem[];
  isAdmin: boolean;
  onOpenProfile: (uid: string) => void;
  onStartChat: (user: UserProfile) => void;
  onOpenPage: (pageId: string) => void;
  onOpenGroup: (groupId: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const q = queryText.trim().toLowerCase();

  const matchedUsers = useMemo(() => {
    if (!q) return [];
    return allUsers.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        (u.nameLower && u.nameLower.includes(q)) ||
        (u.username && u.username.toLowerCase().includes(q)) ||
        (u.currentCity && u.currentCity.toLowerCase().includes(q))
    );
  }, [q, allUsers]);

  const matchedPosts = useMemo(() => {
    if (!q) return [];
    return posts.filter(
      (p) =>
        (p.privacy !== 'only_me' || p.authorId === currentUser.uid || isAdmin) &&
        ((p.text && p.text.toLowerCase().includes(q)) ||
          p.authorName.toLowerCase().includes(q) ||
          (p.communityName && p.communityName.toLowerCase().includes(q)))
    );
  }, [q, posts, currentUser.uid, isAdmin]);

  const matchedPages = useMemo(() => {
    if (!q) return [];
    return pages.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q))
    );
  }, [q, pages]);

  const matchedGroups = useMemo(() => {
    if (!q) return [];
    return groups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        (g.description && g.description.toLowerCase().includes(q))
    );
  }, [q, groups]);

  const totalMatches =
    matchedUsers.length + matchedPosts.length + matchedPages.length + matchedGroups.length;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="মানুষ, পোস্ট, পেজ বা গ্রুপ খুঁজুন (বাংলা বা English)..."
            className="w-full h-11 pl-10 pr-4 rounded-full bg-slate-100 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#0866FF]/20"
          />
        </div>
      </div>

      {!q ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center">
          <Search className="w-10 h-10 text-[#0866FF] mx-auto mb-3 opacity-80" />
          <p className="text-sm text-slate-500">
            কোনো ব্যবহারকারীর নাম, ইউজারনেম বা পোস্টের শব্দ লিখে খুঁজুন।
          </p>
        </div>
      ) : totalMatches === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center">
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            "{queryText}" এর জন্য কোনো ফলাফল পাওয়া যায়নি।
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {matchedUsers.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0866FF]" />
                <span>মানুষ ({matchedUsers.length})</span>
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {matchedUsers.map((u) => (
                  <div key={u.uid} className="flex items-center justify-between py-2.5 gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(u.uid)}
                      className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                    >
                      <UserAvatar src={u.photoURL} name={u.displayName} size={42} isOnline={u.isOnline} />
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate flex items-center gap-1">
                          {u.displayName}
                          {u.isVerified && <VerifiedBadge size={13} />}
                        </div>
                        <div className="text-xs text-slate-500 truncate">
                          @{u.username || 'user'} {u.currentCity ? `· ${u.currentCity}` : ''}
                        </div>
                      </div>
                    </button>
                    {u.uid !== currentUser.uid && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onStartChat(u)}
                          className="px-3 py-1.5 rounded-full bg-[#0866FF]/10 text-[#0866FF] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>চ্যাট</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenProfile(u.uid)}
                          className="px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
                        >
                          প্রোফাইল
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {(matchedPages.length > 0 || matchedGroups.length > 0) && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">পেজ ও গ্রুপ</h3>
              {matchedPages.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onOpenPage(p.id)}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-left cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-bold flex items-center gap-1">
                      {p.name}
                      {p.isVerified && <VerifiedBadge size={12} />}
                    </div>
                    <div className="text-xs text-slate-500">পেজ · {p.category}</div>
                  </div>
                  <span className="text-xs font-semibold text-[#0866FF]">দেখুন</span>
                </button>
              ))}
              {matchedGroups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onOpenGroup(g.id)}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 text-left cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-bold">{g.name}</div>
                    <div className="text-xs text-slate-500">গ্রুপ · {g.category}</div>
                  </div>
                  <span className="text-xs font-semibold text-[#0866FF]">দেখুন</span>
                </button>
              ))}
            </div>
          )}

          {matchedPosts.length > 0 && (
            <div className="space-y-4">
              <h3 className="text-sm font-bold px-1 text-slate-900 dark:text-white">
                পোস্ট ({matchedPosts.length})
              </h3>
              {matchedPosts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUser={currentUser}
                  allUsers={allUsers}
                  isAdmin={isAdmin}
                  onOpenProfile={onOpenProfile}
                  onToast={onToast}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function NotificationsView({
  currentUser,
  notifications,
  onOpenProfile,
  onToast,
}: {
  currentUser: UserProfile;
  notifications: NotificationItem[];
  onOpenProfile: (uid: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [invites, setInvites] = useState<
    { id: string; senderName?: string; targetType: 'page' | 'group'; targetId: string; targetName?: string; status: string }[]
  >([]);

  useEffect(() => {
    const q = query(collection(db, 'invites'), where('receiverId', '==', currentUser.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setInvites(
          snap.docs
            .map((d) => ({
              id: d.id,
              ...(d.data() as {
                senderName?: string;
                targetType: 'page' | 'group';
                targetId: string;
                targetName?: string;
                status: string;
              }),
            }))
            .filter((i) => i.status === 'pending')
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'invites')
    );
    return unsub;
  }, [currentUser.uid]);

  const markAllRead = async () => {
    const unread = notifications.filter((n) => !n.isRead);
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      unread.slice(0, 50).forEach((n) => {
        batch.update(doc(db, 'notifications', n.id), { isRead: true });
      });
      await batch.commit();
      onToast('success', 'সব নোটিফিকেশন পঠিত হিসেবে চিহ্নিত হয়েছে।');
    } catch {
      onToast('error', 'নোটিফিকেশন আপডেট করা যায়নি।');
    }
  };

  const respondInvite = async (inviteId: string, status: 'accepted' | 'declined') => {
    try {
      await updateDoc(doc(db, 'invites', inviteId), { status });
      onToast('success', status === 'accepted' ? 'ইনভাইট গ্রহণ করা হয়েছে!' : 'ইনভাইট বাতিল করা হয়েছে।');
    } catch {
      onToast('error', 'ইনভাইট আপডেট করা যায়নি।');
    }
  };

  const sorted = useMemo(() => sortByNewest(notifications), [notifications]);

  return (
    <div className="space-y-4">
      {invites.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">পেজ ও গ্রুপ ইনভাইট</h3>
          {invites.map((inv) => (
            <div
              key={inv.id}
              className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800"
            >
              <div className="text-sm">
                <span className="font-bold">{inv.senderName || 'একজন বন্ধু'}</span> আপনাকে{' '}
                <span className="font-bold text-[#0866FF]">{inv.targetName || inv.targetType}</span>-এ আমন্ত্রণ জানিয়েছেন।
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => respondInvite(inv.id, 'accepted')}
                  className="px-3 py-1 rounded-full bg-[#0866FF] text-white text-xs font-semibold"
                >
                  গ্রহণ করুন
                </button>
                <button
                  type="button"
                  onClick={() => respondInvite(inv.id, 'declined')}
                  className="px-3 py-1 rounded-full bg-slate-200 dark:bg-slate-700 text-xs font-semibold"
                >
                  বাতিল
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#0866FF]" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">নোটিফিকেশন</h2>
          </div>
          <button
            type="button"
            onClick={markAllRead}
            className="text-xs font-semibold text-[#0866FF] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" />
            <span>সব পঠিত</span>
          </button>
        </div>

        {sorted.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            কোনো নতুন নোটিফিকেশন নেই।
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sorted.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={async () => {
                  if (!n.isRead) {
                    await updateDoc(doc(db, 'notifications', n.id), { isRead: true }).catch(() => undefined);
                  }
                  if (n.actorId) onOpenProfile(n.actorId);
                }}
                className={`w-full flex items-start gap-3 px-4 py-3.5 text-left transition-colors cursor-pointer ${
                  n.isRead
                    ? 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    : 'bg-[#0866FF]/5 hover:bg-[#0866FF]/10'
                }`}
              >
                <UserAvatar src={n.actorPhoto} name={n.actorName} size={40} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-slate-800 dark:text-slate-100">
                    <span className="font-bold">{n.actorName}</span> {n.message}
                  </p>
                  <span className="text-xs text-[#0866FF] font-medium">
                    {formatRelativeTime(n.createdAt)}
                  </span>
                </div>
                {!n.isRead && <span className="w-2.5 h-2.5 rounded-full bg-[#0866FF] mt-2 shrink-0" />}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
