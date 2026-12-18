# Bondhumela Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity Integrity**: No user may create a document (`post`, `comment`, `short`, `page`, `group`, `chatMessage`, `marketplaceItem`, `adCampaign`, `verificationRequest`, `withdrawalRequest`, `supportTicket`, `report`) claiming another user's UID as `authorId`, `creatorId`, `senderId`, `sellerId`, `advertiserId`, `userId`, or `reporterId`.
2. **PII Isolation**: Private user data (`email`, `phone`, `birthday`, `walletBalance`, `settings`) lives in `users/{userId}/private/info` and is strictly readable/writable only by `isOwner(userId)` or `isAdmin()`. Verification documents (`verificationRequests`), withdrawal account numbers (`withdrawalRequests`), and ad payment `TrxID`/`senderNumber` (`adPayments`) are strictly restricted to owner or `isAdmin()`.
3. **Private Messaging Isolation**: `chats/{chatId}` and `chats/{chatId}/messages/{messageId}` are strictly restricted to the two participants listed in `participants`. Even admins cannot read private 1-on-1 messages.
4. **Admin Escalation Prevention**: Regular users cannot set or mutate `isVerified`, `isBanned`, `monetizationStatus`, `isAnnouncement`, `isFeatured`, `adPackages`, `settings/paymentConfig`, `settings/monetizationConfig`, or approve/reject `ads`, `monetizationApplications`, `withdrawalRequests`, or `verificationRequests`.
5. **Email Spoofing Guard**: Admin privileges via email require `request.auth.token.email == 'newancholikmusicoffical@gmail.com' && request.auth.token.email_verified == true`.
6. **Temporal & Structural Integrity**: Document IDs satisfy `isValidId()`, strings enforce `.size()` bounds, arrays enforce `.size()` limits, and `createdAt` equals `request.time` on creation and remains immutable on update.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Spoofed Post Author**: `{ authorId: "victim_uid", authorName: "Attacker", text: "hacked", mediaType: "none", privacy: "public" }` -> `PERMISSION_DENIED`.
2. **Self-Verification Shadow Field**: Update `users/{uid}` with `{ isVerified: true }` as non-admin -> `PERMISSION_DENIED`.
3. **Self-Balance Shadow Update**: Update `users/{uid}/private/info` with `{ walletBalance: 99999 }` as non-admin -> `PERMISSION_DENIED`.
4. **Admin Email Spoof (Unverified Email)**: Sign in with unverified `newancholikmusicoffical@gmail.com` (`email_verified: false`) and try to update `settings/paymentConfig` -> `PERMISSION_DENIED`.
5. **PII Blanket Read**: Read `users/{otherUid}/private/info` as non-owner non-admin -> `PERMISSION_DENIED`.
6. **Chat Eavesdropping**: Read `chats/uidA_uidB/messages/msg1` as `uidC` -> `PERMISSION_DENIED`.
7. **Unauthorized Ad Approval**: Update `ads/{adId}` setting `{ status: "approved" }` as advertiser -> `PERMISSION_DENIED`.
8. **Post ID Poisoning**: Create `posts/{1500_char_id}` -> `PERMISSION_DENIED`.
9. **Post Content Value Poisoning**: Update `posts/{postId}` with a 10,000-character `text` field -> `PERMISSION_DENIED`.
10. **Immutable `createdAt` Tampering**: Update `posts/{postId}` changing `createdAt` -> `PERMISSION_DENIED`.
11. **Non-Creator Page Deletion**: Delete `pages/{pageId}` as a non-creator non-admin -> `PERMISSION_DENIED`.
12. **Verification Document Snooping**: List `verificationRequests` as a regular user without filtering `userId == auth.uid` -> `PERMISSION_DENIED`.
