import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Play, RotateCcw, Shield, Trophy } from 'lucide-react';
import { FEATURE_FLAGS } from '../config/featureFlags';
import type { LeaderboardEntry } from '../types';
import { Avatar } from './Avatar';
import { CelebrationParticles, MaskedReveal, useMotionPrefs } from './MotionPrimitives';
import { ToastCameo } from './ToastMascot';

interface HungerGamesViewProps {
  entries: LeaderboardEntry[];
  squadName: string;
  isDemoMode?: boolean;
  isVerifiedCompetitor?: boolean;
  onBack: () => void;
  onInspectMember: (uid: string) => void;
}

type BracketMetric = 'cookScore' | 'codingScore' | 'controlScore';

interface Matchup {
  id: string;
  a: LeaderboardEntry;
  b: LeaderboardEntry | null;
  winner: LeaderboardEntry | null;
}

function buildRoundMatchups(players: LeaderboardEntry[]): Matchup[] {
  const matches: Matchup[] = [];
  for (let i = 0; i < players.length; i += 2) {
    const a = players[i];
    const b = players[i + 1] ?? null;
    matches.push({
      id: `m_${i}_${a.uid}`,
      a,
      b,
      winner: b ? null : a,
    });
  }
  return matches;
}

function pickWinner(a: LeaderboardEntry, b: LeaderboardEntry | null, metric: BracketMetric): LeaderboardEntry {
  if (!b) return a;
  if (a[metric] !== b[metric]) return a[metric] >= b[metric] ? a : b;
  return a.streakDays >= b.streakDays ? a : b;
}

export function HungerGamesView({
  entries,
  squadName,
  isDemoMode = false,
  isVerifiedCompetitor = false,
  onBack,
  onInspectMember,
}: HungerGamesViewProps) {
  const { reduceMotion } = useMotionPrefs();
  const [metric, setMetric] = useState<BracketMetric>('cookScore');
  const [revealedRound, setRevealedRound] = useState(0);

  const unverifiedGateActive =
    !isDemoMode && !FEATURE_FLAGS.unverifiedCompetitiveModes && !isVerifiedCompetitor;

  const seeded = useMemo(() => {
    const eligible =
      !isDemoMode && !FEATURE_FLAGS.unverifiedCompetitiveModes
        ? entries.filter((e) => Boolean(e.isVerifiedCompetitor) && e.cookScore > 0)
        : entries;
    const sorted = [...eligible].sort((x, y) => y[metric] - x[metric]);
    return sorted.slice(0, 8);
  }, [entries, metric, isDemoMode]);

  const rounds = useMemo(() => {
    if (seeded.length < 2) return [];
    const output: { title: string; matches: Matchup[] }[] = [];
    let current = seeded;
    let roundIdx = 1;

    while (current.length > 1) {
      const matches = buildRoundMatchups(current).map((m) => ({
        ...m,
        winner: pickWinner(m.a, m.b, metric),
      }));
      const title =
        current.length <= 2
          ? 'Finals'
          : current.length <= 4
            ? 'Semifinals'
            : `Round ${roundIdx}`;
      output.push({ title, matches });
      current = matches.map((m) => m.winner!);
      roundIdx += 1;
    }

    return output;
  }, [seeded, metric]);

  const champion =
    revealedRound >= rounds.length && rounds.length > 0
      ? rounds[rounds.length - 1].matches[0]?.winner ?? null
      : null;

  return (
    <div className="space-y-6 relative">
      <CelebrationParticles active={Boolean(champion)} />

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
              {squadName} · Non-violent score elimination
            </p>
            <MaskedReveal>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                The Hunger Games
              </h1>
            </MaskedReveal>
          </div>
        </div>

        <div className="flex items-center p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          {([
            { id: 'cookScore', label: 'Cook Score' },
            { id: 'codingScore', label: 'Coding' },
            { id: 'controlScore', label: 'Control' },
          ] as { id: BracketMetric; label: string }[]).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMetric(m.id);
                setRevealedRound(0);
              }}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                metric === m.id
                  ? 'bg-[var(--accent-solid)] text-[var(--accent-text)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {champion && (
        <ToastCameo
          mood="headchef"
          title={`Bracket Champion: @${champion.username}`}
          message={`Advances with ${champion[metric].toLocaleString()} ${metric === 'cookScore' ? 'Cook Score' : metric === 'codingScore' ? 'Coding' : 'Control'}.`}
        />
      )}

      {unverifiedGateActive ? (
        <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-8 text-center space-y-3">
          <Shield className="w-6 h-6 mx-auto text-[var(--text-secondary)]" strokeWidth={1.5} />
          <h2 className="font-display text-xl font-bold">Verification required for Hunger Games</h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            Unverified accounts cannot enter live tournament brackets during Open Beta. Verify ownership of at least one coding platform inside Platforms first.
          </p>
        </section>
      ) : seeded.length < 2 ? (
        <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-8 text-center space-y-3">
          <Trophy className="w-6 h-6 mx-auto text-[var(--text-secondary)]" strokeWidth={1.5} />
          <h2 className="font-display text-xl font-bold">Need at least 2 verified competitors</h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
            Join or create a squad with at least one verified friend to seed a live elimination bracket from verified scores.
          </p>
        </section>
      ) : (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-4">
            <span className="text-xs font-mono-num text-[var(--text-secondary)]">
              {revealedRound === 0
                ? `${seeded.length} seeded · Ready to simulate rounds`
                : champion
                  ? `Champion crowned: @${champion.username}`
                  : `Showing ${revealedRound} of ${rounds.length} rounds`}
            </span>
            <div className="flex items-center gap-2">
              {revealedRound > 0 && (
                <button
                  type="button"
                  onClick={() => setRevealedRound(0)}
                  className="min-h-[40px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] text-xs font-medium flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.6} />
                  <span>Reset</span>
                </button>
              )}
              {revealedRound < rounds.length && (
                <button
                  type="button"
                  onClick={() => setRevealedRound((r) => Math.min(rounds.length, r + 1))}
                  className="min-h-[40px] px-4 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Advance {rounds[revealedRound]?.title}</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {rounds.map((round, rIdx) => {
              const unlocked = rIdx < revealedRound;
              return (
                <div
                  key={round.title}
                  className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-bold">{round.title}</h2>
                    <span className="text-[11px] font-mono-num text-[var(--text-secondary)]">
                      {unlocked ? 'Resolved' : 'Pending'}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {round.matches.map((match) => (
                      <motion.div
                        key={match.id}
                        initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2 }}
                        className="p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] space-y-2"
                      >
                        {[match.a, match.b].map((player, pIdx) => {
                          if (!player) {
                            return (
                              <div key={`bye_${pIdx}`} className="text-xs text-[var(--text-secondary)] py-1">
                                Bye advance
                              </div>
                            );
                          }
                          const isWinner = unlocked && match.winner?.uid === player.uid;
                          return (
                            <button
                              key={player.uid}
                              type="button"
                              onClick={() => onInspectMember(player.uid)}
                              className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left transition-colors ${
                                isWinner
                                  ? 'border border-[var(--text-primary)] bg-[var(--bg-surface)]'
                                  : unlocked
                                    ? 'opacity-55'
                                    : ''
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Avatar src={player.avatarUrl} name={player.displayName} size="xs" />
                                <span className="text-xs font-medium truncate">@{player.username}</span>
                              </div>
                              <span className="text-xs font-mono-num shrink-0">
                                {player[metric]}
                              </span>
                            </button>
                          );
                        })}
                      </motion.div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
