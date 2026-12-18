import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  Briefcase,
  Camera,
  ExternalLink,
  GraduationCap,
  Heart,
  Link2,
  Lock,
  MapPin,
  MessageCircle,
  Pencil,
  ShieldBan,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { db, deleteTelefyMediaByUrl, uploadMediaFile } from '../firebase';
import { FriendshipItem, PostItem, ShortItem, UserProfile } from '../types';
import { deterministicPairId, formatRelativeTime, normalizeUrl } from '../utils';
import { PostCard } from './PostCard';
import { Modal, UserAvatar, VerifiedBadge } from './SharedUI';

export function ProfileView({
  profileUser,
  currentUser,
  allUsers,
  posts,
  shorts,
  friendships,
  isAdmin,
  onOpenProfile,
  onStartChat,
  onBlockUser,
  onToast,
}: {
  profileUser: UserProfile;
  currentUser: UserProfile;
  allUsers: UserProfile[];
  posts: PostItem[];
  shorts: ShortItem[];
  friendships: FriendshipItem[];
  isAdmin: boolean;
  onOpenProfile: (uid: string) => void;
  onStartChat: (user: UserProfile) => void;
  onBlockUser: (uid: string, name: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [tab, setTab] = useState<'posts' | 'shorts' | 'about' | 'friends' | 'photos'>('posts');
  const [isFollowing, setIsFollowing] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  const [displayName, setDisplayName] = useState(profileUser.displayName);
  const [bio, setBio] = useState(profileUser.bio || '');
  const [work, setWork] = useState(profileUser.work || '');
  const [education, setEducation] = useState(profileUser.education || '');
  const [currentCity, setCurrentCity] = useState(profileUser.currentCity || '');
  const [relationshipStatus, setRelationshipStatus] = useState(profileUser.relationshipStatus || '');
  const [photoURL, setPhotoURL] = useState(profileUser.photoURL || '');
  const [coverURL, setCoverURL] = useState(profileUser.coverURL || '');
  const [instagram, setInstagram] = useState(profileUser.linkedAccounts?.instagram || '');
  const [whatsapp, setWhatsapp] = useState(profileUser.linkedAccounts?.whatsapp || '');
  const [youtube, setYoutube] = useState(profileUser.linkedAccounts?.youtube || '');
  const [tiktok, setTiktok] = useState(profileUser.linkedAccounts?.tiktok || '');
  const [saving, setSaving] = useState(false);

  const isMe = profileUser.uid === currentUser.uid;
  const followId = `${currentUser.uid}_user_${profileUser.uid}`;

  useEffect(() => {
    setDisplayName(profileUser.displayName);
    setBio(profileUser.bio || '');
    setWork(profileUser.work || '');
    setEducation(profileUser.education || '');
    setCurrentCity(profileUser.currentCity || '');
    setRelationshipStatus(profileUser.relationshipStatus || '');
    setPhotoURL(profileUser.photoURL || '');
    setCoverURL(profileUser.coverURL || '');
    setInstagram(profileUser.linkedAccounts?.instagram || '');
    setWhatsapp(profileUser.linkedAccounts?.whatsapp || '');
    setYoutube(profileUser.linkedAccounts?.youtube || '');
    setTiktok(profileUser.linkedAccounts?.tiktok || '');
  }, [profileUser]);

  useEffect(() => {
    if (isMe) return;
    getDoc(doc(db, 'follows', followId))
      .then((s) => setIsFollowing(s.exists()))
      .catch(() => undefined);
  }, [followId, isMe]);

  const friendship = useMemo(() => {
    const pairId = deterministicPairId(currentUser.uid, profileUser.uid);
    return friendships.find((f) => f.id === pairId);
  }, [friendships, currentUser.uid, profileUser.uid]);

  const userPosts = useMemo(
    () =>
      posts.filter(
        (p) =>
          p.authorId === profileUser.uid &&
          (p.privacy !== 'only_me' || isMe || isAdmin)
      ),
    [posts, profileUser.uid, isMe, isAdmin]
  );

  const userShorts = useMemo(
    () => shorts.filter((s) => s.authorId === profileUser.uid),
    [shorts, profileUser.uid]
  );

  const userPhotos = useMemo(
    () => userPosts.filter((p) => p.mediaType === 'image' && p.mediaURL),
    [userPosts]
  );

  const profileFriends = useMemo(() => {
    if (isMe) {
      return friendships
        .filter((f) => f.status === 'accepted')
        .map((f) => allUsers.find((u) => u.uid === f.users.find((id) => id !== currentUser.uid)))
        .filter(Boolean) as UserProfile[];
    }
    return [];
  }, [isMe, friendships, allUsers, currentUser.uid]);

  const handleToggleFollow = async () => {
    try {
      if (isFollowing) {
        await deleteDoc(doc(db, 'follows', followId));
        await updateDoc(doc(db, 'users', profileUser.uid), {
          followersCount: increment(-1),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
        setIsFollowing(false);
        onToast('info', 'আনফলো করা হয়েছে।');
      } else {
        await setDoc(doc(db, 'follows', followId), {
          followerId: currentUser.uid,
          targetId: profileUser.uid,
          targetType: 'user',
          createdAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'users', profileUser.uid), {
          followersCount: increment(1),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
        setIsFollowing(true);
        onToast('success', `${profileUser.displayName}-কে ফলো করছেন!`);
      }
    } catch {
      onToast('error', 'ফলো আপডেট করা যায়নি।');
    }
  };

  const handleFriendAction = async () => {
    const pairId = deterministicPairId(currentUser.uid, profileUser.uid);
    try {
      if (!friendship) {
        await setDoc(doc(db, 'friendships', pairId), {
          users: [currentUser.uid, profileUser.uid].sort(),
          requesterId: currentUser.uid,
          receiverId: profileUser.uid,
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await addDoc(collection(db, 'notifications'), {
          userId: profileUser.uid,
          actorId: currentUser.uid,
          actorName: currentUser.displayName,
          actorPhoto: currentUser.photoURL || '',
          type: 'friend_request',
          message: 'আপনাকে ফ্রেন্ড রিকোয়েস্ট পাঠিয়েছেন',
          targetId: currentUser.uid,
          isRead: false,
          createdAt: serverTimestamp(),
        });
        onToast('success', 'ফ্রেন্ড রিকোয়েস্ট পাঠানো হয়েছে।');
      } else if (friendship.status === 'pending' && friendship.receiverId === currentUser.uid) {
        await updateDoc(doc(db, 'friendships', pairId), {
          status: 'accepted',
          updatedAt: serverTimestamp(),
        });
        onToast('success', 'এখন আপনারা বন্ধু!');
      } else {
        await deleteDoc(doc(db, 'friendships', pairId));
        onToast('info', 'ফ্রেন্ডশিপ বাতিল করা হয়েছে।');
      }
    } catch {
      onToast('error', 'অ্যাকশন সম্পন্ন করা যায়নি।');
    }
  };

  const handleQuickImageUpload = async (file: File, field: 'photoURL' | 'coverURL') => {
    try {
      const previousUrl = field === 'photoURL' ? currentUser.photoURL : currentUser.coverURL;
      onToast('info', 'ছবি আপলোড হচ্ছে...');
      const url = await uploadMediaFile(file, `profiles/${currentUser.uid}`);
      await updateDoc(doc(db, 'users', currentUser.uid), {
        [field]: url,
        updatedAt: serverTimestamp(),
      });
      if (previousUrl && previousUrl !== url) {
        await deleteTelefyMediaByUrl(previousUrl);
      }
      if (field === 'photoURL') setPhotoURL(url);
      else setCoverURL(url);
      onToast('success', 'ছবি আপডেট করা হয়েছে!');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি।');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'users', currentUser.uid), {
        displayName: displayName.trim(),
        nameLower: displayName.trim().toLowerCase(),
        bio: bio.trim(),
        work: work.trim(),
        education: education.trim(),
        currentCity: currentCity.trim(),
        relationshipStatus: relationshipStatus.trim(),
        photoURL: photoURL.trim(),
        coverURL: coverURL.trim(),
        linkedAccounts: {
          instagram: instagram.trim(),
          whatsapp: whatsapp.trim(),
          youtube: youtube.trim(),
          tiktok: tiktok.trim(),
        },
        updatedAt: serverTimestamp(),
      });
      setEditOpen(false);
      onToast('success', 'প্রোফাইল তথ্য আপডেট করা হয়েছে!');
    } catch {
      onToast('error', 'প্রোফাইল আপডেট করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const isLockedForViewer = Boolean(profileUser.isProfileLocked && !isMe && friendship?.status !== 'accepted' && !isAdmin);

  return (
    <div className="space-y-4">
      {/* Cover & Avatar Header Card */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="relative h-44 sm:h-60 bg-gradient-to-br from-[#0866FF] via-sky-500 to-blue-700">
          {profileUser.coverURL && (
            <img
              src={profileUser.coverURL}
              alt="কভার ছবি"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          )}
          {isMe && (
            <label className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-black/60 text-white text-xs font-semibold flex items-center gap-1.5 backdrop-blur-xs cursor-pointer hover:bg-black/75">
              <Camera className="w-3.5 h-3.5" />
              <span>কভার পরিবর্তন</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleQuickImageUpload(f, 'coverURL');
                }}
              />
            </label>
          )}
        </div>

        <div className="px-4 sm:px-6 pb-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 sm:-mt-14 mb-4">
            <div className="flex flex-col sm:flex-row sm:items-end gap-4">
              <div className="relative inline-block w-24 h-24 sm:w-28 sm:h-28 rounded-full ring-4 ring-white dark:ring-slate-900 bg-white dark:bg-slate-800">
                <UserAvatar
                  src={profileUser.photoURL}
                  name={profileUser.displayName}
                  size={112}
                  className="w-full h-full"
                />
                {isMe && (
                  <label className="absolute bottom-1 right-1 w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center shadow-md cursor-pointer">
                    <Camera className="w-4 h-4" />
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleQuickImageUpload(f, 'photoURL');
                      }}
                    />
                  </label>
                )}
              </div>

              <div className="pb-1">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <span>{profileUser.displayName}</span>
                  {profileUser.isVerified && <VerifiedBadge size={18} />}
                  {profileUser.isProfileLocked && (
                    <span title="লক করা প্রোফাইল" className="inline-flex">
                      <Lock className="w-4 h-4 text-slate-400" />
                    </span>
                  )}
                </h1>
                <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5 font-mono-num">
                  <span>@{profileUser.username || 'user'}</span>
                  <span>·</span>
                  <span>{profileUser.followersCount || 0} ফলোয়ার</span>
                  <span>·</span>
                  <span>{profileUser.friendsCount || 0} বন্ধু</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isMe ? (
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="px-4 py-2 rounded-full bg-[#0866FF] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#0756D6] cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>প্রোফাইল এডিট</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleFriendAction}
                    className="px-4 py-2 rounded-full bg-[#0866FF] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {friendship?.status === 'accepted' ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>বন্ধু</span>
                      </>
                    ) : friendship?.status === 'pending' ? (
                      <span>
                        {friendship.receiverId === currentUser.uid ? 'রিকোয়েস্ট গ্রহণ করুন' : 'রিকোয়েস্ট পাঠানো'}
                      </span>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>বন্ধু বানান</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleFollow}
                    className="px-4 py-2 rounded-full border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    {isFollowing ? 'ফলো করছেন' : 'ফলো করুন'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartChat(profileUser)}
                    className="px-4 py-2 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>মেসেজ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onBlockUser(profileUser.uid, profileUser.displayName)}
                    className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-rose-600 cursor-pointer"
                    title="ব্লক করুন"
                  >
                    <ShieldBan className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>

          {profileUser.bio && (
            <p className="text-sm text-slate-700 dark:text-slate-300 mb-4">{profileUser.bio}</p>
          )}

          {/* Profile Tabs */}
          <div className="flex items-center gap-1 border-t border-slate-100 dark:border-slate-800 pt-2 overflow-x-auto no-scrollbar">
            {[
              { id: 'posts', label: 'পোস্টসমূহ' },
              { id: 'shorts', label: 'শর্টস ও ভিডিও' },
              { id: 'about', label: 'পরিচিতি' },
              { id: 'friends', label: 'বন্ধুরা' },
              { id: 'photos', label: 'ছবি' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  tab === t.id
                    ? 'bg-[#0866FF]/10 text-[#0866FF]'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isLockedForViewer ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center">
          <Lock className="w-10 h-10 text-[#0866FF] mx-auto mb-2" />
          <h3 className="text-base font-bold">{profileUser.displayName} তার প্রোফাইল লক করেছেন</h3>
          <p className="text-sm text-slate-500 mt-1">শুধুমাত্র তার বন্ধুরা পোস্ট ও ছবি দেখতে পারবেন।</p>
        </div>
      ) : (
        <>
          {tab === 'posts' && (
            <div className="space-y-4">
              {userPosts.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
                  এখনো কোনো পোস্ট করা হয়নি।
                </div>
              ) : (
                userPosts.map((p) => (
                  <PostCard
                    key={p.id}
                    post={p}
                    currentUser={currentUser}
                    allUsers={allUsers}
                    isAdmin={isAdmin}
                    onOpenProfile={onOpenProfile}
                    onBlockUser={onBlockUser}
                    onToast={onToast}
                  />
                ))
              )}
            </div>
          )}

          {tab === 'shorts' && (
            <div className="space-y-4">
              {userShorts.length === 0 && userPosts.filter((p) => p.mediaType === 'video' || p.mediaType === 'short').length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
                  কোনো শর্টস বা ভিডিও নেই।
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {userShorts.map((sh) => (
                    <div
                      key={sh.id}
                      className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden"
                    >
                      <video src={sh.videoURL} controls className="w-full h-64 bg-black object-cover" />
                      <div className="p-3">
                        <div className="text-sm font-bold">{sh.title || 'শর্টস ভিডিও'}</div>
                        <div className="text-xs text-slate-500 mt-0.5 font-mono-num">
                          {sh.viewsCount || 0} ভিউ · {sh.likesCount || 0} লাইক
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'about' && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 space-y-3.5 text-sm">
              <div className="flex items-center gap-3">
                <Briefcase className="w-4 h-4 text-[#0866FF]" />
                <span>কর্মস্থল: {profileUser.work || 'উল্লেখ করা হয়নি'}</span>
              </div>
              <div className="flex items-center gap-3">
                <GraduationCap className="w-4 h-4 text-[#0866FF]" />
                <span>শিক্ষা: {profileUser.education || 'উল্লেখ করা হয়নি'}</span>
              </div>
              <div className="flex items-center gap-3">
                <MapPin className="w-4 h-4 text-[#0866FF]" />
                <span>বর্তমান শহর: {profileUser.currentCity || 'উল্লেখ করা হয়নি'}</span>
              </div>
              <div className="flex items-center gap-3">
                <Heart className="w-4 h-4 text-[#0866FF]" />
                <span>সম্পর্ক: {profileUser.relationshipStatus || 'উল্লেখ করা হয়নি'}</span>
              </div>
              <div className="text-xs text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-800">
                যোগদানের সময়: {formatRelativeTime(profileUser.createdAt)}
              </div>

              {profileUser.linkedAccounts &&
                Object.values(profileUser.linkedAccounts).some(Boolean) && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="font-bold text-xs text-slate-500">সংযুক্ত অ্যাকাউন্ট</div>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(profileUser.linkedAccounts).map(([k, v]) =>
                        v ? (
                          <a
                            key={k}
                            href={normalizeUrl(v)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-[#0866FF]"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            <span className="capitalize">{k}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        ) : null
                      )}
                    </div>
                  </div>
                )}
            </div>
          )}

          {tab === 'friends' && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
              {profileFriends.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">
                  {isMe ? 'কোনো বন্ধু নেই।' : 'বন্ধু তালিকা ব্যক্তিগত বা খালি।'}
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {profileFriends.map((fr) => (
                    <button
                      key={fr.uid}
                      type="button"
                      onClick={() => onOpenProfile(fr.uid)}
                      className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-left cursor-pointer"
                    >
                      <UserAvatar src={fr.photoURL} name={fr.displayName} size={38} />
                      <span className="text-xs font-bold truncate">{fr.displayName}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'photos' && (
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4">
              {userPhotos.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">কোনো ছবি পাওয়া যায়নি।</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {userPhotos.map((p) => (
                    <img
                      key={p.id}
                      src={p.mediaURL}
                      alt="ছবি"
                      referrerPolicy="no-referrer"
                      className="w-full h-40 object-cover rounded-xl"
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Edit Profile Modal */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="প্রোফাইল এডিট করুন">
        <form onSubmit={handleSaveProfile} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">নাম</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">বায়ো (Bio)</label>
            <textarea
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              rows={2}
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">প্রোফাইল ছবির URL</label>
              <input
                type="url"
                value={photoURL}
                onChange={(e) => setPhotoURL(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">কভার ছবির URL</label>
              <input
                type="url"
                value={coverURL}
                onChange={(e) => setCoverURL(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={work}
              onChange={(e) => setWork(e.target.value)}
              placeholder="কর্মস্থল"
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <input
              type="text"
              value={education}
              onChange={(e) => setEducation(e.target.value)}
              placeholder="শিক্ষা প্রতিষ্ঠান"
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <input
              type="text"
              value={currentCity}
              onChange={(e) => setCurrentCity(e.target.value)}
              placeholder="বর্তমান শহর (যেমন: ঢাকা)"
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <input
              type="text"
              value={relationshipStatus}
              onChange={(e) => setRelationshipStatus(e.target.value)}
              placeholder="সম্পর্কের অবস্থা"
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="text-xs font-bold text-slate-500">সংযুক্ত সোশ্যাল লিঙ্ক</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="Instagram লিঙ্ক"
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
              <input
                type="text"
                value={youtube}
                onChange={(e) => setYoutube(e.target.value)}
                placeholder="YouTube চ্যানেল লিঙ্ক"
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
              <input
                type="text"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="WhatsApp লিঙ্ক/নম্বর"
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
              <input
                type="text"
                value={tiktok}
                onChange={(e) => setTiktok(e.target.value)}
                placeholder="TikTok লিঙ্ক"
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full h-11 rounded-full bg-[#0866FF] text-white font-semibold text-sm disabled:opacity-60"
          >
            {saving ? 'সেভ হচ্ছে...' : 'প্রোফাইল সেভ করুন'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
