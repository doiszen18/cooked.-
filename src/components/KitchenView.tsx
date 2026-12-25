import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  Flame,
  GitCommitHorizontal,
  Map,
  Plus,
  Receipt,
  Shield,
  ShieldAlert,
  Sparkles,
  Swords,
  Terminal,
  Trophy,
} from 'lucide-react';
import { motion } from 'motion/react';
import { TOAST_STAGES } from '../data/loreData';
import { KITCHEN_ROASTS } from '../data/sampleData';
import type {
  AppTab,
  AppUsageEntry,
  CoderProfile,
  CookedMeterState,
  LeaderboardEntry,
  LoreState,
  PlatformConnection,
  PlatformId,
  SquadFeedEvent,
  SubView,
  ToastMood,
  WeeklyActivityPoint,
  XpLedgerEntry,
} from '../types';
import { AnimatedNumber } from './AnimatedNumber';
import { Avatar } from './Avatar';
import { MagneticButton, MaskedReveal, useMotionPrefs } from './MotionPrimitives';
import { ToastCameo } from './ToastMascot';

interface KitchenViewProps {
  profile: CoderProfile;
  dailyLimitMin: number;
  weeklyActivity: WeeklyActivityPoint[];
  platforms: PlatformConnection[];
  xpLedger: Record<PlatformId, XpLedgerEntry>;
  cookedMeter: CookedMeterState;
  appUsage: AppUsageEntry[];
  squadRank: number;
  squadSize: number;
  squadName: string;
  squadIsSample: boolean;
  recentFeed: SquadFeedEvent[];
  loreState: LoreState;
  isDemoMode: boolean;
  ghostMode?: boolean;
  isVerifiedCompetitor?: boolean;
  hasRankedPeers?: boolean;
  onLogProblemSolved: () => void;
  onNavigateTab: (tab: AppTab) => void;
  onOpenSubView: (view: SubView) => void;
  onInspectMember: (uid: string) => void;
  allMembers: LeaderboardEntry[];
}

