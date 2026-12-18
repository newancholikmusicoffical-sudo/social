import React, { createContext, useContext, useEffect, useState } from 'react';
import { LanguageCode } from './types';

export const LANGUAGE_OPTIONS: { code: LanguageCode; label: string; native: string }[] = [
  { code: 'bn', label: 'Bengali', native: 'বাংলা' },
  { code: 'en', label: 'English', native: 'English' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'ur', label: 'Urdu', native: 'اردو' },
  { code: 'ar', label: 'Arabic', native: 'العربية' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'fr', label: 'French', native: 'Français' },
];

type Dict = Record<string, string>;

const DICTIONARY: Record<LanguageCode, Dict> = {
  bn: {
    brand: 'Esomaz',
    home: 'হোম',
    shorts: 'শর্টস',
    friends: 'বন্ধুরা',
    postAction: 'পোস্ট করুন',
    notifications: 'নোটিফিকেশন',
    menu: 'মেনু',
    pages: 'পেজ',
    groups: 'গ্রুপ',
    marketplace: 'মার্কেটপ্লেস',
    adsManager: 'অ্যাডস ম্যানেজার',
    creatorDashboard: 'ক্রিয়েটর ড্যাশবোর্ড',
    messages: 'মেসেজ',
    saved: 'সেভড',
    settingsPrivacy: 'সেটিংস ও প্রাইভেসি',
    helpSupport: 'হেল্প ও সাপোর্ট',
    language: 'ভাষা',
    adminPanel: 'অ্যাডমিন প্যানেল',
    logout: 'লগ আউট',
    searchPlaceholder: 'Esomaz-এ মানুষ, পোস্ট, পেজ খুঁজুন...',
    whatsOnYourMind: 'আপনার মনে কী আছে? বন্ধুদের সাথে শেয়ার করুন...',
    publishPost: 'পোস্ট প্রকাশ করুন',
    like: 'লাইক',
    comment: 'কমেন্ট',
    share: 'শেয়ার করুন',
    noPostsYet: 'এখনো কোনো পোস্ট নেই। প্রথম পোস্টটি আপনিই করুন!',
    noResults: 'কোনো ফলাফল পাওয়া যায়নি।',
    loading: 'লোড হচ্ছে...',
    save: 'সেভ করুন',
    cancel: 'বাতিল',
    delete: 'ডিলিট',
    edit: 'এডিট করুন',
    telefyUploading: 'Telefy Cloud-এ আপলোড হচ্ছে...',
    telefyUploadFailed: 'Telefy Cloud-এ মিডিয়া আপলোড ব্যর্থ হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।',
    telefyFileTooLargeImage: 'ছবির সাইজ সর্বোচ্চ ১০ মেগাবাইট হতে পারবে।',
    telefyFileTooLargeVideo: 'ভিডিও ফাইলের সাইজ সর্বোচ্চ ৫০ মেগাবাইট হতে পারবে।',
    telefyInvalidFileType: 'শুধুমাত্র ছবি (JPG, PNG, WebP, GIF) অথবা ভিডিও (MP4, WebM, MOV) ফাইল আপলোড করা যাবে।',
    telefyEmptyFile: 'নির্বাচিত ফাইলটি খালি বা ত্রুটিপূর্ণ। অনুগ্রহ করে অন্য একটি ফাইল বেছে নিন।',
    telefyMissingConfig: 'সার্ভারে Telefy Cloud এনভায়রনমেন্ট ভ্যারিয়েবল (TELEFY_API_URL / TELEFY_API_KEY / TELEFY_BACKUP_CHANNEL_ID) কনফিগার করা নেই।',
    telefyAuthRequired: 'ফাইল আপলোড করতে অনুগ্রহ করে আপনার অ্যাকাউন্টে সাইন ইন করুন।',
    telefyNetworkError: 'নেটওয়ার্ক সমস্যার কারণে Telefy Cloud-এ আপলোড সম্পন্ন হয়নি।',
    telefyAdminOnly: 'এই কাজটি শুধুমাত্র অ্যাডমিন করতে পারবেন।',
  },
  en: {
    brand: 'Esomaz',
    home: 'Home',
    shorts: 'Shorts',
    friends: 'Friends',
    postAction: 'Post',
    notifications: 'Notifications',
    menu: 'Menu',
    pages: 'Pages',
    groups: 'Groups',
    marketplace: 'Marketplace',
    adsManager: 'Ads Manager',
    creatorDashboard: 'Creator Dashboard',
    messages: 'Messages',
    saved: 'Saved',
    settingsPrivacy: 'Settings & Privacy',
    helpSupport: 'Help & Support',
    language: 'Language',
    adminPanel: 'Admin Panel',
    logout: 'Log out',
    searchPlaceholder: 'Search people, posts, pages on Esomaz...',
    whatsOnYourMind: "What's on your mind? Share with friends...",
    publishPost: 'Publish Post',
    like: 'Like',
    comment: 'Comment',
    share: 'Share',
    noPostsYet: 'No posts yet. Be the first to share!',
    noResults: 'No results found.',
    loading: 'Loading...',
    save: 'Save',
    cancel: 'Cancel',
    delete: 'Delete',
    edit: 'Edit',
    telefyUploading: 'Uploading to Telefy Cloud...',
    telefyUploadFailed: 'Media upload to Telefy Cloud failed. Please try again.',
    telefyFileTooLargeImage: 'Image file size must not exceed 10 MB.',
    telefyFileTooLargeVideo: 'Video file size must not exceed 50 MB.',
    telefyInvalidFileType: 'Only image (JPG, PNG, WebP, GIF) or video (MP4, WebM, MOV) files are allowed.',
    telefyEmptyFile: 'The selected file is empty or corrupted. Please choose another file.',
    telefyMissingConfig: 'Telefy Cloud server environment variables (TELEFY_API_URL / TELEFY_API_KEY / TELEFY_BACKUP_CHANNEL_ID) are missing.',
    telefyAuthRequired: 'Please sign in to your account to upload media.',
    telefyNetworkError: 'Network error while uploading to Telefy Cloud. Please check your connection.',
    telefyAdminOnly: 'Only administrators can perform this action.',
  },
  hi: {
    brand: 'Esomaz',
    home: 'होम',
    shorts: 'शॉर्ट्स',
    friends: 'दोस्त',
    postAction: 'पोस्ट करें',
    notifications: 'सूचनाएं',
    menu: 'मेनू',
    pages: 'पेज',
    groups: 'ग्रुप',
    marketplace: 'मार्केटप्लेस',
    adsManager: 'ऐड्स मैनेजर',
    creatorDashboard: 'क्रिएटर डैशबोर्ड',
    messages: 'मैसेज',
    saved: 'सेव्ड',
    settingsPrivacy: 'सेटिंग्स और प्राइवेसी',
    helpSupport: 'सहायता और समर्थन',
    language: 'भाषा',
    adminPanel: 'एडमिन पैनल',
    logout: 'लॉग आउट',
    searchPlaceholder: 'लोग, पोस्ट, पेज खोजें...',
    whatsOnYourMind: 'आपके मन में क्या है?',
    publishPost: 'पोस्ट प्रकाशित करें',
    like: 'लाइक',
    comment: 'कमेंट',
    share: 'शेयर करें',
    noPostsYet: 'अभी तक कोई पोस्ट नहीं है।',
    noResults: 'कोई परिणाम नहीं मिला।',
    loading: 'लोड हो रहा है...',
    save: 'सहेजें',
    cancel: 'रद्द करें',
    delete: 'हटाएं',
    edit: 'संपादित करें',
  },
  ur: {
    brand: 'Esomaz',
    home: 'ہوم',
    shorts: 'شارٹس',
    friends: 'دوست',
    postAction: 'پوسٹ کریں',
    notifications: 'اطلاعات',
    menu: 'مینو',
    pages: 'پیجز',
    groups: 'گروپس',
    marketplace: 'مارکیٹ پلیس',
    adsManager: 'ایڈز مینیجر',
    creatorDashboard: 'کریئیٹر ڈیش بورڈ',
    messages: 'پیغامات',
    saved: 'محفوظ شدہ',
    settingsPrivacy: 'سیٹنگز اور پرائیویسی',
    helpSupport: 'مدد اور سپورٹ',
    language: 'زبان',
    adminPanel: 'ایڈمن پینل',
    logout: 'لاگ آؤٹ',
    searchPlaceholder: 'لوگ، پوسٹس، پیجز تلاش کریں...',
    whatsOnYourMind: 'آپ کے ذہن میں کیا ہے؟',
    publishPost: 'پوسٹ شائع کریں',
    like: 'لائیک',
    comment: 'کمنٹ',
    share: 'شیئر کریں',
    noPostsYet: 'ابھی تک کوئی پوسٹ نہیں ہے۔',
    noResults: 'کوئی نتیجہ نہیں ملا۔',
    loading: 'لوڈ ہو رہا ہے...',
    save: 'محفوظ کریں',
    cancel: 'منسوخ کریں',
    delete: 'حذف کریں',
    edit: 'ترمیم کریں',
  },
  ar: {
    brand: 'Esomaz',
    home: 'الرئيسية',
    shorts: 'شورتس',
    friends: 'الأصدقاء',
    postAction: 'نشر',
    notifications: 'الإشعارات',
    menu: 'القائمة',
    pages: 'الصفحات',
    groups: 'المجموعات',
    marketplace: 'المتجر',
    adsManager: 'مدير الإعلانات',
    creatorDashboard: 'لوحة المنشئ',
    messages: 'الرسائل',
    saved: 'المحفوظات',
    settingsPrivacy: 'الإعدادات والخصوصية',
    helpSupport: 'المساعدة والدعم',
    language: 'اللغة',
    adminPanel: 'لوحة الإدارة',
    logout: 'تسجيل الخروج',
    searchPlaceholder: 'ابحث عن أشخاص ومنشورات...',
    whatsOnYourMind: 'بم تفكر؟ شارك أصدقاءك...',
    publishPost: 'نشر المنشور',
    like: 'إعجاب',
    comment: 'تعليق',
    share: 'مشاركة',
    noPostsYet: 'لا توجد منشورات بعد.',
    noResults: 'لم يتم العثور على نتائج.',
    loading: 'جارٍ التحميل...',
    save: 'حفظ',
    cancel: 'إلغاء',
    delete: 'حذف',
    edit: 'تعديل',
  },
  es: {
    brand: 'Esomaz',
    home: 'Inicio',
    shorts: 'Shorts',
    friends: 'Amigos',
    postAction: 'Publicar',
    notifications: 'Notificaciones',
    menu: 'Menú',
    pages: 'Páginas',
    groups: 'Grupos',
    marketplace: 'Mercado',
    adsManager: 'Anuncios',
    creatorDashboard: 'Panel de Creador',
    messages: 'Mensajes',
    saved: 'Guardado',
    settingsPrivacy: 'Configuración y Privacidad',
    helpSupport: 'Ayuda y Soporte',
    language: 'Idioma',
    adminPanel: 'Panel Admin',
    logout: 'Cerrar sesión',
    searchPlaceholder: 'Buscar personas, publicaciones, páginas...',
    whatsOnYourMind: '¿Qué estás pensando?',
    publishPost: 'Publicar',
    like: 'Me gusta',
    comment: 'Comentar',
    share: 'Compartir',
    noPostsYet: 'Aún no hay publicaciones.',
    noResults: 'No se encontraron resultados.',
    loading: 'Cargando...',
    save: 'Guardar',
    cancel: 'Cancelar',
    delete: 'Eliminar',
    edit: 'Editar',
  },
  fr: {
    brand: 'Esomaz',
    home: 'Accueil',
    shorts: 'Shorts',
    friends: 'Amis',
    postAction: 'Publier',
    notifications: 'Notifications',
    menu: 'Menu',
    pages: 'Pages',
    groups: 'Groupes',
    marketplace: 'Marketplace',
    adsManager: 'Publicités',
    creatorDashboard: 'Tableau Créateur',
    messages: 'Messages',
    saved: 'Enregistré',
    settingsPrivacy: 'Paramètres et Confidentialité',
    helpSupport: 'Aide et Support',
    language: 'Langue',
    adminPanel: 'Panneau Admin',
    logout: 'Déconnexion',
    searchPlaceholder: 'Rechercher personnes, publications...',
    whatsOnYourMind: 'À quoi pensez-vous ?',
    publishPost: 'Publier',
    like: "J'aime",
    comment: 'Commenter',
    share: 'Partager',
    noPostsYet: 'Aucune publication pour le moment.',
    noResults: 'Aucun résultat trouvé.',
    loading: 'Chargement...',
    save: 'Enregistrer',
    cancel: 'Annuler',
    delete: 'Supprimer',
    edit: 'Modifier',
  },
};

