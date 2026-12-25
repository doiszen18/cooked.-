import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Flame, Lock, ShieldAlert, Users } from 'lucide-react';
import type { CoderProfile, PlatformConnection, SquadData } from '../types';
import { MaskedReveal } from './MotionPrimitives';
import { ToastCameo } from './ToastMascot';

interface ComebackHubViewProps {
  profile: CoderProfile;
  dailyLimitMin: number;
  platforms: PlatformConnection[];
  activeSquad: SquadData | null;
  taxHalvedToday?: boolean;
  onBack: () => void;
  onStartFocus: () => void;
  onPostSquadShift: (squadId: string, text: string) => Promise<void>;
}

type TopicStatus = 'queued' | 'practicing' | 'locked';

interface DsaTopic {
  id: string;
  title: string;
  target: string;
  status: TopicStatus;
}

const DEFAULT_TOPICS: DsaTopic[] = [
  { id: 'arrays', title: 'Arrays & Hashing', target: '25 problems', status: 'queued' },
  { id: 'two_pointers', title: 'Two Pointers & Sliding Window', target: '20 problems', status: 'queued' },
  { id: 'binary_search', title: 'Stacks & Binary Search', target: '20 problems', status: 'queued' },
  { id: 'graphs', title: 'Trees & Graph Traversal', target: '30 problems', status: 'queued' },
  { id: 'dp', title: 'Dynamic Programming', target: '25 problems', status: 'queued' },
];

export function ComebackHubView({
  profile,
  dailyLimitMin,
  platforms,
  activeSquad,
  taxHalvedToday = false,
  onBack,
  onStartFocus,
  onPostSquadShift,
}: ComebackHubViewProps) {
  const storageKey = `cooked_dsa_${profile.uid}`;
  const [topics, setTopics] = useState<DsaTopic[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as DsaTopic[]) : DEFAULT_TOPICS;
    } catch {
      return DEFAULT_TOPICS;
    }
  });
  const [broadcastDone, setBroadcastDone] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(topics));
    } catch {
      // Ignore
    }
  }, [topics, storageKey]);

  const cycleTopic = (id: string) => {
    setTopics((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const next: TopicStatus =
          t.status === 'queued' ? 'practicing' : t.status === 'practicing' ? 'locked' : 'queued';
        return { ...t, status: next };
      })
    );
  };

  const rawTaxMin = Math.max(0, (profile.distractionMinutesToday - dailyLimitMin) * 2);
  const owedTaxMin = taxHalvedToday ? Math.ceil(rawTaxMin / 2) : rawTaxMin;
  const verifiedPlatforms = platforms.filter((p) => p.status === 'connected' && p.ownershipVerified).length;

  const arcMilestones = [
    {
      label: 'Connect & verify at least 1 coding platform',
      done: verifiedPlatforms >= 1,
    },
    {
      label: 'Maintain a 3+ day unbroken streak',
      done: profile.streakDays >= 3,
    },
    {
      label: 'Log 50+ focus minutes in a single day',
      done: profile.focusMinutesToday >= 50,
    },
    {
      label: 'Reach 750+ Cook Score',
      done: profile.cookScore >= 750,
    },
  ];

  const handleBroadcastShift = async () => {
    if (!activeSquad) return;
    await onPostSquadShift(activeSquad.id, 'locking in for a shared 50m deep-work block.');
    setBroadcastDone(true);
    window.setTimeout(() => setBroadcastDone(false), 2500);
  };

  return (
    <div className="space-y-6">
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
          <p className="text-xs text-[var(--text-secondary)]">Progression & Accountability</p>
          <MaskedReveal>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              Comeback Hub
            </h1>
          </MaskedReveal>
        </div>
      </div>

      {owedTaxMin > 0 && (
        <ToastCameo
          mood="cooked"
          title={`Brainrot Tax owed: ${owedTaxMin}m`}
          message={`You exceeded your ${dailyLimitMin}m scroll cap today. Pay it back with focused Lock In minutes.`}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Comeback Arc */}
        <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Comeback Arc</h2>
            <Flame className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.6} />
          </div>
          <div className="space-y-2.5">
            {arcMilestones.map((m) => (
              <div
                key={m.label}
                className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] flex items-center justify-between gap-3"
              >
                <span className={`text-xs ${m.done ? 'text-[var(--text-primary)] font-medium' : 'text-[var(--text-secondary)]'}`}>
                  {m.label}
                </span>
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                    m.done
                      ? 'bg-[var(--accent-solid)] text-[var(--accent-text)]'
                      : 'border border-[var(--border-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {m.done ? <Check className="w-3.5 h-3.5" strokeWidth={2} /> : <Lock className="w-3 h-3" strokeWidth={1.5} />}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Brainrot Tax & Lock In Together */}
        <div className="space-y-4">
          <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Brainrot Tax</h2>
              <ShieldAlert className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.6} />
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <p className="font-display text-4xl font-bold tabular-nums">{owedTaxMin}m</p>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  {owedTaxMin === 0
                    ? 'Zero tax owed. Scroll stayed inside your daily boundary.'
                    : `2m focus penalty per minute over ${dailyLimitMin}m limit.`}
                </p>
              </div>
              <button
                type="button"
                onClick={onStartFocus}
                className="min-h-[44px] px-4 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium whitespace-nowrap shrink-0"
              >
                {owedTaxMin > 0 ? 'Pay in Lock In' : 'Open Lock In'}
              </button>
            </div>
          </section>

          <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Lock In Together</h2>
              <Users className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.6} />
            </div>
            {activeSquad ? (
              <div className="space-y-3">
                <p className="text-xs text-[var(--text-secondary)]">
                  Active room: <span className="text-[var(--text-primary)] font-medium">{activeSquad.name}</span> ·{' '}
                  {activeSquad.members.length} members
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleBroadcastShift}
                    className="min-h-[42px] px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-primary)] text-xs font-medium transition-colors"
                  >
                    {broadcastDone ? 'Shift Posted to Squad' : 'Broadcast Lock-In Shift'}
                  </button>
                  <button
                    type="button"
                    onClick={onStartFocus}
                    className="min-h-[42px] px-4 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium"
                  >
                    Start Timer
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">
                Join or create a squad to broadcast synchronized Lock In shifts to friends.
              </p>
            )}
          </section>
        </div>
      </div>

      {/* DSA Roadmap */}
      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold">DSA Roadmap</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Tap any track to advance between Queued, Practicing, and Locked In.
            </p>
          </div>
          <span className="text-xs font-mono-num text-[var(--text-secondary)]">
            {topics.filter((t) => t.status === 'locked').length} / {topics.length} locked
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {topics.map((topic, idx) => (
            <button
              key={topic.id}
              type="button"
              onClick={() => cycleTopic(topic.id)}
              className={`text-left p-4 rounded-xl border transition-colors space-y-2 ${
                topic.status === 'locked'
                  ? 'border-[var(--text-primary)] bg-[var(--bg-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-secondary)]'
              }`}
            >
              <span className="text-[11px] font-mono-num text-[var(--text-secondary)]">
                0{idx + 1} · {topic.status === 'locked' ? 'Locked In' : topic.status === 'practicing' ? 'Practicing' : 'Queued'}
              </span>
              <p className="text-sm font-semibold leading-snug">{topic.title}</p>
              <p className="text-[11px] font-mono-num text-[var(--text-secondary)]">{topic.target}</p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
