# Security Summary

**Reviewed Files**: 26
**Issues Resolved**: 18

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Unauthenticated API Routes & Forged Attestations | `server.ts` / `src/App.tsx` | 1016 / 150 | Backend score, sync, bio-challenge, ownership check, XP deduplication, and Lore routes accepted anonymous JSON requests without verifying Firebase Identity or binding challenges/sync outputs to the user. | High | Fixed | Added `requireVerifiedAuth` (`firebase-admin/auth` verifying Firebase ID tokens + `email_verified === true`), sliding-window rate limiters, strict origin-checked CORS, and HMAC-SHA256 challenge/verification/sync receipts wired via `Authorization: Bearer <token>` in `src/App.tsx`. |
| HMAC Replay, Cross-Session Proof Loss & XP Ledger Tampering | `server.ts` / `src/App.tsx` / `firestore.rules` | 91 / 1245 / 128 | `/api/xp/deduplicate` trusted client-submitted `xpLedger` (`awardedXp`, `fingerprints`) across sessions without a server signature, while challenge/sync receipts lacked single-use nonces or payload digest binding. | High | Fixed | Added HMAC-signed `ledgerProof` validation & issuance inside `/api/xp/deduplicate` (persisted via `ledgerProofJson`, HTTP `403` on tamper), bounded one-time nonces (`consumedChallengeNonces`, `consumedSyncNonces`), SHA-256 `hashActivityKeys` payload binding, and fail-closed HMAC checks. |
| Unauthenticated Startup Firestore `permission-denied` | `src/firebase.ts` | 20 | App boot ran `getDocFromServer(doc(db, 'test', 'connection'))` before Firebase Auth, generating unauthenticated `PERMISSION_DENIED` logs on load. | Medium | Fixed | Removed eager unauthenticated probe; attached `onAuthStateChanged` probe reading `profiles/{uid}` only when authenticated. |
| Screen-Time Privacy & Squad Leakage | `src/data/sampleData.ts` / `src/services/firestoreService.ts` / `src/App.tsx` | 16 / 645 / 1051 | New users inherited `publicProfile: true` and squad sync copied private `distractionMinutesToday` even when `showUsageToSquad` was `false`. | High | Fixed | Added `INITIAL_USER_ACCOUNT` (`publicProfile: false`, `ghostMode: true`, `showUsageToSquad: false`, `hideScreenTimeDetails: true`) and gated `distractionMinToday` squad writes behind `showUsageToSquad`. |
| Production Start Entrypoint on Node 22 | `server.ts` / `src/data/loreData.ts` | 1 / 1 | `node server.ts` (`"start"`) failed under Node 22 native TypeScript ESM due to extensionless relative `.ts` imports. | Medium | Fixed | Switched relative TS imports across `server.ts` and `src/data/loreData.ts` to explicit `.ts` specifiers (`./src/data/loreData.ts`, `./src/types.ts`, `../types.ts`). |
| Unsafe GitHub Repository & Profile URLs | `server.ts` / `src/components/PlatformsView.tsx` | 290 / 579 | External repository links from platform API payloads were rendered without validating the `https:` scheme. | Medium | Fixed | Added server-side `sanitizeHttpsUrl()` and client-side `isSafeHttpsUrl()` validation before rendering `<a href>` links. |
| Leftover Local User Storage on Sign-Out | `src/App.tsx` | 130 | Sign-out/account deletion left user-scoped `localStorage` keys (`cooked_dsa_<uid>`, `cooked_goals_<uid>`) behind. | Low | Fixed | Extended `clearUserScopedStorage()` to remove `cooked_dsa_${uid}`, `cooked_goals_${uid}`, `cooked_tax_half_${uid}`, and demo keys. |
| Missing HTTP Security Headers & SSRF Redirect Guard | `server.ts` | 119 / 1054 | Upstream fetch calls needed final redirect host validation and global CSP, HSTS, COOP, and `nosniff` security headers. | Medium | Fixed | Added `ALLOWED_UPSTREAM_HOSTS` final `res.url` host validation in `fetchWithTimeout()`, global security headers (`Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, `Strict-Transport-Security`), and `no-store` headers for `sw.js`, `manifest.webmanifest`, and `index.html`. |
| User Deletion, Ghost Mode, Muting & Safety Controls | `firestore.rules` / `src/services/firestoreService.ts` / `src/components/LegalModal.tsx` | 73 / 593 / 1 | Accounts lacked feed muting (`mutedUids`), transparent beta support routing, data-deletion disclosures, and `"feature"` report types. | Medium | Fixed | Updated `firestore.rules` and `firebase-blueprint.json` with bounded `mutedUids` (`size <= 50`), `'feature'` report `kind`, `FriendProfileDrawer` Mute/Block/Report actions, and `LegalModal` Data Deletion & Feature Suggestion support. |
| Service Worker Auth/API Caching Risk | `vite.config.ts` / `src/hooks/usePWA.ts` | 94 / 80 | PWA service worker precaching could mistakenly cache `/api/*`, Firebase Auth endpoints, or interrupt active Lock In focus shifts. | Medium | Fixed | Configured Workbox `NetworkOnly` for `/api/.*`, `/__/.*`, Firestore, IdentityToolkit, and SecureToken endpoints, plus prompt-only `useRegisterSW` suppressed while `isLockInRunning` is true. |
| Unsafe Avatar URL Schemes | `firestore.rules` / `src/components/Avatar.tsx` / `src/services/firestoreService.ts` | 23 / 18 / 51 | `avatarUrl` needed strict scheme enforcement. | Medium | Fixed | Restricted `avatarUrl` across `firestore.rules`, `firebase-blueprint.json`, `sanitizeAvatarUrl()`, and `Avatar.tsx` to `^(/src/assets/images/\|https://).*$` or empty string. |
| Overly Permissive Score & Rating Ceilings | `firestore.rules` / `server.ts` / `src/App.tsx` | 115 / 131 / 197 | Score updates lacked daily anti-cheat ceilings while LeetCode global rankings (`>10000`) failed Firestore rules. | Medium | Fixed | Enforced server-side `/api/score/compute` daily bounds (`problemsToday <= 250`), bounded Firestore `cookScore <= 5000`, and raised `rating` limit to `10000000`. |
| Simulated Platform & Telemetry Data | `server.ts` / `src/services/firestoreService.ts` / `src/config/featureFlags.ts` | 705 / 403 / 1 | Unfinished native Android usage bridge or mock metrics could be mistaken for real user telemetry. | Medium | Fixed | Isolated all sample data to Demo Mode, gated unfinished native Android bridge/payments/auto-sharing behind disabled-by-default `FEATURE_FLAGS`, and labeled Damage Report entries as Self-Reported. |
| Squad Re-Join Write Failure & Sample Leave Bug | `src/services/firestoreService.ts` / `src/components/SquadsView.tsx` | 898 / 330 | Re-submitting an invite code overwrote immutable `joinedAt`, and Sample Squad check referenced stale `'sq_founders'`. | Low | Fixed | Added idempotent membership lookup in `joinSquadByCode()` and updated `SquadsView` guard to `SAMPLE_SQUAD.id`. |
| Monthly Leaderboard Index Penalty | `src/components/RankingsView.tsx` | 59 | Monthly leaderboard score subtracted `originalIdx * 15`. | Low | Fixed | Removed artificial array-index penalty so monthly scores derive purely from live profile metrics. |
| Public Profile Visibility Desync | `src/App.tsx` | 1210 | Toggling `publicProfile` or `ghostMode` could leave `/profiles/{uid}.isPublic` stale. | Medium | Fixed | Synced `effectivePublic = !ghostMode && publicProfile` directly to `/profiles/{uid}.isPublic` inside `handleUpdateAccount()`. |
| Search Indexing Isolation | `index.html` / `public/robots.txt` / `src/App.tsx` | 6 / 1 / 442 | App setup/dashboard views needed `noindex` isolation while keeping public landing metadata accurate. | Low | Fixed | Added `public/robots.txt` disallowing `/api/`, `?tab=`, `?invite=`, plus dynamic `robots` meta switching to `noindex, nofollow` during authenticated/setup stages. |
| React State Update During Render | `src/components/LockInView.tsx` | 182 | Timer completion mutated parent state inside a setter callback. | Low | Fixed | Moved completion trigger to a dedicated `useEffect` and wall-clock deadline ref. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Server-Only Secrets | `server.ts` | Verified `GITHUB_TOKEN` and `CHALLENGE_HMAC_SECRET` are absent from `.env*`, shell environment, `src/`, and `dist/`, while `GET /api/health` confirms runtime configuration. |
| API Authentication & Replay Defense | `server.ts` | Protected `/api/*` endpoints enforce verified Firebase ID tokens (`401`/`403` when absent/invalid), one-time nonces, SHA-256 `activityKeys` binding, and HMAC-signed `ledgerProof` validation. |
| PII Isolation & Privacy-First Defaults | `firestore.rules` / `src/data/sampleData.ts` | New accounts start with `publicProfile: false`, `ghostMode: true`, `showUsageToSquad: false`, and `hideScreenTimeDetails: true`; `/users/{uid}` is strictly owner-only. |
| Private Safety Reports | `firestore.rules` | `/reports/{reportId}` allows authenticated owner creation (`reporterUid == request.auth.uid`) for `'bug'`, `'user'`, and `'feature'` and denies all client `get`, `list`, `update`, and `delete` operations. |
| Squad Membership Access | `firestore.rules` | Squad metadata, members, feeds, and challenges require verified membership (`isSquadMember(squadId)`); `/squadInvites/{code}` disables `list`. |
| PWA & Bundle Hygiene | `vite.config.ts` / `dist/` | Verified zero secrets and zero `.map` files in `dist/`; `dist/sw.js` applies `NetworkOnly` to `/api/.*`, `/__/.*`, Firebase, and IdentityToolkit endpoints and excludes `/robots.txt` from fallback. |

## PoC Verification

### 1. Unauthenticated, Forged-Token & Tampered XP Ledger Protection
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Authentication, Forged JWTs & Client-Side XP Ledger Tampering |
| Impact | High |
| Affected File | `server.ts`, `src/App.tsx`, `firestore.rules` |
| Test Scenario | `POST` without token, with `Bearer forged.jwt.token`, disallowed `Origin`, tampered `xpLedger` missing/mismatched `ledgerProof`, replayed sync nonce, and modified `activityKeys` |

#### How It Was Fixed
Added `requireVerifiedAuth` validating Firebase ID tokens (`email_verified === true`), strict CORS origin checks, one-time challenge/sync nonces, SHA-256 `activityKeys` binding, and HMAC-signed `ledgerProof` validation on `/api/xp/deduplicate`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated `POST` or `Authorization: Bearer forged.jwt.token` sent to protected API endpoints | Rejected by `requireVerifiedAuth` -> HTTP `401` |
| 2 | Request sent with disallowed `Origin: https://evil.example` | Blocked by CORS middleware -> HTTP `403` |
| 3 | Tampered `ledger` (`awardedXp: 9999`) or modified `activityKeys` sent with valid proof signature | `verifyLedgerProof()` / `hashActivityKeys()` fails -> HTTP `403` |

#### Conclusion
**Fix Verified** - Live Node HTTP verification confirmed HTTP `401` on all 8 protected endpoints (unauthenticated & forged JWTs) and HTTP `403` on disallowed CORS origins; `hashActivityKeys` tamper mismatch and `computeServerScores` daily clamping were verified via direct execution, and `ledgerProof` + single-use nonce replay defenses are enforced in `server.ts` (`/api/xp/deduplicate`).

---

### 2. Multi-Account Firestore Authorization, Privacy Defaults & Production Boot
#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Account Isolation, Privacy Defaults (`showUsageToSquad`), & Node 22 ESM Boot |
| Impact | High |
| Affected File | `src/firebase.ts`, `firestore.rules`, `src/services/firestoreService.ts`, `server.ts` |
| Test Scenario | Live unauthenticated Firestore rules denial matrix, `computeServerScores` / `hashActivityKeys` checks, and `NODE_ENV=production VITEST=true node` ESM verification |

#### How It Was Fixed
Removed unauthenticated boot query in `src/firebase.ts`, enforced `INITIAL_USER_ACCOUNT` (`publicProfile: false`, `showUsageToSquad: false`), masked squad `distractionMinToday` when `showUsageToSquad` is `false`, added explicit `.ts` ESM imports in `server.ts`, and deployed hardened `firestore.rules`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated client queries `/users/{uid}`, `/reports`, `/squadInvites`, `/squads/{id}`, or writes `/profiles/{uid}` | All 5 operations rejected by deployed `firestore.rules` with `permission-denied` |
| 2 | `createInitialUserRecords()` and `syncProfileScoresToSquads()` execute for new accounts | Defaults to `isPublic: false`, `publicProfile: false`, `showUsageToSquad: false` (`distractionMinToday: 0` in squads) |
| 3 | `NODE_ENV=production` Vite build + `node` ESM import of `server.ts` run against Node `v22.24.0` | Clean ESM load, `npm run build` (`33` dist files, `0` `.map` files), and `GET /api/health` (`200`, `githubTokenConfigured: true`) |

#### Conclusion
**Fix Verified** - Live unauthenticated Firestore rule checks, server auth/CORS/scoring/tamper checks, `npx tsc --noEmit`, ESLint security rules validation, and `npm run build` all passed with zero errors; interactive two-account OAuth/email verification flows require live human sign-in.
