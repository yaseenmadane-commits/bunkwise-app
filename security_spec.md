# Security Specification — BunkWise Firestore Rules

## 1. Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be read, created, or updated by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`), or read by an admin. Its `uid` and `createdAt` fields are immutable after creation.
2. A `UserSemester` document at `/users/{userId}/semesters/{semesterId}` can only exist if its parent `/users/{userId}` document exists and belongs to `request.auth.uid` (Master Gate).
3. All collections enforce bounded array sizes (`courses <= 40`, `slots <= 150`, `overrides <= 500`, `extraClasses <= 150`, `holidays <= 100`, `specialWorkingDays <= 80`), strict key allowlists (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update), strict string `.size()` bounds, and server timestamps (`== request.time`).
4. `MonetizeSettings` at `/appConfig/monetize` can only be created or updated by the verified app owner/admin (`yaseenmadane@gmail.com` or `admins/{uid}`), preventing friends or other students from altering or injecting sponsor links.
5. `admins/{adminId}` is locked down against client writes (`allow write: if false`).
6. No collection exposes `allow list` to arbitrary users; all reads are single-document `get` on exact user-scoped paths.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Write**: Create `/users/userA/semesters/primary` with `request.auth == null`.
2. **Unverified Email Write**: Create `/users/userA` when `request.auth.token.email_verified == false`.
3. **Cross-User Profile Read (PII Leak)**: Signed in as `userB`, `get(/users/userA)`.
4. **Cross-User Semester Write (Identity Spoofing)**: Signed in as `userB`, write `/users/userA/semesters/primary` with `ownerId: "userB"`.
5. **OwnerId Spoofing Inside Own Subcollection**: Signed in as `userA`, create `/users/userA/semesters/primary` with `ownerId: "userB"`.
6. **Shadow/Ghost Field Injection**: Signed in as `userA`, create `/users/userA` with extra field `{ isAdmin: true }`.
7. **Immortal Field Mutation**: Signed in as `userA`, update `/users/userA/semesters/primary` changing `createdAt` or `ownerId`.
8. **Fake Client Timestamp**: Signed in as `userA`, create `/users/userA/semesters/primary` with `updatedAt` in the past (`!= request.time`).
9. **Path ID Poisoning**: Signed in as `userA`, access `/users/userA/semesters/invalid$id*longer_than_allowed` with non-alphanumeric characters or `> 128` chars.
10. **Non-Admin Monetize Hijack**: Signed in as regular student `friend@example.com`, write `/appConfig/monetize` to change `sponsorUrl`.
11. **Array Denial-of-Wallet Overflow**: Signed in as `userA`, write `courses` array with `> 40` items or `overrides` with `> 500` items.
12. **Blanket Collection Scrape (`list`)**: Signed in as `userA`, run `list` query on `/users` or `/appConfig`.
