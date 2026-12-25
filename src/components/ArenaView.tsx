import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Check, Flame, Shield, Swords, Users } from 'lucide-react';
import { FEATURE_FLAGS } from '../config/featureFlags';
import type { CoderProfile, LeaderboardEntry, SquadData } from '../types';
import { Avatar } from './Avatar';
import { CelebrationParticles, MagneticButton, MaskedReveal, useMotionPrefs } from './MotionPrimitives';
import { ToastCameo } from './ToastMascot';

interface ArenaViewProps {
  profile: CoderProfile;
  entries: LeaderboardEntry[];
  squads: SquadData[];
  isDemoMode?: boolean;
  isVerifiedCompetitor?: boolean;
  onBack: () => void;
  onInspectMember: (uid: string) => void;
}

type ArenaTab = 'cookoffs' | 'rivals' | 'squads';
type ChallengeMetric = 'cookScore' | 'problemsToday' | 'codingScore' | 'controlScore';

interface DuelRecord {
  id: string;
  opponentUid: string;
  opponentUsername: string;
  opponentDisplayName: string;
  opponentAvatarUrl: string;
  metric: ChallengeMetric;
  startOpponentScore: number;
  status: 'active' | 'settled';
  createdAtMs: number;
}

const METRIC_LABELS: Record<ChallengeMetric, string> = {
  cookScore: 'Cook Score',
  problemsToday: 'Problems Today',
  codingScore: 'Coding Score',
  controlScore: 'Control Score',
};

function readMetricValue(
  source: { cookScore: number; problemsToday?: number; problemsSolvedToday?: number; codingScore: number; controlScore: number },
  metric: ChallengeMetric
): number {
  if (metric === 'problemsToday') return source.problemsToday ?? source.problemsSolvedToday ?? 0;
  return source[metric];
}

