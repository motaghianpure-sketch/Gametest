# Firestore Security Specification — Chogan-e Yakhi

## Phase 0: Data Invariants

1. **Private Player Profiles (`/players/{userId}`)**:
   - Only authenticated users with verified emails (`request.auth.token.email_verified == true`) whose `request.auth.uid == userId` may `get`, `create`, `update`, or `delete` their own document.
   - Collection-level `list` queries are strictly forbidden (`allow list: if false`) to prevent enumeration of player accounts.
   - `ownerId` MUST match `request.auth.uid` on `create` and is strictly immutable on `update`.
   - `createdAt` MUST equal `request.time` on `create` and is strictly immutable on `update`.
   - `updatedAt` MUST equal `request.time` on both `create` and `update`.
   - All numeric fields (`bankSudo`, upgrade levels `0..10`, career stats, volume `0..1`, camera zoom `20..34`), strings (`username` 1..24 chars), and arrays (`unlockedSkins <= 16`, `unlockedWeapons <= 12`) are strictly typed and bounded.
   - Unknown/injected fields are rejected via `keys().hasOnly(...)` on create and `diff(resource.data).affectedKeys().hasOnly(...)` on update.

## Dirty Dozen Adversarial Verification Cases

1. **Unauthenticated read/write**: Denied by `isAuthenticated()`.
2. **Cross-user access (`uid_A` reading/updating `/players/uid_B`)**: Denied by `isOwner(userId)`.
3. **Collection list enumeration (`getDocs(collection(db, 'players'))`)**: Denied by `allow list: if false`.
4. **Privilege/field injection (adding `isAdmin: true`)**: Denied by strict `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.
5. **Owner spoofing (`ownerId: 'victim_uid'` on create)**: Denied by `request.resource.data.ownerId == request.auth.uid`.
6. **Immutable field tampering (changing `ownerId` or `createdAt` on update)**: Denied by equality checks against `resource.data`.
7. **Timestamp forgery (client-supplied timestamp instead of `serverTimestamp()`)**: Denied by `== request.time`.
8. **Negative or overflow currency (`bankSudo: -500` or `9999999999`)**: Denied by `>= 0 && <= 10000000`.
9. **Upgrade overflow (`upgrades.attack: 999`)**: Denied by `is int && >= 0 && <= 10`.
10. **Storage DoS via oversized arrays (`unlockedSkins` with 500 items)**: Denied by `.size() <= 16`.
11. **Oversized string (`username` of 5000 chars)**: Denied by `username.size() <= 24`.
12. **Invalid document ID (`../admin`)**: Denied by `isValidId(userId)`.
