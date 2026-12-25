export type AppTab = 'home' | 'rankings' | 'lockin' | 'squads' | 'profile';
export type SubView =
  | 'none'
  | 'platforms'
  | 'damage'
  | 'arena'
  | 'wrapped'
  | 'tournament'
  | 'roadmap'
  | 'lore';
export type AppStage = 'splash' | 'landing' | 'onboarding' | 'auth' | 'setup' | 'app';

export type ToastStage = 0 | 1 | 2 | 3 | 4;

export type CanonEventCategory = 'milestone' | 'breakthrough' | 'setback' | 'clutch' | 'pact';

export type SkillBranchId = 'algorithms' | 'control' | 'shipping';

export interface SkillRequirement {
  minVerifiedXp?: number;
  minFocusMin?: number;
  minStreak?: number;
  minProblems?: number;
  minCommitsWeek?: number;
  minVerifiedPlatforms?: number;
  minCookScore?: number;
  maxDistractionMin?: number;
}

export interface SkillNodeDef {
  id: string;
  branch: SkillBranchId;
  tier: 1 | 2 | 3 | 4;
  title: string;
  description: string;
  perkLabel: string;
  spCost: number;
  auraBonus: number;
  prereqs: string[];
  requirement: SkillRequirement;
  requirementLabel: string;
}

export interface AuraBreakdown {
  codingAura: number;
  focusAura: number;
  streakAura: number;
  skillAura: number;
  canonAura: number;
  totalAura: number;
}

export interface LoreState {
  uid: string;
  toastStage: ToastStage;
  auraPoints: number;
  auraRank: string;
  shieldCharges: number;
  lastShieldUsedDate: string;
  unlockedSkills: string[];
  awardedMilestones: string[];
  skillPointsSpent: number;
}

export interface CanonEvent {
  id: string;
  uid: string;
  title: string;
  description: string;
  category: CanonEventCategory;
  auraDelta: number;
  cookScoreSnapshot: number;
  verified: boolean;
  dateKey: string;
  createdAtMs: number;
}

export interface LoreTelemetryInput {
  verifiedXp: number;
  problemsTotal: number;
  commitsWeek: number;
  focusMinToday: number;
  completedFocusTotalMin: number;
  distractionMinToday: number;
  dailyLimitMin: number;
  streakDays: number;
  cookScore: number;
  verifiedPlatformsCount: number;
  verifiedProblemsTotal?: number;
  verifiedFocusMinToday?: number;
  verifiedStreakDays?: number;
  screenTimeAvailable?: boolean;
}

export type ToastMood =
  | 'idle'
  | 'focused'
  | 'celebrating'
  | 'confused'
  | 'sleepy'
  | 'cooked'
  | 'headchef';

export interface MotionPreferences {
  lowMotion: boolean;
  mascotEnabled: boolean;
  systemReduced: boolean;
}

export type PlatformId = 'github' | 'leetcode' | 'hackerrank' | 'geeksforgeeks' | 'codeforces';
export type ActivitySource = 'live' | 'manual' | 'partial' | 'unavailable' | 'sample';

export interface PlatformDetails {
  profileUrl?: string;
  profileName?: string;
  bioSnippet?: string;
  followers?: number;
  publicRepos?: number;
  eligibleContributionsWeek?: number;
  tokenConfigured?: boolean;
  repos?: Array<{
    name: string;
    description: string;
    language: string;
    stars: number;
    updatedAt: string;
    url: string;
  }>;
  recentEvents?: Array<{
    id: string;
    type: string;
    repo: string;
    summary: string;
    createdAt: string;
  }>;
  rank?: string;
  maxRank?: string;
  maxRating?: number;
  totalContests?: number;
  avgProblemRating?: number;
  maxProblemRating?: number;
  solvedToday?: number;
  solvedWeek?: number;
  recentContests?: Array<{
    contestId: number;
    contestName: string;
    rank: number;
    oldRating: number;
    newRating: number;
  }>;
  cfDifficulty?: {
    band800_1199: number;
    band1200_1599: number;
    band1600_1999: number;
    band2000Plus: number;
    unrated: number;
  };
  recentProblems?: Array<{
    id: string;
    name: string;
    rating: number;
    contestId: number;
    index: string;
  }>;
  lcBreakdown?: {
    easy: number;
    medium: number;
    hard: number;
    all: number;
    totalActiveDays: number;
  };
  recentAc?: Array<{
    id: string;
    title: string;
    titleSlug: string;
    timestamp: string;
  }>;
  hrBadges?: Array<{
    name: string;
    stars: number;
    solved: number;
  }>;
  hrTracks?: Array<{
    name: string;
    score: number;
    rank: number;
  }>;
  limitations?: string;
  activityKeys?: string[];
  verificationProof?: VerificationProof;
}

