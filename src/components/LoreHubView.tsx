import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Flame,
  Lock,
  RefreshCw,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  checkSkillRequirements,
  getShieldCooldownStatus,
  SKILL_NODE_MAP,
  SKILL_TREE_NODES,
  TOAST_STAGES,
} from '../data/loreData';
import type {
  AuraBreakdown,
  CanonEvent,
  CanonEventCategory,
  CoderProfile,
  LoreState,
  LoreTelemetryInput,
  SkillBranchId,
  SkillNodeDef,
  ToastStage,
} from '../types';
import { AnimatedNumber } from './AnimatedNumber';
import { MaskedReveal, useMotionPrefs } from './MotionPrimitives';
import { ToastMascot } from './ToastMascot';

interface LoreHubViewProps {
  profile: CoderProfile;
  loreState: LoreState;
  breakdown: AuraBreakdown;
  telemetry: LoreTelemetryInput;
  availableSkillPoints: number;
  earnedSkillPoints: number;
  canonEvents: CanonEvent[];
  taxHalvedToday: boolean;
  isDemoMode: boolean;
  onBack: () => void;
  onSyncLore: () => Promise<{ ok: boolean; message: string }>;
  onUnlockSkill: (skillId: string) => Promise<{ ok: boolean; message: string }>;
  onActivatePlotArmour: (mode: 'streak_shield' | 'tax_half') => Promise<{ ok: boolean; message: string }>;
  onLogCanonEvent: (input: {
    title: string;
    category: CanonEventCategory;
    description: string;
  }) => Promise<{ ok: boolean; message: string }>;
}

const BRANCHES: Array<{ id: SkillBranchId; title: string; subtitle: string }> = [
  { id: 'algorithms', title: 'Algorithms', subtitle: 'Verified solves & contest output' },
  { id: 'control', title: 'Monk Control', subtitle: 'Focus blocks & Plot Armour' },
  { id: 'shipping', title: 'Shipping', subtitle: 'Ownership proofs & commits' },
];