export function ArenaView({
  profile,
  entries,
  squads,
  isDemoMode = false,
  isVerifiedCompetitor = false,
  onBack,
  onInspectMember,
}: ArenaViewProps) {
  const { reduceMotion } = useMotionPrefs();
  const [tab, setTab] = useState<ArenaTab>('cookoffs');
  const [selectedMetric, setSelectedMetric] = useState<ChallengeMetric>('cookScore');
  const [selectedOpponentUid, setSelectedOpponentUid] = useState<string>('');

  const storageKey = `cooked_arena_${profile.uid}`;
  const rivalKey = `cooked_rival_${profile.uid}`;

  const [duels, setDuels] = useState<DuelRecord[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as DuelRecord[]) : [];
    } catch {
      return [];
    }
  });

  const [rivalUid, setRivalUid] = useState<string>(() => {
    try {
      return localStorage.getItem(rivalKey) ?? '';
    } catch {
      return '';
    }
  });

  const [vsIntro, setVsIntro] = useState<{
    opponent: LeaderboardEntry;
    metric: ChallengeMetric;
    countdown: number;
  } | null>(null);
  const [celebrating, setCelebrating] = useState(false);

  const unverifiedGateActive =
    !isDemoMode && !FEATURE_FLAGS.unverifiedCompetitiveModes && !isVerifiedCompetitor;

  const opponents = useMemo(
    () =>
      entries.filter((e) => {
        if (e.uid === profile.uid) return false;
        if (!isDemoMode && !FEATURE_FLAGS.unverifiedCompetitiveModes) {
          return Boolean(e.isVerifiedCompetitor) && e.cookScore > 0;
        }
        return true;
      }),
    [entries, profile.uid, isDemoMode]
  );

  const activeOpponent =
    opponents.find((o) => o.uid === selectedOpponentUid) ?? opponents[0] ?? null;

  const pinnedRival =
    opponents.find((o) => o.uid === rivalUid) ?? opponents[0] ?? null;

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(duels));
    } catch {
      // Ignore storage quota issues
    }
  }, [duels, storageKey]);

  useEffect(() => {
    try {
      if (rivalUid) localStorage.setItem(rivalKey, rivalUid);
    } catch {
      // Ignore
    }
  }, [rivalUid, rivalKey]);

  // Countdown tick for VS overlay
  useEffect(() => {
    if (!vsIntro) return;
    if (reduceMotion) return;
    if (vsIntro.countdown <= 0) {
      const t = window.setTimeout(() => setVsIntro(null), 650);
      return () => window.clearTimeout(t);
    }
    const id = window.setTimeout(() => {
      setVsIntro((prev) => (prev ? { ...prev, countdown: prev.countdown - 1 } : null));
    }, 680);
    return () => window.clearTimeout(id);
  }, [vsIntro, reduceMotion]);

  const handleLaunchCookoff = () => {
    if (!activeOpponent) return;
    const record: DuelRecord = {
      id: `duel_${Date.now().toString(36)}`,
      opponentUid: activeOpponent.uid,
      opponentUsername: activeOpponent.username,
      opponentDisplayName: activeOpponent.displayName,
      opponentAvatarUrl: activeOpponent.avatarUrl,
      metric: selectedMetric,
      startOpponentScore: readMetricValue(activeOpponent, selectedMetric),
      status: 'active',
      createdAtMs: Date.now(),
    };
    setDuels((prev) => [record, ...prev]);
    if (!reduceMotion) {
      setVsIntro({ opponent: activeOpponent, metric: selectedMetric, countdown: 3 });
    }
  };

  const handleSettleDuel = (id: string, isWin: boolean) => {
    setDuels((prev) => prev.map((d) => (d.id === id ? { ...d, status: 'settled' } : d)));
    if (isWin) {
      setCelebrating(true);
      window.setTimeout(() => setCelebrating(false), 1200);
    }
  };

  const squadComparison = useMemo(() => {
    if (squads.length >= 2) {
      const a = squads[0];
      const b = squads[1];
      const avgA = Math.round(
        a.members.reduce((sum, m) => sum + m.cookScore, 0) / Math.max(1, a.members.length)
      );
      const avgB = Math.round(
        b.members.reduce((sum, m) => sum + m.cookScore, 0) / Math.max(1, b.members.length)
      );
      return { leftName: a.name, leftScore: avgA, leftCount: a.members.length, rightName: b.name, rightScore: avgB, rightCount: b.members.length };
    }
    if (squads.length === 1 && squads[0].members.length >= 2) {
      const sorted = [...squads[0].members].sort((a, b) => b.cookScore - a.cookScore);
      const evens = sorted.filter((_, idx) => idx % 2 === 0);
      const odds = sorted.filter((_, idx) => idx % 2 === 1);
      const avgEven = Math.round(evens.reduce((s, m) => s + m.cookScore, 0) / Math.max(1, evens.length));
      const avgOdd = Math.round(odds.reduce((s, m) => s + m.cookScore, 0) / Math.max(1, odds.length));
      return {
        leftName: `${squads[0].name} · Alpha`,
        leftScore: avgEven,
        leftCount: evens.length,
        rightName: `${squads[0].name} · Beta`,
        rightScore: avgOdd,
        rightCount: odds.length,
      };
    }
    return null;
  }, [squads]);

  return (
    <div className="space-y-6 relative">
      <CelebrationParticles active={celebrating} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Back</span>
          </button>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">
              Competitive Modes · Coding XP (Bio-Verified APIs) &amp; Control (Self-Reported)
            </p>
            <MaskedReveal>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                Cook-offs & Rivals
              </h1>
            </MaskedReveal>
          </div>
        </div>

        <div className="flex items-center p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          {([
            { id: 'cookoffs', label: 'Cook-offs' },
            { id: 'rivals', label: 'Academic Rivals' },
            { id: 'squads', label: 'Squad vs Squad' },
          ] as { id: ArenaTab; label: string }[]).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-[var(--accent-solid)] text-[var(--accent-text)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {celebrating && (
        <ToastCameo
          mood="headchef"
          title="Cook-off won"
          message="Settled on real verified scores. Pressure works."
        />
      )}

      {unverifiedGateActive ? (
        <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-8 text-center space-y-3">
          <Shield className="w-6 h-6 mx-auto text-[var(--text-secondary)]" strokeWidth={1.5} />
          <p className="font-display text-xl font-bold">Verification required for live Cook-offs</p>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            Unverified competitive entry is disabled during Open Beta. Link and bio-verify at least one coding platform (GitHub, Codeforces, or LeetCode) in Platforms to unlock live duels and rivals.
          </p>
        </section>
      ) : opponents.length === 0 ? (
        <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-8 text-center space-y-3">
          <p className="font-display text-xl font-bold">No verified squad opponents yet</p>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            Your live account is isolated from sample players and unverified scores. Join a private squad with friends who have verified coding platforms to unlock 1v1 Cook-offs, Academic Rivals, and Squad vs Squad.
          </p>
        </section>
      ) : tab === 'cookoffs' ? (
        <div className="space-y-5">
          <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold">Launch 1v1 Cook-off</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Compare real scores head-to-head against any squadmate or public player.
                </p>
              </div>
              <Swords className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.6} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="block text-xs text-[var(--text-secondary)]">Opponent</label>
                <div className="flex flex-wrap gap-2">
                  {opponents.slice(0, 6).map((op) => {
                    const selected = activeOpponent?.uid === op.uid;
                    return (
                      <button
                        key={op.uid}
                        type="button"
                        onClick={() => setSelectedOpponentUid(op.uid)}
                        className={`min-h-[42px] px-3 rounded-xl border text-xs font-medium flex items-center gap-2 transition-colors ${
                          selected
                            ? 'border-[var(--text-primary)] bg-[var(--bg-primary)] text-[var(--text-primary)]'
                            : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <Avatar src={op.avatarUrl} name={op.displayName} size="xs" />
                        <span>@{op.username}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs text-[var(--text-secondary)]">Scoring rule</label>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(METRIC_LABELS) as ChallengeMetric[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSelectedMetric(m)}
                      className={`min-h-[42px] px-3 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        selectedMetric === m
                          ? 'bg-[var(--accent-solid)] text-[var(--accent-text)] border-transparent'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-primary)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {METRIC_LABELS[m]}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <MagneticButton
              type="button"
              onClick={handleLaunchCookoff}
              className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium inline-flex items-center justify-center gap-2"
            >
              <Flame className="w-4 h-4" strokeWidth={1.75} />
              <span>Launch VS Cook-off</span>
            </MagneticButton>
          </section>

          <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-lg font-bold">Active & Settled Duels</h2>
            {duels.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] py-3">
                No cook-offs started yet. Pick an opponent above to enter the VS screen.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {duels.map((d) => {
                  const liveOpp = opponents.find((o) => o.uid === d.opponentUid);
                  const myVal = readMetricValue(profile, d.metric);
                  const oppVal = liveOpp ? readMetricValue(liveOpp, d.metric) : d.startOpponentScore;
                  const winning = myVal >= oppVal;
                  return (
                    <div
                      key={d.id}
                      className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono-num text-[var(--text-secondary)]">
                          {METRIC_LABELS[d.metric]} · {d.status === 'settled' ? 'Settled' : 'Active'}
                        </span>
                        <span className="text-[11px] font-mono-num font-semibold">
                          {winning ? 'Ahead' : 'Trailing'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs text-[var(--text-secondary)]">@{profile.username}</p>
                          <p className="font-display text-2xl font-bold tabular-nums">{myVal}</p>
                        </div>
                        <span className="text-xs font-mono-num text-[var(--text-secondary)]">VS</span>
                        <div className="text-right">
                          <p className="text-xs text-[var(--text-secondary)]">@{d.opponentUsername}</p>
                          <p className="font-display text-2xl font-bold tabular-nums">{oppVal}</p>
                        </div>
                      </div>

                      {d.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => handleSettleDuel(d.id, winning)}
                          className="w-full min-h-[38px] rounded-lg border border-[var(--border-subtle)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>Finalize Standings</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : tab === 'rivals' ? (
        <div className="space-y-4">
          {pinnedRival && (
            <section className="border border-[var(--text-primary)] bg-[var(--bg-surface)] rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <Shield className="w-4 h-4" strokeWidth={1.6} />
                  <span>Pinned Academic Rival</span>
                </div>
                <button
                  type="button"
                  onClick={() => onInspectMember(pinnedRival.uid)}
                  className="min-h-[36px] px-3 rounded-lg border border-[var(--border-subtle)] text-xs font-medium hover:border-[var(--text-primary)]"
                >
                  Inspect Profile
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                <div className="p-4 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] space-y-1">
                  <p className="text-xs text-[var(--text-secondary)]">@{profile.username}</p>
                  <p className="font-display text-3xl font-bold tabular-nums">{profile.cookScore}</p>
                  <p className="text-[11px] font-mono-num text-[var(--text-secondary)]">
                    {profile.problemsSolvedToday} solved · {profile.streakDays}d streak
                  </p>
                </div>

                <div className="text-center space-y-1">
                  <p className="font-display text-2xl font-bold tracking-tight">
                    {profile.cookScore - pinnedRival.cookScore >= 0
                      ? `+${profile.cookScore - pinnedRival.cookScore}`
                      : profile.cookScore - pinnedRival.cookScore}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">Point spread</p>
                </div>

                <div className="p-4 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] space-y-1 sm:text-right">
                  <p className="text-xs text-[var(--text-secondary)]">@{pinnedRival.username}</p>
                  <p className="font-display text-3xl font-bold tabular-nums">{pinnedRival.cookScore}</p>
                  <p className="text-[11px] font-mono-num text-[var(--text-secondary)]">
                    {pinnedRival.problemsToday} solved · {pinnedRival.streakDays}d streak
                  </p>
                </div>
              </div>
            </section>
          )}

          <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-lg font-bold">Select Rival</h2>
            <div className="divide-y divide-[var(--border-subtle)]">
              {opponents.map((op) => {
                const isPinned = pinnedRival?.uid === op.uid;
                return (
                  <div key={op.uid} className="py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={op.avatarUrl} name={op.displayName} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">@{op.username}</p>
                        <p className="text-xs font-mono-num text-[var(--text-secondary)]">
                          {op.cookScore} pts · {op.problemsToday} solved
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRivalUid(op.uid)}
                      className={`min-h-[38px] px-3.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 ${
                        isPinned
                          ? 'bg-[var(--accent-solid)] text-[var(--accent-text)] border-transparent'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-primary)]'
                      }`}
                    >
                      {isPinned ? 'Pinned Rival' : 'Pin Rival'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-xl font-bold">Squad vs Squad</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Average Cook Score split across squads or intramural Alpha/Beta halves.
              </p>
            </div>
            <Users className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.6} />
          </div>

          {!squadComparison ? (
            <p className="text-xs text-[var(--text-secondary)] py-4">
              Join or grow a squad to at least 2 members (or join a second squad) to run a Squad vs Squad matchup.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-11 gap-4 items-center">
              <div className="sm:col-span-5 p-5 rounded-xl bg-[var(--bg-primary)] border border-[var(--text-primary)] space-y-2">
                <p className="text-xs text-[var(--text-secondary)]">{squadComparison.leftCount} members</p>
                <p className="font-display text-lg font-bold truncate">{squadComparison.leftName}</p>
                <p className="font-display text-4xl font-bold tabular-nums">{squadComparison.leftScore}</p>
              </div>
              <div className="sm:col-span-1 text-center font-display text-lg font-bold">VS</div>
              <div className="sm:col-span-5 p-5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] space-y-2">
                <p className="text-xs text-[var(--text-secondary)]">{squadComparison.rightCount} members</p>
                <p className="font-display text-lg font-bold truncate">{squadComparison.rightName}</p>
                <p className="font-display text-4xl font-bold tabular-nums">{squadComparison.rightScore}</p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Cinematic VS Intro Overlay */}
      <AnimatePresence>
        {vsIntro && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 bg-[#080808] text-[#F5F5F5] flex flex-col justify-between p-6 sm:p-12 overflow-hidden"
          >
            <div className="film-grain pointer-events-none absolute inset-0 opacity-50" aria-hidden="true" />

            <div className="relative z-10 flex items-center justify-between">
              <span className="text-xs font-mono-num text-[#A0A0A0]">
                1v1 Cook-off · {METRIC_LABELS[vsIntro.metric]}
              </span>
              <button
                type="button"
                onClick={() => setVsIntro(null)}
                className="min-h-[44px] px-4 rounded-xl border border-[#303030] text-xs font-medium hover:border-[#F5F5F5] transition-colors whitespace-nowrap shrink-0"
              >
                Skip intro
              </button>
            </div>

            <div className="relative z-10 max-w-4xl mx-auto w-full grid grid-cols-1 md:grid-cols-11 gap-6 items-center">
              <motion.div
                initial={{ x: -48, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="md:col-span-5 border border-[#F5F5F5] bg-[#191919] rounded-2xl p-6 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <Avatar src={profile.avatarUrl} name={profile.displayName} size="lg" />
                  <div>
                    <p className="text-xs font-mono-num text-[#A0A0A0]">Challenger</p>
                    <p className="font-display text-xl font-bold">@{profile.username}</p>
                  </div>
                </div>
                <p className="font-display text-4xl font-bold tabular-nums">
                  {readMetricValue(profile, vsIntro.metric)}
                </p>
              </motion.div>

              <div className="md:col-span-1 text-center space-y-2">
                <p className="font-display text-4xl font-bold tracking-tighter">VS</p>
                <p className="font-mono-num text-sm text-[#A0A0A0]">
                  {vsIntro.countdown > 0 ? vsIntro.countdown : 'LOCK IN'}
                </p>
              </div>

              <motion.div
                initial={{ x: 48, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="md:col-span-5 border border-[#303030] bg-[#191919] rounded-2xl p-6 space-y-3 md:text-right"
              >
                <div className="flex items-center md:flex-row-reverse gap-3">
                  <Avatar src={vsIntro.opponent.avatarUrl} name={vsIntro.opponent.displayName} size="lg" />
                  <div>
                    <p className="text-xs font-mono-num text-[#A0A0A0]">Opponent</p>
                    <p className="font-display text-xl font-bold">@{vsIntro.opponent.username}</p>
                  </div>
                </div>
                <p className="font-display text-4xl font-bold tabular-nums">
                  {readMetricValue(vsIntro.opponent, vsIntro.metric)}
                </p>
              </motion.div>
            </div>

            <div className="relative z-10 text-center text-xs text-[#A0A0A0]">
              Backed by verified Cook Score telemetry. Zero fabricated XP.
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