export type LegalPageId =
  | 'about'
  | 'privacy'
  | 'terms'
  | 'guidelines'
  | 'deletion'
  | 'acknowledgements'
  | 'contact'
  | 'bug';

export interface ChallengeReceipt {
  nonce: string;
  expiresAt: number;
  sig: string;
}

export interface VerificationProof {
  verifiedAt: number;
  sig: string;
}

export interface SyncAttestation {
  nonce: string;
  syncedAt: number;
  sig: string;
}

export interface LedgerProof {
  issuedAt: number;
  sig: string;
}

export interface SafetyReportPayload {
  kind: 'bug' | 'user' | 'feature';
  targetUid?: string;
  targetUsername?: string;
  reason: string;
  details: string;
}

export interface XpLedgerEntry {
  platformId: PlatformId;
  awardedXp: number;
  creditedCount: number;
  fingerprints: string[];
  ledgerProof?: LedgerProof;
}

export interface CookedMeterState {
  score: number;
  levelLabel: string;
  codingSharePct: number;
  controlSharePct: number;
  verifiedXp: number;
  pendingXp: number;
  controlStatus?: 'unknown' | 'self_reported' | 'verified_android';
}

export interface UserAccount {
  uid: string;
  email: string;
  theme: 'dark' | 'light';
  dailyDistractionLimitMin: number;
  distractionTrackingEnabled: boolean;
  showUsageToSquad: boolean;
  publicProfile: boolean;
  hideScreenTimeDetails: boolean;
  ghostMode?: boolean;
  notifySarcastic?: boolean;
  blockedUids?: string[];
  mutedUids?: string[];
  notifyDailyRoast: boolean;
  notifyRankChanges: boolean;
  notifySquadChallenges: boolean;
  notifyStreakAlerts: boolean;
}

export interface CoderProfile {
  uid: string;
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  isPublic: boolean;
  cookScore: number;
  codingScore: number;
  controlScore: number;
  streakDays: number;
  problemsSolvedToday: number;
  problemsSolvedTotal: number;
  githubCommitsWeek: number;
  focusMinutesToday: number;
  distractionMinutesToday: number;
}

export interface PlatformConnection {
  platformId: PlatformId;
  name: string;
  handle: string;
  status: 'connected' | 'disconnected' | 'error';
  verified: boolean;
  ownershipVerified: boolean;
  dataSource: 'live' | 'sample';
  activitySource: ActivitySource;
  verificationToken?: string;
  statusMessage?: string;
  xpAwarded?: number;
  problemsSolved: number;
  streak: number;
  rating: number;
  commits: number;
  lastSyncedLabel: string;
  metricLabel: string;
  details?: PlatformDetails;
}

export interface FocusSession {
  id: string;
  label: string;
  durationMinutes: number;
  completedMinutes: number;
  distractionFree: boolean;
  status: 'completed' | 'aborted';
  timestampLabel: string;
  createdAtMs: number;
}

export interface AppUsageEntry {
  id: string;
  appName: string;
  category: string;
  minutesToday: number;
  dailyLimitMinutes: number;
  weeklyMinutes: number[];
  dataSource: 'sample' | 'manual';
  hasManualLog?: boolean;
}

export interface LeaderboardEntry {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  bio: string;
  cookScore: number;
  codingScore: number;
  controlScore: number;
  problemsToday: number;
  githubCommitsWeek: number;
  streakDays: number;
  distractionMinToday: number;
  rankDelta: number;
  isCurrentUser?: boolean;
  isVerifiedCompetitor?: boolean;
  dataSource: 'live' | 'sample';
}

export interface SquadFeedEvent {
  id: string;
  uid: string;
  username: string;
  avatarUrl: string;
  actionText: string;
  metricText: string;
  type: 'solve' | 'commit' | 'focus' | 'roast' | 'challenge';
  timeLabel: string;
}

export interface SquadChallenge {
  id: string;
  title: string;
  metric: string;
  targetValue: number;
  currentValue: number;
  status: 'active' | 'completed';
  endsLabel: string;
}

export interface SquadData {
  id: string;
  name: string;
  description: string;
  inviteCode: string;
  inviteRevoked?: boolean;
  ownerId: string;
  isSample: boolean;
  members: LeaderboardEntry[];
  feed: SquadFeedEvent[];
  challenges: SquadChallenge[];
}

export interface WeeklyActivityPoint {
  day: string;
  problems: number;
  commits: number;
  focusMin: number;
  distractionMin: number;
  cookScore: number;
}