export function LoreHubView({
  profile,
  loreState,
  breakdown,
  telemetry,
  availableSkillPoints,
  earnedSkillPoints,
  canonEvents,
  taxHalvedToday,
  isDemoMode,
  onBack,
  onSyncLore,
  onUnlockSkill,
  onActivatePlotArmour,
  onLogCanonEvent,
}: LoreHubViewProps) {
  const { reduceMotion } = useMotionPrefs();
  const [previewStage, setPreviewStage] = useState<ToastStage>(loreState.toastStage);
  const [selectedSkillId, setSelectedSkillId] = useState<string>('alg_1');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [eventTitle, setEventTitle] = useState('');
  const [eventCategory, setEventCategory] = useState<CanonEventCategory>('breakthrough');
  const [eventDesc, setEventDesc] = useState('');

  const activeStageDef = TOAST_STAGES[previewStage] ?? TOAST_STAGES[0];
  const currentStageDef = TOAST_STAGES[loreState.toastStage] ?? TOAST_STAGES[0];

  const todayKey = new Date().toISOString().slice(0, 10);
  const cooldown = getShieldCooldownStatus(loreState.lastShieldUsedDate, todayKey);
  const rawTaxMin = Math.max(0, (profile.distractionMinutesToday - telemetry.dailyLimitMin) * 2);
  const effectiveTaxMin = taxHalvedToday ? Math.ceil(rawTaxMin / 2) : rawTaxMin;

  const selectedNode: SkillNodeDef = SKILL_NODE_MAP.get(selectedSkillId) ?? SKILL_TREE_NODES[0];
  const selectedUnlocked = loreState.unlockedSkills.includes(selectedNode.id);
  const selectedPrereqsMet = selectedNode.prereqs.every((id) =>
    loreState.unlockedSkills.includes(id)
  );
  const selectedReq = checkSkillRequirements(selectedNode.requirement, telemetry);
  const selectedCanUnlock =
    !selectedUnlocked &&
    selectedPrereqsMet &&
    selectedReq.met &&
    availableSkillPoints >= selectedNode.spCost;

  const breakdownRows = useMemo(
    () => [
      { label: 'Verified Coding & Problems', value: breakdown.codingAura },
      { label: 'Deep Focus Output', value: breakdown.focusAura },
      { label: 'Streak Consistency', value: breakdown.streakAura },
      { label: 'Skill Tree Passive', value: breakdown.skillAura },
      { label: 'Canon Milestones', value: breakdown.canonAura },
    ],
    [breakdown]
  );

  const runSync = async () => {
    setBusyAction('sync');
    setFeedback(null);
    const res = await onSyncLore();
    setFeedback({ ok: res.ok, text: res.message });
    setBusyAction(null);
  };

  const runUnlockSkill = async (skillId: string) => {
    setBusyAction(`skill_${skillId}`);
    setFeedback(null);
    const res = await onUnlockSkill(skillId);
    setFeedback({ ok: res.ok, text: res.message });
    setBusyAction(null);
  };

  const runArmour = async (mode: 'streak_shield' | 'tax_half') => {
    setBusyAction(`armour_${mode}`);
    setFeedback(null);
    const res = await onActivatePlotArmour(mode);
    setFeedback({ ok: res.ok, text: res.message });
    setBusyAction(null);
  };

  const submitCanon = async (e: FormEvent) => {
    e.preventDefault();
    if (eventTitle.trim().length < 2) {
      setFeedback({ ok: false, text: 'Enter at least 2 characters for the Canon Event title.' });
      return;
    }
    setBusyAction('canon');
    setFeedback(null);
    const res = await onLogCanonEvent({
      title: eventTitle.trim(),
      category: eventCategory,
      description: eventDesc.trim() || 'Recorded inside the Kitchen Chronicle.',
    });
    if (res.ok) {
      setEventTitle('');
      setEventDesc('');
    }
    setFeedback({ ok: res.ok, text: res.message });
    setBusyAction(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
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
              The Lore Update · {isDemoMode ? 'Sample Chronicle' : 'Verified Kitchen Progression'}
            </p>
            <MaskedReveal>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                Toast Evolution & Aura
              </h1>
            </MaskedReveal>
          </div>
        </div>

        <button
          type="button"
          onClick={runSync}
          disabled={busyAction !== null}
          className="min-h-[42px] px-4 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium flex items-center gap-2 disabled:opacity-50"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${busyAction === 'sync' ? 'animate-spin' : ''}`}
            strokeWidth={1.75}
          />
          <span>{busyAction === 'sync' ? 'Syncing...' : 'Sync Aura & Milestones'}</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`border rounded-xl px-4 py-3 text-xs ${
            feedback.ok
              ? 'border-[var(--text-primary)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Evolving Toast + Aura Farming */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <motion.section
          initial={reduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-6 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-[var(--text-secondary)]">
                Evolving Toast · Stage {loreState.toastStage}/4
              </p>
              <h2 className="font-display text-xl font-bold mt-0.5">{currentStageDef.name}</h2>
            </div>
            <span className="text-xs font-mono-num text-[var(--text-secondary)]">
              Previewing Stage {previewStage}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5 py-3 px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)]">
            <div className="shrink-0 flex items-center justify-center w-28 h-28">
              <ToastMascot
                stage={previewStage}
                mood={previewStage === 4 ? 'headchef' : previewStage >= 2 ? 'focused' : 'idle'}
                size={108}
                className="text-[var(--text-primary)]"
              />
            </div>
            <div className="space-y-1.5 text-center sm:text-left">
              <p className="font-display text-base font-bold">
                Stage {activeStageDef.stage}: {activeStageDef.name}
              </p>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                {activeStageDef.subtitle}
              </p>
              <p className="text-[11px] font-mono-num text-[var(--text-secondary)] pt-1">
                Req: {activeStageDef.minAura} Aura · {activeStageDef.minStreak}d streak ·{' '}
                {activeStageDef.minSkills} skills ·{' '}
                {loreState.toastStage >= activeStageDef.stage ? 'Unlocked' : 'Locked'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {TOAST_STAGES.map((st) => {
              const unlocked = loreState.toastStage >= st.stage;
              const selected = previewStage === st.stage;
              return (
                <button
                  key={st.stage}
                  type="button"
                  onClick={() => setPreviewStage(st.stage)}
                  className={`min-h-[42px] px-2 rounded-lg border text-center transition-colors ${
                    selected
                      ? 'border-[var(--text-primary)] bg-[var(--accent-solid)] text-[var(--accent-text)]'
                      : unlocked
                        ? 'border-[var(--border-subtle)] bg-[var(--bg-primary)] text-[var(--text-primary)] hover:border-[var(--text-secondary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-primary)] text-[var(--text-secondary)] opacity-65 hover:opacity-100'
                  }`}
                >
                  <span className="block text-[11px] font-mono-num font-semibold">S{st.stage}</span>
                </button>
              );
            })}
          </div>
        </motion.section>

        <motion.section
          initial={reduceMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-6 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs text-[var(--text-secondary)]">Aura Farming · {loreState.auraRank}</p>
              <div className="font-display text-5xl sm:text-6xl font-bold tracking-tighter tabular-nums mt-1">
                <AnimatedNumber value={loreState.auraPoints} />
              </div>
            </div>
            <div className="text-right">
              <span className="text-xs text-[var(--text-secondary)] block">Skill Points</span>
              <span className="font-display text-2xl font-bold tabular-nums">
                {availableSkillPoints} SP
              </span>
              <span className="block text-[11px] font-mono-num text-[var(--text-secondary)]">
                {loreState.skillPointsSpent}/{earnedSkillPoints} spent
              </span>
            </div>
          </div>

          <div className="space-y-2.5 pt-3 border-t border-[var(--border-subtle)]">
            {breakdownRows.map((row) => {
              const pct =
                breakdown.totalAura > 0
                  ? Math.min(100, Math.round((row.value / breakdown.totalAura) * 100))
                  : 0;
              return (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">{row.label}</span>
                    <span className="font-mono-num text-[var(--text-primary)]">+{row.value}</span>
                  </div>
                  <div className="h-1 rounded-full bg-[var(--bg-primary)] border border-[var(--border-subtle)] overflow-hidden">
                    <div
                      style={{ width: `${pct}%` }}
                      className="h-full bg-[var(--text-primary)] transition-all duration-300"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </motion.section>
      </div>

      {/* Plot Armour Reactor */}
      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Shield className="w-4 h-4 text-[var(--text-primary)]" strokeWidth={1.6} />
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight">Plot Armour Reactor</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Earn charges via 7-day streak, Head Chef score (950+), or Monk Control Tier 3. 7-day cooldown per use.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {[0, 1, 2].map((idx) => (
              <span
                key={idx}
                className={`w-6 h-6 rounded-md border flex items-center justify-center ${
                  idx < loreState.shieldCharges
                    ? 'bg-[var(--accent-solid)] text-[var(--accent-text)] border-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-primary)] text-[var(--text-secondary)]'
                }`}
              >
                <Shield className="w-3.5 h-3.5" strokeWidth={1.75} />
              </span>
            ))}
            <span className="text-xs font-mono-num ml-1">{loreState.shieldCharges}/3 charges</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] flex items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold">Streak Shield</p>
              <p className="text-xs text-[var(--text-secondary)]">
                Current streak: {profile.streakDays}d · Preserves streak continuity with zero fake XP.
              </p>
            </div>
            <button
              type="button"
              disabled={busyAction !== null || loreState.shieldCharges < 1 || cooldown.onCooldown}
              onClick={() => runArmour('streak_shield')}
              className="min-h-[40px] px-3.5 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-40"
            >
              Deploy Shield
            </button>
          </div>

          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] flex items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold">Halve Brainrot Tax</p>
              <p className="text-xs text-[var(--text-secondary)]">
                Owed today: {effectiveTaxMin}m{taxHalvedToday ? ' (50% Plot Armour active)' : ''}
              </p>
            </div>
            <button
              type="button"
              disabled={
                busyAction !== null ||
                loreState.shieldCharges < 1 ||
                cooldown.onCooldown ||
                taxHalvedToday
              }
              onClick={() => runArmour('tax_half')}
              className="min-h-[40px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-40 transition-colors"
            >
              {taxHalvedToday ? 'Halved Today' : 'Halve Tax'}
            </button>
          </div>
        </div>

        <p className="text-[11px] font-mono-num text-[var(--text-secondary)]">
          Status:{' '}
          {cooldown.onCooldown
            ? `Cooldown active · ${cooldown.daysRemaining}d remaining (ready ${cooldown.nextEligibleDate})`
            : loreState.shieldCharges > 0
              ? 'Reactor charged and ready for deployment'
              : 'Zero charges stored — hit verified milestones to charge'}
        </p>
      </section>

      {/* Interactive Skill Tree */}
      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Zap className="w-4 h-4 text-[var(--text-primary)]" strokeWidth={1.6} />
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight">Interactive Skill Tree</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Every node checks real prerequisites, verified telemetry, and Skill Points (1 SP per 250 Aura + 1 per verified platform).
              </p>
            </div>
          </div>
          <span className="text-xs font-mono-num text-[var(--text-primary)]">
            {loreState.unlockedSkills.length}/{SKILL_TREE_NODES.length} unlocked · {availableSkillPoints} SP free
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {BRANCHES.map((branch) => {
            const nodes = SKILL_TREE_NODES.filter((n) => n.branch === branch.id).sort(
              (a, b) => a.tier - b.tier
            );
            return (
              <div
                key={branch.id}
                className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] space-y-3"
              >
                <div>
                  <h3 className="font-display text-sm font-bold">{branch.title}</h3>
                  <p className="text-[11px] text-[var(--text-secondary)]">{branch.subtitle}</p>
                </div>

                <div className="space-y-2">
                  {nodes.map((node, idx) => {
                    const unlocked = loreState.unlockedSkills.includes(node.id);
                    const prereqDone = node.prereqs.every((p) =>
                      loreState.unlockedSkills.includes(p)
                    );
                    const req = checkSkillRequirements(node.requirement, telemetry);
                    const ready = !unlocked && prereqDone && req.met && availableSkillPoints >= node.spCost;
                    const isSelected = selectedSkillId === node.id;

                    return (
                      <div key={node.id} className="space-y-1.5">
                        {idx > 0 && (
                          <div className="flex justify-center">
                            <svg width="2" height="14" viewBox="0 0 2 14" aria-hidden="true">
                              <line
                                x1="1"
                                y1="0"
                                x2="1"
                                y2="14"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeDasharray={unlocked ? undefined : '2 2'}
                                className={
                                  unlocked ? 'text-[var(--text-primary)]' : 'text-[var(--border-subtle)]'
                                }
                              />
                            </svg>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedSkillId(node.id)}
                          className={`w-full text-left p-3 rounded-xl border transition-colors ${
                            isSelected
                              ? 'border-[var(--text-primary)] bg-[var(--bg-surface)]'
                              : unlocked
                                ? 'border-[var(--text-secondary)] bg-[var(--bg-surface)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-secondary)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-mono-num text-[var(--text-secondary)]">
                              T{node.tier} · {node.spCost} SP
                            </span>
                            {unlocked ? (
                              <Check className="w-3.5 h-3.5 text-[var(--text-primary)]" strokeWidth={2.2} />
                            ) : ready ? (
                              <Sparkles className="w-3.5 h-3.5 text-[var(--text-primary)]" strokeWidth={1.75} />
                            ) : (
                              <Lock className="w-3 h-3 text-[var(--text-secondary)]" strokeWidth={1.6} />
                            )}
                          </div>
                          <p className="text-xs font-semibold mt-1">{node.title}</p>
                          <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                            {unlocked ? 'Unlocked' : ready ? 'Ready to unlock' : node.requirementLabel}
                          </p>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Selected Node Inspector */}
        <div className="p-4 sm:p-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <p className="text-[11px] font-mono-num text-[var(--text-secondary)]">
              Tier {selectedNode.tier} · {selectedNode.perkLabel} · Cost {selectedNode.spCost} SP
            </p>
            <p className="font-display text-base font-bold">{selectedNode.title}</p>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {selectedNode.description}
            </p>
            {!selectedUnlocked && (
              <p className="text-[11px] font-mono-num text-[var(--text-secondary)] pt-0.5">
                {!selectedPrereqsMet
                  ? 'Prerequisite: Unlock previous tier in this branch first.'
                  : !selectedReq.met
                    ? `Requirement: ${selectedReq.unmetReasons.join(' · ')}`
                    : availableSkillPoints < selectedNode.spCost
                      ? `Need ${selectedNode.spCost} SP (have ${availableSkillPoints} SP).`
                      : `Verified criteria satisfied: ${selectedNode.requirementLabel}`}
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={!selectedCanUnlock || busyAction !== null}
            onClick={() => runUnlockSkill(selectedNode.id)}
            className="min-h-[42px] px-4 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            {selectedUnlocked
              ? 'Node Unlocked'
              : busyAction === `skill_${selectedNode.id}`
                ? 'Unlocking...'
                : `Unlock Node (${selectedNode.spCost} SP)`}
          </button>
        </div>
      </section>

      {/* Canon Events Chronicle */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[var(--text-primary)]" strokeWidth={1.6} />
            <div>
              <h2 className="font-display text-lg font-bold tracking-tight">Log Canon Event</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Record turning points alongside your auto-detected verified milestones.
              </p>
            </div>
          </div>

          <form onSubmit={submitCanon} className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs text-[var(--text-secondary)]">Title</span>
              <input
                type="text"
                maxLength={80}
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
                placeholder="e.g., Cleared Graph Hard without hints"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--text-primary)]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-[var(--text-secondary)]">Chapter Category</span>
              <select
                value={eventCategory}
                onChange={(e) => setEventCategory(e.target.value as CanonEventCategory)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--text-primary)]"
              >
                <option value="breakthrough">Breakthrough</option>
                <option value="clutch">Clutch Save</option>
                <option value="pact">Comeback Pact</option>
                <option value="milestone">Milestone</option>
                <option value="setback">Setback / Lesson</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-[var(--text-secondary)]">Notes</span>
              <textarea
                rows={3}
                maxLength={240}
                value={eventDesc}
                onChange={(e) => setEventDesc(e.target.value)}
                placeholder="What changed on this shift?"
                className="w-full p-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--text-primary)] resize-none"
              />
            </label>

            <button
              type="submit"
              disabled={busyAction !== null}
              className="w-full min-h-[42px] rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium disabled:opacity-50"
            >
              {busyAction === 'canon' ? 'Saving...' : 'Save to Chronicle'}
            </button>
          </form>
        </div>

        <div className="lg:col-span-7 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-[var(--text-primary)]" strokeWidth={1.6} />
              <h2 className="font-display text-lg font-bold tracking-tight">Canon Events Timeline</h2>
            </div>
            <span className="text-xs font-mono-num text-[var(--text-secondary)]">
              {canonEvents.length} recorded
            </span>
          </div>

          {canonEvents.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-6">
              No Canon Events yet. Verify a platform, hit 50m focus, or log your first turning point.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {canonEvents.slice(0, 12).map((ev) => (
                <div key={ev.id} className="py-3.5 first:pt-1 last:pb-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{ev.title}</p>
                    <span className="text-[11px] font-mono-num text-[var(--text-primary)] shrink-0">
                      {ev.auraDelta > 0 ? `+${ev.auraDelta} Aura` : `${ev.cookScoreSnapshot} Cook`}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {ev.description}
                  </p>
                  <p className="text-[11px] font-mono-num text-[var(--text-secondary)]">
                    {ev.dateKey} · {ev.category} · {ev.verified ? 'Verified Milestone' : 'Personal Entry'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
