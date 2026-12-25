import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDown, ArrowUp, Minus, Swords, Trophy } from 'lucide-react';
import type { LeaderboardEntry } from '../types';
import { Avatar } from './Avatar';
import { CelebrationParticles, useMotionPrefs } from './MotionPrimitives';
import { ToastCameo } from './ToastMascot';

interface RankingsViewProps {
  entries: LeaderboardEntry[];
  squadName: string;
  isSample: boolean;
  isVerifiedCompetitor?: boolean;
  controlUnknown?: boolean;
  onInspectMember: (uid: string) => void;
  onOpenArena?: () => void;
  onOpenTournament?: () => void;
}

type Timeframe = 'daily' | 'weekly' | 'monthly';
type Category = 'overall' | 'coding' | 'control';

const TIMEFRAME_MULTIPLIER: Record<Timeframe, number> = {
  daily: 1,
  weekly: 4.8,
  monthly: 18.5,
};

export function RankingsView({
  entries,
  squadName,
  isSample,
  isVerifiedCompetitor = false,
  controlUnknown = false,
  onInspectMember,
  onOpenArena,
  onOpenTournament,
}: RankingsViewProps) {
  const { reduceMotion } = useMotionPrefs();
  const [timeframe, setTimeframe] = useState<Timeframe>('daily');
  const [category, setCategory] = useState<Category>('overall');
  const [dismissedChefToast, setDismissedChefToast] = useState(false);

  // Track real position shifts across re-sorts without fabricating random deltas
  const prevRanksRef = useRef<Map<string, number>>(new Map());
  const [observedShift, setObservedShift] = useState<Map<string, number>>(new Map());

  const ranked = useMemo(() => {
    const mult = TIMEFRAME_MULTIPLIER[timeframe];
    return [...entries]
      .map((entry) => {
        const baseScore =
          category === 'overall'
            ? entry.cookScore
            : category === 'coding'
              ? entry.codingScore
              : entry.controlScore;

        const shift =
          timeframe === 'weekly'
            ? entry.githubCommitsWeek * 4 - entry.distractionMinToday
            : timeframe === 'monthly'
              ? entry.streakDays * 12
              : 0;

        const computedScore = Math.max(
          0,
          Math.round(baseScore * (timeframe === 'daily' ? 1 : mult * 0.25) + shift)
        );
        const delta =
          timeframe === 'daily'
            ? entry.rankDelta
            : category === 'control'
              ? entry.distractionMinToday < 45
                ? 1
                : -1
              : entry.rankDelta;

        return {
          ...entry,
          computedScore,
          computedDelta: delta,
        };
      })
      .sort((a, b) => b.computedScore - a.computedScore);
  }, [entries, timeframe, category]);

  useEffect(() => {
    const nextMap = new Map<string, number>();
    const shifts = new Map<string, number>();
    ranked.forEach((entry, idx) => {
      nextMap.set(entry.uid, idx);
      const prevIdx = prevRanksRef.current.get(entry.uid);
      if (prevIdx !== undefined && prevIdx !== idx) {
        shifts.set(entry.uid, prevIdx - idx);
      }
    });
    prevRanksRef.current = nextMap;
    setObservedShift(shifts);
  }, [ranked]);

  const isEntryVerified = (entry: LeaderboardEntry) =>
    isSample || (entry.isVerifiedCompetitor ?? (entry.isCurrentUser ? isVerifiedCompetitor : entry.cookScore > 0 && entry.codingScore > 0));

  const verifiedRanked = ranked.filter(isEntryVerified);
  const headChef = verifiedRanked[0];
  const lastPlace = verifiedRanked[verifiedRanked.length - 1];
  const showVerifiedStandings = isSample || isVerifiedCompetitor;
  const currentUserIsHeadChef = Boolean(
    showVerifiedStandings && verifiedRanked.length > 1 && headChef?.isCurrentUser && headChef.computedScore > 0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[var(--text-secondary)]">
            {squadName} · {isSample ? 'Sample Standings' : 'Open Beta Standings'} · Coding XP (Verified APIs) &amp; Control ({controlUnknown ? 'Screen-Time Unknown' : 'Self-Reported'})
            {!showVerifiedStandings
              ? ' · Unranked until you verify platform ownership'
              : verifiedRanked.length <= 1
                ? ' · Solo view (join a squad to compete)'
                : ''}
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight">The Food Chain</h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {onOpenArena && (
            <button
              type="button"
              onClick={onOpenArena}
              className="min-h-[40px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Swords className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Cook-offs & Rivals</span>
            </button>
          )}
          {onOpenTournament && (
            <button
              type="button"
              onClick={onOpenTournament}
              className="min-h-[40px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Trophy className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Hunger Games</span>
            </button>
          )}
        </div>
      </div>

      {currentUserIsHeadChef && !dismissedChefToast && (
        <ToastCameo
          mood="headchef"
          title="Head Chef"
          message={`You hold #01 in ${squadName} (${category}, ${timeframe}). Stay locked in.`}
          onDismiss={() => setDismissedChefToast(true)}
        />
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          {(['daily', 'weekly', 'monthly'] as Timeframe[]).map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => setTimeframe(tf)}
              className={`flex-1 sm:flex-initial min-h-[40px] px-4 rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                timeframe === tf
                  ? 'bg-[var(--accent-solid)] text-[var(--accent-text)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>

        <div className="flex items-center p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          {([
            { id: 'overall', label: 'Overall' },
            { id: 'coding', label: 'Coding' },
            { id: 'control', label: 'Control' },
          ] as { id: Category; label: string }[]).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`flex-1 sm:flex-initial min-h-[40px] px-4 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                category === cat.id
                  ? 'bg-[var(--accent-solid)] text-[var(--accent-text)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {headChef && lastPlace && verifiedRanked.length > 1 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => onInspectMember(headChef.uid)}
            className="relative overflow-hidden text-left border border-[var(--text-primary)] bg-[var(--bg-surface)] rounded-2xl p-5 flex items-center justify-between gap-4 transition-transform active:scale-[0.99]"
          >
            <CelebrationParticles active={currentUserIsHeadChef} />
            <div className="space-y-1 min-w-0">
              <p className="text-xs font-medium text-[var(--text-primary)]">01 · Head Chef</p>
              <p className="font-display text-xl font-bold truncate">@{headChef.username}</p>
              <p className="text-xs text-[var(--text-secondary)] font-mono-num">
                {headChef.computedScore.toLocaleString()} pts · {headChef.problemsToday} solved today
              </p>
            </div>
            <Avatar src={headChef.avatarUrl} name={headChef.displayName} size="lg" />
          </button>

          <button
            type="button"
            onClick={() => onInspectMember(lastPlace.uid)}
            className="text-left border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 flex items-center justify-between gap-4 transition-transform active:scale-[0.99]"
          >
            <div className="space-y-1 min-w-0">
              <p className="text-xs text-[var(--text-secondary)]">
                {String(verifiedRanked.length).padStart(2, '0')} · Absolutely Cooked
              </p>
              <p className="font-display text-xl font-bold truncate">@{lastPlace.username}</p>
              <p className="text-xs text-[var(--text-secondary)] font-mono-num">
                {lastPlace.computedScore.toLocaleString()} pts · {lastPlace.distractionMinToday}m scroll
              </p>
            </div>
            <Avatar src={lastPlace.avatarUrl} name={lastPlace.displayName} size="lg" />
          </button>
        </div>
      )}

      <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
        {ranked.map((entry) => {
          const isRanked = isEntryVerified(entry);
          const verifiedIdx = isRanked ? verifiedRanked.findIndex((v) => v.uid === entry.uid) : -1;
          const isFirst = isRanked && verifiedRanked.length > 1 && verifiedIdx === 0;
          const isLast = isRanked && verifiedRanked.length > 1 && verifiedIdx === verifiedRanked.length - 1;
          const roleTitle = isFirst ? 'Head Chef' : isLast ? 'Absolutely Cooked' : null;
          const liveShift = observedShift.get(entry.uid) ?? 0;
          const displayDelta = liveShift !== 0 ? liveShift : entry.computedDelta;

          return (
            <motion.button
              key={entry.uid}
              layout={!reduceMotion}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              type="button"
              onClick={() => onInspectMember(entry.uid)}
              className={`w-full min-h-[68px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left transition-colors hover:bg-[var(--bg-primary)]/40 ${
                entry.isCurrentUser ? 'bg-[var(--bg-primary)]/60' : ''
              }`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="w-6 text-sm font-mono-num text-[var(--text-secondary)] shrink-0">
                  {isRanked && verifiedIdx >= 0 ? String(verifiedIdx + 1).padStart(2, '0') : '—'}
                </span>
                <Avatar src={entry.avatarUrl} name={entry.displayName} size="sm" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold truncate">
                      @{entry.username}
                      {entry.isCurrentUser ? ' (you)' : ''}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] truncate">
                    {!isRanked ? 'Unranked (Unverified) · ' : roleTitle ? `${roleTitle} · ` : ''}
                    {category === 'control'
                      ? controlUnknown && entry.isCurrentUser
                        ? 'Screen time unknown'
                        : `${entry.distractionMinToday}m scroll today`
                      : `${entry.problemsToday} solved · ${entry.githubCommitsWeek} commits`}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <div className="flex items-center gap-1 text-xs font-mono-num text-[var(--text-secondary)]">
                  {displayDelta > 0 ? (
                    <>
                      <ArrowUp className="w-3.5 h-3.5 text-[var(--text-primary)]" strokeWidth={2} />
                      <span className="text-[var(--text-primary)]">{displayDelta}</span>
                    </>
                  ) : displayDelta < 0 ? (
                    <>
                      <ArrowDown className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>{Math.abs(displayDelta)}</span>
                    </>
                  ) : (
                    <Minus className="w-3.5 h-3.5" strokeWidth={1.5} />
                  )}
                </div>
                <span className="font-display text-lg sm:text-xl font-bold tabular-nums w-16 text-right">
                  {entry.computedScore.toLocaleString()}
                </span>
              </div>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
