# Security Specification — دەنگ و ڕەنگ (Deng u Reng)

## Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be read, created, updated, or deleted by its verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. Every `ArtistFolder` at `/users/{userId}/folders/{folderId}` must have `ownerId == userId == request.auth.uid` and `id == folderId`.
3. Every `MediaItem` at `/users/{userId}/mediaItems/{itemId}` must have `ownerId == userId == request.auth.uid`, `id == itemId`, valid `type` (`audio` or `video`), valid `sourceType` (`youtube`, `direct`, or `local`), and bounded string sizes matching `firebase-blueprint.json`.
4. All document IDs (`userId`, `folderId`, `itemId`) must match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
5. `createdAt` and `ownerId` and `id` are immutable after creation. Timestamps must equal `request.time`.
6. When creating an audio `MediaItem` with a non-empty `folderId`, the folder document at `/users/{userId}/folders/{folderId}` must exist (or be created atomically in the same batch via `existsAfter`).
7. All `list` queries on subcollections strictly enforce `resource.data.ownerId == request.auth.uid` and `request.auth.uid == userId`.

## Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Cross-user profile read**: User B reads `/users/userA`.
2. **Unverified email write**: User with `email_verified: false` creates `/users/userA/folders/f1`.
3. **Owner ID spoofing**: User A creates `/users/userA/folders/f1` with `ownerId: "userB"`.
4. **Shadow field injection**: User A creates `/users/userA/folders/f1` with extra key `isAdmin: true`.
5. **Client timestamp forgery**: User A creates `/users/userA/mediaItems/m1` with `createdAt: "2099-01-01T00:00:00Z"`.
6. **Oversized title poisoning**: User A creates `/users/userA/mediaItems/m1` with `title` length 5000.
7. **Invalid document ID poisoning**: User A writes `/users/userA/folders/bad$id!!`.
8. **Immutable field overwrite**: User A updates `/users/userA/mediaItems/m1` changing `ownerId` or `createdAt`.
9. **Value type poisoning**: User A updates `/users/userA/mediaItems/m1` setting `title: 12345`.
10. **Invalid media enum**: User A creates `/users/userA/mediaItems/m1` with `type: "executable"`.
11. **Orphaned audio folder reference**: User A creates audio `MediaItem` referencing non-existent `folderId: "missing-folder"`.
12. **Blanket cross-user list query**: User B attempts `list` on `/users/userA/mediaItems`.
