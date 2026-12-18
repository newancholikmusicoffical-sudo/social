export type LanguageCode = 'bn' | 'en' | 'hi' | 'ur' | 'ar' | 'es' | 'fr';

export type ReactionType = 'like' | 'love' | 'haha' | 'wow' | 'sad' | 'angry';

export type NavTab =
  | 'feed'
  | 'shorts'
  | 'friends'
  | 'notifications'
  | 'pages'
  | 'groups'
  | 'marketplace'
  | 'ads'
  | 'creator'
  | 'chat'
  | 'profile'
  | 'saved'
  | 'settings'
  | 'help'
  | 'admin'
  | 'menu'
  | 'search';

export interface UserSettings {
  darkMode?: 'light' | 'dark' | 'system';
  language?: LanguageCode;
  defaultPrivacy?: 'public' | 'friends' | 'only_me';
  friendRequestAudience?: 'everyone' | 'friends_of_friends';
  friendsListPrivacy?: 'public' | 'friends' | 'only_me';
  showOnlineStatus?: boolean;
  hideReactionCounts?: boolean;
  twoFactorEnabled?: boolean;
  loginAlerts?: boolean;
  savedLogin?: boolean;
  autoplayVideos?: boolean;
  videoQuality?: 'auto' | 'high' | 'data_saver';
  soundsEnabled?: boolean;
  dailyTimeLimitMinutes?: number;
  quietMode?: boolean;
  captionsEnabled?: boolean;
  reducedMotion?: boolean;
  reviewTags?: boolean;
  storyPrivacy?: 'public' | 'friends' | 'only_me';
  shortsDefaultAudience?: 'public' | 'friends';
  moderationBadWords?: string[];
  notifLikes?: boolean;
  notifComments?: boolean;
  notifFriendRequests?: boolean;
  notifMessages?: boolean;
  notifEmail?: boolean;
  notifPush?: boolean;
}