interface LanguageContextValue {
  lang: LanguageCode;
  setLang: (code: LanguageCode) => void;
  t: (key: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'bn',
  setLang: () => undefined,
  t: (k) => k,
});

export function LanguageProvider({
  children,
  initialLang,
}: {
  children: React.ReactNode;
  initialLang?: LanguageCode;
}) {
  const [lang, setLangState] = useState<LanguageCode>(() => {
    const saved = (localStorage.getItem('esomaz_lang') ||
      localStorage.getItem('bondhumela_lang')) as LanguageCode | null;
    if (saved && DICTIONARY[saved]) return saved;
    return initialLang || 'bn';
  });

  useEffect(() => {
    if (initialLang && DICTIONARY[initialLang]) {
      setLangState(initialLang);
    }
  }, [initialLang]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' || lang === 'ur' ? 'rtl' : 'ltr';
  }, [lang]);

  const setLang = (code: LanguageCode) => {
    setLangState(code);
    localStorage.setItem('esomaz_lang', code);
  };

  const t = (key: string) => DICTIONARY[lang]?.[key] || DICTIONARY.bn[key] || key;

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}

export function translateKey(key: string): string {
  try {
    const saved = (localStorage.getItem('esomaz_lang') ||
      localStorage.getItem('bondhumela_lang') ||
      'bn') as LanguageCode;
    return DICTIONARY[saved]?.[key] || DICTIONARY.bn[key] || DICTIONARY.en[key] || key;
  } catch {
    return DICTIONARY.bn[key] || DICTIONARY.en[key] || key;
  }
}
