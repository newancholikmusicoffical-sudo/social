import React, { useMemo, useState } from 'react';
import {
  collection,
  doc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { Check, CreditCard, Megaphone, Sparkles, UploadCloud } from 'lucide-react';
import { db, uploadMediaFile, validateMediaFile } from '../firebase';
import {
  AdCampaign,
  AdPackage,
  PaymentConfig,
  PaymentMethodType,
  UserProfile,
} from '../types';
import { sortByNewest } from '../utils';

const PAYMENT_METHODS: { id: PaymentMethodType; label: string }[] = [
  { id: 'bkash', label: 'bKash (বিকাশ)' },
  { id: 'nagad', label: 'Nagad (নগদ)' },
  { id: 'rocket', label: 'Rocket (রকেট)' },
  { id: 'upay', label: 'Upay (উপায়)' },
  { id: 'card_bank_ssl', label: 'Card / Bank / SSLCommerz' },
];

export function AdsManagerView({
  currentUser,
  adPackages,
  myAds,
  paymentConfig,
  onToast,
}: {
  currentUser: UserProfile;
  adPackages: AdPackage[];
  myAds: AdCampaign[];
  paymentConfig: PaymentConfig | null;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}) {
  const activePackages = useMemo(
    () => adPackages.filter((p) => p.isActive),
    [adPackages]
  );

  const [selectedPackageId, setSelectedPackageId] = useState<string>('custom');
  const [title, setTitle] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [description, setDescription] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [customBudget, setCustomBudget] = useState('250');
  const [customDays, setCustomDays] = useState('3');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('bkash');
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const selectedPackage = useMemo(
    () => activePackages.find((p) => p.id === selectedPackageId) || null,
    [activePackages, selectedPackageId]
  );

  const effectiveBudget = selectedPackage ? selectedPackage.price : Number(customBudget) || 0;
  const effectiveDays = selectedPackage ? selectedPackage.durationDays : Number(customDays) || 1;
  const allowCustom = activePackages.length === 0 || activePackages.some((p) => p.allowCustomBudget !== false);

  const adminNumberForMethod = useMemo(() => {
    if (!paymentConfig) return 'অ্যাডমিন পেমেন্ট নম্বর সেট করা হয়নি';
    switch (paymentMethod) {
      case 'bkash':
        return paymentConfig.bkashNumber || 'সেট করা হয়নি';
      case 'nagad':
        return paymentConfig.nagadNumber || 'সেট করা হয়নি';
      case 'rocket':
        return paymentConfig.rocketNumber || 'সেট করা হয়নি';
      case 'upay':
        return paymentConfig.upayNumber || 'সেট করা হয়নি';
      case 'card_bank_ssl':
        return paymentConfig.bankDetails || paymentConfig.sslInfo || 'ব্যাংক / SSLCommerz তথ্য সেট করা হয়নি';
    }
  }, [paymentConfig, paymentMethod]);

  const handleSubmitAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!title.trim() || effectiveBudget <= 0 || !senderNumber.trim() || !trxId.trim()) {
      onToast('error', 'অনুগ্রহ করে শিরোনাম, প্যাকেজ/বাজেট, প্রেরকের নম্বর এবং TrxID দিন।');
      return;
    }

    setSubmitting(true);
    setUploadProgress(0);
    try {
      let resolvedMediaUrl = mediaUrl.trim();
      let resolvedMediaType = mediaType;
      if (bannerFile) {
        resolvedMediaUrl = await uploadMediaFile(
          bannerFile,
          `ads/${currentUser.uid}`,
          (pct) => setUploadProgress(pct)
        );
        resolvedMediaType = bannerFile.type.startsWith('video/') ? 'video' : 'image';
      }

      const adRef = doc(collection(db, 'ads'));
      const payRef = doc(db, 'adPayments', adRef.id);
      const batch = writeBatch(db);

      batch.set(adRef, {
        advertiserId: currentUser.uid,
        advertiserName: currentUser.displayName,
        title: title.trim(),
        targetUrl: targetUrl.trim(),
        description: description.trim(),
        mediaURL: resolvedMediaUrl,
        mediaType: resolvedMediaType,
        packageId: selectedPackage?.id || '',
        packageName: selectedPackage?.name || 'কাস্টম বাজেট',
        budget: effectiveBudget,
        durationDays: effectiveDays,
        paymentMethod,
        status: 'pending',
        impressions: 0,
        clicks: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(payRef, {
        adId: adRef.id,
        advertiserId: currentUser.uid,
        advertiserName: currentUser.displayName,
        paymentMethod,
        senderNumber: senderNumber.trim(),
        trxId: trxId.trim(),
        amount: effectiveBudget,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      setTitle('');
      setTargetUrl('');
      setDescription('');
      setMediaUrl('');
      setBannerFile(null);
      setUploadProgress(0);
      setSenderNumber('');
      setTrxId('');
      onToast('success', 'বিজ্ঞাপন ও পেমেন্ট TrxID জমা হয়েছে! অ্যাডমিন অনুমোদন করলে ফিডে লাইভ হবে।');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'বিজ্ঞাপন জমা দেওয়া যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  const sortedMyAds = useMemo(() => sortByNewest(myAds), [myAds]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-[#0866FF]/10 text-[#0866FF] flex items-center justify-center">
          <Megaphone className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            অ্যাডস ম্যানেজার ও বুস্ট (Ads Manager)
          </h2>
          <p className="text-xs text-slate-500">
            পোস্ট, পেজ বা প্রোডাক্ট প্রোমোট করুন — bKash, Nagad, Rocket, Upay বা Bank/Card-এ পেমেন্ট করুন
          </p>
        </div>
      </div>

      {/* Dynamic Ad Pricing Packages */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#0866FF]" />
          <span>বিজ্ঞাপন প্রাইস ও প্যাকেজ লিস্ট</span>
        </h3>

        {activePackages.length === 0 ? (
          <p className="text-xs text-slate-500">
            অ্যাডমিন এখনো নির্দিষ্ট প্যাকেজ যোগ করেননি। নিচে কাস্টম বাজেট ব্যবহার করে বিজ্ঞাপন দিতে পারবেন।
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {activePackages.map((pkg) => {
              const selected = selectedPackageId === pkg.id;
              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => setSelectedPackageId(pkg.id)}
                  className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
                    selected
                      ? 'border-[#0866FF] bg-[#0866FF]/5 ring-2 ring-[#0866FF]/20'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">{pkg.name}</span>
                    {selected && <Check className="w-4 h-4 text-[#0866FF]" />}
                  </div>
                  <div className="text-xl font-bold text-[#0866FF] font-mono-num">
                    ৳ {pkg.price.toLocaleString('bn-BD')}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    মেয়াদ: {pkg.durationDays} দিন {pkg.estimatedReach ? `· ${pkg.estimatedReach}` : ''}
                  </div>
                  {pkg.features && pkg.features.length > 0 && (
                    <ul className="mt-2.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      {pkg.features.map((f, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {allowCustom && (
          <button
            type="button"
            onClick={() => setSelectedPackageId('custom')}
            className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer ${
              selectedPackageId === 'custom'
                ? 'bg-[#0866FF] text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            কাস্টম বাজেট নির্ধারণ করুন
          </button>
        )}
      </div>

      {/* Ad Creation & Payment Form */}
      <form
        onSubmit={handleSubmitAd}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-4"
      >
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          ক্যাম্পেইন তথ্য ও পেমেন্ট জমা দিন
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="বিজ্ঞাপনের শিরোনাম"
            required
            className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <input
            type="url"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            placeholder="টার্গেট লিঙ্ক / পোস্ট / পেজ URL"
            className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>

        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
          placeholder="বিজ্ঞাপনের বিবরণ..."
          className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
        />

        <div className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="url"
              value={mediaUrl}
              onChange={(e) => setMediaUrl(e.target.value)}
              placeholder="ব্যানার ছবি বা ভিডিও URL"
              className="sm:col-span-2 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <select
              value={mediaType}
              onChange={(e) => setMediaType(e.target.value as 'image' | 'video')}
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="image">ছবি (Image)</option>
              <option value="video">ভিডিও (Video)</option>
            </select>
          </div>
          <label className="flex items-center gap-2 h-10 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs font-semibold cursor-pointer">
            <UploadCloud className="w-4 h-4 text-[#0866FF]" />
            <span>{bannerFile ? bannerFile.name : 'অথবা ব্যানার ছবি/ভিডিও আপলোড করুন (Telefy Cloud)'}</span>
            <input
              type="file"
              accept="image/*,video/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                if (!f) { setBannerFile(null); return; }
                try { validateMediaFile(f); setBannerFile(f); } catch (err) {
                  setBannerFile(null);
                  onToast('error', err instanceof Error ? err.message : 'অবৈধ মিডিয়া ফাইল।');
                }
              }}
            />
          </label>
          {uploadProgress > 0 && uploadProgress < 100 && (
            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div className="h-full bg-[#0866FF]" style={{ width: `${uploadProgress}%` }} />
            </div>
          )}
        </div>

        {selectedPackageId === 'custom' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">বাজেট (BDT ৳)</label>
              <input
                type="number"
                min={50}
                value={customBudget}
                onChange={(e) => setCustomBudget(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">মেয়াদ (দিন)</label>
              <input
                type="number"
                min={1}
                value={customDays}
                onChange={(e) => setCustomDays(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>
        )}

        {/* Payment Gateway Section */}
        <div className="rounded-xl border border-[#0866FF]/20 bg-[#0866FF]/5 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
              <CreditCard className="w-4 h-4 text-[#0866FF]" />
              পেমেন্ট গেটওয়ে (বাংলাদেশ)
            </span>
            <span className="text-sm font-bold text-[#0866FF] font-mono-num">
              মোট: ৳ {effectiveBudget.toLocaleString('bn-BD')} ({effectiveDays} দিন)
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {PAYMENT_METHODS.map((pm) => (
              <button
                key={pm.id}
                type="button"
                onClick={() => setPaymentMethod(pm.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                  paymentMethod === pm.id
                    ? 'bg-[#0866FF] text-white'
                    : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700'
                }`}
              >
                {pm.label}
              </button>
            ))}
          </div>

          <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
            <div className="font-semibold text-slate-500">অ্যাডমিন পেমেন্ট নম্বর / তথ্য:</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white font-mono-num">
              {adminNumberForMethod}
            </div>
            {paymentConfig?.instructions && (
              <div className="text-slate-500">{paymentConfig.instructions}</div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={senderNumber}
              onChange={(e) => setSenderNumber(e.target.value)}
              placeholder="আপনার সেন্ডার নম্বর / কার্ডের শেষ ৪ সংখ্যা"
              required
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <input
              type="text"
              value={trxId}
              onChange={(e) => setTrxId(e.target.value)}
              placeholder="Transaction ID (TrxID)"
              required
              className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-11 rounded-full bg-[#0866FF] text-white font-bold text-sm hover:bg-[#0756D6] disabled:opacity-60 cursor-pointer"
        >
          {submitting ? 'জমা হচ্ছে...' : 'বিজ্ঞাপন ও পেমেন্ট সাবমিট করুন'}
        </button>
      </form>

      {/* Advertiser's Submitted Campaigns */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          আপনার বিজ্ঞাপন ক্যাম্পেইন ({sortedMyAds.length})
        </h3>
        {sortedMyAds.length === 0 ? (
          <p className="text-xs text-slate-500">আপনি এখনো কোনো বিজ্ঞাপন তৈরি করেননি।</p>
        ) : (
          <div className="space-y-2.5">
            {sortedMyAds.map((ad) => (
              <div
                key={ad.id}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold truncate">{ad.title}</div>
                  <div className="text-xs text-slate-500 font-mono-num">
                    ৳ {ad.budget} · {ad.durationDays} দিন · {ad.paymentMethod.toUpperCase()} · ক্লিক:{' '}
                    {ad.clicks || 0}
                  </div>
                </div>
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                    ad.status === 'approved'
                      ? 'bg-emerald-100 text-emerald-700'
                      : ad.status === 'rejected'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-amber-100 text-amber-700'
                  }`}
                >
                  {ad.status === 'approved'
                    ? 'অনুমোদিত'
                    : ad.status === 'rejected'
                    ? 'বাতিল'
                    : 'অপেক্ষমাণ'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
