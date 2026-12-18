import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Check,
  Image as ImageIcon,
  MessageCircle,
  Send,
  ShieldBan,
  Smile,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType, uploadMediaFile, validateMediaFile } from '../firebase';
import { ChatMessage, ChatThread, FriendshipItem, UserProfile } from '../types';
import { deterministicPairId, formatRelativeTime, sortByNewest, toMillis } from '../utils';
import { UserAvatar, VerifiedBadge } from './SharedUI';

const QUICK_EMOJIS = ['😊', '❤️', '👍', '😂', '🎉', '🙏', '🔥', '😍'];

export function FriendsView({
  currentUser,
  allUsers,
  friendships,
  blockedIds,
  onOpenProfile,
  onStartChat,
  onBlockUser,
  onToast,
}: {
  currentUser: UserProfile;
  allUsers: UserProfile[];
  friendships: FriendshipItem[];
  blockedIds: Set<string>;
  onOpenProfile: (uid: string) => void;
  onStartChat: (user: UserProfile) => void;
  onBlockUser: (uid: string, name: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const incomingRequests = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.receiverId === currentUser.uid),
    [friendships, currentUser.uid]
  );

  const sentRequests = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.requesterId === currentUser.uid),
    [friendships, currentUser.uid]
  );

  const acceptedFriends = useMemo(
    () => friendships.filter((f) => f.status === 'accepted'),
    [friendships]
  );

  const connectedUserIds = useMemo(() => {
    const ids = new Set<string>();
    friendships.forEach((f) => f.users.forEach((u) => ids.add(u)));
    return ids;
  }, [friendships]);

  const suggestions = useMemo(
    () =>
      allUsers.filter(
        (u) =>
          u.uid !== currentUser.uid &&
          !connectedUserIds.has(u.uid) &&
          !blockedIds.has(u.uid) &&
          !u.isBanned
      ),
    [allUsers, currentUser.uid, connectedUserIds, blockedIds]
  );

  const getUser = (uid: string) => allUsers.find((u) => u.uid === uid);

  const sendFriendRequest = async (target: UserProfile) => {
    const pairId = deterministicPairId(currentUser.uid, target.uid);
    try {
      await setDoc(doc(db, 'friendships', pairId), {
        users: [currentUser.uid, target.uid].sort(),
        requesterId: currentUser.uid,
        receiverId: target.uid,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'notifications'), {
        userId: target.uid,
        actorId: currentUser.uid,
        actorName: currentUser.displayName,
        actorPhoto: currentUser.photoURL || '',
        type: 'friend_request',
        message: 'আপনাকে ফ্রেন্ড রিকোয়েস্ট পাঠিয়েছেন',
        targetId: currentUser.uid,
        isRead: false,
        createdAt: serverTimestamp(),
      });
      onToast('success', `${target.displayName}-কে ফ্রেন্ড রিকোয়েস্ট পাঠানো হয়েছে।`);
    } catch {
      onToast('error', 'ফ্রেন্ড রিকোয়েস্ট পাঠানো যায়নি।');
    }
  };

  const acceptRequest = async (f: FriendshipItem) => {
    try {
      await updateDoc(doc(db, 'friendships', f.id), {
        status: 'accepted',
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', currentUser.uid), {
        friendsCount: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
      await updateDoc(doc(db, 'users', f.requesterId), {
        friendsCount: increment(1),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
      await addDoc(collection(db, 'notifications'), {
        userId: f.requesterId,
        actorId: currentUser.uid,
        actorName: currentUser.displayName,
        actorPhoto: currentUser.photoURL || '',
        type: 'friend_accept',
        message: 'আপনার ফ্রেন্ড রিকোয়েস্ট গ্রহণ করেছেন',
        targetId: currentUser.uid,
        isRead: false,
        createdAt: serverTimestamp(),
      });
      onToast('success', 'ফ্রেন্ড রিকোয়েস্ট গ্রহণ করা হয়েছে!');
    } catch {
      onToast('error', 'রিকোয়েস্ট গ্রহণ করা যায়নি।');
    }
  };

  const removeFriendship = async (f: FriendshipItem, msg: string) => {
    try {
      await deleteDoc(doc(db, 'friendships', f.id));
      onToast('info', msg);
    } catch {
      onToast('error', 'আপডেট করা যায়নি।');
    }
  };

  return (
    <div className="space-y-4">
      {/* Incoming Requests */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-[#0866FF]" />
            <span>ফ্রেন্ড রিকোয়েস্ট ({incomingRequests.length})</span>
          </h2>
        </div>
        {incomingRequests.length === 0 ? (
          <p className="text-sm text-slate-500">কোনো নতুন ফ্রেন্ড রিকোয়েস্ট নেই।</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {incomingRequests.map((f) => {
              const user = getUser(f.requesterId);
              if (!user) return null;
              return (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile(user.uid)}
                    className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                  >
                    <UserAvatar src={user.photoURL} name={user.displayName} size={42} />
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate flex items-center gap-1">
                        {user.displayName}
                        {user.isVerified && <VerifiedBadge size={13} />}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {user.currentCity || 'Esomaz সদস্য'}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => acceptRequest(f)}
                      className="px-3 py-1.5 rounded-full bg-[#0866FF] text-white text-xs font-semibold cursor-pointer"
                    >
                      নিশ্চিত করুন
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFriendship(f, 'রিকোয়েস্ট মুছে ফেলা হয়েছে।')}
                      className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 cursor-pointer"
                      aria-label="মুছে ফেলুন"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Sent Requests */}
      {sentRequests.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            পাঠানো রিকোয়েস্ট ({sentRequests.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {sentRequests.map((f) => {
              const user = getUser(f.receiverId);
              if (!user) return null;
              return (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile(user.uid)}
                    className="flex items-center gap-2.5 min-w-0 text-left"
                  >
                    <UserAvatar src={user.photoURL} name={user.displayName} size={40} />
                    <span className="text-sm font-bold truncate">{user.displayName}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFriendship(f, 'রিকোয়েস্ট বাতিল করা হয়েছে।')}
                    className="px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
                  >
                    বাতিল করুন
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* All Friends */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <UserCheck className="w-5 h-5 text-emerald-600" />
          <span>সকল বন্ধু ({acceptedFriends.length})</span>
        </h2>
        {acceptedFriends.length === 0 ? (
          <p className="text-sm text-slate-500">আপনার এখনো কোনো বন্ধু নেই। নিচ থেকে বন্ধু যুক্ত করুন!</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {acceptedFriends.map((f) => {
              const otherId = f.users.find((id) => id !== currentUser.uid) || '';
              const user = getUser(otherId);
              if (!user) return null;
              return (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProfile(user.uid)}
                    className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                  >
                    <UserAvatar
                      src={user.photoURL}
                      name={user.displayName}
                      size={42}
                      isOnline={user.isOnline}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate flex items-center gap-1">
                        {user.displayName}
                        {user.isVerified && <VerifiedBadge size={13} />}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {user.currentCity || 'বন্ধু'}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onStartChat(user)}
                      className="p-2 rounded-full bg-[#0866FF]/10 text-[#0866FF] hover:bg-[#0866FF]/20 cursor-pointer"
                      title="মেসেজ করুন"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFriendship(f, 'আনফ্রেন্ড করা হয়েছে।')}
                      className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-rose-600 cursor-pointer"
                      title="আনফ্রেন্ড"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onBlockUser(user.uid, user.displayName)}
                      className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 hover:text-rose-600 cursor-pointer"
                      title="ব্লক করুন"
                    >
                      <ShieldBan className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* People You May Know */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Users className="w-5 h-5 text-[#0866FF]" />
          <span>যাদের আপনি চিনতে পারেন ({suggestions.length})</span>
        </h2>
        {suggestions.length === 0 ? (
          <p className="text-sm text-slate-500">নতুন কোনো সাজেস্টেড ব্যবহারকারী পাওয়া যায়নি।</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {suggestions.map((u) => (
              <div
                key={u.uid}
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800"
              >
                <button
                  type="button"
                  onClick={() => onOpenProfile(u.uid)}
                  className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                >
                  <UserAvatar src={u.photoURL} name={u.displayName} size={42} isOnline={u.isOnline} />
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate flex items-center gap-1">
                      {u.displayName}
                      {u.isVerified && <VerifiedBadge size={13} />}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {u.bio || u.currentCity || 'Esomaz ব্যবহারকারী'}
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => sendFriendRequest(u)}
                    className="px-3.5 py-1.5 rounded-full bg-[#0866FF] text-white text-xs font-semibold hover:bg-[#0756D6] cursor-pointer"
                  >
                    বন্ধু বানান
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartChat(u)}
                    className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                    title="মেসেজ দিন"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function ChatView({
  currentUser,
  allUsers,
  selectedPartner,
  onSelectPartner,
  onOpenProfile,
  onToast,
}: {
  currentUser: UserProfile;
  allUsers: UserProfile[];
  selectedPartner: UserProfile | null;
  onSelectPartner: (user: UserProfile | null) => void;
  onOpenProfile: (uid: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Listen to recent conversations for currentUser (no composite orderBy needed)
  useEffect(() => {
    const q = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', currentUser.uid)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatThread, 'id'>),
        }));
        list.sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
        setThreads(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'chats')
    );
    return unsub;
  }, [currentUser.uid]);

  const activeChatId = selectedPartner
    ? deterministicPairId(currentUser.uid, selectedPartner.uid)
    : null;

  // Listen to real-time messages for activeChatId with client-side timestamp sorting
  useEffect(() => {
    if (!activeChatId || !selectedPartner) {
      setMessages([]);
      return;
    }

    let cancelled = false;
    let unsub: (() => void) | undefined;

    const initAndListen = async () => {
      try {
        const threadRef = doc(db, 'chats', activeChatId);
        const snap = await getDoc(threadRef);
        if (!snap.exists()) {
          await setDoc(threadRef, {
            participants: [currentUser.uid, selectedPartner.uid].sort(),
            participantInfo: {
              [currentUser.uid]: {
                displayName: currentUser.displayName,
                photoURL: currentUser.photoURL || '',
                isVerified: Boolean(currentUser.isVerified),
              },
              [selectedPartner.uid]: {
                displayName: selectedPartner.displayName,
                photoURL: selectedPartner.photoURL || '',
                isVerified: Boolean(selectedPartner.isVerified),
              },
            },
            lastMessage: '',
            lastSenderId: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (cancelled) return;
        unsub = onSnapshot(
          collection(db, 'chats', activeChatId, 'messages'),
          (msgSnap) => {
            const list = msgSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<ChatMessage, 'id'>),
            }));
            const sorted = sortByNewest(list).reverse();
            setMessages(sorted);
            setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
          },
          (err) =>
            handleFirestoreError(err, OperationType.LIST, `chats/${activeChatId}/messages`)
        );
      } catch {
        onToast('error', 'চ্যাট লোড করতে সমস্যা হয়েছে।');
      }
    };

    void initAndListen();
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [activeChatId, selectedPartner, currentUser, onToast]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeChatId || !selectedPartner || sending) return;
    const trimmed = text.trim();
    if (!trimmed && !imageFile) return;

    setSending(true);
    const draft = trimmed;
    const file = imageFile;
    setText('');
    setImageFile(null);
    setShowEmoji(false);

    try {
      let imageURL = '';
      if (file) {
        imageURL = await uploadMediaFile(file, `chats/${activeChatId}`);
      }

      const threadRef = doc(db, 'chats', activeChatId);
      const snap = await getDoc(threadRef);
      if (!snap.exists()) {
        await setDoc(threadRef, {
          participants: [currentUser.uid, selectedPartner.uid].sort(),
          participantInfo: {
            [currentUser.uid]: {
              displayName: currentUser.displayName,
              photoURL: currentUser.photoURL || '',
              isVerified: Boolean(currentUser.isVerified),
            },
            [selectedPartner.uid]: {
              displayName: selectedPartner.displayName,
              photoURL: selectedPartner.photoURL || '',
              isVerified: Boolean(selectedPartner.isVerified),
            },
          },
          lastMessage: draft || '📷 ছবি পাঠিয়েছেন',
          lastSenderId: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await addDoc(collection(db, 'chats', activeChatId, 'messages'), {
        chatId: activeChatId,
        senderId: currentUser.uid,
        receiverId: selectedPartner.uid,
        text: draft,
        imageURL,
        createdAt: serverTimestamp(),
      });

      await updateDoc(threadRef, {
        lastMessage: draft || '📷 ছবি পাঠিয়েছেন',
        lastSenderId: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setText(draft);
      onToast('error', err instanceof Error ? err.message : 'মেসেজ পাঠানো যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setSending(false);
    }
  };

  const otherUsers = useMemo(
    () => allUsers.filter((u) => u.uid !== currentUser.uid && !u.isBanned),
    [allUsers, currentUser.uid]
  );

  return (
    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-[72vh]">
      {/* Inbox List */}
      <div
        className={`md:col-span-4 border-r border-slate-100 dark:border-slate-800 flex flex-col ${
          selectedPartner ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">মেসেজ ইনবক্স</h2>
          <p className="text-xs text-slate-500">১-টু-১ এনক্রিপ্টেড প্রাইভেট চ্যাট</p>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {threads.length > 0 && (
            <div className="p-2 space-y-1">
              <div className="px-2 py-1 text-[11px] font-bold text-slate-400">সাম্প্রতিক চ্যাট</div>
              {threads.map((th) => {
                const partnerId = th.participants.find((id) => id !== currentUser.uid) || '';
                const partner =
                  allUsers.find((u) => u.uid === partnerId) ||
                  ({
                    uid: partnerId,
                    displayName: th.participantInfo?.[partnerId]?.displayName || 'ব্যবহারকারী',
                    nameLower: '',
                    photoURL: th.participantInfo?.[partnerId]?.photoURL || '',
                    isVerified: th.participantInfo?.[partnerId]?.isVerified,
                  } as UserProfile);

                return (
                  <button
                    key={th.id}
                    type="button"
                    onClick={() => onSelectPartner(partner)}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                      selectedPartner?.uid === partner.uid
                        ? 'bg-[#0866FF]/10'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <UserAvatar
                      src={partner.photoURL}
                      name={partner.displayName}
                      size={40}
                      isOnline={partner.isOnline}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold truncate flex items-center gap-1">
                        {partner.displayName}
                        {partner.isVerified && <VerifiedBadge size={12} />}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {th.lastMessage || 'কথোপকথন শুরু করুন'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="p-2 space-y-1">
            <div className="px-2 py-1 text-[11px] font-bold text-slate-400">সকল ব্যবহারকারী</div>
            {otherUsers.length === 0 ? (
              <p className="text-xs text-slate-500 p-3">এখনো কোনো ব্যবহারকারী পাওয়া যায়নি।</p>
            ) : (
              otherUsers.map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => onSelectPartner(u)}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                    selectedPartner?.uid === u.uid
                      ? 'bg-[#0866FF]/10'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <UserAvatar src={u.photoURL} name={u.displayName} size={38} isOnline={u.isOnline} />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate flex items-center gap-1">
                      {u.displayName}
                      {u.isVerified && <VerifiedBadge size={12} />}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {u.isOnline ? 'অনলাইন' : 'মেসেজ পাঠান'}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Active Chat Panel */}
      <div
        className={`md:col-span-8 flex flex-col ${
          selectedPartner ? 'flex' : 'hidden md:flex'
        }`}
      >
        {!selectedPartner ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <MessageCircle className="w-12 h-12 text-[#0866FF] mb-3 opacity-80" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              কাউকে সিলেক্ট করে চ্যাট শুরু করুন
            </h3>
            <p className="text-sm text-slate-500 mt-1">
              আপনার মেসেজ শুধুমাত্র আপনি এবং প্রাপক দেখতে পারবেন।
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onSelectPartner(null)}
                  className="md:hidden p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenProfile(selectedPartner.uid)}
                  className="flex items-center gap-2.5 text-left cursor-pointer"
                >
                  <UserAvatar
                    src={selectedPartner.photoURL}
                    name={selectedPartner.displayName}
                    size={38}
                    isOnline={selectedPartner.isOnline}
                  />
                  <div>
                    <div className="text-sm font-bold flex items-center gap-1">
                      {selectedPartner.displayName}
                      {selectedPartner.isVerified && <VerifiedBadge size={13} />}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {selectedPartner.isOnline ? 'সক্রিয় আছেন' : 'অফলাইন'}
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-slate-50/50 dark:bg-slate-950/40 max-h-[54vh]">
              {messages.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-8">
                  হ্যালো বলুন! এটি আপনাদের কথোপকথনের শুরু।
                </p>
              ) : (
                messages.map((m) => {
                  const mine = m.senderId === currentUser.uid;
                  return (
                    <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm shadow-xs ${
                          mine
                            ? 'bg-[#0866FF] text-white rounded-br-sm'
                            : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-bl-sm'
                        }`}
                      >
                        {m.imageURL && (
                          <img
                            src={m.imageURL}
                            alt="ছবি"
                            referrerPolicy="no-referrer"
                            className="max-h-56 rounded-xl mb-1.5 object-cover"
                          />
                        )}
                        {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
                        <div
                          className={`text-[10px] mt-1 ${
                            mine ? 'text-white/75 text-right' : 'text-slate-400'
                          }`}
                        >
                          {formatRelativeTime(m.createdAt)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {showEmoji && (
              <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 bg-white dark:bg-slate-900">
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setText((prev) => prev + em)}
                    className="text-xl hover:scale-125 transition-transform cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}

            {imageFile && (
              <div className="px-4 py-1.5 bg-[#0866FF]/10 text-xs text-[#0866FF] flex items-center justify-between">
                <span>সংযুক্ত ছবি: {imageFile.name}</span>
                <button type="button" onClick={() => setImageFile(null)} className="font-bold">
                  বাদ দিন
                </button>
              </div>
            )}

            <form
              onSubmit={handleSend}
              className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 bg-white dark:bg-slate-900"
            >
              <label className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-[#0866FF] cursor-pointer">
                <ImageIcon className="w-5 h-5" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const picked = e.target.files?.[0] || null;
                    if (!picked) {
                      setImageFile(null);
                      return;
                    }
                    try {
                      validateMediaFile(picked);
                      setImageFile(picked);
                    } catch (err) {
                      onToast('error', err instanceof Error ? err.message : 'অবৈধ ছবি ফাইল।');
                      e.target.value = '';
                    }
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => setShowEmoji((v) => !v)}
                className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-amber-500 cursor-pointer"
              >
                <Smile className="w-5 h-5" />
              </button>
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="মেসেজ লিখুন..."
                className="flex-1 h-10 px-4 rounded-full bg-slate-100 dark:bg-slate-800 text-sm focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || (!text.trim() && !imageFile)}
                className="w-10 h-10 rounded-full bg-[#0866FF] text-white flex items-center justify-center disabled:opacity-50 cursor-pointer"
              >
                {sending ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4" />}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
