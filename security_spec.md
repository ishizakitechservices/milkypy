# MilkyPy Firestore Security Specification

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every path not explicitly matched under `/databases/{database}/documents` is denied for both read and write.
2. **Account Integrity (`/accounts/{userId}`, `/student_accounts/{userId}`)**:
   - Accounts never permit collection `list` queries (prevents user enumeration).
   - `userId` path parameter must match `^[a-zA-Z0-9_\-]+$` (2–32 chars) and equal `incoming().userId`.
   - `passwordHash` must be bounded (4–200 chars to accommodate salted PBKDF2-SHA256 digests).
   - Updates to accounts can only touch mutable credential/contact fields (`passwordHash`, `email`, `updatedAt`); `userId` and `createdAt` remain immutable. Accounts cannot be deleted.
3. **Opaque Email Index (`/email_index/{emailHash}`)**:
   - Keyed by SHA-256 hex digest of lowercase email (`^[a-zA-Z0-9_\-]+$`); stores only `{ userId, createdAt }` (no raw email PII).
   - `allow list: if false;` prevents email hash enumeration.
4. **Feedback Drop-Box (`/feedback/{feedbackId}`)**:
   - Write-once (`allow create` only with strict length, category enum, and key allowlists); `allow read, update, delete: if false;` ensures sender emails and messages cannot be scraped publicly.
5. **Cloud Python Files (`/files/{fileId}`)**:
   - Every write enforces strict schema keys (`id`, `userId`, `name`, `code`, `updatedAt`), `id == fileId`, valid `userId`, filename bounds (`1..120`), and source bounds (`<= 200,000` chars).
6. **Public Shared Snippets (`/shared_snippets/{snippetId}`) & Chat Messages (`/chat_messages/{messageId}`)**:
   - Immutable once created (`allow update, delete: if false;`), strictly validated against blueprint field allowlists and max lengths.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. Writing an arbitrary unknown collection `/admin_roles/attacker` (`{ isAdmin: true }`).
2. Listing `/accounts` to scrape usernames or password hashes.
3. Listing `/feedback` or reading `/feedback/{id}` to leak sender emails.
4. Creating an `/accounts/{userId}` document with a mismatched `incoming().userId` (identity spoofing).
5. Creating an `/accounts/{userId}` document with an extra shadow field `role: "admin"` (`hasOnly` rejection).
6. Creating an `/accounts/{userId}` document with an oversized `passwordHash` (> 200 chars).
7. Updating `/accounts/{userId}` to overwrite immutable `createdAt` or `userId`.
8. Deleting an `/accounts/{userId}` or `/feedback/{feedbackId}` document.
9. Creating a `/feedback/{feedbackId}` entry with an invalid category (`category: "spam"`).
10. Creating a `/feedback/{feedbackId}` entry with a 5KB `message` exceeding the 2,000 char ceiling.
11. Creating a `/files/{fileId}` document with a > 200KB `code` payload or ghost field `isPublicAdmin: true`.
12. Creating `/shared_snippets/{snippetId}` with a 1.5KB junk document ID failing `isValidId()`.
