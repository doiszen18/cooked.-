import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  EmailAuthProvider,
  deleteUser,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { Flame, Moon, Sun, Timer, Trophy, User as UserIcon, Users, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AuthScreen,
  OnboardingScreen,
  ProfileSetupScreen,
  SplashScreen,
  type ProfileSetupResult,
} from './components/AuthFlow';
import { FEATURE_FLAGS } from './config/featureFlags';
import { FriendProfileDrawer } from './components/FriendProfileDrawer';
import { KitchenView } from './components/KitchenView';
import { LegalModal } from './components/LegalModal';
import { LockInView } from './components/LockInView';
import { MotionPrefsProvider } from './components/MotionPrimitives';
import { OfflineBanner, SWUpdateToast } from './components/PWAControls';
import { ProfileView } from './components/ProfileView';
import { RankingsView } from './components/RankingsView';
import { SquadsView } from './components/SquadsView';
import {
  DEFAULT_LORE_STATE,
  evaluateLoreProgression,
  getShieldCooldownStatus,
  SAMPLE_DEMO_CANON_EVENTS,
  SAMPLE_DEMO_LORE_STATE,
  SKILL_NODE_MAP,
  checkSkillRequirements,
} from './data/loreData';
import {
  DEFAULT_ACCOUNT,
  DEFAULT_PROFILE,
  EMPTY_APP_USAGE,
  EMPTY_PLATFORMS,
  EMPTY_PROFILE,
  INITIAL_APP_USAGE,
  INITIAL_FOCUS_SESSIONS,
  INITIAL_PLATFORMS,
  SAMPLE_FRIENDS,
  SAMPLE_SQUAD,
  WEEKLY_ACTIVITY,
} from './data/sampleData';
import { auth, googleProvider } from './firebase';
import { useOnlineStatus, useServiceWorkerUpdate } from './hooks/usePWA';
import {
  advanceSquadChallenge,
  createCanonEvent,
  createEmptyXpLedger,
  createFirestoreSquad,
  createInitialUserRecords,
  createSquadChallenge,
  deleteAllUserData,
  fetchPublicProfiles,
  joinSquadByCode,
  leaveOrDisbandSquad,
  loadUserBundle,
  normalizeSquadInviteCode,
  postSquadFeedEvent,
  regenerateSquadInviteCode,
  removeSquadMember,
  revokeSquadInviteCode,
  saveAppUsageEntry,
  saveFocusSession,
  saveLoreState,
  savePlatformConnection,
  saveXpLedgerEntry,
  submitSafetyReport,
  subscribeToActiveSquad,
  syncProfileScoresToSquads,
  updateAccountPreferences,
  updateCoderProfile,
} from './services/firestoreService';
import type {
  ActivitySource,
  AppStage,
  AppTab,
  AppUsageEntry,
  CanonEvent,
  CanonEventCategory,
  ChallengeReceipt,
  CoderProfile,
  CookedMeterState,
  FocusSession,
  LeaderboardEntry,
  LegalPageId,
  LoreState,
  LoreTelemetryInput,
  PlatformConnection,
  PlatformDetails,
  PlatformId,
  SafetyReportPayload,
  SquadData,
  SubView,
  SyncAttestation,
  UserAccount,
  VerificationProof,
  WeeklyActivityPoint,
  XpLedgerEntry,
} from './types';

const LandingPage = lazy(() =>
  import('./components/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const PlatformsView = lazy(() =>
  import('./components/PlatformsView').then((m) => ({ default: m.PlatformsView }))
);
const DamageReportView = lazy(() =>
  import('./components/DamageReportView').then((m) => ({ default: m.DamageReportView }))
);
const ArenaView = lazy(() =>
  import('./components/ArenaView').then((m) => ({ default: m.ArenaView }))
);
const CookedWrappedView = lazy(() =>
  import('./components/CookedWrappedView').then((m) => ({ default: m.CookedWrappedView }))
);
const HungerGamesView = lazy(() =>
  import('./components/HungerGamesView').then((m) => ({ default: m.HungerGamesView }))
);
const ComebackHubView = lazy(() =>
  import('./components/ComebackHubView').then((m) => ({ default: m.ComebackHubView }))
);
const LoreHubView = lazy(() =>
  import('./components/LoreHubView').then((m) => ({ default: m.LoreHubView }))
);

function ViewFallback() {
  return (
    <div className="min-h-[40dvh] flex items-center justify-center text-xs font-mono-num text-[var(--text-secondary)]">
      Loading view...
    </div>
  );
}

function clearUserScopedStorage(uid?: string | null) {
  try {
    if (uid) {
      localStorage.removeItem(`cooked_arena_${uid}`);
      localStorage.removeItem(`cooked_rival_${uid}`);
      localStorage.removeItem(`cooked_dsa_${uid}`);
      localStorage.removeItem(`cooked_tax_half_${uid}`);
      localStorage.removeItem(`cooked_goals_${uid}`);
    }
    localStorage.removeItem('cooked_arena_demo_user');
    localStorage.removeItem('cooked_rival_demo_user');
    localStorage.removeItem('cooked_dsa_demo_user');
    localStorage.removeItem('cooked_lore_demo_user');
    localStorage.removeItem('cooked_canon_demo_user');
    localStorage.removeItem('cooked_tax_half_demo-user');
  } catch {
    // Ignore storage cleanup errors
  }
}

async function authedPost(url: string, body: unknown): Promise<Response> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified account to perform cloud operations.');
  }
  const postWithToken = (token: string) =>
    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });

  let idToken = await user.getIdToken();
  let res = await postWithToken(idToken);
  if (res.status === 401) {
    idToken = await user.getIdToken(true);
    res = await postWithToken(idToken);
  }
  return res;
}

function summarizePlatformXp(
  platforms: PlatformConnection[],
  xpLedger: Record<PlatformId, XpLedgerEntry>
): { verifiedPlatformXp: number; pendingPlatformXp: number } {
  let verifiedPlatformXp = 0;
  let pendingPlatformXp = 0;

  for (const p of platforms) {
    if (p.status !== 'connected') continue;
    const ledgerXp = xpLedger[p.platformId]?.awardedXp ?? 0;
    const isVerifiedSource =
      p.ownershipVerified && (p.activitySource === 'live' || p.activitySource === 'partial');
    if (isVerifiedSource) {
      verifiedPlatformXp += ledgerXp;
    } else if (p.activitySource === 'live' || p.activitySource === 'partial') {
      const potential =
        p.platformId === 'github'
          ? Math.min(800, p.commits * 15)
          : Math.min(1200, p.problemsSolved * 20);
      pendingPlatformXp += Math.max(0, potential);
    }
  }

  return { verifiedPlatformXp, pendingPlatformXp };
}

function computeVerifiedSignals(params: {
  platforms: PlatformConnection[];
  xpLedger: Record<PlatformId, XpLedgerEntry>;
  sessions: FocusSession[];
  appUsage: AppUsageEntry[];
  account: UserAccount;
  isDemoMode: boolean;
}) {
  const { verifiedPlatformXp, pendingPlatformXp } = summarizePlatformXp(
    params.platforms,
    params.xpLedger
  );
  const verifiedPlatforms = params.platforms.filter(
    (p) =>
      p.status === 'connected' &&
      p.ownershipVerified &&
      (p.activitySource === 'live' || p.activitySource === 'partial')
  );
  const verifiedPlatformsCount = verifiedPlatforms.length;
  const verifiedGh = verifiedPlatforms.find((p) => p.platformId === 'github' && p.activitySource === 'live');
  const verifiedCf = verifiedPlatforms.find((p) => p.platformId === 'codeforces');

  const verifiedCommitsWeek = verifiedGh ? verifiedGh.commits : 0;
  const verifiedProblemsToday = verifiedCf?.details?.solvedToday ?? 0;
  const verifiedProblemsTotal = verifiedPlatforms
    .filter((p) => p.platformId !== 'github')
    .reduce((acc, p) => acc + p.problemsSolved, 0);

  const now = new Date();
  const startOfTodayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const completedSessions = params.sessions.filter(
    (s) => s.status === 'completed' && s.completedMinutes > 0
  );
  const completedFocusTotalMin = completedSessions.reduce((sum, s) => sum + s.completedMinutes, 0);
  const completedFocusTodayMin = completedSessions
    .filter((s) => s.createdAtMs >= startOfTodayMs)
    .reduce((sum, s) => sum + s.completedMinutes, 0);

  const bestVerifiedPlatformStreak = Math.max(0, ...verifiedPlatforms.map((p) => p.streak));
  const verifiedStreakDays =
    bestVerifiedPlatformStreak > 0 ? bestVerifiedPlatformStreak : completedFocusTodayMin > 0 ? 1 : 0;

  const hasManualUsageLog = params.appUsage.some((a) => a.hasManualLog);
  const screenTimeAvailable = params.isDemoMode
    ? params.account.distractionTrackingEnabled
    : FEATURE_FLAGS.nativeAndroidUsageBridge ||
      (params.account.distractionTrackingEnabled && hasManualUsageLog);
  const controlSource: 'unknown' | 'self_reported' | 'verified_android' = !screenTimeAvailable
    ? 'unknown'
    : FEATURE_FLAGS.nativeAndroidUsageBridge
      ? 'verified_android'
      : 'self_reported';
  const distractionMinToday = screenTimeAvailable
    ? params.appUsage.reduce((acc, a) => acc + a.minutesToday, 0)
    : 0;

  return {
    verifiedPlatformXp,
    pendingPlatformXp,
    verifiedPlatformsCount,
    verifiedCommitsWeek,
    verifiedProblemsToday,
    verifiedProblemsTotal,
    completedFocusTotalMin,
    completedFocusTodayMin,
    verifiedStreakDays,
    screenTimeAvailable,
    controlSource,
    distractionMinToday,
    isVerifiedCompetitor: params.isDemoMode || verifiedPlatformsCount > 0,
  };
}

function getCookedMeterLabel(cookScore: number, distractionRatio: number): string {
  if (cookScore === 0) return distractionRatio > 1.35 ? 'Absolutely Cooked' : 'Cold Stove';
  if (distractionRatio > 1.35 || cookScore < 350) return 'Absolutely Cooked';
  if (cookScore < 650) return 'Simmering';
  if (cookScore < 950) return 'Cooking';
  return 'Head Chef Energy';
}

function computeLocalScores(params: {
  problemsToday: number;
  commitsWeek: number;
  focusMinToday: number;
  distractionMinToday: number;
  limitMin: number;
  distractionTrackingEnabled?: boolean;
  screenTimeAvailable?: boolean;
  controlSource?: 'unknown' | 'self_reported' | 'verified_android';
  verifiedPlatformXp?: number;
  pendingPlatformXp?: number;
}) {
  const verifiedXp = Math.max(0, Math.min(50000, Math.round(params.verifiedPlatformXp ?? 0)));
  const pendingXp = Math.max(0, Math.min(50000, Math.round(params.pendingPlatformXp ?? 0)));
  const screenTimeAvailable =
    params.screenTimeAvailable === true && params.distractionTrackingEnabled !== false;
  const controlStatus: 'unknown' | 'self_reported' | 'verified_android' = !screenTimeAvailable
    ? 'unknown'
    : params.controlSource === 'verified_android'
      ? 'verified_android'
      : 'self_reported';
  const distractionRatio = screenTimeAvailable
    ? params.distractionMinToday / Math.max(15, params.limitMin)
    : 0;

  const hasEarnedSignal =
    params.problemsToday > 0 ||
    params.commitsWeek > 0 ||
    params.focusMinToday > 0 ||
    verifiedXp > 0;

  if (!hasEarnedSignal) {
    return {
      codingScore: 0,
      controlScore: 0,
      cookScore: 0,
      cookedMeter: {
        score: 0,
        levelLabel: getCookedMeterLabel(0, distractionRatio),
        codingSharePct: 0,
        controlSharePct: 0,
        verifiedXp: 0,
        pendingXp,
        controlStatus,
      } satisfies CookedMeterState,
    };
  }

  const platformBonus = Math.min(1800, Math.round(verifiedXp * 0.6));
  const codingBase =
    params.problemsToday * 55 +
    params.commitsWeek * 8 +
    Math.round(params.focusMinToday * 1.1) +
    platformBonus;
  const codingScore = Math.max(0, Math.min(5000, codingBase));

  const controlScore = screenTimeAvailable
    ? Math.max(100, Math.min(1500, Math.round(980 - distractionRatio * 220)))
    : 0;

  const cookScore = Math.max(
    0,
    Math.min(5000, Math.round(codingScore * 0.58 + controlScore * 0.42))
  );
  const totalShare = Math.max(1, codingScore + controlScore);

  return {
    codingScore,
    controlScore,
    cookScore,
    cookedMeter: {
      score: cookScore,
      levelLabel: getCookedMeterLabel(cookScore, distractionRatio),
      codingSharePct: codingScore > 0 ? Math.round((codingScore / totalShare) * 100) : 0,
      controlSharePct: controlScore > 0 ? Math.round((controlScore / totalShare) * 100) : 0,
      verifiedXp,
      pendingXp,
      controlStatus,
    } satisfies CookedMeterState,
  };
}

async function computeScoresOnServer(
  params: {
    problemsToday: number;
    commitsWeek: number;
    focusMinToday: number;
    distractionMinToday: number;
    limitMin: number;
    distractionTrackingEnabled: boolean;
    screenTimeAvailable: boolean;
    controlSource: 'unknown' | 'self_reported' | 'verified_android';
    verifiedPlatformXp?: number;
    pendingPlatformXp?: number;
  },
  useServerEndpoint: boolean
) {
  if (useServerEndpoint && auth.currentUser?.emailVerified) {
    try {
      const res = await authedPost('/api/score/compute', params);
      if (res.status === 400) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error ?? 'Score metrics exceed allowed daily anti-cheat bounds.');
      }
      if (res.ok) {
        const data = (await res.json()) as {
          scores?: { codingScore: number; controlScore: number; cookScore: number };
          cookedMeter?: CookedMeterState;
        };
        if (data.scores) {
          return {
            ...data.scores,
            cookedMeter: data.cookedMeter ?? computeLocalScores(params).cookedMeter,
          };
        }
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('anti-cheat')) {
        throw err;
      }
      // Offline or transient network error falls back deterministically to identical local scoring formula
    }
  }
  const local = computeLocalScores(params);
  return {
    codingScore: local.codingScore,
    controlScore: local.controlScore,
    cookScore: local.cookScore,
    cookedMeter: local.cookedMeter,
  };
}

