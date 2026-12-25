# Security Specification — cooked.

## 1. Data Invariants
1. **Identity Isolation**: Private PII (`email`, notification prefs, privacy settings) lives strictly in `/users/{userId}` and is readable/writable only by `request.auth.uid == userId`. Public leaderboard stats live in `/profiles/{userId}` without PII.
2. **Ownership Integrity**: Every user-owned document (`UserAccount`, `CoderProfile`, `PlatformConnection`, `FocusSession`, `AppUsageEntry`, `UserSquadRef`) enforces `incoming().uid == request.auth.uid` on create and immutability of `uid` and `createdAt` on update.
3. **Squad Master Gate**: A user cannot read or write `/squads/{squadId}/feed/*` or `/squads/{squadId}/challenges/*` unless they have a verified member document at `/squads/{squadId}/members/$(request.auth.uid)`.
4. **Invite-Only Squad Discovery**: `/squads` has no global `list` rule. Users can only resolve a squad via `/squadInvites/{inviteCode}` (`allow get`, no `allow list`) or their own `/users/{userId}/squadRefs`.
5. **Terminal Challenge State**: Once a `SquadChallenge` reaches `status == 'completed'`, no further mutations are allowed.
6. **Strict Timestamps & Size Bounds**: Every `createdAt` / `updatedAt` equals `request.time`; every string and ID is bounded by `isValidId()` and explicit `.size()` constraints.

## 2. The "Dirty Dozen" Attack Payloads
1. **Identity Spoofing on Profile**: Create `/profiles/userA` with `uid: "userB"` -> `PERMISSION_DENIED`.
2. **PII Leak (Read)**: Read `/users/userB` while signed in as `userA` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection**: Create `/profiles/userA` with extra ghost key `isAdmin: true` -> `PERMISSION_DENIED`.
4. **Unverified Email Write**: Attempt write when `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`.
5. **Client Timestamp Forgery**: Create `/users/userA/focusSessions/s1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
6. **Resource Poisoning (ID)**: Access `/profiles/` with 300-char ID or invalid characters `../admin` -> `PERMISSION_DENIED`.
7. **Unauthorized Squad Scrape**: Attempt `list` on `/squads` or `/squadInvites` -> `PERMISSION_DENIED`.
8. **Non-Member Feed Injection**: Create `/squads/sq1/feed/e1` when user is not in `/squads/sq1/members` -> `PERMISSION_DENIED`.
9. **Privilege Escalation in Squad**: Join `/squads/sq1/members/userB` with `role: "owner"` when `squads/sq1.ownerId == "userA"` -> `PERMISSION_DENIED`.
10. **Terminal Challenge Mutation**: Update `/squads/sq1/challenges/c1` after `status == "completed"` -> `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: Update `cookScore` on `/profiles/userA` to `"999999"` (string instead of int) -> `PERMISSION_DENIED`.
12. **Blanket Profile Scrape**: List `/profiles` where `isPublic == false` as another user -> `PERMISSION_DENIED`.
