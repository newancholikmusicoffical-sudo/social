import React, { useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  CheckCircle2,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Star,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { db, deleteTelefyMediaBatch, uploadMediaFile, validateMediaFile } from '../firebase';
import { MarketplaceItem, UserProfile } from '../types';
import { MARKETPLACE_CATEGORIES } from '../utils';
import { Modal, UserAvatar, VerifiedBadge } from './SharedUI';

export function MarketplaceView({
  items,
  currentUser,
  allUsers,
  isAdmin,
  onStartChat,
  onOpenProfile,
  onToast,
}: {
  items: MarketplaceItem[];
  currentUser: UserProfile;
  allUsers: UserProfile[];
  isAdmin: boolean;
  onStartChat: (seller: UserProfile) => void;
  onOpenProfile: (uid: string) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const [selectedCat, setSelectedCat] = useState('all');
  const [searchText, setSearchText] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MarketplaceItem | null>(null);
  const [detailItem, setDetailItem] = useState<MarketplaceItem | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('Electronics');
  const [condition, setCondition] = useState<'new' | 'used'>('new');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditingItem(null);
    setTitle('');
    setPrice('');
    setCategory('Electronics');
    setCondition('new');
    setLocation('');
    setDescription('');
    setPhone('');
    setImageUrl('');
    setImageFile(null);
    setUploadProgress(0);
    setCreateOpen(true);
  };

  const openEdit = (item: MarketplaceItem) => {
    setEditingItem(item);
    setTitle(item.title);
    setPrice(String(item.price));
    setCategory(item.category);
    setCondition(item.condition);
    setLocation(item.location);
    setDescription(item.description || '');
    setPhone(item.phone || '');
    setImageUrl(item.imageURLs?.[0] || '');
    setImageFile(null);
    setUploadProgress(0);
    setCreateOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(price);
    if (!title.trim() || Number.isNaN(numericPrice) || numericPrice < 0 || !location.trim()) {
      onToast('error', 'সঠিক শিরোনাম, মূল্য এবং অবস্থান লিখুন।');
      return;
    }
    setSaving(true);
    setUploadProgress(0);
    try {
      let resolvedUrl = imageUrl.trim();
      if (imageFile) {
        resolvedUrl = await uploadMediaFile(
          imageFile,
          `marketplace/${currentUser.uid}`,
          (pct) => setUploadProgress(pct)
        );
      }
      const urls = resolvedUrl ? [resolvedUrl] : [];
      if (editingItem) {
        await updateDoc(doc(db, 'marketplace', editingItem.id), {
          title: title.trim(),
          price: numericPrice,
          category,
          condition,
          location: location.trim(),
          description: description.trim(),
          phone: phone.trim(),
          imageURLs: urls,
          updatedAt: serverTimestamp(),
        });
        if (imageFile && editingItem.imageURLs?.[0] && editingItem.imageURLs[0] !== resolvedUrl) {
          await deleteTelefyMediaBatch([editingItem.imageURLs[0]]);
        }
        onToast('success', 'পণ্যের তথ্য আপডেট করা হয়েছে!');
      } else {
        await addDoc(collection(db, 'marketplace'), {
          sellerId: currentUser.uid,
          sellerName: currentUser.displayName,
          sellerPhoto: currentUser.photoURL || '',
          sellerVerified: Boolean(currentUser.isVerified),
          title: title.trim(),
          price: numericPrice,
          category,
          condition,
          location: location.trim(),
          description: description.trim(),
          phone: phone.trim(),
          imageURLs: urls,
          status: 'available',
          isFeatured: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        onToast('success', 'পণ্য মার্কেটপ্লেসে যুক্ত হয়েছে!');
      }
      setImageFile(null);
      setUploadProgress(0);
      setCreateOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'পণ্য সেভ করা যায়নি।');
    } finally {
      setSaving(false);
    }
  };

  const markSold = async (item: MarketplaceItem) => {
    try {
      await updateDoc(doc(db, 'marketplace', item.id), {
        status: item.status === 'sold' ? 'available' : 'sold',
        updatedAt: serverTimestamp(),
      });
      onToast('success', 'স্ট্যাটাস আপডেট করা হয়েছে।');
      setDetailItem(null);
    } catch {
      onToast('error', 'স্ট্যাটাস পরিবর্তন করা যায়নি।');
    }
  };

  const deleteItem = async (item: MarketplaceItem) => {
    try {
      await deleteDoc(doc(db, 'marketplace', item.id));
      await deleteTelefyMediaBatch(item.imageURLs || []);
      setDetailItem(null);
      onToast('success', 'পণ্যটি মুছে ফেলা হয়েছে।');
    } catch {
      onToast('error', 'মুছে ফেলা যায়নি।');
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return items.filter((item) => {
      if (item.status === 'removed') return false;
      if (selectedCat !== 'all' && item.category !== selectedCat) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.location.toLowerCase().includes(q) &&
        !item.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, selectedCat, searchText]);

  const handleMessageSeller = (item: MarketplaceItem) => {
    const seller = allUsers.find((u) => u.uid === item.sellerId) || {
      uid: item.sellerId,
      displayName: item.sellerName,
      nameLower: item.sellerName.toLowerCase(),
      photoURL: item.sellerPhoto || '',
      isVerified: item.sellerVerified,
    };
    setDetailItem(null);
    onStartChat(seller);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#0866FF]/10 text-[#0866FF] flex items-center justify-center">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">মার্কেটপ্লেস</h2>
              <p className="text-xs text-slate-500">কেনাবেচা করুন নিরাপদে (সব ক্যাটাগরি)</p>
            </div>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="px-4 py-2 rounded-full bg-[#0866FF] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#0756D6] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>পণ্য বিক্রি করুন</span>
          </button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="পণ্য বা শহরের নাম দিয়ে খুঁজুন..."
            className="w-full h-10 pl-10 pr-4 rounded-full bg-slate-100 dark:bg-slate-800 text-sm focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {MARKETPLACE_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCat(cat.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                selectedCat === cat.id
                  ? 'bg-[#0866FF] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {cat.bn}
            </button>
          ))}
        </div>
      </div>

      {filteredItems.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-10 text-center">
          <ShoppingBag className="w-10 h-10 text-[#0866FF] mx-auto mb-3 opacity-80" />
          <p className="text-sm text-slate-500">এখনো কোনো পণ্য তালিকাভুক্ত নেই।</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              onClick={() => setDetailItem(item)}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 overflow-hidden cursor-pointer hover:border-[#0866FF]/50 transition-colors flex flex-col"
            >
              <div className="relative h-44 bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                {item.imageURLs?.[0] ? (
                  <img
                    src={item.imageURLs[0]}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <ShoppingBag className="w-10 h-10 text-slate-300" />
                )}
                {item.isFeatured && (
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-bold flex items-center gap-1">
                    <Star className="w-3 h-3" /> ফিচার্ড
                  </span>
                )}
                {item.status === 'sold' && (
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold">
                    বিক্রি হয়েছে
                  </span>
                )}
              </div>
              <div className="p-3.5 space-y-1">
                <div className="text-base font-bold text-[#0866FF] font-mono-num">
                  ৳ {item.price.toLocaleString('bn-BD')}
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {item.title}
                </h3>
                <div className="text-xs text-slate-500 flex items-center gap-1.5 truncate">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.location}</span>
                  <span>·</span>
                  <span>{item.condition === 'new' ? 'নতুন' : 'ব্যবহৃত'}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      <Modal
        open={Boolean(detailItem)}
        onClose={() => setDetailItem(null)}
        title={detailItem?.title || 'পণ্যের বিবরণ'}
      >
        {detailItem && (
          <div className="space-y-4">
            {detailItem.imageURLs?.[0] && (
              <img
                src={detailItem.imageURLs[0]}
                alt={detailItem.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-64 object-cover rounded-xl"
              />
            )}
            <div className="flex items-center justify-between">
              <div className="text-xl font-bold text-[#0866FF] font-mono-num">
                ৳ {detailItem.price.toLocaleString('bn-BD')}
              </div>
              <span className="text-xs font-semibold text-slate-500">
                {detailItem.condition === 'new' ? 'নতুন পণ্য' : 'ব্যবহৃত পণ্য'} · {detailItem.category}
              </span>
            </div>
            <div className="text-xs text-slate-500 flex items-center gap-2">
              <MapPin className="w-4 h-4" />
              <span>{detailItem.location}</span>
              {detailItem.phone && (
                <>
                  <span>·</span>
                  <Phone className="w-3.5 h-3.5" />
                  <span>{detailItem.phone}</span>
                </>
              )}
            </div>
            {detailItem.description && (
              <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap">
                {detailItem.description}
              </p>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setDetailItem(null);
                  onOpenProfile(detailItem.sellerId);
                }}
                className="flex items-center gap-2.5 text-left"
              >
                <UserAvatar src={detailItem.sellerPhoto} name={detailItem.sellerName} size={36} />
                <div>
                  <div className="text-sm font-bold flex items-center gap-1">
                    {detailItem.sellerName}
                    {detailItem.sellerVerified && <VerifiedBadge size={13} />}
                  </div>
                  <div className="text-[11px] text-slate-500">বিক্রেতা</div>
                </div>
              </button>

              {detailItem.sellerId !== currentUser.uid && (
                <button
                  type="button"
                  onClick={() => handleMessageSeller(detailItem)}
                  className="px-4 py-2 rounded-full bg-[#0866FF] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>বিক্রেতাকে মেসেজ করুন</span>
                </button>
              )}
            </div>

            {(detailItem.sellerId === currentUser.uid || isAdmin) && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    const target = detailItem;
                    setDetailItem(null);
                    openEdit(target);
                  }}
                  className="px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1"
                >
                  <Pencil className="w-3.5 h-3.5" /> এডিট
                </button>
                <button
                  type="button"
                  onClick={() => markSold(detailItem)}
                  className="px-3.5 py-2 rounded-full bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 text-xs font-semibold flex items-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{detailItem.status === 'sold' ? 'পুনরায় উপলব্ধ করুন' : 'বিক্রি হয়েছে'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteItem(detailItem)}
                  className="px-3.5 py-2 rounded-full bg-rose-50 dark:bg-rose-950/30 text-rose-600 text-xs font-semibold flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> ডিলিট
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Create / Edit Listing Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={editingItem ? 'পণ্য এডিট করুন' : 'নতুন পণ্য বিক্রি করুন'}
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="পণ্যের নাম / শিরোনাম"
            required
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              min={0}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="মূল্য (BDT ৳)"
              required
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              {MARKETPLACE_CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                <option key={c.id} value={c.id}>
                  {c.bn}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value as 'new' | 'used')}
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="new">নতুন (New)</option>
              <option value="used">ব্যবহৃত (Used)</option>
            </select>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="বিভাগ / জেলা (যেমন: ঢাকা)"
              required
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="যোগাযোগের নম্বর (ঐচ্ছিক)"
            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <div className="space-y-2">
            <label className="flex items-center justify-center gap-2 h-10 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold cursor-pointer hover:border-[#0866FF]">
              <UploadCloud className="w-4 h-4 text-[#0866FF]" />
              <span>{imageFile ? imageFile.name : 'পণ্যের ছবি আপলোড করুন (Telefy Cloud)'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const chosen = e.target.files?.[0] || null;
                  if (!chosen) {
                    setImageFile(null);
                    return;
                  }
                  try {
                    validateMediaFile(chosen);
                    setImageFile(chosen);
                  } catch (err) {
                    setImageFile(null);
                    onToast('error', err instanceof Error ? err.message : 'অবৈধ ছবি ফাইল।');
                  }
                }}
              />
            </label>
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="অথবা পণ্যের ছবির URL দিন (ঐচ্ছিক)"
              className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            {uploadProgress > 0 && uploadProgress < 100 && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-semibold text-[#0866FF] font-mono-num">
                  <span>ছবি আপলোড হচ্ছে...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div className="h-full bg-[#0866FF]" style={{ width: `${uploadProgress}%` }} />
                </div>
              </div>
            )}
          </div>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            placeholder="পণ্যের বিস্তারিত বিবরণ..."
            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="w-full h-11 rounded-full bg-[#0866FF] text-white font-semibold text-sm"
          >
            {saving ? 'সেভ হচ্ছে...' : editingItem ? 'আপডেট করুন' : 'তালিকাভুক্ত করুন'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
