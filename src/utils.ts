import { Timestamp } from 'firebase/firestore';

export function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return Number((ts as { seconds: number }).seconds) * 1000;
  }
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export function sortByNewest<T extends { createdAt?: unknown }>(items: T[]): T[] {
  return [...items].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
}

export function formatRelativeTime(ts: unknown, lang = 'bn'): string {
  const ms = toMillis(ts);
  if (!ms) return lang === 'en' ? 'Just now' : 'এইমাত্র';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return lang === 'en' ? 'Just now' : 'এইমাত্র';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return lang === 'en' ? `${mins}m ago` : `${mins} মিনিট আগে`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return lang === 'en' ? `${hours}h ago` : `${hours} ঘণ্টা আগে`;
  const days = Math.floor(hours / 24);
  if (days < 7) return lang === 'en' ? `${days}d ago` : `${days} দিন আগে`;
  return new Date(ms).toLocaleDateString(lang === 'en' ? 'en-US' : 'bn-BD', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function extractYouTubeId(url: string): string | null {
  if (!url) return null;
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const regex of patterns) {
    const match = url.match(regex);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function detectLinkType(url: string): { linkType: 'youtube' | 'video' | 'web' | ''; domain: string } {
  const trimmed = url.trim();
  if (!trimmed) return { linkType: '', domain: '' };
  let normalized = trimmed;
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `https://${normalized}`;
  }
  try {
    const parsed = new URL(normalized);
    const domain = parsed.hostname.replace(/^www\./, '');
    if (extractYouTubeId(normalized)) {
      return { linkType: 'youtube', domain };
    }
    if (/\.(mp4|webm|ogg|mov)(\?|$)/i.test(parsed.pathname)) {
      return { linkType: 'video', domain };
    }
    return { linkType: 'web', domain };
  } catch {
    return { linkType: 'web', domain: trimmed };
  }
}

export function normalizeUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function deterministicPairId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export function getInitials(name?: string): string {
  if (!name) return 'ব';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

export function generateLoginQrCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const block = () =>
    Array.from({ length: 3 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `${block()}-${block()}-${block()}`;
}

export const MARKETPLACE_CATEGORIES = [
  { id: 'all', bn: 'সব ক্যাটাগরি', en: 'All Categories' },
  { id: 'Electronics', bn: 'ইলেকট্রনিক্স', en: 'Electronics' },
  { id: 'Mobile', bn: 'মোবাইল', en: 'Mobile' },
  { id: 'Fashion', bn: 'ফ্যাশন', en: 'Fashion' },
  { id: 'Home & Living', bn: 'হোম অ্যান্ড লিভিং', en: 'Home & Living' },
  { id: 'Vehicles', bn: 'গাড়ি ও বাইক', en: 'Vehicles' },
  { id: 'Property', bn: 'প্রপার্টি', en: 'Property' },
  { id: 'Books', bn: 'বই', en: 'Books' },
  { id: 'Services', bn: 'সার্ভিস', en: 'Services' },
  { id: 'Other', bn: 'অন্যান্য', en: 'Other' },
];

export const REACTION_META: Record<
  'like' | 'love' | 'haha' | 'wow' | 'sad' | 'angry',
  { labelBn: string; labelEn: string; emoji: string; color: string }
> = {
  like: { labelBn: 'লাইক', labelEn: 'Like', emoji: '👍', color: 'text-[#0866FF]' },
  love: { labelBn: 'লাভ', labelEn: 'Love', emoji: '❤️', color: 'text-rose-600' },
  haha: { labelBn: 'হাহা', labelEn: 'Haha', emoji: '😂', color: 'text-amber-500' },
  wow: { labelBn: 'ওয়াও', labelEn: 'Wow', emoji: '😮', color: 'text-amber-500' },
  sad: { labelBn: 'স্যাড', labelEn: 'Sad', emoji: '😢', color: 'text-sky-600' },
  angry: { labelBn: 'অ্যাংরি', labelEn: 'Angry', emoji: '😡', color: 'text-orange-600' },
};
