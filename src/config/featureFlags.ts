export const FEATURE_FLAGS = {
  /** Native Android UsageStatsManager / Digital Wellbeing bridge is not included in the web Open Beta. */
  nativeAndroidUsageBridge: false,
  /** Paid subscriptions, billing, and boosted placements are disabled in Open Beta. */
  payments: false,
  /** Automatic third-party OAuth posting to external social networks is disabled. */
  autoExternalSharing: false,
  /** Global public leaderboard across strangers remains disabled until server-written score enforcement is enabled. */
  publicGlobalLeaderboard: false,
  /** Unverified users cannot enter live competitive Cook-offs, Hunger Games brackets, or ranked podiums. */
  unverifiedCompetitiveModes: false,
} as const;
