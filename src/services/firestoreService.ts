import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  EMPTY_APP_USAGE,
  EMPTY_PLATFORMS,
  INITIAL_USER_ACCOUNT,
  MONOCHROME_AVATARS,
} from '../data/sampleData';
import { DEFAULT_LORE_STATE } from '../data/loreData';
import type {
  ActivitySource,
  AppUsageEntry,
  CanonEvent,
  CanonEventCategory,
  CoderProfile,
  FocusSession,
  LeaderboardEntry,
  LoreState,
  PlatformConnection,
  PlatformDetails,
  PlatformId,
  SafetyReportPayload,
  SquadChallenge,
  SquadData,
  SquadFeedEvent,
  ToastStage,
  UserAccount,
  XpLedgerEntry,
} from '../types';

export function sanitizeUsername(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_.\-]/g, '').slice(0, 32);
  return cleaned.length >= 2 ? cleaned : 'cooker01';
}

export function sanitizeAvatarUrl(raw: string, allowEmpty = false): string {
  const trimmed = (raw || '').trim().slice(0, 512);
  if (!trimmed) return allowEmpty ? '' : MONOCHROME_AVATARS[0].url;
  if (trimmed.startsWith('/src/assets/images/') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  return MONOCHROME_AVATARS[0].url;
}

export function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val)));
}

export function normalizeSquadInviteCode(raw: string): string {
  const trimmed = (raw || '').trim();
  let candidate = trimmed;
  const urlMatch = /[?&]invite=([^&#\s]+)/i.exec(trimmed);
  if (urlMatch?.[1]) {
    try {
      candidate = decodeURIComponent(urlMatch[1]);
    } catch {
      candidate = urlMatch[1];
    }
  }
  return candidate.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
}

export function generateSquadInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `COOK${suffix}`;
}

class InviteJoinError extends Error {
  alreadyMember?: boolean;
  squadId?: string;
  squadName?: string;
  constructor(
    message: string,
    opts?: { alreadyMember?: boolean; squadId?: string; squadName?: string }
  ) {
    super(message);
    this.alreadyMember = opts?.alreadyMember;
    this.squadId = opts?.squadId;
    this.squadName = opts?.squadName;
  }
}

const localInviteAttempts: number[] = [];

async function enforceSquadInviteAttempt(
  action: 'join' | 'revoke' | 'regenerate',
  code?: string
): Promise<{ ok: boolean; normalizedCode?: string; error?: string }> {
  const now = Date.now();
  while (localInviteAttempts.length > 0 && now - localInviteAttempts[0] >= 60_000) {
    localInviteAttempts.shift();
  }
  if (localInviteAttempts.length >= 12) {
    return {
      ok: false,
      error: 'Too many invitation attempts. Please wait a minute before trying again.',
    };
  }
  localInviteAttempts.push(now);

  try {
    let token = await auth.currentUser?.getIdToken();
    if (!token) {
      return { ok: false, error: 'Please sign in with a verified account first.' };
    }
    const callEndpoint = (authToken: string) =>
      fetch('/api/squads/invite-attempt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ action, ...(code ? { code } : {}) }),
      });

    let res = await callEndpoint(token);
    if (res.status === 401 && auth.currentUser) {
      token = await auth.currentUser.getIdToken(true);
      res = await callEndpoint(token);
    }
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      normalizedCode?: string;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: data.error ?? 'Invitation request rejected. Check the code and try again.',
      };
    }
    return { ok: true, normalizedCode: data.normalizedCode };
  } catch {
    // Allow Firestore security rules to enforce verification cleanly if local network hiccups
    return { ok: true, normalizedCode: code ? normalizeSquadInviteCode(code) : undefined };
  }
}

function parseDetailsJson(raw: unknown): PlatformDetails | undefined {
  if (typeof raw !== 'string' || !raw) return undefined;
  try {
    return JSON.parse(raw) as PlatformDetails;
  } catch {
    return undefined;
  }
}

function serializeDetailsJson(details?: PlatformDetails): string {
  if (!details) return '';
  try {
    const clean = { ...details };
    delete clean.activityKeys;
    const raw = JSON.stringify(clean);
    return raw.length <= 15900 ? raw : '';
  } catch {
    return '';
  }
}