function buildRealWeeklyActivity(
  profile: CoderProfile,
  sessions: FocusSession[]
): WeeklyActivityPoint[] {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const now = new Date();
  const points: WeeklyActivityPoint[] = [];

  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const dayStart = d.getTime();
    const dayEnd = dayStart + 86400000;
    const dayFocus = sessions
      .filter((s) => s.status === 'completed' && s.createdAtMs >= dayStart && s.createdAtMs < dayEnd)
      .reduce((acc, s) => acc + s.completedMinutes, 0);

    const isToday = offset === 0;
    points.push({
      day: isToday ? 'Today' : days[d.getDay()],
      problems: isToday ? profile.problemsSolvedToday : 0,
      commits: isToday ? profile.githubCommitsWeek : 0,
      focusMin: isToday ? Math.max(profile.focusMinutesToday, dayFocus) : dayFocus,
      distractionMin: isToday ? profile.distractionMinutesToday : 0,
      cookScore: isToday ? profile.cookScore : dayFocus > 0 ? Math.min(1500, Math.round(dayFocus * 1.1 * 0.58)) : 0,
    });
  }
  return points;
}

function AppContent() {
  const isOnline = useOnlineStatus();
  const { needRefresh, updateServiceWorker, dismissRefresh } = useServiceWorkerUpdate();

  const [stage, setStage] = useState<AppStage>('splash');
  const [splashDone, setSplashDone] = useState(false);
  const [hasSeenOnboarding, setHasSeenOnboarding] = useState<boolean>(() => {
    try {
      return localStorage.getItem('cooked_onboarded') === '1';
    } catch {
      return false;
    }
  });

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [account, setAccount] = useState<UserAccount>(() => {
    try {
      const savedTheme = localStorage.getItem('cooked_theme');
      return {
        ...DEFAULT_ACCOUNT,
        theme: savedTheme === 'light' ? 'light' : 'dark',
      };
    } catch {
      return DEFAULT_ACCOUNT;
    }
  });
  const [profile, setProfile] = useState<CoderProfile>(EMPTY_PROFILE);
  const [platforms, setPlatforms] = useState<PlatformConnection[]>(EMPTY_PLATFORMS);
  const [xpLedger, setXpLedger] = useState<Record<PlatformId, XpLedgerEntry>>(createEmptyXpLedger);
  const [githubTokenConfigured, setGithubTokenConfigured] = useState<boolean>(false);
  const [serverCookedMeter, setServerCookedMeter] = useState<CookedMeterState | null>(null);
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [appUsage, setAppUsage] = useState<AppUsageEntry[]>(EMPTY_APP_USAGE);
  const [liveSquads, setLiveSquads] = useState<SquadData[]>([]);
  const [sampleSquad, setSampleSquad] = useState<SquadData>(SAMPLE_SQUAD);
  const [activeSquadId, setActiveSquadId] = useState<string>('');
  const [publicPlayers, setPublicPlayers] = useState<LeaderboardEntry[]>([]);
  const [loreState, setLoreState] = useState<LoreState>(DEFAULT_LORE_STATE);
  const [canonEvents, setCanonEvents] = useState<CanonEvent[]>([]);
  const [taxHalvedDate, setTaxHalvedDate] = useState<string>('');

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [subView, setSubView] = useState<SubView>('none');
  const [inspectedMember, setInspectedMember] = useState<LeaderboardEntry | null>(null);
  const [isLockInRunning, setIsLockInRunning] = useState(false);

  const [legalPage, setLegalPage] = useState<LegalPageId | null>(null);
  const [reportContext, setReportContext] = useState<{
    kind: 'bug' | 'user' | 'feature';
    targetUid?: string;
    targetUsername?: string;
  } | null>(null);

  // Ephemeral HMAC receipts & proofs kept in memory so Firestore schemas remain exact
  const challengeReceiptsRef = useRef<Map<PlatformId, ChallengeReceipt>>(new Map());
  const verificationProofsRef = useRef<Map<PlatformId, VerificationProof>>(new Map());
  const syncAttestationsRef = useRef<Map<PlatformId, SyncAttestation>>(new Map());

  // Apply ?tab= shortcut parameter from PWA shortcuts if present
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (tabParam && ['home', 'rankings', 'lockin', 'squads', 'profile'].includes(tabParam)) {
      setActiveTab(tabParam as AppTab);
      params.delete('tab');
      const nextSearch = params.toString();
      window.history.replaceState(
        {},
        '',
        nextSearch ? `${window.location.pathname}?${nextSearch}` : window.location.pathname
      );
    }
  }, []);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { githubTokenConfigured?: boolean } | null) => {
        if (d && typeof d.githubTokenConfigured === 'boolean') {
          setGithubTokenConfigured(d.githubTokenConfigured);
        }
      })
      .catch(() => {
        // Non-fatal offline
      });
  }, []);

  // Apply monochrome dark/light class to <html>
  useEffect(() => {
    const isDark = account.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('cooked_theme', account.theme);
    } catch {
      // Ignore storage failures
    }
  }, [account.theme]);

  // Keep robots directive noindex on authenticated/setup views and indexable on public landing
  useEffect(() => {
    let meta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'robots';
      document.head.appendChild(meta);
    }
    meta.content =
      stage === 'app' || stage === 'setup'
        ? 'noindex, nofollow'
        : 'index, follow';
  }, [stage]);

  const hydrateSignedInUser = useCallback(async (user: User) => {
    const bundle = await loadUserBundle(user.uid);
    if (bundle.account && bundle.profile) {
      const verified = computeVerifiedSignals({
        platforms: bundle.platforms,
        xpLedger: bundle.xpLedger,
        sessions: bundle.sessions,
        appUsage: bundle.appUsage,
        account: bundle.account,
        isDemoMode: false,
      });

      const expectedScores = computeLocalScores({
        problemsToday: verified.verifiedProblemsToday,
        commitsWeek: verified.verifiedCommitsWeek,
        focusMinToday: verified.completedFocusTodayMin,
        distractionMinToday: verified.distractionMinToday,
        limitMin: bundle.account.dailyDistractionLimitMin,
        distractionTrackingEnabled: bundle.account.distractionTrackingEnabled,
        screenTimeAvailable: verified.screenTimeAvailable,
        controlSource: verified.controlSource,
        verifiedPlatformXp: verified.verifiedPlatformXp,
        pendingPlatformXp: verified.pendingPlatformXp,
      });

      const reconciledProfile: CoderProfile = {
        ...bundle.profile,
        cookScore: expectedScores.cookScore,
        codingScore: expectedScores.codingScore,
        controlScore: expectedScores.controlScore,
        githubCommitsWeek: verified.verifiedCommitsWeek,
        focusMinutesToday: verified.completedFocusTodayMin,
        streakDays: verified.verifiedStreakDays,
        distractionMinutesToday: verified.screenTimeAvailable ? verified.distractionMinToday : 0,
      };

      const profileChanged =
        reconciledProfile.cookScore !== bundle.profile.cookScore ||
        reconciledProfile.codingScore !== bundle.profile.codingScore ||
        reconciledProfile.controlScore !== bundle.profile.controlScore ||
        reconciledProfile.githubCommitsWeek !== bundle.profile.githubCommitsWeek ||
        reconciledProfile.focusMinutesToday !== bundle.profile.focusMinutesToday ||
        reconciledProfile.streakDays !== bundle.profile.streakDays ||
        reconciledProfile.distractionMinutesToday !== bundle.profile.distractionMinutesToday;

      const verifiedLoreInput: LoreTelemetryInput = {
        verifiedXp: verified.verifiedPlatformXp,
        problemsTotal: reconciledProfile.problemsSolvedTotal,
        commitsWeek: verified.verifiedCommitsWeek,
        focusMinToday: verified.completedFocusTodayMin,
        completedFocusTotalMin: verified.completedFocusTotalMin,
        distractionMinToday: reconciledProfile.distractionMinutesToday,
        dailyLimitMin: bundle.account.dailyDistractionLimitMin,
        streakDays: verified.verifiedStreakDays,
        cookScore: reconciledProfile.cookScore,
        verifiedPlatformsCount: verified.verifiedPlatformsCount,
        verifiedProblemsTotal: verified.verifiedProblemsTotal,
        verifiedFocusMinToday: verified.completedFocusTodayMin,
        verifiedStreakDays: verified.verifiedStreakDays,
        screenTimeAvailable: verified.screenTimeAvailable,
      };

      const loreEvalResult = evaluateLoreProgression(verifiedLoreInput, bundle.loreState);
      const loreChanged =
        loreEvalResult.nextState.auraPoints !== bundle.loreState.auraPoints ||
        loreEvalResult.nextState.toastStage !== bundle.loreState.toastStage ||
        loreEvalResult.nextState.auraRank !== bundle.loreState.auraRank;

      if (profileChanged) {
        updateCoderProfile(user.uid, {
          cookScore: reconciledProfile.cookScore,
          codingScore: reconciledProfile.codingScore,
          controlScore: reconciledProfile.controlScore,
          githubCommitsWeek: reconciledProfile.githubCommitsWeek,
          focusMinutesToday: reconciledProfile.focusMinutesToday,
          streakDays: reconciledProfile.streakDays,
          distractionMinutesToday: reconciledProfile.distractionMinutesToday,
        }).catch(() => {});
        syncProfileScoresToSquads(
          user.uid,
          reconciledProfile,
          bundle.squads.map((s) => s.id),
          bundle.account.showUsageToSquad
        ).catch(() => {});
      }
      if (loreChanged) {
        saveLoreState(user.uid, loreEvalResult.nextState).catch(() => {});
      }

      setAccount(bundle.account);
      setProfile(reconciledProfile);
      setPlatforms(bundle.platforms);
      setServerCookedMeter(expectedScores.cookedMeter);
      verificationProofsRef.current.clear();
      for (const p of bundle.platforms) {
        if (p.ownershipVerified && p.details?.verificationProof) {
          verificationProofsRef.current.set(p.platformId, p.details.verificationProof);
        }
      }
      setXpLedger(bundle.xpLedger);
      setSessions(bundle.sessions);
      setAppUsage(bundle.appUsage);
      setLiveSquads(bundle.squads);
      setActiveSquadId(bundle.squads[0]?.id ?? '');
      setLoreState(loreEvalResult.nextState);
      setCanonEvents(bundle.canonEvents);
      try {
        setTaxHalvedDate(localStorage.getItem(`cooked_tax_half_${user.uid}`) ?? '');
      } catch {
        setTaxHalvedDate('');
      }
      const pub = FEATURE_FLAGS.publicGlobalLeaderboard ? await fetchPublicProfiles() : [];
      setPublicPlayers(pub);
      return true;
    }
    return false;
  }, []);

  // Auth listener & Firestore bundle loader
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user && user.emailVerified) {
        setIsDemoMode(false);
        try {
          const loaded = await hydrateSignedInUser(user);
          if (loaded) {
            setStage((prev) => (prev === 'splash' ? 'splash' : 'app'));
          } else {
            setStage((prev) => (prev === 'splash' ? 'splash' : 'setup'));
          }
        } catch {
          setActionError('Unable to load cloud profile. Check connection or refresh.');
        }
      }
      setAuthReady(true);
    });
    return unsub;
  }, [hydrateSignedInUser]);

  // Route out of splash once ready: authenticated users bypass landing animation directly into their dashboard
  useEffect(() => {
    if (!authReady) return;
    if (stage !== 'splash') return;

    if (isDemoMode) {
      setStage('app');
      return;
    }

    if (firebaseUser && firebaseUser.emailVerified) {
      if (profile.uid === firebaseUser.uid) {
        setStage('app');
      } else {
        setStage('setup');
      }
      return;
    }

    if (!splashDone) return;
    setStage('landing');
  }, [splashDone, authReady, stage, isDemoMode, firebaseUser, profile.uid]);

  // Capture ?invite=CODE URL param early so it survives auth and profile setup
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const invite = params.get('invite');
    if (invite) {
      const normalized = normalizeSquadInviteCode(invite);
      if (normalized) {
        try {
          sessionStorage.setItem('cooked_pending_squad_invite', normalized);
        } catch {
          // Ignore storage limitations
        }
      }
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  // Process pending ?invite=CODE once authenticated user reaches dashboard
  useEffect(() => {
    if (stage !== 'app' || isDemoMode || !firebaseUser?.emailVerified || profile.uid !== firebaseUser.uid) {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const urlInvite = params.get('invite');
    let pendingInvite = '';
    try {
      pendingInvite = sessionStorage.getItem('cooked_pending_squad_invite') ?? '';
    } catch {
      pendingInvite = '';
    }
    const rawInvite = urlInvite || pendingInvite;
    if (!rawInvite) return;

    if (urlInvite) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    try {
      sessionStorage.removeItem('cooked_pending_squad_invite');
    } catch {
      // Ignore
    }

    joinSquadByCode({
      uid: firebaseUser.uid,
      profile,
      code: rawInvite,
      showUsageToSquad: account.showUsageToSquad,
    })
      .then(async (res) => {
        if (res.ok || res.alreadyMember) {
          const refreshed = await loadUserBundle(firebaseUser.uid);
          setLiveSquads(refreshed.squads);
          if (res.squadId) {
            setActiveSquadId(res.squadId);
          } else if (refreshed.squads[0]) {
            setActiveSquadId(refreshed.squads[0].id);
          }
          setActiveTab('squads');
        } else if (res.error) {
          setActionError(res.error);
          setActiveTab('squads');
        }
      })
      .catch(() => {
        setActionError('Could not process squad invite link.');
      });
  }, [stage, isDemoMode, firebaseUser, profile, account.showUsageToSquad]);

  const blockedSet = useMemo(() => new Set(account.blockedUids ?? []), [account.blockedUids]);
  const mutedSet = useMemo(() => new Set(account.mutedUids ?? []), [account.mutedUids]);

  const verifiedSignals = useMemo(
    () =>
      computeVerifiedSignals({
        platforms,
        xpLedger,
        sessions,
        appUsage,
        account,
        isDemoMode,
      }),
    [platforms, xpLedger, sessions, appUsage, account, isDemoMode]
  );

  const currentUserEntry: LeaderboardEntry = useMemo(
    () => ({
      uid: profile.uid,
      username: profile.username,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      bio: profile.bio,
      cookScore: profile.cookScore,
      codingScore: profile.codingScore,
      controlScore: profile.controlScore,
      problemsToday: profile.problemsSolvedToday,
      githubCommitsWeek: profile.githubCommitsWeek,
      streakDays: profile.streakDays,
      distractionMinToday: account.showUsageToSquad ? profile.distractionMinutesToday : 0,
      rankDelta: 0,
      isCurrentUser: true,
      isVerifiedCompetitor: verifiedSignals.isVerifiedCompetitor,
      dataSource: isDemoMode ? 'sample' : 'live',
    }),
    [profile, isDemoMode, account.showUsageToSquad, verifiedSignals.isVerifiedCompetitor]
  );

  // Strictly isolate sample squad & sample friends to Demo Mode only; apply blocked & muted filters cleanly
  const squadsList: SquadData[] = useMemo(() => {
    const filterSquad = (sq: SquadData): SquadData =>
      blockedSet.size === 0 && mutedSet.size === 0
        ? sq
        : {
            ...sq,
            members: sq.members.filter((m) => m.uid === profile.uid || !blockedSet.has(m.uid)),
            feed: sq.feed.filter(
              (f) => f.uid === profile.uid || (!blockedSet.has(f.uid) && !mutedSet.has(f.uid))
            ),
          };

    if (!isDemoMode) {
      return liveSquads.map(filterSquad);
    }
    const sampleWithMe: SquadData = {
      ...sampleSquad,
      members: [
        currentUserEntry,
        ...sampleSquad.members.filter((m) => m.uid !== currentUserEntry.uid),
      ],
    };
    return [...liveSquads.map(filterSquad), sampleWithMe];
  }, [isDemoMode, liveSquads, sampleSquad, currentUserEntry, blockedSet, mutedSet, profile.uid]);

  const activeSquad: SquadData | null = useMemo(
    () => squadsList.find((s) => s.id === activeSquadId) ?? squadsList[0] ?? null,
    [squadsList, activeSquadId]
  );

  // Real-time sync for the currently active live squad so new members and feed events appear immediately
  const activeLiveSquadId =
    stage === 'app' && !isDemoMode && firebaseUser?.emailVerified && activeSquad && !activeSquad.isSample
      ? activeSquad.id
      : '';
  useEffect(() => {
    if (!activeLiveSquadId || !firebaseUser?.uid) return;
    return subscribeToActiveSquad({
      uid: firebaseUser.uid,
      squadId: activeLiveSquadId,
      onPatch: (squadId, patch) => {
        setLiveSquads((prev) =>
          prev.map((sq) => (sq.id === squadId ? { ...sq, ...patch } : sq))
        );
      },
      onRemoved: (squadId) => {
        setLiveSquads((prev) => prev.filter((sq) => sq.id !== squadId));
      },
    });
  }, [activeLiveSquadId, firebaseUser?.uid]);

  const rankingsEntries: LeaderboardEntry[] = useMemo(() => {
    if (isDemoMode) {
      if (activeSquad && !activeSquad.isSample && activeSquad.members.length > 0) {
        return activeSquad.members;
      }
      const merged = new Map<string, LeaderboardEntry>();
      merged.set(currentUserEntry.uid, currentUserEntry);
      for (const f of SAMPLE_FRIENDS) {
        if (!merged.has(f.uid)) merged.set(f.uid, f);
      }
      return Array.from(merged.values());
    }

    if (activeSquad && activeSquad.members.length > 0) {
      return activeSquad.members;
    }

    const merged = new Map<string, LeaderboardEntry>();
    merged.set(currentUserEntry.uid, currentUserEntry);
    for (const p of publicPlayers) {
      if (p.uid !== currentUserEntry.uid && !blockedSet.has(p.uid)) {
        merged.set(p.uid, p);
      }
    }
    return Array.from(merged.values());
  }, [isDemoMode, activeSquad, currentUserEntry, publicPlayers, blockedSet]);

  const hasRankedPeers = useMemo(() => {
    if (isDemoMode) return true;
    if (activeSquad && activeSquad.members.length > 1) return true;
    if (!account.ghostMode && account.publicProfile && rankingsEntries.length > 1) return true;
    return false;
  }, [isDemoMode, activeSquad, account.ghostMode, account.publicProfile, rankingsEntries.length]);

  const mySquadRank = useMemo(() => {
    const sorted = [...rankingsEntries].sort((a, b) => b.cookScore - a.cookScore);
    const idx = sorted.findIndex((e) => e.uid === profile.uid);
    return idx >= 0 ? idx + 1 : 1;
  }, [rankingsEntries, profile.uid]);

  const weeklyActivity = useMemo(() => {
    if (isDemoMode) return WEEKLY_ACTIVITY;
    return buildRealWeeklyActivity(profile, sessions);
  }, [isDemoMode, profile, sessions]);

  const cookedMeter: CookedMeterState = useMemo(() => {
    if (serverCookedMeter && serverCookedMeter.score === profile.cookScore) {
      return {
        ...serverCookedMeter,
        verifiedXp: verifiedSignals.verifiedPlatformXp,
        pendingXp: verifiedSignals.pendingPlatformXp,
        controlStatus: verifiedSignals.controlSource,
      };
    }
    return computeLocalScores({
      problemsToday: isDemoMode ? profile.problemsSolvedToday : verifiedSignals.verifiedProblemsToday,
      commitsWeek: isDemoMode ? profile.githubCommitsWeek : verifiedSignals.verifiedCommitsWeek,
      focusMinToday: isDemoMode ? profile.focusMinutesToday : verifiedSignals.completedFocusTodayMin,
      distractionMinToday: isDemoMode ? profile.distractionMinutesToday : verifiedSignals.distractionMinToday,
      limitMin: account.dailyDistractionLimitMin,
      distractionTrackingEnabled: account.distractionTrackingEnabled,
      screenTimeAvailable: verifiedSignals.screenTimeAvailable,
      controlSource: verifiedSignals.controlSource,
      verifiedPlatformXp: verifiedSignals.verifiedPlatformXp,
      pendingPlatformXp: verifiedSignals.pendingPlatformXp,
    }).cookedMeter;
  }, [
    isDemoMode,
    verifiedSignals,
    serverCookedMeter,
    profile,
    account.dailyDistractionLimitMin,
    account.distractionTrackingEnabled,
  ]);

  const loreTelemetry: LoreTelemetryInput = useMemo(() => {
    if (isDemoMode) {
      return {
        verifiedXp: verifiedSignals.verifiedPlatformXp,
        problemsTotal: profile.problemsSolvedTotal,
        commitsWeek: profile.githubCommitsWeek,
        focusMinToday: profile.focusMinutesToday,
        completedFocusTotalMin: verifiedSignals.completedFocusTotalMin,
        distractionMinToday: profile.distractionMinutesToday,
        dailyLimitMin: account.dailyDistractionLimitMin,
        streakDays: profile.streakDays,
        cookScore: profile.cookScore,
        verifiedPlatformsCount: verifiedSignals.verifiedPlatformsCount,
        verifiedProblemsTotal: profile.problemsSolvedTotal,
        verifiedFocusMinToday: profile.focusMinutesToday,
        verifiedStreakDays: profile.streakDays,
        screenTimeAvailable: verifiedSignals.screenTimeAvailable,
      };
    }

    return {
      verifiedXp: verifiedSignals.verifiedPlatformXp,
      problemsTotal: profile.problemsSolvedTotal,
      commitsWeek: verifiedSignals.verifiedCommitsWeek,
      focusMinToday: verifiedSignals.completedFocusTodayMin,
      completedFocusTotalMin: verifiedSignals.completedFocusTotalMin,
      distractionMinToday: verifiedSignals.distractionMinToday,
      dailyLimitMin: account.dailyDistractionLimitMin,
      streakDays: verifiedSignals.verifiedStreakDays,
      cookScore: profile.cookScore,
      verifiedPlatformsCount: verifiedSignals.verifiedPlatformsCount,
      verifiedProblemsTotal: verifiedSignals.verifiedProblemsTotal,
      verifiedFocusMinToday: verifiedSignals.completedFocusTodayMin,
      verifiedStreakDays: verifiedSignals.verifiedStreakDays,
      screenTimeAvailable: verifiedSignals.screenTimeAvailable,
    };
  }, [isDemoMode, verifiedSignals, profile, account.dailyDistractionLimitMin]);

  const loreEval = useMemo(
    () => evaluateLoreProgression(loreTelemetry, loreState),
    [loreTelemetry, loreState]
  );

  const todayKey = new Date().toISOString().slice(0, 10);
  const taxHalvedToday = taxHalvedDate === todayKey;

  const persistDemoLore = useCallback((nextLore: LoreState, nextEvents: CanonEvent[]) => {
    try {
      localStorage.setItem('cooked_lore_demo_user', JSON.stringify(nextLore));
      localStorage.setItem('cooked_canon_demo_user', JSON.stringify(nextEvents.slice(0, 25)));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleSyncLore = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (isDemoMode) {
      const res = evaluateLoreProgression(loreTelemetry, loreState);
      const newEvents: CanonEvent[] = res.newlyTriggeredMilestones.map((m, idx) => ({
        id: `ce_demo_${Date.now().toString(36)}_${idx}`,
        uid: 'demo-user',
        title: m.title,
        description: m.description,
        category: m.category,
        auraDelta: m.auraBonus,
        cookScoreSnapshot: loreTelemetry.cookScore,
        verified: true,
        dateKey: todayKey,
        createdAtMs: Date.now(),
      }));
      const mergedEvents = [...newEvents, ...canonEvents].slice(0, 25);
      setLoreState(res.nextState);
      setCanonEvents(mergedEvents);
      persistDemoLore(res.nextState, mergedEvents);
      return {
        ok: true,
        message:
          newEvents.length > 0
            ? `Synced ${res.nextState.auraPoints} Aura · Unlocked ${newEvents.length} milestone(s).`
            : `Synced ${res.nextState.auraPoints} Aura · Stage ${res.nextState.toastStage} (${res.nextState.auraRank}).`,
      };
    }

    if (!firebaseUser?.emailVerified) {
      return { ok: false, message: 'Sign in with a verified account to sync Lore.' };
    }

    try {
      const res = await authedPost('/api/lore/compute', {
        telemetry: loreTelemetry,
        loreState,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        loreState?: LoreState;
        newCanonEvents?: Array<Omit<CanonEvent, 'id' | 'uid' | 'createdAtMs'>>;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.loreState) {
        return { ok: false, message: data.error ?? 'Unable to compute Lore progression.' };
      }

      await saveLoreState(firebaseUser.uid, data.loreState);
      const createdEvents: CanonEvent[] = [];
      for (const ev of data.newCanonEvents ?? []) {
        const saved = await createCanonEvent(firebaseUser.uid, ev);
        createdEvents.push(saved);
      }

      setLoreState(data.loreState);
      if (createdEvents.length > 0) {
        setCanonEvents((prev) => [...createdEvents, ...prev].slice(0, 25));
      }
      return {
        ok: true,
        message:
          createdEvents.length > 0
            ? `Synced ${data.loreState.auraPoints} Aura · Unlocked ${createdEvents.length} Canon milestone(s).`
            : `Synced ${data.loreState.auraPoints} Aura · Stage ${data.loreState.toastStage} (${data.loreState.auraRank}).`,
      };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Lore sync failed.' };
    }
  }, [isDemoMode, firebaseUser, loreTelemetry, loreState, canonEvents, todayKey, persistDemoLore]);

  const loreAutoSyncRef = useRef(false);
  useEffect(() => {
    if (stage !== 'app') return;
    if (!isDemoMode && !firebaseUser?.emailVerified) return;
    const needsSync =
      loreEval.newlyTriggeredMilestones.length > 0 ||
      loreEval.nextState.auraPoints !== loreState.auraPoints ||
      loreEval.nextState.toastStage !== loreState.toastStage ||
      loreEval.nextState.shieldCharges !== loreState.shieldCharges;
    if (!needsSync || loreAutoSyncRef.current) return;

    const timer = window.setTimeout(() => {
      loreAutoSyncRef.current = true;
      void handleSyncLore().finally(() => {
        loreAutoSyncRef.current = false;
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [stage, isDemoMode, firebaseUser, loreEval, loreState, handleSyncLore]);

  const handleUnlockSkill = useCallback(
    async (skillId: string): Promise<{ ok: boolean; message: string }> => {
      if (isDemoMode) {
        const node = SKILL_NODE_MAP.get(skillId);
        if (!node) return { ok: false, message: 'Unknown skill node.' };
        if (loreState.unlockedSkills.includes(skillId)) {
          return { ok: false, message: 'Skill already unlocked.' };
        }
        const prereqMissing = node.prereqs.find((p) => !loreState.unlockedSkills.includes(p));
        if (prereqMissing) {
          return { ok: false, message: 'Unlock previous tier first.' };
        }
        const check = checkSkillRequirements(node.requirement, loreTelemetry);
        if (!check.met) {
          return { ok: false, message: check.unmetReasons[0] ?? 'Requirement not met.' };
        }
        if (loreEval.availableSkillPoints < node.spCost) {
          return { ok: false, message: `Need ${node.spCost} SP.` };
        }
        const withSkill: LoreState = {
          ...loreEval.nextState,
          unlockedSkills: [...loreEval.nextState.unlockedSkills, node.id],
          shieldCharges:
            node.id === 'ctrl_3'
              ? Math.min(3, loreEval.nextState.shieldCharges + 1)
              : loreEval.nextState.shieldCharges,
        };
        const after = evaluateLoreProgression(loreTelemetry, withSkill);
        const ev: CanonEvent = {
          id: `ce_demo_${Date.now().toString(36)}`,
          uid: 'demo-user',
          title: `Unlocked ${node.title}`,
          description: `${node.perkLabel} — ${node.requirementLabel}`,
          category: 'breakthrough',
          auraDelta: node.auraBonus,
          cookScoreSnapshot: loreTelemetry.cookScore,
          verified: true,
          dateKey: todayKey,
          createdAtMs: Date.now(),
        };
        const mergedEvents = [ev, ...canonEvents].slice(0, 25);
        setLoreState(after.nextState);
        setCanonEvents(mergedEvents);
        persistDemoLore(after.nextState, mergedEvents);
        return { ok: true, message: `Unlocked ${node.title} (+${node.auraBonus} Aura).` };
      }

      if (!firebaseUser?.emailVerified) {
        return { ok: false, message: 'Sign in with a verified account to unlock skill nodes.' };
      }

      try {
        const res = await authedPost('/api/lore/skill/unlock', {
          skillId,
          telemetry: loreTelemetry,
          loreState,
        });
        const data = (await res.json()) as {
          ok?: boolean;
          loreState?: LoreState;
          unlockedNode?: { title: string; auraBonus: number };
          newCanonEvents?: Array<Omit<CanonEvent, 'id' | 'uid' | 'createdAtMs'>>;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.loreState) {
          return { ok: false, message: data.error ?? 'Skill unlock rejected.' };
        }

        await saveLoreState(firebaseUser.uid, data.loreState);
        const created: CanonEvent[] = [];
        for (const ev of data.newCanonEvents ?? []) {
          created.push(await createCanonEvent(firebaseUser.uid, ev));
        }
        setLoreState(data.loreState);
        if (created.length > 0) {
          setCanonEvents((prev) => [...created, ...prev].slice(0, 25));
        }
        return {
          ok: true,
          message: data.unlockedNode
            ? `Unlocked ${data.unlockedNode.title} (+${data.unlockedNode.auraBonus} Aura).`
            : 'Skill node unlocked.',
        };
      } catch (err) {
        return { ok: false, message: err instanceof Error ? err.message : 'Skill unlock failed.' };
      }
    },
    [isDemoMode, firebaseUser, loreTelemetry, loreState, loreEval, canonEvents, todayKey, persistDemoLore]
  );

  const handleActivatePlotArmour = useCallback(
    async (mode: 'streak_shield' | 'tax_half'): Promise<{ ok: boolean; message: string }> => {
      if (isDemoMode) {
        if (loreState.shieldCharges < 1) {
          return { ok: false, message: 'No Plot Armour charges available.' };
        }
        const cooldown = getShieldCooldownStatus(loreState.lastShieldUsedDate, todayKey);
        if (cooldown.onCooldown) {
          return { ok: false, message: `Cooldown active (${cooldown.daysRemaining}d remaining).` };
        }
        const nextLore: LoreState = {
          ...loreState,
          shieldCharges: Math.max(0, loreState.shieldCharges - 1),
          lastShieldUsedDate: todayKey,
        };
        const ev: CanonEvent = {
          id: `ce_demo_${Date.now().toString(36)}`,
          uid: 'demo-user',
          title:
            mode === 'streak_shield'
              ? 'Plot Armour: Streak Shielded'
              : 'Plot Armour: Brainrot Tax Halved',
          description:
            mode === 'streak_shield'
              ? 'Deployed 1 shield charge to protect consistency streak without fake XP.'
              : 'Deployed 1 shield charge to cut today’s owed Brainrot Tax debt by 50%.',
          category: 'clutch',
          auraDelta: 0,
          cookScoreSnapshot: loreTelemetry.cookScore,
          verified: true,
          dateKey: todayKey,
          createdAtMs: Date.now(),
        };
        const mergedEvents = [ev, ...canonEvents].slice(0, 25);
        setLoreState(nextLore);
        setCanonEvents(mergedEvents);
        persistDemoLore(nextLore, mergedEvents);
        if (mode === 'tax_half') {
          setTaxHalvedDate(todayKey);
          try {
            localStorage.setItem('cooked_tax_half_demo-user', todayKey);
          } catch {
            // Ignore
          }
        }
        return { ok: true, message: ev.title };
      }

      if (!firebaseUser?.emailVerified) {
        return { ok: false, message: 'Sign in with a verified account to deploy Plot Armour.' };
      }

      try {
        const res = await authedPost('/api/lore/plot-armour/activate', {
          mode,
          telemetry: loreTelemetry,
          loreState,
        });
        const data = (await res.json()) as {
          ok?: boolean;
          todayDate?: string;
          loreState?: LoreState;
          canonEvent?: Omit<CanonEvent, 'id' | 'uid' | 'createdAtMs'>;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.loreState) {
          return { ok: false, message: data.error ?? 'Plot Armour activation failed.' };
        }

        await saveLoreState(firebaseUser.uid, data.loreState);
        setLoreState(data.loreState);
        if (data.canonEvent) {
          const saved = await createCanonEvent(firebaseUser.uid, data.canonEvent);
          setCanonEvents((prev) => [saved, ...prev].slice(0, 25));
        }
        if (mode === 'tax_half' && data.todayDate) {
          setTaxHalvedDate(data.todayDate);
          try {
            localStorage.setItem(`cooked_tax_half_${firebaseUser.uid}`, data.todayDate);
          } catch {
            // Ignore
          }
        }
        return {
          ok: true,
          message: data.canonEvent?.title ?? 'Plot Armour activated.',
        };
      } catch (err) {
        return { ok: false, message: err instanceof Error ? err.message : 'Plot Armour request failed.' };
      }
    },
    [isDemoMode, firebaseUser, loreTelemetry, loreState, canonEvents, todayKey, persistDemoLore]
  );

  const handleLogCanonEvent = useCallback(
    async (input: {
      title: string;
      category: CanonEventCategory;
      description: string;
    }): Promise<{ ok: boolean; message: string }> => {
      const payload = {
        title: input.title,
        category: input.category,
        description: input.description,
        auraDelta: 0,
        cookScoreSnapshot: profile.cookScore,
        verified: false,
        dateKey: todayKey,
      };
      if (isDemoMode) {
        const ev: CanonEvent = {
          id: `ce_demo_${Date.now().toString(36)}`,
          uid: 'demo-user',
          ...payload,
          createdAtMs: Date.now(),
        };
        const merged = [ev, ...canonEvents].slice(0, 25);
        setCanonEvents(merged);
        persistDemoLore(loreState, merged);
        return { ok: true, message: 'Saved personal Canon Event to sample chronicle.' };
      }
      if (!firebaseUser?.emailVerified) {
        return { ok: false, message: 'Sign in with a verified account to save Canon Events.' };
      }
      try {
        const saved = await createCanonEvent(firebaseUser.uid, payload);
        setCanonEvents((prev) => [saved, ...prev].slice(0, 25));
        return { ok: true, message: 'Saved Canon Event to Firestore.' };
      } catch {
        return { ok: false, message: 'Failed to save Canon Event.' };
      }
    },
    [isDemoMode, firebaseUser, profile.cookScore, todayKey, canonEvents, loreState, persistDemoLore]
  );

  const handleOnboardingComplete = () => {
    try {
      localStorage.setItem('cooked_onboarded', '1');
    } catch {
      // Ignore
    }
    setHasSeenOnboarding(true);
    setStage('auth');
  };

  const handleEnterDemoMode = () => {
    setActionError(null);
    setIsDemoMode(true);
    setAccount((prev) => ({ ...DEFAULT_ACCOUNT, theme: prev.theme }));
    setProfile(DEFAULT_PROFILE);
    setPlatforms(INITIAL_PLATFORMS);
    setXpLedger(createEmptyXpLedger());
    setServerCookedMeter(null);
    setSessions(INITIAL_FOCUS_SESSIONS);
    setAppUsage(INITIAL_APP_USAGE);
    setLiveSquads([]);
    setActiveSquadId(SAMPLE_SQUAD.id);
    try {
      const savedLore = localStorage.getItem('cooked_lore_demo_user');
      const savedCanon = localStorage.getItem('cooked_canon_demo_user');
      const savedTax = localStorage.getItem('cooked_tax_half_demo-user');
      setLoreState(savedLore ? (JSON.parse(savedLore) as LoreState) : SAMPLE_DEMO_LORE_STATE);
      setCanonEvents(savedCanon ? (JSON.parse(savedCanon) as CanonEvent[]) : SAMPLE_DEMO_CANON_EVENTS);
      setTaxHalvedDate(savedTax ?? '');
    } catch {
      setLoreState(SAMPLE_DEMO_LORE_STATE);
      setCanonEvents(SAMPLE_DEMO_CANON_EVENTS);
      setTaxHalvedDate('');
    }
    setStage('app');
  };

  const handleProfileSetupSubmit = async (data: ProfileSetupResult) => {
    if (!firebaseUser) return;
    setActionError(null);
    const created = await createInitialUserRecords({
      uid: firebaseUser.uid,
      email: firebaseUser.email ?? 'user@cooked.club',
      username: data.username,
      displayName: data.displayName,
      bio: data.bio,
      avatarUrl: data.avatarUrl,
      dailyDistractionLimitMin: data.dailyDistractionLimitMin,
      privacyPrefs: data.privacyPrefs,
    });
    if (!data.notifySarcastic) {
      await updateAccountPreferences(firebaseUser.uid, { notifySarcastic: false });
      created.account.notifySarcastic = false;
    }
    try {
      localStorage.setItem(
        `cooked_goals_${firebaseUser.uid}`,
        JSON.stringify({
          dailyProblemGoal: data.dailyProblemGoal,
          dailyFocusGoalMin: data.dailyFocusGoalMin,
        })
      );
    } catch {
      // Non-fatal local preference save
    }

    let initialPlatforms = EMPTY_PLATFORMS;
    const starterEntries = (
      [
        ['github', data.starterHandles.github],
        ['codeforces', data.starterHandles.codeforces],
        ['leetcode', data.starterHandles.leetcode],
      ] as Array<[PlatformId, string | undefined]>
    ).filter((entry): entry is [PlatformId, string] => Boolean(entry[1]));

    if (starterEntries.length > 0 && firebaseUser.emailVerified) {
      const syncedMap = new Map<PlatformId, PlatformConnection>();
      await Promise.all(
        starterEntries.map(async ([pid, handle]) => {
          try {
            const res = await authedPost('/api/sync-platform', { platformId: pid, handle });
            if (!res.ok) return;
            const payload = (await res.json()) as {
              verified?: boolean;
              activitySource?: ActivitySource;
              note?: string;
              stats?: { problemsSolved: number; streak: number; rating: number; commits: number };
              details?: PlatformDetails;
              syncAttestation?: SyncAttestation;
            };
            if (!payload.verified || !payload.stats) return;
            if (payload.syncAttestation) {
              syncAttestationsRef.current.set(pid, payload.syncAttestation);
            }
            const base = EMPTY_PLATFORMS.find((p) => p.platformId === pid)!;
            const actSrc: ActivitySource = payload.activitySource ?? 'live';
            const conn: PlatformConnection = {
              ...base,
              handle,
              status: 'connected',
              verified: false,
              ownershipVerified: false,
              verificationToken: '',
              dataSource: 'live',
              activitySource: actSrc,
              statusMessage: (payload.note ?? payload.details?.limitations ?? '').slice(0, 240),
              xpAwarded: 0,
              problemsSolved: payload.stats.problemsSolved,
              streak: payload.stats.streak,
              rating: payload.stats.rating,
              commits: payload.stats.commits,
              lastSyncedLabel: 'Just now',
              metricLabel:
                pid === 'github'
                  ? `${payload.stats.commits} commits / wk`
                  : pid === 'codeforces'
                    ? `${payload.stats.rating} rating`
                    : `${payload.stats.problemsSolved} solved`,
              details: payload.details,
            };
            syncedMap.set(pid, conn);
            await savePlatformConnection(firebaseUser.uid, conn);
          } catch {
            // Non-blocking during initial onboarding; users can retry inside Platforms
          }
        })
      );
      if (syncedMap.size > 0) {
        initialPlatforms = EMPTY_PLATFORMS.map((p) => syncedMap.get(p.platformId) ?? p);
      }
    }

    let initialSquads: SquadData[] = [];
    if (data.squadAction?.mode === 'create') {
      try {
        const sq = await createFirestoreSquad({
          uid: firebaseUser.uid,
          profile: created.profile,
          name: data.squadAction.name,
          description: data.squadAction.description,
          showUsageToSquad: created.account.showUsageToSquad,
        });
        initialSquads = [sq];
      } catch {
        setActionError('Profile created, but starter squad creation failed.');
      }
    } else if (data.squadAction?.mode === 'join') {
      try {
        try {
          sessionStorage.removeItem('cooked_pending_squad_invite');
        } catch {
          // Ignore
        }
        const joinRes = await joinSquadByCode({
          uid: firebaseUser.uid,
          profile: created.profile,
          code: data.squadAction.code,
          showUsageToSquad: created.account.showUsageToSquad,
        });
        if (joinRes.ok || joinRes.alreadyMember) {
          const refreshed = await loadUserBundle(firebaseUser.uid);
          initialSquads = refreshed.squads;
        } else if (joinRes.error) {
          setActionError(joinRes.error);
        }
      } catch {
        setActionError('Profile created, but starter squad invite could not be joined.');
      }
    } else {
      try {
        sessionStorage.removeItem('cooked_pending_squad_invite');
      } catch {
        // Ignore
      }
    }

    setAccount((prev) => ({ ...created.account, theme: prev.theme }));
    setProfile(created.profile);
    setPlatforms(initialPlatforms);
    setXpLedger(createEmptyXpLedger());
    setServerCookedMeter(null);
    setSessions([]);
    setAppUsage(EMPTY_APP_USAGE);
    setLiveSquads(initialSquads);
    setActiveSquadId(initialSquads[0]?.id ?? '');
    setLoreState({ ...DEFAULT_LORE_STATE, uid: firebaseUser.uid });
    setCanonEvents([]);
    setTaxHalvedDate('');
    const pub = FEATURE_FLAGS.publicGlobalLeaderboard ? await fetchPublicProfiles() : [];
    setPublicPlayers(pub);
    setStage('app');
  };

  const handleUpdateProfile = useCallback(
    async (patch: Partial<CoderProfile>) => {
      const nextProfile = { ...profile, ...patch };
      setProfile(nextProfile);
      setLiveSquads((prev) =>
        prev.map((sq) => ({
          ...sq,
          members: sq.members.map((m) =>
            m.uid === nextProfile.uid
              ? {
                  ...m,
                  username: nextProfile.username,
                  avatarUrl: nextProfile.avatarUrl,
                  cookScore: nextProfile.cookScore,
                  codingScore: nextProfile.codingScore,
                  controlScore: nextProfile.controlScore,
                  problemsToday: nextProfile.problemsSolvedToday,
                  distractionMinToday: account.showUsageToSquad ? nextProfile.distractionMinutesToday : 0,
                }
              : m
          ),
        }))
      );

      if (!isDemoMode && firebaseUser?.emailVerified) {
        try {
          await updateCoderProfile(firebaseUser.uid, patch);
          await syncProfileScoresToSquads(
            firebaseUser.uid,
            nextProfile,
            liveSquads.map((s) => s.id),
            account.showUsageToSquad
          );
        } catch {
          setActionError('Failed to sync profile update to Firestore.');
        }
      }
    },
    [profile, account.showUsageToSquad, isDemoMode, firebaseUser, liveSquads]
  );

  const handleUpdateAccount = useCallback(
    async (patch: Partial<UserAccount>) => {
      const nextGhost = patch.ghostMode !== undefined ? patch.ghostMode : Boolean(account.ghostMode);
      const nextPublic = patch.publicProfile !== undefined ? patch.publicProfile : account.publicProfile;
      const effectivePublic = !nextGhost && nextPublic;
      const nextShowUsage =
        patch.showUsageToSquad !== undefined ? patch.showUsageToSquad : account.showUsageToSquad;

      setAccount((prev) => ({ ...prev, ...patch }));
      if (patch.showUsageToSquad !== undefined) {
        setLiveSquads((prev) =>
          prev.map((sq) => ({
            ...sq,
            members: sq.members.map((m) =>
              m.uid === profile.uid
                ? {
                    ...m,
                    distractionMinToday: nextShowUsage ? profile.distractionMinutesToday : 0,
                  }
                : m
            ),
          }))
        );
      }

      const nextTrackingEnabled =
        patch.distractionTrackingEnabled !== undefined
          ? patch.distractionTrackingEnabled
          : account.distractionTrackingEnabled;
      const nextLimitMin =
        patch.dailyDistractionLimitMin !== undefined
          ? patch.dailyDistractionLimitMin
          : account.dailyDistractionLimitMin;

      let scorePatch: Partial<CoderProfile> = {};
      if (
        patch.distractionTrackingEnabled !== undefined ||
        patch.dailyDistractionLimitMin !== undefined
      ) {
        const nextAccount = {
          ...account,
          distractionTrackingEnabled: nextTrackingEnabled,
          dailyDistractionLimitMin: nextLimitMin,
        };
        const nextSignals = computeVerifiedSignals({
          platforms,
          xpLedger,
          sessions,
          appUsage,
          account: nextAccount,
          isDemoMode,
        });
        const recomputed = await computeScoresOnServer(
          {
            problemsToday: isDemoMode ? profile.problemsSolvedToday : nextSignals.verifiedProblemsToday,
            commitsWeek: isDemoMode ? profile.githubCommitsWeek : nextSignals.verifiedCommitsWeek,
            focusMinToday: isDemoMode ? profile.focusMinutesToday : nextSignals.completedFocusTodayMin,
            distractionMinToday: isDemoMode ? profile.distractionMinutesToday : nextSignals.distractionMinToday,
            limitMin: nextLimitMin,
            distractionTrackingEnabled: nextTrackingEnabled,
            screenTimeAvailable: nextSignals.screenTimeAvailable,
            controlSource: nextSignals.controlSource,
            verifiedPlatformXp: nextSignals.verifiedPlatformXp,
            pendingPlatformXp: nextSignals.pendingPlatformXp,
          },
          !isDemoMode
        );
        setServerCookedMeter(recomputed.cookedMeter);
        scorePatch = {
          codingScore: recomputed.codingScore,
          controlScore: recomputed.controlScore,
          cookScore: recomputed.cookScore,
          ...(isDemoMode ? {} : { distractionMinutesToday: nextSignals.distractionMinToday }),
        };
        await handleUpdateProfile({
          ...scorePatch,
          ...(patch.publicProfile !== undefined || patch.ghostMode !== undefined
            ? { isPublic: effectivePublic }
            : {}),
        });
      }

      if (!isDemoMode && firebaseUser?.emailVerified) {
        try {
          await updateAccountPreferences(firebaseUser.uid, patch);
          if (
            Object.keys(scorePatch).length === 0 &&
            (patch.publicProfile !== undefined || patch.ghostMode !== undefined)
          ) {
            await handleUpdateProfile({ isPublic: effectivePublic });
          } else if (patch.showUsageToSquad !== undefined) {
            await syncProfileScoresToSquads(
              firebaseUser.uid,
              { ...profile, ...scorePatch },
              liveSquads.map((s) => s.id),
              nextShowUsage
            );
          }
        } catch {
          setActionError('Failed to save account preferences.');
        }
      }
    },
    [
      account,
      platforms,
      xpLedger,
      sessions,
      appUsage,
      profile,
      liveSquads,
      isDemoMode,
      firebaseUser,
      handleUpdateProfile,
    ]
  );

  const handleLogProblemSolved = useCallback(async () => {
    setActionError(null);
    const nextToday = Math.min(250, profile.problemsSolvedToday + 1);
    const nextTotal = Math.min(100000, profile.problemsSolvedTotal + 1);
    try {
      if (isDemoMode) {
        const nextStreak = Math.max(1, profile.streakDays);
        const result = await computeScoresOnServer(
          {
            problemsToday: nextToday,
            commitsWeek: profile.githubCommitsWeek,
            focusMinToday: profile.focusMinutesToday,
            distractionMinToday: profile.distractionMinutesToday,
            limitMin: account.dailyDistractionLimitMin,
            distractionTrackingEnabled: account.distractionTrackingEnabled,
            screenTimeAvailable: verifiedSignals.screenTimeAvailable,
            controlSource: verifiedSignals.controlSource,
            verifiedPlatformXp: verifiedSignals.verifiedPlatformXp,
            pendingPlatformXp: verifiedSignals.pendingPlatformXp,
          },
          false
        );
        setServerCookedMeter(result.cookedMeter);
        await handleUpdateProfile({
          problemsSolvedToday: nextToday,
          problemsSolvedTotal: nextTotal,
          streakDays: nextStreak,
          codingScore: result.codingScore,
          controlScore: result.controlScore,
          cookScore: result.cookScore,
        });
        return;
      }

      // Live accounts record personal self check-ins without inflating verified Cook Score or streak
      await handleUpdateProfile({
        problemsSolvedToday: nextToday,
        problemsSolvedTotal: nextTotal,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to log solved problem.');
    }
  }, [profile, account, verifiedSignals, isDemoMode, handleUpdateProfile]);

  const handleCompleteSession = useCallback(
    async (sessionInput: {
      label: string;
      durationMinutes: number;
      completedMinutes: number;
      distractionFree: boolean;
      status: 'completed' | 'aborted';
    }) => {
      setActionError(null);
      const id = `fs_${Date.now().toString(36)}`;
      const newSession: FocusSession = {
        id,
        ...sessionInput,
        timestampLabel: 'Just now',
        createdAtMs: Date.now(),
      };
      const nextSessions = [newSession, ...sessions];
      setSessions(nextSessions);

      const nextSignals = computeVerifiedSignals({
        platforms,
        xpLedger,
        sessions: nextSessions,
        appUsage,
        account,
        isDemoMode,
      });
      const nextFocus = isDemoMode
        ? Math.min(1440, profile.focusMinutesToday + (sessionInput.status === 'completed' ? sessionInput.completedMinutes : 0))
        : nextSignals.completedFocusTodayMin;
      const nextStreak = isDemoMode
        ? sessionInput.status === 'completed' && sessionInput.completedMinutes > 0
          ? Math.max(1, profile.streakDays)
          : profile.streakDays
        : nextSignals.verifiedStreakDays;

      try {
        const result = await computeScoresOnServer(
          {
            problemsToday: isDemoMode ? profile.problemsSolvedToday : nextSignals.verifiedProblemsToday,
            commitsWeek: isDemoMode ? profile.githubCommitsWeek : nextSignals.verifiedCommitsWeek,
            focusMinToday: nextFocus,
            distractionMinToday: isDemoMode ? profile.distractionMinutesToday : nextSignals.distractionMinToday,
            limitMin: account.dailyDistractionLimitMin,
            distractionTrackingEnabled: account.distractionTrackingEnabled,
            screenTimeAvailable: nextSignals.screenTimeAvailable,
            controlSource: nextSignals.controlSource,
            verifiedPlatformXp: nextSignals.verifiedPlatformXp,
            pendingPlatformXp: nextSignals.pendingPlatformXp,
          },
          !isDemoMode
        );
        setServerCookedMeter(result.cookedMeter);

        await handleUpdateProfile({
          focusMinutesToday: nextFocus,
          streakDays: nextStreak,
          codingScore: result.codingScore,
          controlScore: result.controlScore,
          cookScore: result.cookScore,
        });

        if (!isDemoMode && firebaseUser?.emailVerified) {
          await saveFocusSession(firebaseUser.uid, newSession);
        }
      } catch {
        setActionError('Session recorded locally, but cloud sync failed.');
      }
    },
    [sessions, platforms, xpLedger, appUsage, account, profile, isDemoMode, firebaseUser, handleUpdateProfile]
  );

  const handleUpdateAppUsage = useCallback(
    async (id: string, minutesToday: number, dailyLimitMinutes: number) => {
      setActionError(null);
      let updatedEntry: AppUsageEntry | null = null;
      const nextList = appUsage.map((item) => {
        if (item.id !== id) return item;
        const nextWeekly = [...item.weeklyMinutes];
        if (nextWeekly.length > 0) {
          nextWeekly[nextWeekly.length - 1] = minutesToday;
        }
        updatedEntry = {
          ...item,
          minutesToday,
          dailyLimitMinutes,
          weeklyMinutes: nextWeekly,
          dataSource: 'manual',
          hasManualLog: true,
        };
        return updatedEntry;
      });
      setAppUsage(nextList);

      const nextSignals = computeVerifiedSignals({
        platforms,
        xpLedger,
        sessions,
        appUsage: nextList,
        account,
        isDemoMode,
      });
      try {
        const result = await computeScoresOnServer(
          {
            problemsToday: isDemoMode ? profile.problemsSolvedToday : nextSignals.verifiedProblemsToday,
            commitsWeek: isDemoMode ? profile.githubCommitsWeek : nextSignals.verifiedCommitsWeek,
            focusMinToday: isDemoMode ? profile.focusMinutesToday : nextSignals.completedFocusTodayMin,
            distractionMinToday: nextSignals.distractionMinToday,
            limitMin: account.dailyDistractionLimitMin,
            distractionTrackingEnabled: account.distractionTrackingEnabled,
            screenTimeAvailable: nextSignals.screenTimeAvailable,
            controlSource: nextSignals.controlSource,
            verifiedPlatformXp: nextSignals.verifiedPlatformXp,
            pendingPlatformXp: nextSignals.pendingPlatformXp,
          },
          !isDemoMode
        );
        setServerCookedMeter(result.cookedMeter);

        await handleUpdateProfile({
          distractionMinutesToday: nextSignals.distractionMinToday,
          codingScore: result.codingScore,
          controlScore: result.controlScore,
          cookScore: result.cookScore,
        });

        if (updatedEntry && !isDemoMode && firebaseUser?.emailVerified) {
          await saveAppUsageEntry(firebaseUser.uid, updatedEntry);
        }
      } catch {
        setActionError('Failed to save Damage Report update to Firestore.');
      }
    },
    [appUsage, profile, account, platforms, xpLedger, sessions, isDemoMode, firebaseUser, handleUpdateProfile]
  );

  const recomputeProfileFromPlatforms = useCallback(
    async (
      nextPlatforms: PlatformConnection[],
      nextLedger: Record<PlatformId, XpLedgerEntry>,
      options?: { extraProblemsToday?: number; disconnectedPlatformId?: PlatformId }
    ) => {
      const nextSignals = computeVerifiedSignals({
        platforms: nextPlatforms,
        xpLedger: nextLedger,
        sessions,
        appUsage,
        account,
        isDemoMode,
      });
      const nextCommits =
        options?.disconnectedPlatformId === 'github' && nextSignals.verifiedCommitsWeek === 0
          ? 0
          : nextSignals.verifiedCommitsWeek;
      const nextProblemsToday =
        options?.extraProblemsToday !== undefined
          ? Math.max(profile.problemsSolvedToday, options.extraProblemsToday)
          : profile.problemsSolvedToday;
      const verifiedProblemsToday =
        options?.extraProblemsToday !== undefined
          ? Math.max(nextSignals.verifiedProblemsToday, options.extraProblemsToday)
          : nextSignals.verifiedProblemsToday;

      const result = await computeScoresOnServer(
        {
          problemsToday: isDemoMode ? nextProblemsToday : verifiedProblemsToday,
          commitsWeek: nextCommits,
          focusMinToday: isDemoMode ? profile.focusMinutesToday : nextSignals.completedFocusTodayMin,
          distractionMinToday: isDemoMode ? profile.distractionMinutesToday : nextSignals.distractionMinToday,
          limitMin: account.dailyDistractionLimitMin,
          distractionTrackingEnabled: account.distractionTrackingEnabled,
          screenTimeAvailable: nextSignals.screenTimeAvailable,
          controlSource: nextSignals.controlSource,
          verifiedPlatformXp: nextSignals.verifiedPlatformXp,
          pendingPlatformXp: nextSignals.pendingPlatformXp,
        },
        !isDemoMode
      );
      setServerCookedMeter(result.cookedMeter);

      await handleUpdateProfile({
        githubCommitsWeek: nextCommits,
        problemsSolvedToday: nextProblemsToday,
        problemsSolvedTotal: Math.max(profile.problemsSolvedTotal, nextSignals.verifiedProblemsTotal),
        streakDays: isDemoMode ? profile.streakDays : nextSignals.verifiedStreakDays,
        codingScore: result.codingScore,
        controlScore: result.controlScore,
        cookScore: result.cookScore,
      });
    },
    [profile, account, sessions, appUsage, isDemoMode, handleUpdateProfile]
  );

  const handleSyncPlatform = useCallback(
    async (platformId: PlatformId, handle: string): Promise<{ ok: boolean; message: string }> => {
      if (isDemoMode || !firebaseUser?.emailVerified) {
        return {
          ok: false,
          message: 'Sign in with a verified account to synchronize live coding platform handles.',
        };
      }

      const cleanHandle = handle.trim();
      const prevConn = platforms.find((p) => p.platformId === platformId);
      const handleChanged = !prevConn || prevConn.handle.toLowerCase() !== cleanHandle.toLowerCase();

      if (handleChanged) {
        challengeReceiptsRef.current.delete(platformId);
        verificationProofsRef.current.delete(platformId);
        syncAttestationsRef.current.delete(platformId);
      }

      try {
        const res = await authedPost('/api/sync-platform', { platformId, handle: cleanHandle });
        const data = (await res.json()) as {
          verified?: boolean;
          activitySource?: ActivitySource;
          dataSource?: 'live' | 'sample';
          error?: string;
          note?: string;
          stats?: { problemsSolved: number; streak: number; rating: number; commits: number };
          details?: PlatformDetails;
          syncAttestation?: SyncAttestation;
        };

        if (!res.ok || !data.verified || !data.stats) {
          const errText = (data.error ?? 'Profile unavailable or synchronization failed.').slice(0, 240);
          let failedConn: PlatformConnection | null = null;
          const nextPlatforms = platforms.map((p) => {
            if (p.platformId !== platformId) return p;
            failedConn = {
              ...p,
              handle: cleanHandle,
              status: 'error',
              verified: false,
              ownershipVerified: handleChanged ? false : p.ownershipVerified,
              verificationToken: handleChanged ? '' : p.verificationToken,
              dataSource: 'live',
              activitySource: 'unavailable',
              statusMessage: errText,
              problemsSolved: handleChanged ? 0 : p.problemsSolved,
              streak: handleChanged ? 0 : p.streak,
              rating: handleChanged ? 0 : p.rating,
              commits: handleChanged ? 0 : p.commits,
              details: handleChanged ? undefined : p.details,
              lastSyncedLabel: 'Sync failed',
              metricLabel: 'Unavailable',
            };
            return failedConn;
          });
          setPlatforms(nextPlatforms);
          if (failedConn) {
            await savePlatformConnection(firebaseUser.uid, failedConn);
          }
          return { ok: false, message: errText };
        }

        if (data.syncAttestation) {
          syncAttestationsRef.current.set(platformId, data.syncAttestation);
        }

        const nextOwnershipVerified = handleChanged ? false : Boolean(prevConn?.ownershipVerified);
        const nextVerificationToken = handleChanged ? '' : (prevConn?.verificationToken ?? '');
        const nextActivitySource: ActivitySource = data.activitySource ?? 'live';
        const activeProof = handleChanged
          ? undefined
          : (verificationProofsRef.current.get(platformId) ?? prevConn?.details?.verificationProof);
        if (activeProof) {
          verificationProofsRef.current.set(platformId, activeProof);
        }

        let nextLedgerEntry = xpLedger[platformId];
        let newXp = 0;
        let duplicateSkipped = 0;
        let reverificationRequired = false;

        if (nextOwnershipVerified) {
          try {
            const dedupRes = await authedPost('/api/xp/deduplicate', {
              platformId,
              handle: cleanHandle,
              ownershipVerified: nextOwnershipVerified,
              activitySource: nextActivitySource,
              problemsSolved: data.stats.problemsSolved,
              commits: data.stats.commits,
              activityKeys: data.details?.activityKeys ?? [],
              ledger: xpLedger[platformId],
              verificationProof: activeProof,
              syncAttestation: syncAttestationsRef.current.get(platformId),
            });
            if (dedupRes.ok) {
              const dedupData = (await dedupRes.json()) as {
                newXp?: number;
                duplicateSkipped?: number;
                reverificationRequired?: boolean;
                nextLedger?: XpLedgerEntry;
              };
              if (dedupData.nextLedger) nextLedgerEntry = dedupData.nextLedger;
              newXp = dedupData.newXp ?? 0;
              duplicateSkipped = dedupData.duplicateSkipped ?? 0;
              reverificationRequired = Boolean(dedupData.reverificationRequired);
            }
          } catch {
            // Keep existing ledger if deduplicate endpoint temporarily unreachable
          }
        }

        const nextLedger = { ...xpLedger, [platformId]: nextLedgerEntry };
        setXpLedger(nextLedger);

        const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        let updatedConn: PlatformConnection | null = null;
        const metricLabel =
          platformId === 'github'
            ? `${data.stats.commits} commits / wk`
            : platformId === 'codeforces' || platformId === 'hackerrank'
              ? `${data.stats.rating} rating`
              : platformId === 'geeksforgeeks' && nextActivitySource === 'unavailable'
                ? 'Manual tracking'
                : `${data.stats.problemsSolved} solved`;

        const mergedDetails: PlatformDetails | undefined = data.details
          ? {
              ...data.details,
              ...(activeProof ? { verificationProof: activeProof } : {}),
            }
          : activeProof
            ? { verificationProof: activeProof }
            : undefined;

        const nextPlatforms = platforms.map((p) => {
          if (p.platformId !== platformId) return p;
          updatedConn = {
            ...p,
            handle: cleanHandle,
            status: 'connected',
            verified: nextOwnershipVerified,
            ownershipVerified: nextOwnershipVerified,
            verificationToken: nextVerificationToken,
            dataSource: 'live',
            activitySource: nextActivitySource,
            statusMessage: (data.note ?? data.details?.limitations ?? '').slice(0, 240),
            xpAwarded: nextLedgerEntry.awardedXp,
            problemsSolved: data.stats!.problemsSolved,
            streak: data.stats!.streak,
            rating: data.stats!.rating,
            commits: data.stats!.commits,
            lastSyncedLabel: `${nowLabel}`,
            metricLabel,
            details: mergedDetails,
          };
          return updatedConn;
        });

        setPlatforms(nextPlatforms);
        await recomputeProfileFromPlatforms(nextPlatforms, nextLedger, {
          extraProblemsToday:
            nextOwnershipVerified && platformId === 'codeforces' ? data.details?.solvedToday : undefined,
        });

        if (updatedConn) {
          await savePlatformConnection(firebaseUser.uid, updatedConn);
          await saveXpLedgerEntry(firebaseUser.uid, nextLedgerEntry);
        }

        if (!nextOwnershipVerified) {
          return {
            ok: true,
            message: data.note
              ? `Synced @${cleanHandle}. ${data.note} Verify bio ownership to unlock leaderboard XP.`
              : `Synced @${cleanHandle} (${nextActivitySource}). Verify bio ownership to unlock competitive XP.`,
          };
        }
        if (reverificationRequired) {
          return {
            ok: true,
            message: `Synced @${cleanHandle}. Click Verify Ownership once to refresh your signed XP proof.`,
          };
        }
        return {
          ok: true,
          message:
            newXp > 0
              ? `Synced @${cleanHandle}: +${newXp} new XP credited (${duplicateSkipped} duplicates blocked).`
              : `Synced @${cleanHandle}: 0 duplicate XP added (${duplicateSkipped} already credited).`,
        };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof Error
              ? err.message
              : 'Network error while synchronizing platform handle.',
        };
      }
    },
    [platforms, xpLedger, isDemoMode, firebaseUser, recomputeProfileFromPlatforms]
  );

  const handleRequestVerificationChallenge = useCallback(
    async (
      platformId: PlatformId,
      handle: string
    ): Promise<{ ok: boolean; token?: string; instruction?: string; error?: string }> => {
      if (isDemoMode || !firebaseUser?.emailVerified) {
        return { ok: false, error: 'Sign in with a verified account to issue verification tokens.' };
      }

      const cleanHandle = handle.trim();
      try {
        const res = await authedPost('/api/platforms/challenge', { platformId, handle: cleanHandle });
        const data = (await res.json()) as {
          ok?: boolean;
          token?: string;
          challengeReceipt?: ChallengeReceipt;
          instruction?: string;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.token) {
          return { ok: false, error: data.error ?? 'Could not issue verification code.' };
        }
        if (data.challengeReceipt) {
          challengeReceiptsRef.current.set(platformId, data.challengeReceipt);
        }
        const nextPlatforms = platforms.map((p) => {
          if (p.platformId !== platformId) return p;
          return {
            ...p,
            handle: cleanHandle,
            verificationToken: data.token,
            statusMessage: (data.instruction ?? '').slice(0, 240),
          };
        });
        const updatedConn = nextPlatforms.find((p) => p.platformId === platformId);
        setPlatforms(nextPlatforms);
        if (updatedConn && updatedConn.status === 'connected') {
          await savePlatformConnection(firebaseUser.uid, updatedConn);
        }
        return { ok: true, token: data.token, instruction: data.instruction };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Network error issuing challenge.' };
      }
    },
    [platforms, isDemoMode, firebaseUser]
  );

  const handleVerifyOwnership = useCallback(
    async (
      platformId: PlatformId,
      handle: string,
      expectedToken: string
    ): Promise<{ ok: boolean; message: string }> => {
      if (isDemoMode || !firebaseUser?.emailVerified) {
        return { ok: false, message: 'Sign in with a verified account to verify ownership.' };
      }

      const cleanHandle = handle.trim();
      try {
        const res = await authedPost('/api/platforms/verify-ownership', {
          platformId,
          handle: cleanHandle,
          expectedToken: expectedToken.trim(),
          challengeReceipt: challengeReceiptsRef.current.get(platformId),
        });
        const data = (await res.json()) as {
          ownershipVerified?: boolean;
          matchedField?: string;
          verificationProof?: VerificationProof;
          error?: string;
        };
        if (!res.ok || !data.ownershipVerified) {
          return { ok: false, message: data.error ?? 'Verification token not detected on public profile.' };
        }
        if (data.verificationProof) {
          verificationProofsRef.current.set(platformId, data.verificationProof);
        }

        const currentConn = platforms.find((p) => p.platformId === platformId);
        let nextLedgerEntry = xpLedger[platformId];
        let newXp = 0;
        let duplicateSkipped = 0;
        let latestDetails = currentConn?.details;
        let latestActivitySource = currentConn?.activitySource ?? 'unavailable';
        let latestStats = currentConn
          ? {
              problemsSolved: currentConn.problemsSolved,
              streak: currentConn.streak,
              rating: currentConn.rating,
              commits: currentConn.commits,
            }
          : null;

        if (currentConn && currentConn.status === 'connected') {
          let syncAtt = syncAttestationsRef.current.get(platformId);
          if (!syncAtt || Date.now() - syncAtt.syncedAt > 14 * 60 * 1000) {
            try {
              const refreshRes = await authedPost('/api/sync-platform', { platformId, handle: cleanHandle });
              if (refreshRes.ok) {
                const refreshData = (await refreshRes.json()) as {
                  verified?: boolean;
                  activitySource?: ActivitySource;
                  stats?: { problemsSolved: number; streak: number; rating: number; commits: number };
                  details?: PlatformDetails;
                  syncAttestation?: SyncAttestation;
                };
                if (refreshData.verified && refreshData.stats) {
                  latestStats = refreshData.stats;
                  latestActivitySource = refreshData.activitySource ?? latestActivitySource;
                  latestDetails = refreshData.details ?? latestDetails;
                  if (refreshData.syncAttestation) {
                    syncAtt = refreshData.syncAttestation;
                    syncAttestationsRef.current.set(platformId, syncAtt);
                  }
                }
              }
            } catch {
              // Fall back to existing connection stats
            }
          }

          if (syncAtt && latestStats) {
            try {
              const dedupRes = await authedPost('/api/xp/deduplicate', {
                platformId,
                handle: cleanHandle,
                ownershipVerified: true,
                activitySource: latestActivitySource,
                problemsSolved: latestStats.problemsSolved,
                commits: latestStats.commits,
                activityKeys: latestDetails?.activityKeys ?? [],
                ledger: xpLedger[platformId],
                verificationProof: verificationProofsRef.current.get(platformId),
                syncAttestation: syncAtt,
              });
              if (dedupRes.ok) {
                const dedupData = (await dedupRes.json()) as {
                  newXp?: number;
                  duplicateSkipped?: number;
                  nextLedger?: XpLedgerEntry;
                };
                if (dedupData.nextLedger) nextLedgerEntry = dedupData.nextLedger;
                newXp = dedupData.newXp ?? 0;
                duplicateSkipped = dedupData.duplicateSkipped ?? 0;
                syncAttestationsRef.current.delete(platformId);
              }
            } catch {
              // Non-fatal
            }
          }
        }

        const nextLedger = { ...xpLedger, [platformId]: nextLedgerEntry };
        setXpLedger(nextLedger);

        const storedProof = verificationProofsRef.current.get(platformId);
        const persistedDetails: PlatformDetails | undefined = storedProof
          ? { ...(latestDetails ?? {}), verificationProof: storedProof }
          : latestDetails;

        let updatedConn: PlatformConnection | null = null;
        const nextPlatforms = platforms.map((p) => {
          if (p.platformId !== platformId) return p;
          updatedConn = {
            ...p,
            handle: cleanHandle,
            ownershipVerified: true,
            verified: true,
            activitySource: latestActivitySource,
            problemsSolved: latestStats?.problemsSolved ?? p.problemsSolved,
            streak: latestStats?.streak ?? p.streak,
            rating: latestStats?.rating ?? p.rating,
            commits: latestStats?.commits ?? p.commits,
            xpAwarded: nextLedgerEntry.awardedXp,
            details: persistedDetails,
            statusMessage: `Ownership verified via ${data.matchedField ?? 'public profile'}.`,
          };
          return updatedConn;
        });
        setPlatforms(nextPlatforms);

        await recomputeProfileFromPlatforms(nextPlatforms, nextLedger);

        if (updatedConn) {
          await savePlatformConnection(firebaseUser.uid, updatedConn);
          await saveXpLedgerEntry(firebaseUser.uid, nextLedgerEntry);
        }

        return {
          ok: true,
          message:
            newXp > 0
              ? `Ownership verified via ${data.matchedField}. +${newXp} verified XP credited (${duplicateSkipped} duplicates blocked).`
              : `Ownership verified via ${data.matchedField}.`,
        };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Ownership verification failed.',
        };
      }
    },
    [platforms, xpLedger, isDemoMode, firebaseUser, recomputeProfileFromPlatforms]
  );

  const handleManualPlatformSave = useCallback(
    async (
      platformId: PlatformId,
      input: { handle: string; problemsSolved: number; streak: number; rating: number }
    ): Promise<{ ok: boolean; message: string }> => {
      const cleanHandle = input.handle.trim() || platformId;
      const cleanProblems = Math.max(0, Math.min(100000, Math.round(input.problemsSolved)));
      const cleanStreak = Math.max(0, Math.min(10000, Math.round(input.streak)));
      const cleanRating = Math.max(0, Math.min(100000, Math.round(input.rating)));

      let nextLedgerEntry = xpLedger[platformId];
      let newXp = 0;

      if (!isDemoMode && firebaseUser?.emailVerified) {
        try {
          const dedupRes = await authedPost('/api/xp/deduplicate', {
            platformId,
            handle: cleanHandle,
            ownershipVerified: false,
            activitySource: 'manual',
            problemsSolved: cleanProblems,
            commits: 0,
            activityKeys: [],
            ledger: xpLedger[platformId],
          });
          if (dedupRes.ok) {
            const dedupData = (await dedupRes.json()) as {
              newXp?: number;
              nextLedger?: XpLedgerEntry;
            };
            if (dedupData.nextLedger) nextLedgerEntry = dedupData.nextLedger;
            newXp = dedupData.newXp ?? 0;
          }
        } catch {
          // Non-fatal
        }
      }

      const nextLedger = { ...xpLedger, [platformId]: nextLedgerEntry };
      setXpLedger(nextLedger);

      const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      let updatedConn: PlatformConnection | null = null;

      const nextPlatforms = platforms.map((p) => {
        if (p.platformId !== platformId) return p;
        updatedConn = {
          ...p,
          handle: cleanHandle,
          status: 'connected',
          dataSource: 'live',
          activitySource: 'manual',
          statusMessage: 'Manual tracking saved (conservative XP cap; automatic API unavailable).',
          xpAwarded: nextLedgerEntry.awardedXp,
          problemsSolved: cleanProblems,
          streak: cleanStreak,
          rating: cleanRating,
          commits: 0,
          lastSyncedLabel: `Manual · ${nowLabel}`,
          metricLabel: `${cleanProblems} solved (manual)`,
        };
        return updatedConn;
      });
      setPlatforms(nextPlatforms);

      await recomputeProfileFromPlatforms(nextPlatforms, nextLedger);

      if (updatedConn && !isDemoMode && firebaseUser?.emailVerified) {
        await savePlatformConnection(firebaseUser.uid, updatedConn);
        await saveXpLedgerEntry(firebaseUser.uid, nextLedgerEntry);
      }

      return {
        ok: true,
        message:
          newXp > 0
            ? `Saved manual stats: +${newXp} XP credited (duplicates blocked).`
            : 'Saved manual stats (0 duplicate XP added).',
      };
    },
    [platforms, xpLedger, isDemoMode, firebaseUser, recomputeProfileFromPlatforms]
  );

  const handleDisconnectPlatform = useCallback(
    async (platformId: PlatformId) => {
      challengeReceiptsRef.current.delete(platformId);
      verificationProofsRef.current.delete(platformId);
      syncAttestationsRef.current.delete(platformId);

      let updatedConn: PlatformConnection | null = null;
      const nextPlatforms = platforms.map((p) => {
        if (p.platformId !== platformId) return p;
        updatedConn = {
          ...p,
          handle: '',
          status: 'disconnected',
          verified: false,
          ownershipVerified: false,
          activitySource: 'unavailable',
          verificationToken: '',
          statusMessage: '',
          xpAwarded: 0,
          problemsSolved: 0,
          streak: 0,
          rating: 0,
          commits: 0,
          details: undefined,
          lastSyncedLabel: 'Disconnected',
          metricLabel: 'Disconnected',
        };
        return updatedConn;
      });
      setPlatforms(nextPlatforms);
      await recomputeProfileFromPlatforms(nextPlatforms, xpLedger, { disconnectedPlatformId: platformId });

      if (updatedConn && !isDemoMode && firebaseUser?.emailVerified) {
        try {
          await savePlatformConnection(firebaseUser.uid, updatedConn);
        } catch {
          setActionError('Failed to disconnect platform in Firestore.');
        }
      }
    },
    [platforms, xpLedger, isDemoMode, firebaseUser, recomputeProfileFromPlatforms]
  );

  const handleCreateSquad = async (name: string, description: string) => {
    setActionError(null);
    if (!isDemoMode && firebaseUser?.emailVerified) {
      const created = await createFirestoreSquad({
        uid: firebaseUser.uid,
        profile,
        name,
        description,
        showUsageToSquad: account.showUsageToSquad,
      });
      setLiveSquads((prev) => [created, ...prev]);
      setActiveSquadId(created.id);
    } else {
      const id = `sample_${Date.now().toString(36)}`;
      const code = `COOK${Math.floor(100 + Math.random() * 899)}`;
      const localSq: SquadData = {
        id,
        name,
        description: description || 'no excuses.',
        inviteCode: code,
        ownerId: profile.uid,
        isSample: true,
        members: [currentUserEntry],
        feed: [],
        challenges: [],
      };
      setLiveSquads((prev) => [localSq, ...prev]);
      setActiveSquadId(id);
    }
  };

  const handleJoinSquad = async (code: string) => {
    setActionError(null);
    const clean = normalizeSquadInviteCode(code);
    if (isDemoMode) {
      if (clean === SAMPLE_SQUAD.inviteCode) {
        setActiveSquadId(SAMPLE_SQUAD.id);
        return { ok: true };
      }
      return { ok: false, error: 'Sign in with Google or verified email to join live cloud squads via invite code.' };
    }
    if (!firebaseUser?.emailVerified) {
      return { ok: false, error: 'Sign in and verify email to join live cloud squads.' };
    }
    const res = await joinSquadByCode({
      uid: firebaseUser.uid,
      profile,
      code,
      showUsageToSquad: account.showUsageToSquad,
    });
    if (res.ok || res.alreadyMember) {
      const bundle = await loadUserBundle(firebaseUser.uid);
      setLiveSquads(bundle.squads);
      if (res.squadId) {
        setActiveSquadId(res.squadId);
      } else if (bundle.squads[0]) {
        setActiveSquadId(bundle.squads[0].id);
      }
    }
    return res;
  };

  const handleRevokeSquadInvite = async (squadId: string) => {
    setActionError(null);
    if (isDemoMode || !firebaseUser?.emailVerified) {
      return { ok: false, error: 'Sign in to manage live squad invite codes.' };
    }
    const res = await revokeSquadInviteCode({ uid: firebaseUser.uid, squadId });
    if (res.ok) {
      setLiveSquads((prev) =>
        prev.map((sq) => (sq.id === squadId ? { ...sq, inviteRevoked: true } : sq))
      );
    }
    return res;
  };

  const handleRegenerateSquadInvite = async (squadId: string) => {
    setActionError(null);
    if (isDemoMode || !firebaseUser?.emailVerified) {
      return { ok: false, error: 'Sign in to manage live squad invite codes.' };
    }
    const res = await regenerateSquadInviteCode({ uid: firebaseUser.uid, squadId });
    if (res.ok && res.inviteCode) {
      setLiveSquads((prev) =>
        prev.map((sq) =>
          sq.id === squadId ? { ...sq, inviteCode: res.inviteCode!, inviteRevoked: false } : sq
        )
      );
    }
    return res;
  };

  const handleLeaveSquad = async (squadId: string) => {
    setActionError(null);
    const target = squadsList.find((s) => s.id === squadId);
    if (!target) return;
    if (isDemoMode && target.isSample) {
      if (target.id === SAMPLE_SQUAD.id) return;
      setLiveSquads((prev) => prev.filter((s) => s.id !== squadId));
      setActiveSquadId(SAMPLE_SQUAD.id);
      return;
    }
    if (!firebaseUser?.emailVerified) return;
    await leaveOrDisbandSquad({
      uid: firebaseUser.uid,
      squadId: target.id,
      inviteCode: target.inviteCode,
      isOwner: target.ownerId === firebaseUser.uid,
    });
    const next = liveSquads.filter((s) => s.id !== squadId);
    setLiveSquads(next);
    setActiveSquadId(next[0]?.id ?? '');
  };

  const handleRemoveSquadMember = async (squadId: string, memberUid: string) => {
    setActionError(null);
    if (isDemoMode || !firebaseUser?.emailVerified) {
      return { ok: false, error: 'Sign in to manage live squad members.' };
    }
    const res = await removeSquadMember({
      ownerUid: firebaseUser.uid,
      squadId,
      memberUid,
    });
    if (res.ok) {
      setLiveSquads((prev) =>
        prev.map((sq) =>
          sq.id === squadId
            ? { ...sq, members: sq.members.filter((m) => m.uid !== memberUid) }
            : sq
        )
      );
    }
    return res;
  };

  const handlePostFeed = async (squadId: string, text: string) => {
    setActionError(null);
    const newEvent = {
      id: `ev_${Date.now().toString(36)}`,
      uid: profile.uid,
      username: profile.username,
      avatarUrl: profile.avatarUrl,
      actionText: text.trim(),
      metricText: `${profile.cookScore} pts`,
      type: 'roast' as const,
      timeLabel: 'Just now',
    };

    if (isDemoMode && squadId === SAMPLE_SQUAD.id) {
      setSampleSquad((prev) => ({ ...prev, feed: [newEvent, ...prev.feed] }));
      return;
    }

    if (!isDemoMode && firebaseUser?.emailVerified) {
      await postSquadFeedEvent({
        squadId,
        uid: firebaseUser.uid,
        username: profile.username,
        avatarUrl: profile.avatarUrl,
        actionText: text,
        metricText: `${profile.cookScore} pts`,
        type: 'roast',
      });
    }

    setLiveSquads((prev) =>
      prev.map((sq) => (sq.id === squadId ? { ...sq, feed: [newEvent, ...sq.feed] } : sq))
    );
  };

  const handleCreateChallenge = async (squadId: string, title: string, metric: string, target: number) => {
    setActionError(null);
    const newCh = {
      id: `ch_${Date.now().toString(36)}`,
      title,
      metric,
      targetValue: target,
      currentValue: 0,
      status: 'active' as const,
      endsLabel: 'Active',
    };
    if (isDemoMode && squadId === SAMPLE_SQUAD.id) {
      setSampleSquad((prev) => ({ ...prev, challenges: [newCh, ...prev.challenges] }));
      return;
    }
    if (!isDemoMode && firebaseUser?.emailVerified) {
      await createSquadChallenge({
        squadId,
        uid: firebaseUser.uid,
        title,
        metric,
        targetValue: target,
      });
    }
    setLiveSquads((prev) =>
      prev.map((sq) => (sq.id === squadId ? { ...sq, challenges: [newCh, ...sq.challenges] } : sq))
    );
  };

  const handleIncrementChallenge = async (squadId: string, challengeId: string) => {
    setActionError(null);
    let targetVal = 10;
    let nextVal = 1;
    const updateList = (list: SquadData['challenges']) =>
      list.map((c) => {
        if (c.id !== challengeId) return c;
        targetVal = c.targetValue;
        nextVal = Math.min(c.targetValue, c.currentValue + 1);
        return {
          ...c,
          currentValue: nextVal,
          status: nextVal >= c.targetValue ? ('completed' as const) : ('active' as const),
        };
      });

    if (isDemoMode && squadId === SAMPLE_SQUAD.id) {
      setSampleSquad((prev) => ({ ...prev, challenges: updateList(prev.challenges) }));
      return;
    }

    setLiveSquads((prev) =>
      prev.map((sq) => (sq.id === squadId ? { ...sq, challenges: updateList(sq.challenges) } : sq))
    );

    if (!isDemoMode && firebaseUser?.emailVerified) {
      try {
        await advanceSquadChallenge({
          squadId,
          challengeId,
          nextValue: nextVal,
          targetValue: targetVal,
        });
      } catch {
        setActionError('Failed to update squad challenge in Firestore.');
      }
    }
  };

  const handleBlockUser = async (targetUid: string) => {
    if (!targetUid || targetUid === profile.uid) return;
    const next = Array.from(new Set([...(account.blockedUids ?? []), targetUid]));
    await handleUpdateAccount({ blockedUids: next });
  };

  const handleUnblockUser = async (targetUid: string) => {
    const next = (account.blockedUids ?? []).filter((id) => id !== targetUid);
    await handleUpdateAccount({ blockedUids: next });
  };

  const handleToggleMuteUser = async (targetUid: string) => {
    if (!targetUid || targetUid === profile.uid) return;
    const existing = account.mutedUids ?? [];
    const next = existing.includes(targetUid)
      ? existing.filter((id) => id !== targetUid)
      : [...existing, targetUid];
    await handleUpdateAccount({ mutedUids: next });
  };

  const handleUnmuteUser = async (targetUid: string) => {
    const next = (account.mutedUids ?? []).filter((id) => id !== targetUid);
    await handleUpdateAccount({ mutedUids: next });
  };

  const handleSubmitSafetyReport = async (payload: SafetyReportPayload) => {
    if (!firebaseUser?.emailVerified) {
      throw new Error('Sign in with a verified account to submit reports.');
    }
    await submitSafetyReport(firebaseUser.uid, payload);
  };

  const handleExportData = () => {
    const bundle = {
      exportedAt: new Date().toISOString(),
      account,
      profile,
      platforms: platforms.map((p) => ({
        ...p,
        verificationToken: '',
        details: p.details ? { ...p.details, verificationProof: undefined } : undefined,
      })),
      xpLedger,
      sessions,
      appUsage,
      squads: liveSquads,
      loreState,
      canonEvents,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cooked-export-${profile.username}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const resetLocalSessionState = (nextStage: AppStage) => {
    challengeReceiptsRef.current.clear();
    verificationProofsRef.current.clear();
    syncAttestationsRef.current.clear();
    setLiveSquads([]);
    setPublicPlayers([]);
    setActiveSquadId('');
    setPlatforms(EMPTY_PLATFORMS);
    setXpLedger(createEmptyXpLedger());
    setServerCookedMeter(null);
    setSessions([]);
    setAppUsage(EMPTY_APP_USAGE);
    setLoreState(DEFAULT_LORE_STATE);
    setCanonEvents([]);
    setTaxHalvedDate('');
    setSubView('none');
    setActiveTab('home');
    setIsLockInRunning(false);
    setStage(nextStage);
  };

  const handleSignOut = async () => {
    setActionError(null);
    const prevUid = firebaseUser?.uid;
    setIsDemoMode(false);
    clearUserScopedStorage(prevUid);
    if (firebaseUser) {
      await signOut(auth);
    }
    resetLocalSessionState('auth');
  };

  const handleDeleteAccount = async (password?: string) => {
    const user = auth.currentUser;
    if (!user) throw new Error('No active authenticated user found.');

    const hasPassword = user.providerData.some((p) => p.providerId === 'password');
    if (hasPassword && user.email) {
      if (!password) throw new Error('Password confirmation is required.');
      const cred = EmailAuthProvider.credential(user.email, password);
      await reauthenticateWithCredential(user, cred);
    } else {
      await reauthenticateWithPopup(user, googleProvider);
    }

    const uid = user.uid;
    await deleteAllUserData(uid);
    await deleteUser(user);
    clearUserScopedStorage(uid);
    setIsDemoMode(false);
    resetLocalSessionState('landing');
  };

  const openLegalPage = (page: LegalPageId) => {
    setReportContext(page === 'bug' ? { kind: 'bug' } : null);
    setLegalPage(page);
  };

  const hasPasswordProvider = Boolean(
    firebaseUser?.providerData.some((p) => p.providerId === 'password')
  );

  const globalOverlays = (
    <>
      <SWUpdateToast
        needRefresh={needRefresh}
        suppressUpdatePrompt={isLockInRunning}
        onUpdate={() => {
          void updateServiceWorker(true);
        }}
        onDismiss={dismissRefresh}
      />
      <LegalModal
        openPage={legalPage}
        reportContext={reportContext}
        canSubmitReport={Boolean(!isDemoMode && firebaseUser?.emailVerified)}
        onSelectPage={(p) => {
          if (p !== 'bug' && p !== 'contact') setReportContext(null);
          setLegalPage(p);
        }}
        onClose={() => {
          setLegalPage(null);
          setReportContext(null);
        }}
        onSubmitReport={handleSubmitSafetyReport}
      />
    </>
  );

  if (stage === 'splash') {
    return <SplashScreen onDone={() => setSplashDone(true)} />;
  }

  if (stage === 'landing') {
    return (
      <>
        <OfflineBanner isOnline={isOnline} />
        <Suspense fallback={<ViewFallback />}>
          <LandingPage
            onEnterKitchen={() => {
              if (firebaseUser && firebaseUser.emailVerified) {
                setStage(profile.uid === firebaseUser.uid ? 'app' : 'setup');
                return;
              }
              setStage(hasSeenOnboarding ? 'auth' : 'onboarding');
            }}
            onPreviewSample={handleEnterDemoMode}
            onOpenLegal={openLegalPage}
          />
        </Suspense>
        {globalOverlays}
      </>
    );
  }

  if (stage === 'onboarding') {
    return <OnboardingScreen onComplete={handleOnboardingComplete} />;
  }

  if (stage === 'auth') {
    return (
      <>
        <OfflineBanner isOnline={isOnline} />
        <AuthScreen
          pendingUser={firebaseUser}
          onDemoMode={handleEnterDemoMode}
          onBackToLanding={() => setStage('landing')}
          onAuthSuccess={() => {
            if (auth.currentUser?.emailVerified) {
              const user = auth.currentUser;
              hydrateSignedInUser(user)
                .then((loaded) => {
                  setStage(loaded ? 'app' : 'setup');
                })
                .catch(() => {
                  setActionError('Unable to load cloud profile.');
                });
            }
          }}
        />
        {globalOverlays}
      </>
    );
  }

  if (stage === 'setup') {
    let pendingSquadInvite = '';
    try {
      pendingSquadInvite = sessionStorage.getItem('cooked_pending_squad_invite') ?? '';
    } catch {
      pendingSquadInvite = '';
    }
    return (
      <ProfileSetupScreen
        initialEmail={firebaseUser?.email ?? ''}
        initialDisplayName={firebaseUser?.displayName ?? ''}
        initialPhotoUrl={firebaseUser?.photoURL ?? ''}
        initialSquadInviteCode={pendingSquadInvite}
        onSubmit={handleProfileSetupSubmit}
      />
    );
  }

  const navItems: { id: AppTab; label: string; icon: typeof Flame }[] = [
    { id: 'home', label: 'Home', icon: Flame },
    { id: 'rankings', label: 'Rankings', icon: Trophy },
    { id: 'lockin', label: 'Lock In', icon: Timer },
    { id: 'squads', label: 'Squads', icon: Users },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  const handleInspectByUid = (uid: string) => {
    if (blockedSet.has(uid)) return;
    const match =
      rankingsEntries.find((m) => m.uid === uid) ??
      activeSquad?.members.find((m) => m.uid === uid);
    if (match) setInspectedMember(match);
  };

  return (
    <div className="min-h-dvh bg-[var(--bg-primary)] text-[var(--text-primary)] pb-24">
      <header className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSubView('none');
              setActiveTab('home');
            }}
            className="font-display text-xl font-bold tracking-tight lowercase whitespace-nowrap shrink-0"
          >
            cooked.
          </button>
          <span className="text-[10px] font-mono-num uppercase tracking-wider px-2 py-0.5 rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)] whitespace-nowrap">
            Open Beta
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleUpdateAccount({ theme: account.theme === 'dark' ? 'light' : 'dark' })}
            aria-label="Toggle theme"
            className="min-h-[40px] min-w-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center hover:border-[var(--text-primary)] transition-colors"
          >
            {account.theme === 'dark' ? (
              <Sun className="w-4 h-4" strokeWidth={1.5} />
            ) : (
              <Moon className="w-4 h-4" strokeWidth={1.5} />
            )}
          </button>
        </div>
      </header>

      <OfflineBanner isOnline={isOnline} />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-4">
        {actionError && (
          <div
            role="alert"
            className="border border-[var(--text-primary)] bg-[var(--bg-surface)] rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs"
          >
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              aria-label="Dismiss error"
              className="min-h-[32px] min-w-[32px] rounded-lg border border-[var(--border-subtle)] flex items-center justify-center shrink-0"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        )}

        <Suspense fallback={<ViewFallback />}>
          <AnimatePresence mode="wait">
            <motion.div
              key={subView !== 'none' ? subView : activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {subView === 'platforms' ? (
                <PlatformsView
                  platforms={platforms}
                  xpLedger={xpLedger}
                  githubTokenConfigured={githubTokenConfigured}
                  onBack={() => setSubView('none')}
                  onSyncPlatform={handleSyncPlatform}
                  onDisconnectPlatform={handleDisconnectPlatform}
                  onRequestChallenge={handleRequestVerificationChallenge}
                  onVerifyOwnership={handleVerifyOwnership}
                  onManualPlatformSave={handleManualPlatformSave}
                />
              ) : subView === 'damage' ? (
                <DamageReportView
                  appUsage={appUsage}
                  account={account}
                  friends={rankingsEntries.filter((e) => e.uid !== profile.uid)}
                  onBack={() => setSubView('none')}
                  onUpdateAppUsage={handleUpdateAppUsage}
                  onUpdateAccount={handleUpdateAccount}
                />
              ) : subView === 'arena' ? (
                <ArenaView
                  profile={profile}
                  entries={rankingsEntries}
                  squads={squadsList}
                  isDemoMode={isDemoMode}
                  isVerifiedCompetitor={verifiedSignals.isVerifiedCompetitor}
                  onBack={() => setSubView('none')}
                  onInspectMember={handleInspectByUid}
                />
              ) : subView === 'wrapped' ? (
                <CookedWrappedView
                  profile={profile}
                  platforms={platforms}
                  xpLedger={xpLedger}
                  sessions={sessions}
                  appUsage={appUsage}
                  squadRank={mySquadRank}
                  squadSize={rankingsEntries.length}
                  onBack={() => setSubView('none')}
                />
              ) : subView === 'tournament' ? (
                <HungerGamesView
                  entries={rankingsEntries}
                  squadName={activeSquad?.name ?? 'Public Food Chain'}
                  isDemoMode={isDemoMode}
                  isVerifiedCompetitor={verifiedSignals.isVerifiedCompetitor}
                  onBack={() => setSubView('none')}
                  onInspectMember={handleInspectByUid}
                />
              ) : subView === 'roadmap' ? (
                <ComebackHubView
                  profile={profile}
                  dailyLimitMin={account.dailyDistractionLimitMin}
                  platforms={platforms}
                  activeSquad={activeSquad}
                  taxHalvedToday={taxHalvedToday}
                  onBack={() => setSubView('none')}
                  onStartFocus={() => {
                    setSubView('none');
                    setActiveTab('lockin');
                  }}
                  onPostSquadShift={handlePostFeed}
                />
              ) : subView === 'lore' ? (
                <LoreHubView
                  profile={profile}
                  loreState={loreEval.nextState}
                  breakdown={loreEval.breakdown}
                  telemetry={loreTelemetry}
                  availableSkillPoints={loreEval.availableSkillPoints}
                  earnedSkillPoints={loreEval.earnedSkillPoints}
                  canonEvents={canonEvents}
                  taxHalvedToday={taxHalvedToday}
                  isDemoMode={isDemoMode}
                  onBack={() => setSubView('none')}
                  onSyncLore={handleSyncLore}
                  onUnlockSkill={handleUnlockSkill}
                  onActivatePlotArmour={handleActivatePlotArmour}
                  onLogCanonEvent={handleLogCanonEvent}
                />
              ) : activeTab === 'home' ? (
                <KitchenView
                  profile={profile}
                  dailyLimitMin={account.dailyDistractionLimitMin}
                  weeklyActivity={weeklyActivity}
                  platforms={platforms}
                  xpLedger={xpLedger}
                  cookedMeter={cookedMeter}
                  appUsage={appUsage}
                  squadRank={mySquadRank}
                  squadSize={rankingsEntries.length}
                  squadName={activeSquad?.name ?? 'Public Kitchen'}
                  squadIsSample={activeSquad?.isSample ?? isDemoMode}
                  recentFeed={activeSquad?.feed ?? []}
                  loreState={loreEval.nextState}
                  isDemoMode={isDemoMode}
                  ghostMode={Boolean(account.ghostMode)}
                  isVerifiedCompetitor={verifiedSignals.isVerifiedCompetitor}
                  hasRankedPeers={hasRankedPeers}
                  onLogProblemSolved={handleLogProblemSolved}
                  onNavigateTab={(t) => {
                    setSubView('none');
                    setActiveTab(t);
                  }}
                  onOpenSubView={setSubView}
                  onInspectMember={handleInspectByUid}
                  allMembers={rankingsEntries}
                />
              ) : activeTab === 'rankings' ? (
                <RankingsView
                  entries={rankingsEntries}
                  squadName={activeSquad?.name ?? 'Public Food Chain'}
                  isSample={activeSquad?.isSample ?? isDemoMode}
                  isVerifiedCompetitor={verifiedSignals.isVerifiedCompetitor}
                  controlUnknown={cookedMeter.controlStatus === 'unknown'}
                  onInspectMember={handleInspectByUid}
                  onOpenArena={() => setSubView('arena')}
                  onOpenTournament={() => setSubView('tournament')}
                />
              ) : activeTab === 'lockin' ? (
                <LockInView
                  sessions={sessions}
                  onRunningChange={setIsLockInRunning}
                  onCompleteSession={handleCompleteSession}
                />
              ) : activeTab === 'squads' ? (
                <SquadsView
                  squads={squadsList}
                  activeSquadId={activeSquad?.id ?? ''}
                  currentUserUid={profile.uid}
                  onSelectSquad={setActiveSquadId}
                  onCreateSquad={handleCreateSquad}
                  onJoinSquad={handleJoinSquad}
                  onLeaveSquad={handleLeaveSquad}
                  onRemoveMember={handleRemoveSquadMember}
                  onRevokeInvite={handleRevokeSquadInvite}
                  onRegenerateInvite={handleRegenerateSquadInvite}
                  onPostFeed={handlePostFeed}
                  onCreateChallenge={handleCreateChallenge}
                  onIncrementChallenge={handleIncrementChallenge}
                  onInspectMember={(m) => {
                    if (!blockedSet.has(m.uid)) setInspectedMember(m);
                  }}
                  isDemoMode={isDemoMode}
                />
              ) : (
                <ProfileView
                  profile={profile}
                  account={account}
                  platforms={platforms}
                  isDemoMode={isDemoMode}
                  hasPasswordProvider={hasPasswordProvider}
                  onUpdateProfile={handleUpdateProfile}
                  onUpdateAccount={handleUpdateAccount}
                  onOpenSubView={setSubView}
                  onOpenLanding={() => setStage('landing')}
                  onOpenLegal={openLegalPage}
                  onExportData={handleExportData}
                  onUnblockUser={handleUnblockUser}
                  onUnmuteUser={handleUnmuteUser}
                  onDeleteAccount={handleDeleteAccount}
                  onSignOut={handleSignOut}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </Suspense>
      </main>

      <nav
        aria-label="Primary navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-[var(--bg-primary)] border-t border-[var(--border-subtle)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="max-w-5xl mx-auto grid grid-cols-5 h-[60px]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = subView === 'none' && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSubView('none');
                  setActiveTab(item.id);
                }}
                className={`flex flex-col items-center justify-center gap-1 transition-colors ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.5} />
                <span
                  className={`text-[11px] leading-none whitespace-nowrap ${
                    active ? 'font-semibold' : 'font-normal'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <FriendProfileDrawer
        member={inspectedMember}
        isDemoMode={isDemoMode}
        isBlocked={Boolean(inspectedMember && blockedSet.has(inspectedMember.uid))}
        isMuted={Boolean(inspectedMember && mutedSet.has(inspectedMember.uid))}
        onClose={() => setInspectedMember(null)}
        onBlockUser={handleBlockUser}
        onToggleMuteUser={handleToggleMuteUser}
        onReportUser={(target) => {
          setReportContext({
            kind: 'user',
            targetUid: target.uid,
            targetUsername: target.username,
          });
          setLegalPage('contact');
        }}
      />

      {globalOverlays}
    </div>
  );
}

export default function App() {
  return (
    <MotionPrefsProvider>
      <AppContent />
    </MotionPrefsProvider>
  );
}