export function KitchenView({
  profile,
  dailyLimitMin,
  weeklyActivity,
  platforms,
  xpLedger,
  cookedMeter,
  appUsage,
  squadRank,
  squadSize,
  squadName,
  squadIsSample,
  recentFeed,
  loreState,
  isDemoMode,
  ghostMode = false,
  isVerifiedCompetitor = false,
  hasRankedPeers = false,
  onLogProblemSolved,
  onNavigateTab,
  onOpenSubView,
  onInspectMember,
}: KitchenViewProps) {
  const { reduceMotion } = useMotionPrefs();
  const [graphMode, setGraphMode] = useState<'score' | 'balance'>('score');
  const [selectedDayIndex, setSelectedDayIndex] = useState(weeklyActivity.length - 1);
  const [expandedReceiptId, setExpandedReceiptId] = useState<PlatformId | null>(null);
  const [toastDismissed, setToastDismissed] = useState(false);

  const roastLine = useMemo(() => {
    if (profile.distractionMinutesToday > dailyLimitMin) {
      return "It's giving procrastination.";
    }
    if (profile.problemsSolvedToday >= 5) {
      return 'Rare academic comeback detected.';
    }
    const idx = (profile.cookScore + profile.problemsSolvedToday) % KITCHEN_ROASTS.length;
    return KITCHEN_ROASTS[idx];
  }, [profile.cookScore, profile.problemsSolvedToday, profile.distractionMinutesToday, dailyLimitMin]);

  const greeting = useMemo(() => {
    const hr = new Date().getHours();
    if (hr < 12) return 'Morning shift';
    if (hr < 18) return 'Afternoon grind';
    return 'Late-night shift';
  }, []);

  const livePlatformsCount = platforms.filter(
    (p) => p.status === 'connected' && (p.activitySource === 'live' || p.activitySource === 'partial')
  ).length;
  const connectedPlatforms = platforms.filter((p) => p.status === 'connected');
  const connectedCount = connectedPlatforms.length;
  const controlUnknown = cookedMeter.controlStatus === 'unknown';
  const totalDistractionMin = appUsage.reduce((acc, item) => acc + item.minutesToday, 0);
  const selectedDay = weeklyActivity[selectedDayIndex] ?? weeklyActivity[weeklyActivity.length - 1];
  const maxScore = Math.max(...weeklyActivity.map((w) => w.cookScore), 100);
  const maxBalance = Math.max(...weeklyActivity.map((w) => Math.max(w.focusMin, w.distractionMin)), 60);

  const showLiveRank = isDemoMode || (isVerifiedCompetitor && hasRankedPeers);

  const toastState: { mood: ToastMood; title: string; message: string } = useMemo(() => {
    if (showLiveRank && squadRank === 1 && profile.cookScore > 0 && squadSize > 1) {
      return {
        mood: 'headchef',
        title: 'Head Chef status',
        message: 'Leading the squad right now. Keep the streak clean.',
      };
    }
    if (!controlUnknown && totalDistractionMin > dailyLimitMin) {
      return {
        mood: 'cooked',
        title: 'Toast check-in',
        message: 'Over your daily scroll limit—even a 15m Lock In turns the shift around.',
      };
    }
    if (profile.focusMinutesToday >= 50) {
      return {
        mood: 'focused',
        title: 'Dialed in',
        message: `${profile.focusMinutesToday}m of focus logged today. Momentum is real.`,
      };
    }
    return {
      mood: 'idle',
      title: 'Kitchen is open',
      message: 'Start a Lock In timer or verify a coding profile to generate today’s receipts.',
    };
  }, [showLiveRank, squadRank, profile.cookScore, profile.focusMinutesToday, squadSize, controlUnknown, totalDistractionMin, dailyLimitMin]);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <p className="text-xs text-[var(--text-secondary)]">
            {greeting} · @{profile.username} · {isDemoMode ? 'Sample Kitchen' : 'Synced Kitchen'}
            {ghostMode ? ' · Ghost Mode (Hidden from Public Chain)' : ''}
          </p>
          <MaskedReveal>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-balance">
              {roastLine}
            </h1>
          </MaskedReveal>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab('profile')}
          aria-label="Open profile"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
        >
          <Avatar src={profile.avatarUrl} name={profile.displayName} size="md" />
        </button>
      </div>

      {!toastDismissed && (
        <ToastCameo
          mood={toastState.mood}
          stage={loreState.toastStage}
          title={`${toastState.title} · ${TOAST_STAGES[loreState.toastStage]?.name ?? 'Toast'}`}
          message={`${toastState.message} (${loreState.auraPoints} Aura · ${loreState.auraRank})`}
          actionLabel="Open Lore"
          onAction={() => onOpenSubView('lore')}
          onDismiss={() => setToastDismissed(true)}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <motion.section
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-7 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <span className="text-xs text-[var(--text-secondary)]">Cook Score</span>
              <div className="font-display text-6xl sm:text-7xl font-bold tracking-tighter leading-none">
                <AnimatedNumber value={profile.cookScore} />
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('rankings')}
              className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-primary)] transition-colors flex items-center gap-2 text-xs font-medium shrink-0"
            >
              <span className="font-mono-num">
                {showLiveRank ? `#${squadRank}/${squadSize}` : 'Unranked'}
              </span>
              <span className="text-[var(--text-secondary)] hidden sm:inline truncate max-w-[140px]">
                {showLiveRank
                  ? squadName
                  : !isVerifiedCompetitor
                    ? 'Verify Platform'
                    : ghostMode
                      ? 'Solo · Ghost'
                      : 'Solo · Join Squad'}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>

          <div className="space-y-2 pt-3 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">
                Cooked Meter · <span className="text-[var(--text-primary)] font-medium">{cookedMeter.levelLabel}</span>
              </span>
              <span className="font-mono-num text-[var(--text-secondary)]">
                {cookedMeter.verifiedXp} verified XP
                {cookedMeter.pendingXp > 0 ? ` · ${cookedMeter.pendingXp} pending verify` : ''}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] overflow-hidden flex">
              <div
                style={{ width: `${cookedMeter.codingSharePct}%` }}
                className="h-full bg-[var(--text-primary)] transition-all duration-300"
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono-num text-[var(--text-secondary)]">
              <span>Coding {cookedMeter.codingSharePct}%</span>
              <span>
                {controlUnknown ? 'Control Unknown' : `Control ${cookedMeter.controlSharePct}%`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-4 border-t border-[var(--border-subtle)]">
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Coding</p>
              <p className="font-display text-xl sm:text-2xl font-bold tabular-nums mt-0.5">
                <AnimatedNumber value={profile.codingScore} />
              </p>
            </div>
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Control</p>
              {controlUnknown ? (
                <p className="font-display text-lg sm:text-xl font-semibold text-[var(--text-secondary)] mt-0.5">
                  Unknown
                </p>
              ) : (
                <p className="font-display text-xl sm:text-2xl font-bold tabular-nums mt-0.5">
                  <AnimatedNumber value={profile.controlScore} />
                </p>
              )}
            </div>
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Streak</p>
              <p className="font-display text-xl sm:text-2xl font-bold tabular-nums mt-0.5 flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-[var(--text-primary)] shrink-0" strokeWidth={1.75} />
                <AnimatedNumber value={profile.streakDays} suffix="d" />
              </p>
            </div>
          </div>
        </motion.section>

        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-5 grid grid-cols-2 gap-4"
        >
          <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--text-secondary)]">Solved Today</span>
              <Terminal className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
            </div>
            <div>
              <p className="font-display text-4xl font-bold tracking-tight tabular-nums">
                <AnimatedNumber value={profile.problemsSolvedToday} />
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-1 tabular-nums">
                {profile.problemsSolvedTotal} lifetime
              </p>
            </div>
            <MagneticButton
              type="button"
              onClick={onLogProblemSolved}
              className="w-full min-h-[40px] rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium flex items-center justify-center gap-1.5 transition-transform"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
              <span>Log Solved</span>
            </MagneticButton>
          </div>

          <button
            type="button"
            onClick={() => onOpenSubView('platforms')}
            className="text-left border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors"
          >
            <div className="flex items-center justify-between w-full">
              <span className="text-xs text-[var(--text-secondary)]">GitHub / wk</span>
              <GitCommitHorizontal className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
            </div>
            <div>
              <p className="font-display text-4xl font-bold tracking-tight tabular-nums">
                <AnimatedNumber value={profile.githubCommitsWeek} />
              </p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                {livePlatformsCount > 0
                  ? `${livePlatformsCount} live · ${connectedCount} linked`
                  : isDemoMode
                    ? `${connectedCount} linked (sample)`
                    : `${connectedCount} linked · Tap to connect`}
              </p>
            </div>
            <div className="flex items-center justify-between w-full text-xs font-medium pt-1 border-t border-[var(--border-subtle)]">
              <span>Platforms</span>
              <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.5} />
            </div>
          </button>

          <button
            type="button"
            onClick={() => onOpenSubView('damage')}
            className="col-span-2 text-left border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-4 transition-colors"
          >
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                <span>Damage Report · Brainrot Today</span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-2xl sm:text-3xl font-bold tabular-nums">
                  {totalDistractionMin}m
                </span>
                <span className="text-xs text-[var(--text-secondary)] tabular-nums">
                  / {dailyLimitMin}m limit ·{' '}
                  {totalDistractionMin > dailyLimitMin ? 'Over limit' : 'Under control'}
                </span>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.5} />
          </button>
        </motion.div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight">Weekly Trajectory</h2>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                {selectedDay.day}: {selectedDay.cookScore} score · {selectedDay.problems} solved ·{' '}
                {selectedDay.focusMin}m focus · {selectedDay.distractionMin}m scroll
              </p>
            </div>
            <div className="flex items-center p-1 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setGraphMode('score')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  graphMode === 'score'
                    ? 'bg-[var(--accent-solid)] text-[var(--accent-text)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Cook Score
              </button>
              <button
                type="button"
                onClick={() => setGraphMode('balance')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  graphMode === 'balance'
                    ? 'bg-[var(--accent-solid)] text-[var(--accent-text)]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Focus vs Scroll
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-40 pt-4">
            {weeklyActivity.map((point, idx) => {
              const active = idx === selectedDayIndex;
              if (graphMode === 'score') {
                const heightPct = Math.max(12, Math.round((point.cookScore / maxScore) * 100));
                return (
                  <button
                    key={point.day}
                    type="button"
                    onClick={() => setSelectedDayIndex(idx)}
                    className="h-full flex flex-col items-center justify-end gap-2 group"
                  >
                    <span className="text-[11px] font-mono-num text-[var(--text-secondary)] opacity-0 group-hover:opacity-100 transition-opacity">
                      {point.cookScore}
                    </span>
                    <div className="w-full flex-1 flex items-end justify-center">
                      <motion.div
                        initial={reduceMotion ? false : { height: '8%' }}
                        animate={{ height: `${heightPct}%` }}
                        transition={{ duration: 0.45, delay: idx * 0.03, ease: [0.16, 1, 0.3, 1] }}
                        className={`w-full max-w-[32px] rounded-md transition-colors ${
                          active
                            ? 'bg-[var(--text-primary)]'
                            : 'bg-[var(--border-subtle)] group-hover:bg-[var(--text-secondary)]'
                        }`}
                      />
                    </div>
                    <span
                      className={`text-xs font-mono-num ${
                        active ? 'text-[var(--text-primary)] font-semibold' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {point.day}
                    </span>
                  </button>
                );
              }

              const focusPct = Math.max(10, Math.round((point.focusMin / maxBalance) * 100));
              const scrollPct = Math.max(10, Math.round((point.distractionMin / maxBalance) * 100));
              return (
                <button
                  key={point.day}
                  type="button"
                  onClick={() => setSelectedDayIndex(idx)}
                  className="h-full flex flex-col items-center justify-end gap-2 group"
                >
                  <div className="w-full flex-1 flex items-end justify-center gap-1">
                    <motion.div
                      initial={reduceMotion ? false : { height: '8%' }}
                      animate={{ height: `${focusPct}%` }}
                      transition={{ duration: 0.45, delay: idx * 0.03, ease: [0.16, 1, 0.3, 1] }}
                      className={`w-2.5 rounded-sm transition-colors ${
                        active ? 'bg-[var(--text-primary)]' : 'bg-[var(--text-secondary)]'
                      }`}
                    />
                    <motion.div
                      initial={reduceMotion ? false : { height: '8%' }}
                      animate={{ height: `${scrollPct}%` }}
                      transition={{ duration: 0.45, delay: idx * 0.03 + 0.04, ease: [0.16, 1, 0.3, 1] }}
                      className="w-2.5 rounded-sm border border-[var(--text-secondary)] bg-transparent"
                    />
                  </div>
                  <span
                    className={`text-xs font-mono-num ${
                      active ? 'text-[var(--text-primary)] font-semibold' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {point.day}
                  </span>
                </button>
              );
            })}
          </div>

          {graphMode === 'balance' && (
            <div className="flex items-center gap-4 text-xs text-[var(--text-secondary)]">
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-2.5 h-2.5 bg-[var(--text-primary)] rounded-xs" />
                Focus min
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-2.5 h-2.5 border border-[var(--text-secondary)] rounded-xs" />
                Scroll min
              </span>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight">Recent Activity</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {squadName} · {squadIsSample ? 'Sample Squad' : 'Live Squad'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('squads')}
              className="min-h-[44px] px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              Open Squad
            </button>
          </div>

          {recentFeed.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-6">
              No squad activity yet. Create or join a squad to track live check-ins.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {recentFeed.slice(0, 4).map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onInspectMember(ev.uid)}
                  className="w-full py-3 first:pt-1 last:pb-1 flex items-start gap-3 text-left hover:opacity-80 transition-opacity"
                >
                  <Avatar src={ev.avatarUrl} name={ev.username} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-snug">
                      <span className="font-medium">@{ev.username}</span>{' '}
                      <span className="text-[var(--text-secondary)]">{ev.actionText}</span>
                    </p>
                    <p className="text-xs font-mono-num text-[var(--text-secondary)] mt-1">
                      {ev.metricText} · {ev.timeLabel}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Expandable Receipts */}
      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight">Receipts & Platform Activity</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Deduplicated platform proofs, synced repositories, and verified XP ledger
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenSubView('platforms')}
            className="min-h-[38px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <span>Manage Sync</span>
            <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        </div>

        {connectedPlatforms.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] py-3">
            No platforms connected yet. Link GitHub, Codeforces, LeetCode, or HackerRank in Connected Platforms to generate live activity receipts.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {connectedPlatforms.map((p) => {
              const creditedXp = xpLedger[p.platformId]?.awardedXp ?? p.xpAwarded ?? 0;
              const isExpanded = expandedReceiptId === p.platformId;
              return (
                <div
                  key={p.platformId}
                  className="p-4 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] space-y-2.5"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedReceiptId(isExpanded ? null : p.platformId)}
                    className="w-full text-left space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-display text-sm font-bold">{p.name}</span>
                        {p.ownershipVerified && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[var(--text-primary)] shrink-0" strokeWidth={1.75} />
                        )}
                        <span className="text-[11px] font-mono-num text-[var(--text-secondary)] truncate">
                          @{p.handle}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono-num text-[var(--text-primary)]">
                          {creditedXp} XP
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-[var(--text-secondary)] transition-transform ${
                            isExpanded ? 'rotate-180' : ''
                          }`}
                          strokeWidth={1.75}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                      <span>
                        {p.ownershipVerified ? 'Ownership Verified' : 'Unverified'} · Source: {p.activitySource}
                      </span>
                      <span className="font-mono-num">{p.metricLabel}</span>
                    </div>
                  </button>

                  {p.platformId === 'github' && p.details?.recentEvents && p.details.recentEvents.length > 0 && (
                    <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1">
                      {p.details.recentEvents.slice(0, isExpanded ? 5 : 2).map((ev) => (
                        <p key={ev.id} className="text-[11px] text-[var(--text-secondary)] truncate">
                          <span className="font-mono-num text-[var(--text-primary)]">{ev.repo}</span> · {ev.summary}
                        </p>
                      ))}
                      {isExpanded && p.details.repos && p.details.repos.length > 0 && (
                        <p className="text-[11px] font-mono-num text-[var(--text-secondary)] pt-1">
                          Top repos: {p.details.repos.slice(0, 3).map((r) => r.name).join(', ')}
                        </p>
                      )}
                    </div>
                  )}

                  {p.platformId === 'codeforces' && p.details?.recentProblems && p.details.recentProblems.length > 0 && (
                    <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1">
                      {p.details.recentProblems.slice(0, isExpanded ? 5 : 2).map((prob) => (
                        <p key={prob.id} className="text-[11px] text-[var(--text-secondary)] truncate">
                          <span className="font-mono-num text-[var(--text-primary)]">
                            {prob.rating > 0 ? `${prob.rating}` : 'NR'}
                          </span>{' '}
                          · {prob.name}
                        </p>
                      ))}
                      {isExpanded && p.details.rank && (
                        <p className="text-[11px] font-mono-num text-[var(--text-secondary)] pt-1">
                          Rank: {p.details.rank} · Max {p.details.maxRating ?? p.rating}
                        </p>
                      )}
                    </div>
                  )}

                  {p.platformId === 'leetcode' && p.details?.lcBreakdown && (
                    <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1">
                      <p className="text-[11px] font-mono-num text-[var(--text-secondary)]">
                        Easy {p.details.lcBreakdown.easy} · Med {p.details.lcBreakdown.medium} · Hard{' '}
                        {p.details.lcBreakdown.hard}
                      </p>
                      {isExpanded && p.details.recentAc && p.details.recentAc.length > 0 && (
                        <p className="text-[11px] text-[var(--text-secondary)] truncate">
                          Latest AC: {p.details.recentAc.slice(0, 2).map((a) => a.title).join(' · ')}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Competition, Lore & Comeback Modes */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          {
            view: 'lore' as SubView,
            icon: Shield,
            eyebrow: `Stage ${loreState.toastStage} · ${loreState.auraPoints} Aura`,
            title: 'Lore & Skill Tree',
            desc: `Toast evolution, Plot Armour (${loreState.shieldCharges}/3), and Canon Events.`,
          },
          {
            view: 'arena' as SubView,
            icon: Swords,
            eyebrow: 'Head-to-head',
            title: 'Cook-offs & Rivals',
            desc: '1v1 sprints, academic rivals, and squad vs squad.',
          },
          {
            view: 'tournament' as SubView,
            icon: Trophy,
            eyebrow: 'Elimination',
            title: 'Hunger Games',
            desc: 'Monochrome bracket for your squad or public field.',
          },
          {
            view: 'roadmap' as SubView,
            icon: Map,
            eyebrow: 'Comeback',
            title: 'Arc, DSA & Tax',
            desc: 'DSA roadmap, brainrot tax, and Lock In Together.',
          },
          {
            view: 'wrapped' as SubView,
            icon: Sparkles,
            eyebrow: 'Recap',
            title: 'Cooked Wrapped',
            desc: 'Chaptered proof card from your real receipts.',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.view}
              type="button"
              onClick={() => onOpenSubView(card.view)}
              className="text-left border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors group"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-mono-num text-[var(--text-secondary)]">
                  {card.eyebrow}
                </span>
                <Icon className="w-4 h-4 text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors" strokeWidth={1.6} />
              </div>
              <div className="space-y-1">
                <p className="font-display text-base font-bold">{card.title}</p>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{card.desc}</p>
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