function parseFingerprintsJson(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function serializeFingerprintsJson(fingerprints: string[]): string {
  const list = fingerprints.slice(-500);
  let json = JSON.stringify(list);
  while (json.length > 23500 && list.length > 0) {
    list.shift();
    json = JSON.stringify(list);
  }
  return json;
}

function formatTimeAgo(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toMillis !== 'function') return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts.toMillis()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function createEmptyXpLedger(): Record<PlatformId, XpLedgerEntry> {
  return {
    github: { platformId: 'github', awardedXp: 0, creditedCount: 0, fingerprints: [] },
    leetcode: { platformId: 'leetcode', awardedXp: 0, creditedCount: 0, fingerprints: [] },
    codeforces: { platformId: 'codeforces', awardedXp: 0, creditedCount: 0, fingerprints: [] },
    hackerrank: { platformId: 'hackerrank', awardedXp: 0, creditedCount: 0, fingerprints: [] },
    geeksforgeeks: { platformId: 'geeksforgeeks', awardedXp: 0, creditedCount: 0, fingerprints: [] },
  };
}

export async function loadUserBundle(uid: string): Promise<{
  account: UserAccount | null;
  profile: CoderProfile | null;
  platforms: PlatformConnection[];
  xpLedger: Record<PlatformId, XpLedgerEntry>;
  sessions: FocusSession[];
  appUsage: AppUsageEntry[];
  squads: SquadData[];
  loreState: LoreState;
  canonEvents: CanonEvent[];
}> {
  let account: UserAccount | null = null;
  let profile: CoderProfile | null = null;

  try {
    const accSnap = await getDoc(doc(db, 'users', uid));
    if (accSnap.exists()) {
      const d = accSnap.data();
      account = {
        uid: d.uid,
        email: d.email,
        theme: d.theme === 'light' ? 'light' : 'dark',
        dailyDistractionLimitMin: Number(d.dailyDistractionLimitMin ?? 60),
        distractionTrackingEnabled: Boolean(d.distractionTrackingEnabled),
        showUsageToSquad: Boolean(d.showUsageToSquad),
        publicProfile: Boolean(d.publicProfile),
        hideScreenTimeDetails: Boolean(d.hideScreenTimeDetails),
        ghostMode: Boolean(d.ghostMode ?? false),
        notifySarcastic: Boolean(d.notifySarcastic ?? true),
        blockedUids: Array.isArray(d.blockedUids)
          ? d.blockedUids.filter((x: unknown): x is string => typeof x === 'string' && /^[a-zA-Z0-9_\-]+$/.test(x)).slice(0, 50)
          : [],
        mutedUids: Array.isArray(d.mutedUids)
          ? d.mutedUids.filter((x: unknown): x is string => typeof x === 'string' && /^[a-zA-Z0-9_\-]+$/.test(x)).slice(0, 50)
          : [],
        notifyDailyRoast: Boolean(d.notifyDailyRoast),
        notifyRankChanges: Boolean(d.notifyRankChanges),
        notifySquadChallenges: Boolean(d.notifySquadChallenges),
        notifyStreakAlerts: Boolean(d.notifyStreakAlerts),
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  try {
    const profSnap = await getDoc(doc(db, 'profiles', uid));
    if (profSnap.exists()) {
      const d = profSnap.data();
      profile = {
        uid: d.uid,
        username: d.username,
        displayName: d.displayName,
        bio: d.bio ?? '',
        avatarUrl: sanitizeAvatarUrl(d.avatarUrl ?? '', true),
        isPublic: Boolean(d.isPublic),
        cookScore: Number(d.cookScore ?? 0),
        codingScore: Number(d.codingScore ?? 0),
        controlScore: Number(d.controlScore ?? 0),
        streakDays: Number(d.streakDays ?? 0),
        problemsSolvedToday: Number(d.problemsSolvedToday ?? 0),
        problemsSolvedTotal: Number(d.problemsSolvedTotal ?? 0),
        githubCommitsWeek: Number(d.githubCommitsWeek ?? 0),
        focusMinutesToday: Number(d.focusMinutesToday ?? 0),
        distractionMinutesToday: Number(d.distractionMinutesToday ?? 0),
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `profiles/${uid}`);
  }

  let platforms: PlatformConnection[] = EMPTY_PLATFORMS;
  const xpLedger = createEmptyXpLedger();
  let sessions: FocusSession[] = [];
  let appUsage: AppUsageEntry[] = EMPTY_APP_USAGE;
  let squads: SquadData[] = [];
  let loreState: LoreState = { ...DEFAULT_LORE_STATE, uid };
  let canonEvents: CanonEvent[] = [];

  if (account && profile) {
    try {
      const platSnap = await getDocs(query(collection(db, 'users', uid, 'platforms'), limit(10)));
      const platMap = new Map<string, PlatformConnection>();
      platSnap.forEach((docSnap) => {
        const d = docSnap.data();
        const base = EMPTY_PLATFORMS.find((p) => p.platformId === d.platformId);
        const activitySource: ActivitySource =
          d.activitySource && ['live', 'manual', 'partial', 'unavailable', 'sample'].includes(d.activitySource)
            ? d.activitySource
            : d.dataSource === 'live'
              ? 'live'
              : 'unavailable';

        platMap.set(d.platformId, {
          platformId: d.platformId as PlatformId,
          name: base?.name ?? d.platformId,
          handle: d.handle ?? '',
          status: d.status ?? 'disconnected',
          verified: Boolean(d.verified),
          ownershipVerified: Boolean(d.ownershipVerified ?? false),
          dataSource: d.dataSource === 'live' ? 'live' : 'sample',
          activitySource,
          verificationToken: typeof d.verificationToken === 'string' ? d.verificationToken : '',
          statusMessage: typeof d.statusMessage === 'string' ? d.statusMessage : '',
          xpAwarded: Number(d.xpAwarded ?? 0),
          problemsSolved: Number(d.problemsSolved ?? 0),
          streak: Number(d.streak ?? 0),
          rating: Number(d.rating ?? 0),
          commits: Number(d.commits ?? 0),
          lastSyncedLabel: d.lastSyncedLabel ?? 'Not synced',
          details: parseDetailsJson(d.detailsJson),
          metricLabel:
            d.status === 'connected'
              ? d.platformId === 'github'
                ? `${d.commits ?? 0} commits / wk`
                : d.platformId === 'codeforces' || d.platformId === 'hackerrank'
                  ? `${d.rating ?? 0} rating`
                  : `${d.problemsSolved ?? 0} solved`
              : 'Disconnected',
        });
      });
      platforms = EMPTY_PLATFORMS.map((p) => platMap.get(p.platformId) ?? p);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `users/${uid}/platforms`);
    }

    try {
      const ledgerSnap = await getDocs(query(collection(db, 'users', uid, 'xpLedger'), limit(10)));
      ledgerSnap.forEach((docSnap) => {
        const d = docSnap.data();
        const pid = d.platformId as PlatformId;
        if (xpLedger[pid]) {
          let parsedProof: XpLedgerEntry['ledgerProof'];
          if (typeof d.ledgerProofJson === 'string' && d.ledgerProofJson) {
            try {
              const p = JSON.parse(d.ledgerProofJson) as { issuedAt?: unknown; sig?: unknown };
              if (typeof p.issuedAt === 'number' && typeof p.sig === 'string') {
                parsedProof = { issuedAt: p.issuedAt, sig: p.sig };
              }
            } catch {
              // Ignore malformed ledgerProofJson
            }
          }
          xpLedger[pid] = {
            platformId: pid,
            awardedXp: Number(d.awardedXp ?? 0),
            creditedCount: Number(d.creditedCount ?? 0),
            fingerprints: parseFingerprintsJson(d.fingerprintsJson),
            ...(parsedProof ? { ledgerProof: parsedProof } : {}),
          };
        }
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `users/${uid}/xpLedger`);
    }

    try {
      const sessSnap = await getDocs(
        query(collection(db, 'users', uid, 'focusSessions'), orderBy('createdAt', 'desc'), limit(20))
      );
      sessions = sessSnap.docs.map((docSnap) => {
        const d = docSnap.data();
        const ts = d.createdAt as Timestamp | undefined;
        return {
          id: docSnap.id,
          label: d.label,
          durationMinutes: Number(d.durationMinutes ?? 25),
          completedMinutes: Number(d.completedMinutes ?? 25),
          distractionFree: Boolean(d.distractionFree),
          status: d.status === 'aborted' ? 'aborted' : 'completed',
          timestampLabel: formatTimeAgo(ts),
          createdAtMs: ts?.toMillis?.() ?? Date.now(),
        };
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `users/${uid}/focusSessions`);
    }

    try {
      const usageSnap = await getDocs(query(collection(db, 'users', uid, 'appUsage'), limit(10)));
      if (!usageSnap.empty) {
        const usageMap = new Map<string, AppUsageEntry>();
        usageSnap.forEach((docSnap) => {
          const d = docSnap.data();
          const minsToday = Number(d.minutesToday ?? 0);
          const createdTs = d.createdAt as Timestamp | undefined;
          const updatedTs = d.updatedAt as Timestamp | undefined;
          const wasEdited =
            minsToday > 0 ||
            Boolean(
              createdTs?.toMillis &&
                updatedTs?.toMillis &&
                updatedTs.toMillis() - createdTs.toMillis() > 1500
            );
          usageMap.set(docSnap.id, {
            id: docSnap.id,
            appName: d.appName,
            category: d.category,
            minutesToday: minsToday,
            dailyLimitMinutes: Number(d.dailyLimitMinutes ?? 20),
            weeklyMinutes: [0, 0, 0, 0, 0, 0, minsToday],
            dataSource: d.dataSource === 'manual' ? 'manual' : 'sample',
            hasManualLog: wasEdited,
          });
        });
        appUsage = EMPTY_APP_USAGE.map((base) => usageMap.get(base.id) ?? base);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `users/${uid}/appUsage`);
    }

    try {
      const refSnap = await getDocs(query(collection(db, 'users', uid, 'squadRefs'), limit(10)));
      const loadedSquads: SquadData[] = [];
      for (const refDoc of refSnap.docs) {
        const refData = refDoc.data();
        const squadId = refData.squadId as string;
        try {
          const sSnap = await getDoc(doc(db, 'squads', squadId));
          if (!sSnap.exists()) {
            await deleteDoc(refDoc.ref).catch(() => {});
            continue;
          }
          const sData = sSnap.data();

          const [membersSnap, feedSnap, challengesSnap] = await Promise.all([
            getDocs(query(collection(db, 'squads', squadId, 'members'), limit(25))),
            getDocs(query(collection(db, 'squads', squadId, 'feed'), orderBy('createdAt', 'desc'), limit(20))),
            getDocs(query(collection(db, 'squads', squadId, 'challenges'), orderBy('createdAt', 'desc'), limit(10))),
          ]);

          const members: LeaderboardEntry[] = membersSnap.docs.map((m) => {
            const md = m.data();
            const cookScore = Number(md.cookScore ?? 0);
            const codingScore = Number(md.codingScore ?? 0);
            return {
              uid: md.uid,
              username: md.username,
              displayName: md.username,
              avatarUrl: sanitizeAvatarUrl(md.avatarUrl ?? '', true),
              bio: 'Active squad member.',
              cookScore,
              codingScore,
              controlScore: Number(md.controlScore ?? 0),
              problemsToday: Number(md.problemsToday ?? 0),
              githubCommitsWeek: 0,
              streakDays: 0,
              distractionMinToday: Number(md.distractionMinToday ?? 0),
              rankDelta: 0,
              isCurrentUser: md.uid === uid,
              isVerifiedCompetitor: codingScore > 0 && cookScore > 0,
              dataSource: 'live',
            };
          });

          const feed: SquadFeedEvent[] = feedSnap.docs.map((f) => {
            const fd = f.data();
            return {
              id: f.id,
              uid: fd.uid,
              username: fd.username,
              avatarUrl: sanitizeAvatarUrl(fd.avatarUrl ?? '', true),
              actionText: fd.actionText,
              metricText: fd.metricText ?? '',
              type: fd.type ?? 'solve',
              timeLabel: formatTimeAgo(fd.createdAt as Timestamp | undefined),
            };
          });

          const challenges: SquadChallenge[] = challengesSnap.docs.map((c) => {
            const cd = c.data();
            return {
              id: c.id,
              title: cd.title,
              metric: cd.metric,
              targetValue: Number(cd.targetValue ?? 10),
              currentValue: Number(cd.currentValue ?? 0),
              status: cd.status === 'completed' ? 'completed' : 'active',
              endsLabel: cd.status === 'completed' ? 'Done' : 'Active',
            };
          });

          loadedSquads.push({
            id: squadId,
            name: sData.name,
            description: sData.description ?? '',
            inviteCode: sData.inviteCode,
            inviteRevoked: Boolean(sData.inviteRevoked ?? false),
            ownerId: sData.ownerId,
            isSample: false,
            members,
            feed,
            challenges,
          });
        } catch (sqErr) {
          const code = (sqErr as { code?: string })?.code ?? '';
          if (code === 'permission-denied') {
            await deleteDoc(refDoc.ref).catch(() => {});
          }
          // Skip inaccessible or disbanded squad ref gracefully
        }
      }
      squads = loadedSquads;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `users/${uid}/squadRefs`);
    }

    try {
      const loreSnap = await getDoc(doc(db, 'users', uid, 'lore', 'state'));
      if (loreSnap.exists()) {
        const ld = loreSnap.data();
        const rawStage = clampInt(Number(ld.toastStage ?? 0), 0, 4) as ToastStage;
        loreState = {
          uid,
          toastStage: rawStage,
          auraPoints: clampInt(Number(ld.auraPoints ?? 0), 0, 500000),
          auraRank: typeof ld.auraRank === 'string' && ld.auraRank ? ld.auraRank.slice(0, 40) : 'Kitchen Ghost',
          shieldCharges: clampInt(Number(ld.shieldCharges ?? 0), 0, 3),
          lastShieldUsedDate: typeof ld.lastShieldUsedDate === 'string' ? ld.lastShieldUsedDate.slice(0, 16) : '',
          unlockedSkills: Array.isArray(ld.unlockedSkills)
            ? ld.unlockedSkills.filter((x: unknown): x is string => typeof x === 'string' && /^[a-zA-Z0-9_\-]+$/.test(x)).slice(0, 24)
            : [],
          awardedMilestones: Array.isArray(ld.awardedMilestones)
            ? ld.awardedMilestones.filter((x: unknown): x is string => typeof x === 'string' && /^[a-zA-Z0-9_\-]+$/.test(x)).slice(0, 24)
            : [],
          skillPointsSpent: clampInt(Number(ld.skillPointsSpent ?? 0), 0, 500),
        };
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${uid}/lore/state`);
    }

    try {
      const canonSnap = await getDocs(
        query(collection(db, 'users', uid, 'canonEvents'), orderBy('createdAt', 'desc'), limit(25))
      );
      canonEvents = canonSnap.docs.map((docSnap) => {
        const cd = docSnap.data();
        const ts = cd.createdAt as Timestamp | undefined;
        const cat = cd.category as CanonEventCategory;
        const safeCat: CanonEventCategory =
          cat && ['milestone', 'breakthrough', 'setback', 'clutch', 'pact'].includes(cat)
            ? cat
            : 'milestone';
        return {
          id: docSnap.id,
          uid,
          title: typeof cd.title === 'string' ? cd.title : 'Milestone',
          description: typeof cd.description === 'string' ? cd.description : '',
          category: safeCat,
          auraDelta: clampInt(Number(cd.auraDelta ?? 0), -500, 2000),
          cookScoreSnapshot: clampInt(Number(cd.cookScoreSnapshot ?? 0), 0, 5000),
          verified: Boolean(cd.verified),
          dateKey: typeof cd.dateKey === 'string' ? cd.dateKey : new Date().toISOString().slice(0, 10),
          createdAtMs: ts?.toMillis?.() ?? Date.now(),
        };
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `users/${uid}/canonEvents`);
    }
  }

  return { account, profile, platforms, xpLedger, sessions, appUsage, squads, loreState, canonEvents };
}

export async function createInitialUserRecords(params: {
  uid: string;
  email: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  dailyDistractionLimitMin?: number;
  privacyPrefs?: {
    publicProfile?: boolean;
    showUsageToSquad?: boolean;
    hideScreenTimeDetails?: boolean;
    ghostMode?: boolean;
  };
}): Promise<{ account: UserAccount; profile: CoderProfile }> {
  const cleanUsername = sanitizeUsername(params.username);
  const cleanDisplay = params.displayName.trim().slice(0, 64) || cleanUsername;
  const cleanBio = params.bio.trim().slice(0, 160);
  const cleanAvatar = sanitizeAvatarUrl(params.avatarUrl);
  const publicProfile = params.privacyPrefs?.publicProfile ?? INITIAL_USER_ACCOUNT.publicProfile;
  const ghostMode = params.privacyPrefs?.ghostMode ?? Boolean(INITIAL_USER_ACCOUNT.ghostMode);
  const showUsageToSquad = params.privacyPrefs?.showUsageToSquad ?? INITIAL_USER_ACCOUNT.showUsageToSquad;
  const hideScreenTimeDetails =
    params.privacyPrefs?.hideScreenTimeDetails ?? INITIAL_USER_ACCOUNT.hideScreenTimeDetails;

  const account: UserAccount = {
    ...INITIAL_USER_ACCOUNT,
    uid: params.uid,
    email: params.email.slice(0, 254),
    dailyDistractionLimitMin: clampInt(params.dailyDistractionLimitMin ?? 60, 10, 600),
    publicProfile,
    ghostMode,
    showUsageToSquad,
    hideScreenTimeDetails,
    blockedUids: [],
    mutedUids: [],
  };

  const profile: CoderProfile = {
    uid: params.uid,
    username: cleanUsername,
    displayName: cleanDisplay,
    bio: cleanBio || 'locking in.',
    avatarUrl: cleanAvatar,
    isPublic: !ghostMode && publicProfile,
    cookScore: 0,
    codingScore: 0,
    controlScore: 0,
    streakDays: 0,
    problemsSolvedToday: 0,
    problemsSolvedTotal: 0,
    githubCommitsWeek: 0,
    focusMinutesToday: 0,
    distractionMinutesToday: 0,
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'users', params.uid), {
    ...account,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'profiles', params.uid), {
    ...profile,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const app of EMPTY_APP_USAGE) {
    batch.set(doc(db, 'users', params.uid, 'appUsage', app.id), {
      uid: params.uid,
      appName: app.appName.slice(0, 48),
      category: app.category.slice(0, 32),
      minutesToday: 0,
      dailyLimitMinutes: clampInt(app.dailyLimitMinutes, 5, 720),
      dataSource: 'manual',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${params.uid}`);
  }

  return { account, profile };
}

export async function updateAccountPreferences(uid: string, patch: Partial<UserAccount>) {
  const allowed: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.theme !== undefined) allowed.theme = patch.theme;
  if (patch.dailyDistractionLimitMin !== undefined)
    allowed.dailyDistractionLimitMin = clampInt(patch.dailyDistractionLimitMin, 10, 600);
  if (patch.distractionTrackingEnabled !== undefined)
    allowed.distractionTrackingEnabled = Boolean(patch.distractionTrackingEnabled);
  if (patch.showUsageToSquad !== undefined) allowed.showUsageToSquad = Boolean(patch.showUsageToSquad);
  if (patch.publicProfile !== undefined) allowed.publicProfile = Boolean(patch.publicProfile);
  if (patch.hideScreenTimeDetails !== undefined)
    allowed.hideScreenTimeDetails = Boolean(patch.hideScreenTimeDetails);
  if (patch.ghostMode !== undefined) allowed.ghostMode = Boolean(patch.ghostMode);
  if (patch.notifySarcastic !== undefined) allowed.notifySarcastic = Boolean(patch.notifySarcastic);
  if (patch.blockedUids !== undefined) {
    allowed.blockedUids = Array.from(
      new Set(
        patch.blockedUids
          .filter((x) => typeof x === 'string' && /^[a-zA-Z0-9_\-]{1,128}$/.test(x))
          .slice(0, 50)
      )
    );
  }
  if (patch.mutedUids !== undefined) {
    allowed.mutedUids = Array.from(
      new Set(
        patch.mutedUids
          .filter((x) => typeof x === 'string' && /^[a-zA-Z0-9_\-]{1,128}$/.test(x))
          .slice(0, 50)
      )
    );
  }
  if (patch.notifyDailyRoast !== undefined) allowed.notifyDailyRoast = Boolean(patch.notifyDailyRoast);
  if (patch.notifyRankChanges !== undefined) allowed.notifyRankChanges = Boolean(patch.notifyRankChanges);
  if (patch.notifySquadChallenges !== undefined)
    allowed.notifySquadChallenges = Boolean(patch.notifySquadChallenges);
  if (patch.notifyStreakAlerts !== undefined) allowed.notifyStreakAlerts = Boolean(patch.notifyStreakAlerts);

  try {
    await updateDoc(doc(db, 'users', uid), allowed);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateCoderProfile(uid: string, patch: Partial<CoderProfile>) {
  const allowed: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.username !== undefined) allowed.username = sanitizeUsername(patch.username);
  if (patch.displayName !== undefined)
    allowed.displayName = patch.displayName.trim().slice(0, 64) || 'Coder';
  if (patch.bio !== undefined) allowed.bio = patch.bio.trim().slice(0, 160);
  if (patch.avatarUrl !== undefined) allowed.avatarUrl = sanitizeAvatarUrl(patch.avatarUrl, true);
  if (patch.isPublic !== undefined) allowed.isPublic = Boolean(patch.isPublic);
  if (patch.cookScore !== undefined) allowed.cookScore = clampInt(patch.cookScore, 0, 5000);
  if (patch.codingScore !== undefined) allowed.codingScore = clampInt(patch.codingScore, 0, 5000);
  if (patch.controlScore !== undefined) allowed.controlScore = clampInt(patch.controlScore, 0, 1500);
  if (patch.streakDays !== undefined) allowed.streakDays = clampInt(patch.streakDays, 0, 36500);
  if (patch.problemsSolvedToday !== undefined)
    allowed.problemsSolvedToday = clampInt(patch.problemsSolvedToday, 0, 250);
  if (patch.problemsSolvedTotal !== undefined)
    allowed.problemsSolvedTotal = clampInt(patch.problemsSolvedTotal, 0, 100000);
  if (patch.githubCommitsWeek !== undefined)
    allowed.githubCommitsWeek = clampInt(patch.githubCommitsWeek, 0, 5000);
  if (patch.focusMinutesToday !== undefined)
    allowed.focusMinutesToday = clampInt(patch.focusMinutesToday, 0, 1440);
  if (patch.distractionMinutesToday !== undefined)
    allowed.distractionMinutesToday = clampInt(patch.distractionMinutesToday, 0, 1440);

  try {
    await updateDoc(doc(db, 'profiles', uid), allowed);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `profiles/${uid}`);
  }
}

export async function syncProfileScoresToSquads(
  uid: string,
  profile: CoderProfile,
  squadIds: string[],
  showUsageToSquad = false
) {
  if (squadIds.length === 0) return;
  const cleanAvatar = sanitizeAvatarUrl(profile.avatarUrl, true);
  const cleanUsername = sanitizeUsername(profile.username);
  const sharedDistraction = showUsageToSquad ? clampInt(profile.distractionMinutesToday, 0, 1440) : 0;

  await Promise.all(
    squadIds.map(async (squadId) => {
      try {
        await updateDoc(doc(db, 'squads', squadId, 'members', uid), {
          username: cleanUsername,
          avatarUrl: cleanAvatar,
          cookScore: clampInt(profile.cookScore, 0, 5000),
          codingScore: clampInt(profile.codingScore, 0, 5000),
          controlScore: clampInt(profile.controlScore, 0, 1500),
          problemsToday: clampInt(profile.problemsSolvedToday, 0, 250),
          distractionMinToday: sharedDistraction,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Skip squad member sync if membership no longer exists
      }
    })
  );
}

export async function savePlatformConnection(uid: string, platform: PlatformConnection) {
  const ref = doc(db, 'users', uid, 'platforms', platform.platformId);
  try {
    const existing = await getDoc(ref);
    const payload = {
      uid,
      platformId: platform.platformId,
      handle: platform.handle.trim().slice(0, 64),
      status: platform.status,
      verified: Boolean(platform.verified),
      ownershipVerified: Boolean(platform.ownershipVerified),
      dataSource: platform.dataSource,
      activitySource: platform.activitySource,
      verificationToken: (platform.verificationToken ?? '').slice(0, 64),
      statusMessage: (platform.statusMessage ?? '').slice(0, 240),
      detailsJson: serializeDetailsJson(platform.details),
      xpAwarded: clampInt(platform.xpAwarded ?? 0, 0, 50000),
      problemsSolved: clampInt(platform.problemsSolved, 0, 100000),
      streak: clampInt(platform.streak, 0, 10000),
      rating: clampInt(platform.rating, 0, 10000000),
      commits: clampInt(platform.commits, 0, 100000),
      lastSyncedLabel: platform.lastSyncedLabel.slice(0, 64),
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      const { uid: _u, platformId: _p, ...updateFields } = payload;
      await updateDoc(ref, updateFields);
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/platforms/${platform.platformId}`);
  }
}

export async function saveXpLedgerEntry(uid: string, entry: XpLedgerEntry) {
  const ref = doc(db, 'users', uid, 'xpLedger', entry.platformId);
  try {
    const existing = await getDoc(ref);
    let ledgerProofJson = '';
    if (entry.ledgerProof) {
      const serialized = JSON.stringify(entry.ledgerProof);
      if (serialized.length <= 512) ledgerProofJson = serialized;
    }
    const payload = {
      uid,
      platformId: entry.platformId,
      awardedXp: clampInt(entry.awardedXp, 0, 50000),
      creditedCount: clampInt(entry.creditedCount, 0, 100000),
      fingerprintsJson: serializeFingerprintsJson(entry.fingerprints),
      ...(ledgerProofJson ? { ledgerProofJson } : {}),
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      const { uid: _u, platformId: _p, ...updateFields } = payload;
      await updateDoc(ref, updateFields);
    } else {
      await setDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/xpLedger/${entry.platformId}`);
  }
}

export async function saveFocusSession(uid: string, session: FocusSession) {
  const ref = doc(db, 'users', uid, 'focusSessions', session.id);
  try {
    await setDoc(ref, {
      uid,
      label: session.label.trim().slice(0, 80) || 'Deep Work',
      durationMinutes: clampInt(session.durationMinutes, 1, 480),
      completedMinutes: clampInt(session.completedMinutes, 0, 480),
      distractionFree: Boolean(session.distractionFree),
      status: session.status,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/focusSessions/${session.id}`);
  }
}

export async function saveAppUsageEntry(uid: string, entry: AppUsageEntry) {
  const ref = doc(db, 'users', uid, 'appUsage', entry.id);
  try {
    const existing = await getDoc(ref);
    const payload = {
      appName: entry.appName.slice(0, 48),
      category: entry.category.slice(0, 32),
      minutesToday: clampInt(entry.minutesToday, 0, 1440),
      dailyLimitMinutes: clampInt(entry.dailyLimitMinutes, 5, 720),
      dataSource: entry.dataSource,
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { ...payload, uid, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/appUsage/${entry.id}`);
  }
}

async function pickUnusedInviteCode(): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const candidate = generateSquadInviteCode();
    try {
      const snap = await getDoc(doc(db, 'squadInvites', candidate));
      if (!snap.exists()) return candidate;
    } catch {
      return candidate;
    }
  }
  return generateSquadInviteCode();
}

export async function createFirestoreSquad(params: {
  uid: string;
  profile: CoderProfile;
  name: string;
  description: string;
  showUsageToSquad?: boolean;
}): Promise<SquadData> {
  const squadId = `sq_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const inviteCode = await pickUnusedInviteCode();
  const cleanName = params.name.trim().slice(0, 64) || 'untitled squad';
  const cleanDesc = params.description.trim().slice(0, 160) || 'no excuses. ship or get cooked.';
  const cleanAvatar = sanitizeAvatarUrl(params.profile.avatarUrl, true);
  const cleanUsername = sanitizeUsername(params.profile.username);
  const sharedDistraction = params.showUsageToSquad
    ? clampInt(params.profile.distractionMinutesToday, 0, 1440)
    : 0;

  const batch = writeBatch(db);
  batch.set(doc(db, 'squads', squadId), {
    name: cleanName,
    description: cleanDesc,
    inviteCode,
    inviteRevoked: false,
    ownerId: params.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'squadInvites', inviteCode), {
    squadId,
    squadName: cleanName,
    ownerId: params.uid,
    revoked: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'squads', squadId, 'members', params.uid), {
    uid: params.uid,
    squadId,
    username: cleanUsername,
    avatarUrl: cleanAvatar,
    role: 'owner',
    cookScore: clampInt(params.profile.cookScore, 0, 5000),
    codingScore: clampInt(params.profile.codingScore, 0, 5000),
    controlScore: clampInt(params.profile.controlScore, 0, 1500),
    problemsToday: clampInt(params.profile.problemsSolvedToday, 0, 250),
    distractionMinToday: sharedDistraction,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', params.uid, 'squadRefs', squadId), {
    uid: params.uid,
    squadId,
    squadName: cleanName,
    inviteCode,
    role: 'owner',
    joinedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `squads/${squadId}`);
  }

  return {
    id: squadId,
    name: cleanName,
    description: cleanDesc,
    inviteCode,
    inviteRevoked: false,
    ownerId: params.uid,
    isSample: false,
    members: [
      {
        uid: params.uid,
        username: cleanUsername,
        displayName: params.profile.displayName,
        avatarUrl: cleanAvatar,
        bio: params.profile.bio,
        cookScore: params.profile.cookScore,
        codingScore: params.profile.codingScore,
        controlScore: params.profile.controlScore,
        problemsToday: params.profile.problemsSolvedToday,
        githubCommitsWeek: params.profile.githubCommitsWeek,
        streakDays: params.profile.streakDays,
        distractionMinToday: sharedDistraction,
        rankDelta: 0,
        isCurrentUser: true,
        isVerifiedCompetitor: params.profile.codingScore > 0 && params.profile.cookScore > 0,
        dataSource: 'live',
      },
    ],
    feed: [],
    challenges: [],
  };
}

export async function joinSquadByCode(params: {
  uid: string;
  profile: CoderProfile;
  code: string;
  showUsageToSquad?: boolean;
}): Promise<{ ok: boolean; alreadyMember?: boolean; error?: string; squadName?: string; squadId?: string }> {
  const cleanCode = normalizeSquadInviteCode(params.code);
  if (cleanCode.startsWith('CBETA-')) {
    return {
      ok: false,
      error: 'That looks like a legacy beta access code. Enter a 4-16 character Squad Invite Code (for example COOK...) instead.',
    };
  }
  if (cleanCode.length < 4 || cleanCode.length > 16) {
    return {
      ok: false,
      error: 'Squad invite code must be 4-16 characters (letters, numbers, - or _).',
    };
  }

  const rateCheck = await enforceSquadInviteAttempt('join', params.code);
  if (!rateCheck.ok) {
    return { ok: false, error: rateCheck.error };
  }
  const effectiveCode = rateCheck.normalizedCode || cleanCode;

  const cleanAvatar = sanitizeAvatarUrl(params.profile.avatarUrl, true);
  const cleanUsername = sanitizeUsername(params.profile.username);
  const sharedDistraction = params.showUsageToSquad
    ? clampInt(params.profile.distractionMinutesToday, 0, 1440)
    : 0;

  try {
    // Clear any stale squadRef left behind if a squad owner removed this user previously
    const invitePreSnap = await getDoc(doc(db, 'squadInvites', effectiveCode));
    if (invitePreSnap.exists()) {
      const preSquadId = String(invitePreSnap.data().squadId || '').trim();
      if (preSquadId) {
        const [preMemberSnap, preRefSnap] = await Promise.all([
          getDoc(doc(db, 'squads', preSquadId, 'members', params.uid)).catch(() => null),
          getDoc(doc(db, 'users', params.uid, 'squadRefs', preSquadId)).catch(() => null),
        ]);
        if (preRefSnap?.exists() && (!preMemberSnap || !preMemberSnap.exists())) {
          await deleteDoc(doc(db, 'users', params.uid, 'squadRefs', preSquadId)).catch(() => {});
        }
      }
    }

    const joined = await runTransaction(db, async (tx) => {
      const inviteRef = doc(db, 'squadInvites', effectiveCode);
      const inviteSnap = await tx.get(inviteRef);
      if (!inviteSnap.exists()) {
        throw new InviteJoinError(
          'No squad found with that invite code. Check the characters or ask the owner for the latest code.'
        );
      }

      const inv = inviteSnap.data();
      if (inv.revoked === true) {
        throw new InviteJoinError(
          'This invitation code has been revoked. Ask the squad owner for the new code or invite link.'
        );
      }

      const squadId = String(inv.squadId || '').trim();
      const squadName = String(inv.squadName || 'Private Squad').trim().slice(0, 64) || 'Private Squad';
      if (!squadId) {
        throw new InviteJoinError('This invitation record is incomplete or expired.');
      }

      const memberRef = doc(db, 'squads', squadId, 'members', params.uid);
      const squadRefDoc = doc(db, 'users', params.uid, 'squadRefs', squadId);
      const [memberSnap, refSnap] = await Promise.all([tx.get(memberRef), tx.get(squadRefDoc)]);

      if (memberSnap.exists() && refSnap.exists()) {
        throw new InviteJoinError(`You are already a member of ${squadName}.`, {
          alreadyMember: true,
          squadId,
          squadName,
        });
      }

      if (!memberSnap.exists()) {
        tx.set(memberRef, {
          uid: params.uid,
          squadId,
          username: cleanUsername,
          avatarUrl: cleanAvatar,
          role: 'member',
          cookScore: clampInt(params.profile.cookScore, 0, 5000),
          codingScore: clampInt(params.profile.codingScore, 0, 5000),
          controlScore: clampInt(params.profile.controlScore, 0, 1500),
          problemsToday: clampInt(params.profile.problemsSolvedToday, 0, 250),
          distractionMinToday: sharedDistraction,
          joinedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const joinEventId = `join_${params.uid}_${Date.now().toString(36)}`;
        tx.set(doc(db, 'squads', squadId, 'feed', joinEventId), {
          uid: params.uid,
          squadId,
          username: cleanUsername,
          avatarUrl: cleanAvatar,
          actionText: 'entered the kitchen.',
          metricText: 'joined',
          type: 'challenge',
          createdAt: serverTimestamp(),
        });
      }

      tx.set(squadRefDoc, {
        uid: params.uid,
        squadId,
        squadName,
        inviteCode: effectiveCode,
        role: 'member',
        joinedAt: serverTimestamp(),
      });

      return { ok: true, squadId, squadName };
    });

    return joined;
  } catch (err) {
    if (err instanceof InviteJoinError) {
      return {
        ok: false,
        alreadyMember: err.alreadyMember,
        squadId: err.squadId,
        squadName: err.squadName,
        error: err.message,
      };
    }
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'permission-denied') {
      return {
        ok: false,
        error: 'Unable to join — verify your email first or ask the squad owner if this invite was revoked or replaced.',
      };
    }
    if (code === 'not-found') {
      return { ok: false, error: 'That squad no longer exists.' };
    }
    if (code === 'aborted' || code === 'failed-precondition') {
      return { ok: false, error: 'Squad state changed while joining. Please try again.' };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to join squad right now.',
    };
  }
}

export async function revokeSquadInviteCode(params: {
  uid: string;
  squadId: string;
}): Promise<{ ok: boolean; error?: string }> {
  const rateCheck = await enforceSquadInviteAttempt('revoke');
  if (!rateCheck.ok) {
    return { ok: false, error: rateCheck.error };
  }

  try {
    await runTransaction(db, async (tx) => {
      const squadRef = doc(db, 'squads', params.squadId);
      const squadSnap = await tx.get(squadRef);
      if (!squadSnap.exists()) {
        throw new InviteJoinError('Squad not found.');
      }
      const sq = squadSnap.data();
      if (sq.ownerId !== params.uid) {
        throw new InviteJoinError('Only the squad owner can revoke the invite code.');
      }
      const currentCode = typeof sq.inviteCode === 'string' ? sq.inviteCode : '';
      const inviteRef = currentCode ? doc(db, 'squadInvites', currentCode) : null;
      const inviteSnap = inviteRef ? await tx.get(inviteRef) : null;

      if (inviteRef && inviteSnap?.exists()) {
        tx.update(inviteRef, {
          revoked: true,
          updatedAt: serverTimestamp(),
        });
      }
      tx.update(squadRef, {
        inviteRevoked: true,
        updatedAt: serverTimestamp(),
      });
    });
    return { ok: true };
  } catch (err) {
    if (err instanceof InviteJoinError) {
      return { ok: false, error: err.message };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not revoke invitation code.',
    };
  }
}

export async function regenerateSquadInviteCode(params: {
  uid: string;
  squadId: string;
}): Promise<{ ok: boolean; inviteCode?: string; error?: string }> {
  const rateCheck = await enforceSquadInviteAttempt('regenerate');
  if (!rateCheck.ok) {
    return { ok: false, error: rateCheck.error };
  }

  const nextCode = await pickUnusedInviteCode();
  try {
    await runTransaction(db, async (tx) => {
      const squadRef = doc(db, 'squads', params.squadId);
      const ownerRefDoc = doc(db, 'users', params.uid, 'squadRefs', params.squadId);
      const newInviteRef = doc(db, 'squadInvites', nextCode);

      const [squadSnap, ownerRefSnap, newInviteSnap] = await Promise.all([
        tx.get(squadRef),
        tx.get(ownerRefDoc),
        tx.get(newInviteRef),
      ]);
      if (!squadSnap.exists()) {
        throw new InviteJoinError('Squad not found.');
      }
      const sq = squadSnap.data();
      if (sq.ownerId !== params.uid) {
        throw new InviteJoinError('Only the squad owner can regenerate the invite code.');
      }
      if (newInviteSnap.exists()) {
        throw new InviteJoinError('Please retry generating a fresh invite code.');
      }

      const oldCode = typeof sq.inviteCode === 'string' ? sq.inviteCode : '';
      const oldInviteRef = oldCode && oldCode !== nextCode ? doc(db, 'squadInvites', oldCode) : null;
      const oldInviteSnap = oldInviteRef ? await tx.get(oldInviteRef) : null;

      if (oldInviteRef && oldInviteSnap?.exists()) {
        tx.update(oldInviteRef, {
          revoked: true,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(newInviteRef, {
        squadId: params.squadId,
        squadName: String(sq.name || 'Private Squad').slice(0, 64),
        ownerId: params.uid,
        revoked: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(squadRef, {
        inviteCode: nextCode,
        inviteRevoked: false,
        updatedAt: serverTimestamp(),
      });

      if (ownerRefSnap.exists()) {
        tx.update(ownerRefDoc, {
          inviteCode: nextCode,
          squadName: String(sq.name || 'Private Squad').slice(0, 64),
        });
      }
    });
    return { ok: true, inviteCode: nextCode };
  } catch (err) {
    if (err instanceof InviteJoinError) {
      return { ok: false, error: err.message };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Could not regenerate invitation code.',
    };
  }
}

export function subscribeToActiveSquad(params: {
  uid: string;
  squadId: string;
  onPatch: (squadId: string, patch: Partial<SquadData>) => void;
  onRemoved?: (squadId: string) => void;
}): () => void {
  const { uid, squadId, onPatch, onRemoved } = params;

  const handleRemovedAccess = () => {
    void deleteDoc(doc(db, 'users', uid, 'squadRefs', squadId)).catch(() => {});
    onRemoved?.(squadId);
  };

  const unsubSquad = onSnapshot(
    doc(db, 'squads', squadId),
    (snap) => {
      if (!snap.exists()) {
        handleRemovedAccess();
        return;
      }
      const sData = snap.data();
      onPatch(squadId, {
        name: sData.name,
        description: sData.description ?? '',
        inviteCode: sData.inviteCode,
        inviteRevoked: Boolean(sData.inviteRevoked ?? false),
        ownerId: sData.ownerId,
      });
    },
    (err) => {
      if ((err as { code?: string })?.code === 'permission-denied') {
        handleRemovedAccess();
      }
    }
  );

  const unsubMembers = onSnapshot(
    query(collection(db, 'squads', squadId, 'members'), limit(25)),
    (snap) => {
      if (!snap.metadata.fromCache && !snap.docs.some((m) => m.id === uid)) {
        handleRemovedAccess();
        return;
      }
      const members: LeaderboardEntry[] = snap.docs.map((m) => {
        const md = m.data();
        const cookScore = Number(md.cookScore ?? 0);
        const codingScore = Number(md.codingScore ?? 0);
        return {
          uid: md.uid,
          username: md.username,
          displayName: md.username,
          avatarUrl: sanitizeAvatarUrl(md.avatarUrl ?? '', true),
          bio: 'Active squad member.',
          cookScore,
          codingScore,
          controlScore: Number(md.controlScore ?? 0),
          problemsToday: Number(md.problemsToday ?? 0),
          githubCommitsWeek: 0,
          streakDays: 0,
          distractionMinToday: Number(md.distractionMinToday ?? 0),
          rankDelta: 0,
          isCurrentUser: md.uid === uid,
          isVerifiedCompetitor: codingScore > 0 && cookScore > 0,
          dataSource: 'live',
        };
      });
      onPatch(squadId, { members });
    },
    (err) => {
      if ((err as { code?: string })?.code === 'permission-denied') {
        handleRemovedAccess();
      }
    }
  );

  const unsubFeed = onSnapshot(
    query(collection(db, 'squads', squadId, 'feed'), orderBy('createdAt', 'desc'), limit(20)),
    (snap) => {
      const feed: SquadFeedEvent[] = snap.docs.map((f) => {
        const fd = f.data();
        return {
          id: f.id,
          uid: fd.uid,
          username: fd.username,
          avatarUrl: sanitizeAvatarUrl(fd.avatarUrl ?? '', true),
          actionText: fd.actionText,
          metricText: fd.metricText ?? '',
          type: fd.type ?? 'solve',
          timeLabel: formatTimeAgo(fd.createdAt as Timestamp | undefined),
        };
      });
      onPatch(squadId, { feed });
    },
    () => {}
  );

  const unsubChallenges = onSnapshot(
    query(collection(db, 'squads', squadId, 'challenges'), orderBy('createdAt', 'desc'), limit(10)),
    (snap) => {
      const challenges: SquadChallenge[] = snap.docs.map((c) => {
        const cd = c.data();
        return {
          id: c.id,
          title: cd.title,
          metric: cd.metric,
          targetValue: Number(cd.targetValue ?? 10),
          currentValue: Number(cd.currentValue ?? 0),
          status: cd.status === 'completed' ? 'completed' : 'active',
          endsLabel: cd.status === 'completed' ? 'Done' : 'Active',
        };
      });
      onPatch(squadId, { challenges });
    },
    () => {}
  );

  return () => {
    unsubSquad();
    unsubMembers();
    unsubFeed();
    unsubChallenges();
  };
}

export async function leaveOrDisbandSquad(params: {
  uid: string;
  squadId: string;
  inviteCode: string;
  isOwner: boolean;
}): Promise<void> {
  const { uid, squadId, inviteCode, isOwner } = params;
  if (!isOwner) {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'squads', squadId, 'members', uid));
    batch.delete(doc(db, 'users', uid, 'squadRefs', squadId));
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `squads/${squadId}/members/${uid}`);
    }
    return;
  }

  try {
    if (inviteCode) {
      await deleteDoc(doc(db, 'squadInvites', inviteCode)).catch(() => {});
    }
    const membersSnap = await getDocs(query(collection(db, 'squads', squadId, 'members'), limit(50)));
    for (const m of membersSnap.docs) {
      await deleteDoc(m.ref).catch(() => {});
    }
    const feedSnap = await getDocs(query(collection(db, 'squads', squadId, 'feed'), limit(100)));
    for (const f of feedSnap.docs) {
      await deleteDoc(f.ref).catch(() => {});
    }
    const chalSnap = await getDocs(query(collection(db, 'squads', squadId, 'challenges'), limit(50)));
    for (const c of chalSnap.docs) {
      await deleteDoc(c.ref).catch(() => {});
    }
    await deleteDoc(doc(db, 'squads', squadId));
    await deleteDoc(doc(db, 'users', uid, 'squadRefs', squadId)).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `squads/${squadId}`);
  }
}

export async function removeSquadMember(params: {
  ownerUid: string;
  squadId: string;
  memberUid: string;
}): Promise<{ ok: boolean; error?: string }> {
  const { ownerUid, squadId, memberUid } = params;
  if (!memberUid || memberUid === ownerUid) {
    return { ok: false, error: 'Use Disband to leave a squad you own.' };
  }
  try {
    const squadSnap = await getDoc(doc(db, 'squads', squadId));
    if (!squadSnap.exists()) {
      return { ok: false, error: 'Squad not found.' };
    }
    if (squadSnap.data().ownerId !== ownerUid) {
      return { ok: false, error: 'Only the squad owner can remove members.' };
    }
    await deleteDoc(doc(db, 'squads', squadId, 'members', memberUid));
    return { ok: true };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'permission-denied') {
      return { ok: false, error: 'Only the squad owner can remove members.' };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to remove squad member.',
    };
  }
}

export async function postSquadFeedEvent(params: {
  squadId: string;
  uid: string;
  username: string;
  avatarUrl: string;
  actionText: string;
  metricText: string;
  type: SquadFeedEvent['type'];
}) {
  const id = `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  try {
    await setDoc(doc(db, 'squads', params.squadId, 'feed', id), {
      uid: params.uid,
      squadId: params.squadId,
      username: sanitizeUsername(params.username),
      avatarUrl: sanitizeAvatarUrl(params.avatarUrl, true),
      actionText: params.actionText.trim().slice(0, 140),
      metricText: params.metricText.trim().slice(0, 48),
      type: params.type,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `squads/${params.squadId}/feed/${id}`);
  }
}

export async function createSquadChallenge(params: {
  squadId: string;
  uid: string;
  title: string;
  metric: string;
  targetValue: number;
}) {
  const id = `ch_${Date.now().toString(36)}`;
  try {
    await setDoc(doc(db, 'squads', params.squadId, 'challenges', id), {
      squadId: params.squadId,
      creatorId: params.uid,
      title: params.title.trim().slice(0, 80),
      metric: params.metric.trim().slice(0, 32),
      targetValue: clampInt(params.targetValue, 1, 100000),
      currentValue: 0,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `squads/${params.squadId}/challenges/${id}`);
  }
}

export async function advanceSquadChallenge(params: {
  squadId: string;
  challengeId: string;
  nextValue: number;
  targetValue: number;
}) {
  const next = clampInt(params.nextValue, 0, 100000);
  const status = next >= params.targetValue ? 'completed' : 'active';
  try {
    await updateDoc(doc(db, 'squads', params.squadId, 'challenges', params.challengeId), {
      currentValue: next,
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `squads/${params.squadId}/challenges/${params.challengeId}`);
  }
}

export async function fetchPublicProfiles(): Promise<LeaderboardEntry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'profiles'), where('isPublic', '==', true), limit(25))
    );
    return snap.docs
      .map((d) => {
        const p = d.data();
        const cookScore = Number(p.cookScore ?? 0);
        const codingScore = Number(p.codingScore ?? 0);
        return {
          uid: p.uid,
          username: p.username,
          displayName: p.displayName,
          avatarUrl: sanitizeAvatarUrl(p.avatarUrl ?? '', true),
          bio: p.bio ?? '',
          cookScore,
          codingScore,
          controlScore: Number(p.controlScore ?? 0),
          problemsToday: Number(p.problemsSolvedToday ?? 0),
          githubCommitsWeek: Number(p.githubCommitsWeek ?? 0),
          streakDays: Number(p.streakDays ?? 0),
          distractionMinToday: Number(p.distractionMinutesToday ?? 0),
          rankDelta: 0,
          isVerifiedCompetitor: codingScore > 0 && cookScore > 0,
          dataSource: 'live' as const,
        };
      })
      .filter((entry) => entry.isVerifiedCompetitor);
  } catch {
    return [];
  }
}

export async function submitSafetyReport(uid: string, payload: SafetyReportPayload): Promise<void> {
  try {
    let token = await auth.currentUser?.getIdToken();
    if (token) {
      let checkRes = await fetch('/api/safety/report-check', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ kind: payload.kind }),
      });
      if (checkRes.status === 401 && auth.currentUser) {
        token = await auth.currentUser.getIdToken(true);
        checkRes = await fetch('/api/safety/report-check', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ kind: payload.kind }),
        });
      }
      if (!checkRes.ok) {
        const checkData = (await checkRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(checkData.error ?? 'Report rate limit reached. Please wait a few minutes.');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.toLowerCase().includes('report')) {
      throw err;
    }
    // Non-fatal fallback if offline; Firestore rules still validate the report document
  }

  const id = `rep_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const kind =
    payload.kind === 'user' ? 'user' : payload.kind === 'feature' ? 'feature' : 'bug';
  try {
    await setDoc(doc(db, 'reports', id), {
      reporterUid: uid,
      kind,
      targetUid: (payload.targetUid ?? '').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128),
      targetUsername: (payload.targetUsername ?? '').replace(/[^a-zA-Z0-9_.\-]/g, '').slice(0, 32),
      reason: payload.reason.trim().slice(0, 80) || 'General feedback',
      details: payload.details.trim().slice(0, 1000) || 'No details provided',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reports/${id}`);
  }
}

