import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, Copy, Download } from 'lucide-react';
import type {
  AppUsageEntry,
  CoderProfile,
  FocusSession,
  PlatformConnection,
  PlatformId,
  XpLedgerEntry,
} from '../types';
import { AnimatedNumber } from './AnimatedNumber';
import { CelebrationParticles, MaskedReveal, useMotionPrefs } from './MotionPrimitives';
import { ToastMascot } from './ToastMascot';

interface CookedWrappedViewProps {
  profile: CoderProfile;
  platforms: PlatformConnection[];
  xpLedger: Record<PlatformId, XpLedgerEntry>;
  sessions: FocusSession[];
  appUsage: AppUsageEntry[];
  squadRank: number;
  squadSize: number;
  onBack: () => void;
}

export function CookedWrappedView({
  profile,
  platforms,
  xpLedger,
  sessions,
  appUsage,
  squadRank,
  squadSize,
  onBack,
}: CookedWrappedViewProps) {
  const { mascotEnabled, reduceMotion } = useMotionPrefs();
  const [chapter, setChapter] = useState(0);
  const [copied, setCopied] = useState(false);

  const connectedPlatforms = useMemo(
    () => platforms.filter((p) => p.status === 'connected'),
    [platforms]
  );
  const totalVerifiedXp = useMemo(
    () =>
      connectedPlatforms.reduce(
        (sum, p) => sum + (p.ownershipVerified ? xpLedger[p.platformId]?.awardedXp ?? p.xpAwarded ?? 0 : 0),
        0
      ),
    [connectedPlatforms, xpLedger]
  );
  const totalFocusMinutes = useMemo(
    () => Math.max(profile.focusMinutesToday, sessions.reduce((s, item) => s + item.completedMinutes, 0)),
    [profile.focusMinutesToday, sessions]
  );
  const totalDistractionMinutes = useMemo(
    () => appUsage.reduce((s, item) => s + item.minutesToday, 0) || profile.distractionMinutesToday,
    [appUsage, profile.distractionMinutesToday]
  );

  const archetype = useMemo(() => {
    if (profile.cookScore === 0) return 'Fresh Apron';
    if (squadRank === 1 && squadSize > 1) return 'Head Chef';
    if (profile.codingScore >= profile.controlScore) return 'Midnight Compiler';
    return 'Monk Mode Purist';
  }, [profile.cookScore, profile.codingScore, profile.controlScore, squadRank, squadSize]);

  const totalChapters = 4;

  const nextChapter = useCallback(() => {
    setChapter((c) => Math.min(totalChapters - 1, c + 1));
  }, []);
  const prevChapter = useCallback(() => {
    setChapter((c) => Math.max(0, c - 1));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') nextChapter();
      if (e.key === 'ArrowLeft') prevChapter();
      if (e.key === 'Escape') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [nextChapter, prevChapter, onBack]);

  const summaryText = `cooked. wrapped — @${profile.username}\nArchetype: ${archetype}\nCook Score: ${profile.cookScore} (Coding ${profile.codingScore} / Control ${profile.controlScore})\nSolved: ${profile.problemsSolvedTotal} lifetime (${profile.problemsSolvedToday} today)\nGitHub weekly commits: ${profile.githubCommitsWeek}\nFocus logged: ${totalFocusMinutes}m · Scroll: ${totalDistractionMinutes}m\nVerified XP: ${totalVerifiedXp}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleDownloadJson = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      username: profile.username,
      archetype,
      cookScore: profile.cookScore,
      codingScore: profile.codingScore,
      controlScore: profile.controlScore,
      streakDays: profile.streakDays,
      problemsSolvedToday: profile.problemsSolvedToday,
      problemsSolvedTotal: profile.problemsSolvedTotal,
      githubCommitsWeek: profile.githubCommitsWeek,
      focusMinutesLogged: totalFocusMinutes,
      distractionMinutesToday: totalDistractionMinutes,
      verifiedXp: totalVerifiedXp,
      connectedPlatforms: connectedPlatforms.map((p) => ({
        platform: p.name,
        handle: p.handle,
        ownershipVerified: p.ownershipVerified,
        activitySource: p.activitySource,
        metric: p.metricLabel,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cooked-wrapped-${profile.username}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="relative border border-[var(--border-subtle)] bg-[var(--bg-deep)] rounded-2xl p-6 sm:p-10 min-h-[72dvh] flex flex-col justify-between gap-8 overflow-hidden">
      <div className="film-grain pointer-events-none absolute inset-0 opacity-50" aria-hidden="true" />
      <CelebrationParticles active={chapter === 3 && profile.cookScore > 0} />

      <div className="relative z-10 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Exit Wrapped</span>
        </button>

        <div className="flex items-center gap-1.5">
          {[0, 1, 2, 3].map((idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Chapter ${idx + 1}`}
              onClick={() => setChapter(idx)}
              className="py-2 px-0.5"
            >
              <span
                className={`block h-1 rounded-full transition-all ${
                  idx === chapter
                    ? 'w-7 bg-[var(--text-primary)]'
                    : idx < chapter
                      ? 'w-3.5 bg-[var(--text-secondary)]'
                      : 'w-3.5 bg-[var(--border-subtle)]'
                }`}
              />
            </button>
          ))}
        </div>
      </div>

      <div className="relative z-10 my-auto py-4">
        <AnimatePresence mode="wait">
          {chapter === 0 && (
            <motion.div
              key="ch0"
              initial={reduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -12 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <p className="text-xs font-mono-num text-[var(--text-secondary)]">
                01 / 04 · @{profile.username}
              </p>
              <MaskedReveal>
                <h1 className="font-display text-4xl sm:text-6xl font-bold tracking-tight leading-none">
                  Your real Cook Score.
                </h1>
              </MaskedReveal>
              <div className="font-display text-7xl sm:text-9xl font-bold tracking-tighter leading-none">
                <AnimatedNumber value={profile.cookScore} />
              </div>
              <p className="text-sm text-[var(--text-secondary)] max-w-md">
                Ranked #{squadRank} of {squadSize} · {profile.streakDays}d active streak.
              </p>
            </motion.div>
          )}

          {chapter === 1 && (
            <motion.div
              key="ch1"
              initial={reduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -12 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <p className="text-xs font-mono-num text-[var(--text-secondary)]">
                02 / 04 · Verified Code Output
              </p>
              <MaskedReveal>
                <h2 className="font-display text-4xl sm:text-5xl font-bold tracking-tight">
                  Receipts over talk.
                </h2>
              </MaskedReveal>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                  <p className="text-xs text-[var(--text-secondary)]">Problems Solved</p>
                  <p className="font-display text-4xl font-bold tabular-nums mt-1">
                    {profile.problemsSolvedTotal}
                  </p>
                </div>
                <div className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                  <p className="text-xs text-[var(--text-secondary)]">GitHub Commits / wk</p>
                  <p className="font-display text-4xl font-bold tabular-nums mt-1">
                    {profile.githubCommitsWeek}
                  </p>
                </div>
                <div className="p-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                  <p className="text-xs text-[var(--text-secondary)]">Verified XP</p>
                  <p className="font-display text-4xl font-bold tabular-nums mt-1">
                    {totalVerifiedXp}
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {chapter === 2 && (
            <motion.div
              key="ch2"
              initial={reduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -12 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <p className="text-xs font-mono-num text-[var(--text-secondary)]">
                03 / 04 · Focus vs Scroll
              </p>
              <MaskedReveal>
                <h2 className="font-display text-4xl sm:text-5xl font-bold tracking-tight">
                  Attention balance.
                </h2>
              </MaskedReveal>
              <div className="space-y-4 max-w-xl">
                <div>
                  <div className="flex justify-between text-xs font-mono-num mb-1.5">
                    <span>Lock In logged ({sessions.length} shifts)</span>
                    <span>{totalFocusMinutes}m</span>
                  </div>
                  <div className="h-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
                    <div
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round((totalFocusMinutes / Math.max(1, totalFocusMinutes + totalDistractionMinutes)) * 100)
                        )}%`,
                      }}
                      className="h-full bg-[var(--text-primary)]"
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs font-mono-num mb-1.5 text-[var(--text-secondary)]">
                    <span>Distracting app usage today</span>
                    <span>{totalDistractionMinutes}m</span>
                  </div>
                  <div className="h-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
                    <div
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round((totalDistractionMinutes / Math.max(1, totalFocusMinutes + totalDistractionMinutes)) * 100)
                        )}%`,
                      }}
                      className="h-full bg-[var(--text-secondary)]"
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {chapter === 3 && (
            <motion.div
              key="ch3"
              initial={reduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -12 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <p className="text-xs font-mono-num text-[var(--text-secondary)]">
                04 / 04 · Final Receipt
              </p>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-[var(--text-secondary)]">Archetype</p>
                  <h2 className="font-display text-4xl sm:text-6xl font-bold tracking-tight">
                    {archetype}
                  </h2>
                </div>
                {mascotEnabled && (
                  <ToastMascot
                    mood={profile.cookScore > 0 ? 'headchef' : 'idle'}
                    size={76}
                    className="text-[var(--text-primary)]"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="min-h-[46px] px-5 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium flex items-center gap-2"
                >
                  {copied ? <Check className="w-4 h-4" strokeWidth={2} /> : <Copy className="w-4 h-4" strokeWidth={1.75} />}
                  <span>{copied ? 'Receipt Copied' : 'Copy Summary'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="min-h-[46px] px-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4" strokeWidth={1.75} />
                  <span>Export JSON</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="relative z-10 flex items-center justify-between gap-3 pt-4 border-t border-[var(--border-subtle)]">
        <button
          type="button"
          disabled={chapter === 0}
          onClick={prevChapter}
          className="min-h-[44px] px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium flex items-center gap-1.5 disabled:opacity-40"
        >
          <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Prev</span>
        </button>

        <span className="text-xs font-mono-num text-[var(--text-secondary)]">
          0{chapter + 1} / 0{totalChapters}
        </span>

        <button
          type="button"
          onClick={chapter === totalChapters - 1 ? onBack : nextChapter}
          className="min-h-[44px] px-5 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium flex items-center gap-1.5"
        >
          <span>{chapter === totalChapters - 1 ? 'Done' : 'Next'}</span>
          <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}