export interface LinkedAccounts {
  instagram?: string;
  whatsapp?: string;
  youtube?: string;
  tiktok?: string;
  website?: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  nameLower: string;
  username?: string;
  photoURL?: string;
  coverURL?: string;
  bio?: string;
  work?: string;
  education?: string;
  currentCity?: string;
  relationshipStatus?: string;
  linkedAccounts?: LinkedAccounts;
  isVerified?: boolean;
  isBanned?: boolean;
  isProfileLocked?: boolean;
  monetizationStatus?: 'none' | 'pending' | 'approved' | 'rejected';
  totalViews?: number;
  followersCount?: number;
  friendsCount?: number;
  isOnline?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateInfo {
  uid: string;
  email?: string;
  phone?: string;
  birthday?: string;
  walletBalance?: number;
  settings?: UserSettings;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SharedPostRef {
  originalPostId: string;
  originalAuthorId: string;
  originalAuthorName: string;
  originalContent?: string;
  originalMediaURL?: string;
  originalMediaType?: string;
}

export interface PostItem {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto?: string;
  authorVerified?: boolean;
  text?: string;
  mediaURL?: string;
  mediaType: 'none' | 'image' | 'video' | 'link' | 'short';
  mediaURLs?: string[];
  privacy: 'public' | 'friends' | 'only_me';
  feeling?: string;
  bgColor?: string;
  linkUrl?: string;
  linkType?: '' | 'youtube' | 'video' | 'web';
  isBrandedContent?: boolean;
  brandName?: string;
  mentionedUserIds?: string[];
  communityId?: string;
  communityType?: '' | 'page' | 'group';
  communityName?: string;
  sharedPost?: SharedPostRef | null;
  likesCount?: number;
  commentsCount?: number;
  shareCount?: number;
  viewsCount?: number;
  reactionCounts?: Partial<Record<ReactionType, number>>;
  isAnnouncement?: boolean;
  isShort?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PostReaction {
  id: string;
  userId: string;
  userName: string;
  userPhoto?: string;
  userVerified?: boolean;
  type: ReactionType;
  createdAt?: unknown;
}

export interface PostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorPhoto?: string;
  authorVerified?: boolean;
  text: string;
  parentCommentId?: string | null;
  createdAt?: unknown;
}

export interface StoryItem {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto?: string;
  authorVerified?: boolean;
  mediaURL?: string;
  mediaType: 'image' | 'video' | 'text';
  caption?: string;
  bgColor?: string;
  expiresAt?: unknown;
  createdAt?: unknown;
}

export interface ShortItem {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto?: string;
  authorVerified?: boolean;
  title?: string;
  videoURL: string;
  sourceType: 'storage' | 'url' | 'youtube';
  likesCount?: number;
  commentsCount?: number;
  shareCount?: number;
  viewsCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PageItem {
  id: string;
  name: string;
  category: string;
  description?: string;
  profileImage?: string;
  coverImage?: string;
  creatorId: string;
  creatorName: string;
  admins: string[];
  moderators: string[];
  followersCount?: number;
  isVerified?: boolean;
  monetizationStatus?: 'none' | 'pending' | 'approved' | 'rejected';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GroupItem {
  id: string;
  name: string;
  category: string;
  description?: string;
  profileImage?: string;
  coverImage?: string;
  creatorId: string;
  creatorName: string;
  admins: string[];
  moderators: string[];
  members: string[];
  membersCount?: number;
  privacy?: 'public' | 'private';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FriendshipItem {
  id: string;
  users: string[];
  requesterId: string;
  receiverId: string;
  status: 'pending' | 'accepted';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BlockItem {
  id: string;
  blockerId: string;
  blockedId: string;
  blockedName?: string;
  createdAt?: unknown;
}

export interface ChatThread {
  id: string;
  participants: string[];
  participantInfo?: Record<string, { displayName: string; photoURL?: string; isVerified?: boolean }>;
  lastMessage?: string;
  lastSenderId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  chatId: string;
  senderId: string;
  receiverId: string;
  text?: string;
  imageURL?: string;
  createdAt?: unknown;
}

export interface NotificationItem {
  id: string;
  userId: string;
  actorId: string;
  actorName: string;
  actorPhoto?: string;
  type: string;
  message: string;
  targetId?: string;
  isRead: boolean;
  createdAt?: unknown;
}

export interface MarketplaceItem {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerPhoto?: string;
  sellerVerified?: boolean;
  title: string;
  price: number;
  category: string;
  condition: 'new' | 'used';
  location: string;
  description?: string;
  phone?: string;
  imageURLs?: string[];
  status: 'available' | 'sold' | 'removed';
  isFeatured?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PaymentMethodType = 'bkash' | 'nagad' | 'rocket' | 'upay' | 'card_bank_ssl';

export interface AdCampaign {
  id: string;
  advertiserId: string;
  advertiserName: string;
  title: string;
  targetUrl?: string;
  targetPostId?: string;
  description?: string;
  mediaURL?: string;
  mediaType?: 'image' | 'video';
  packageId?: string;
  packageName?: string;
  budget: number;
  durationDays: number;
  paymentMethod: PaymentMethodType;
  status: 'pending' | 'approved' | 'rejected';
  impressions?: number;
  clicks?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdPaymentRecord {
  id: string;
  adId: string;
  advertiserId: string;
  advertiserName?: string;
  paymentMethod: PaymentMethodType;
  senderNumber: string;
  trxId: string;
  amount: number;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdPackage {
  id: string;
  name: string;
  price: number;
  durationDays: number;
  estimatedReach?: string;
  features?: string[];
  isActive: boolean;
  allowCustomBudget?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentConfig {
  bkashNumber?: string;
  nagadNumber?: string;
  rocketNumber?: string;
  upayNumber?: string;
  bankDetails?: string;
  sslInfo?: string;
  instructions?: string;
  updatedAt?: unknown;
}

export interface MonetizationConfig {
  requiredFollowers: number;
  requiredViews: number;
  requiredPosts: number;
  updatedAt?: unknown;
}

export interface MonetizationApplication {
  id: string;
  userId: string;
  userName: string;
  userEmail?: string;
  targetType: 'profile' | 'page';
  targetId: string;
  targetName?: string;
  followersCount?: number;
  viewsCount?: number;
  postsCount?: number;
  status: 'pending' | 'approved' | 'rejected';
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WithdrawalRequest {
  id: string;
  userId: string;
  userName: string;
  amount: number;
  method: 'bkash' | 'nagad' | 'rocket' | 'upay' | 'bank';
  accountNumber: string;
  accountDetails?: string;
  status: 'pending' | 'approved' | 'paid' | 'rejected';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VerificationRequest {
  id: string;
  userId: string;
  userName: string;
  targetType: 'profile' | 'page';
  targetId: string;
  targetName?: string;
  idType: 'nid' | 'passport' | 'driving_license';
  fullName: string;
  documentNumber: string;
  documentImageURL?: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: 'post' | 'comment' | 'user' | 'short' | 'marketplace';
  targetId: string;
  reason: string;
  status: 'pending' | 'resolved' | 'dismissed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupportTicket {
  id: string;
  userId: string;
  userName: string;
  userEmail?: string;
  category: string;
  subject: string;
  message: string;
  screenshotURL?: string;
  status: 'open' | 'in_review' | 'resolved';
  adminReply?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminRevenueEntry {
  id: string;
  sourceType: 'ad_impression' | 'ad_campaign' | 'monetization_split';
  creatorId?: string;
  postId?: string;
  totalAmount: number;
  creatorShare: number;
  platformShare: number;
  createdAt?: unknown;
}

export interface SavedItem {
  id: string;
  userId: string;
  itemId: string;
  itemType: 'post' | 'short' | 'marketplace';
  snapshot?: Record<string, unknown>;
  createdAt?: unknown;
}

export interface TelefyBackupRecord {
  backupId: string;
  fileId: string;
  url: string;
  itemCount: number;
  mediaCount?: number;
  createdAt: string;
}

export interface TelefyBackupMeta {
  totalBackups?: number;
  backups?: TelefyBackupRecord[];
  updatedAt?: unknown;
}