export async function saveLoreState(uid: string, state: LoreState): Promise<void> {
  const ref = doc(db, 'users', uid, 'lore', 'state');
  const sanitizeIds = (list: string[]) =>
    Array.from(
      new Set(list.filter((x) => typeof x === 'string' && /^[a-zA-Z0-9_\-]{1,64}$/.test(x)))
    ).slice(0, 24);

  const payload = {
    uid,
    toastStage: clampInt(state.toastStage, 0, 4),
    auraPoints: clampInt(state.auraPoints, 0, 500000),
    auraRank: (state.auraRank || 'Kitchen Ghost').trim().slice(0, 40) || 'Kitchen Ghost',
    shieldCharges: clampInt(state.shieldCharges, 0, 3),
    lastShieldUsedDate: (state.lastShieldUsedDate || '').trim().slice(0, 16),
    unlockedSkills: sanitizeIds(state.unlockedSkills),
    awardedMilestones: sanitizeIds(state.awardedMilestones),
    skillPointsSpent: clampInt(state.skillPointsSpent, 0, 500),
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const { uid: _u, ...updateFields } = payload;
      await updateDoc(ref, updateFields);
    } else {
      await setDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/lore/state`);
  }
}

export async function createCanonEvent(
  uid: string,
  event: Omit<CanonEvent, 'id' | 'uid' | 'createdAtMs'>
): Promise<CanonEvent> {
  const id = `ce_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const safeCat: CanonEventCategory = ['milestone', 'breakthrough', 'setback', 'clutch', 'pact'].includes(
    event.category
  )
    ? event.category
    : 'milestone';
  const cleanTitle = event.title.trim().slice(0, 80);
  const finalTitle = cleanTitle.length >= 2 ? cleanTitle : 'Kitchen Milestone';
  const cleanDesc = event.description.trim().slice(0, 240);
  const cleanDate = (event.dateKey || new Date().toISOString().slice(0, 10)).trim().slice(0, 16);
  const auraDelta = clampInt(event.auraDelta, -500, 2000);
  const cookScoreSnapshot = clampInt(event.cookScoreSnapshot, 0, 5000);

  try {
    await setDoc(doc(db, 'users', uid, 'canonEvents', id), {
      uid,
      title: finalTitle,
      description: cleanDesc,
      category: safeCat,
      auraDelta,
      cookScoreSnapshot,
      verified: Boolean(event.verified),
      dateKey: cleanDate,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/canonEvents/${id}`);
  }

  return {
    id,
    uid,
    title: finalTitle,
    description: cleanDesc,
    category: safeCat,
    auraDelta,
    cookScoreSnapshot,
    verified: Boolean(event.verified),
    dateKey: cleanDate,
    createdAtMs: Date.now(),
  };
}

export async function deleteAllUserData(uid: string): Promise<void> {
  const subcollections = [
    'platforms',
    'xpLedger',
    'focusSessions',
    'appUsage',
    'lore',
    'canonEvents',
  ] as const;

  for (const sub of subcollections) {
    const snap = await getDocs(query(collection(db, 'users', uid, sub), limit(200)));
    for (const d of snap.docs) {
      await deleteDoc(d.ref);
    }
  }

  const refSnap = await getDocs(query(collection(db, 'users', uid, 'squadRefs'), limit(50)));
  for (const refDoc of refSnap.docs) {
    const rd = refDoc.data();
    const squadId = typeof rd.squadId === 'string' ? rd.squadId : '';
    const inviteCode = typeof rd.inviteCode === 'string' ? rd.inviteCode : '';
    if (squadId) {
      try {
        const sSnap = await getDoc(doc(db, 'squads', squadId));
        const isOwner = sSnap.exists() && sSnap.data().ownerId === uid;
        if (isOwner) {
          if (inviteCode) {
            await deleteDoc(doc(db, 'squadInvites', inviteCode)).catch(() => {});
          }
          const membersSnap = await getDocs(query(collection(db, 'squads', squadId, 'members'), limit(50)));
          for (const m of membersSnap.docs) {
            await deleteDoc(m.ref).catch(() => {});
          }
          const feedSnap = await getDocs(query(collection(db, 'squads', squadId, 'feed'), limit(100)));
          for (const f of feedSnap.docs) {
            await deleteDoc(f.ref).catch(() => {});
          }
          const chalSnap = await getDocs(query(collection(db, 'squads', squadId, 'challenges'), limit(50)));
          for (const c of chalSnap.docs) {
            await deleteDoc(c.ref).catch(() => {});
          }
          await deleteDoc(doc(db, 'squads', squadId)).catch(() => {});
        } else {
          await deleteDoc(doc(db, 'squads', squadId, 'members', uid)).catch(() => {});
        }
      } catch {
        // Continue cleanup across squads
      }
    }
    await deleteDoc(refDoc.ref).catch(() => {});
  }

  await deleteDoc(doc(db, 'profiles', uid)).catch(() => {});
  await deleteDoc(doc(db, 'betaAdmissions', uid)).catch(() => {});
  await deleteDoc(doc(db, 'users', uid));
}

