import type {
  AuraBreakdown,
  CanonEvent,
  CanonEventCategory,
  LoreState,
  LoreTelemetryInput,
  SkillNodeDef,
  SkillRequirement,
  ToastStage,
} from '../types.ts';

export interface ToastStageDef {
  stage: ToastStage;
  name: string;
  subtitle: string;
  minAura: number;
  minStreak: number;
  minSkills: number;
  visualNote: string;
}

export const TOAST_STAGES: ToastStageDef[] = [
  {
    stage: 0,
    name: 'Raw Dough',
    subtitle: 'Unbaked potential. Verify a platform or finish a Lock In shift to start cooking.',
    minAura: 0,
    minStreak: 0,
    minSkills: 0,
    visualNote: 'Soft unbaked silhouette without crust markings.',
  },
  {
    stage: 1,
    name: 'Lightly Toasted',
    subtitle: 'Crust formed. First verified output or focus block is on the board.',
    minAura: 100,
    minStreak: 1,
    minSkills: 0,
    visualNote: 'Crisp outer crust and toasted crumb frame.',
  },
  {
    stage: 2,
    name: 'Golden Crust',
    subtitle: 'Building momentum across focus shifts and verified problem solving.',
    minAura: 550,
    minStreak: 3,
    minSkills: 1,
    visualNote: 'Headband and line-cook marks unlocked.',
  },
  {
    stage: 3,
    name: 'Sous Chef',
    subtitle: 'Disciplined output, low brainrot, and a multi-branch skill kit.',
    minAura: 1500,
    minStreak: 7,
    minSkills: 3,
    visualNote: 'Crisp apron lapels and steady aura ring.',
  },
  {
    stage: 4,
    name: 'Head Chef',
    subtitle: 'Full kitchen command. Sustained streak, deep focus, and verified mastery.',
    minAura: 3200,
    minStreak: 14,
    minSkills: 5,
    visualNote: 'Signature pleated toque and double aura halo.',
  },
];

export interface AuraRankDef {
  minAura: number;
  label: string;
}

export const AURA_RANKS: AuraRankDef[] = [
  { minAura: 6500, label: 'Head Chef Aura' },
  { minAura: 3500, label: 'Main Character' },
  { minAura: 1800, label: 'Night Shift Aura' },
  { minAura: 800, label: 'Line Apprentice' },
  { minAura: 250, label: 'Prep Lurker' },
  { minAura: 0, label: 'Kitchen Ghost' },
];

export const SKILL_TREE_NODES: SkillNodeDef[] = [
  // Branch 1: Algorithms
  {
    id: 'alg_1',
    branch: 'algorithms',
    tier: 1,
    title: 'Syntax Ignition',
    description: 'Link and verify a coding platform or cross 10 total solved problems.',
    perkLabel: '+60 Aura bonus',
    spCost: 1,
    auraBonus: 60,
    prereqs: [],
    requirement: { minProblems: 10 },
    requirementLabel: '10+ solved problems',
  },
  {
    id: 'alg_2',
    branch: 'algorithms',
    tier: 2,
    title: 'Pattern Recognition',
    description: 'Accumulate 150+ verified platform XP or 50 solved problems.',
    perkLabel: '+120 Aura bonus',
    spCost: 1,
    auraBonus: 120,
    prereqs: ['alg_1'],
    requirement: { minVerifiedXp: 150 },
    requirementLabel: '150+ verified XP',
  },
  {
    id: 'alg_3',
    branch: 'algorithms',
    tier: 3,
    title: 'Centurion Discipline',
    description: 'Pass 100 cumulative problems across synced coding profiles.',
    perkLabel: '+220 Aura bonus',
    spCost: 2,
    auraBonus: 220,
    prereqs: ['alg_2'],
    requirement: { minProblems: 100 },
    requirementLabel: '100+ total problems',
  },
  {
    id: 'alg_4',
    branch: 'algorithms',
    tier: 4,
    title: 'Grandmaster Arc',
    description: 'Hold a 7+ day streak with 500+ verified XP.',
    perkLabel: '+400 Aura bonus',
    spCost: 3,
    auraBonus: 400,
    prereqs: ['alg_3'],
    requirement: { minVerifiedXp: 500, minStreak: 7 },
    requirementLabel: '500+ verified XP · 7d streak',
  },

  // Branch 2: Monk Control
  {
    id: 'ctrl_1',
    branch: 'control',
    tier: 1,
    title: 'First Lock In',
    description: 'Log at least 25 minutes of focused Lock In work today.',
    perkLabel: '+60 Aura bonus',
    spCost: 1,
    auraBonus: 60,
    prereqs: [],
    requirement: { minFocusMin: 25 },
    requirementLabel: '25m+ focus today',
  },
  {
    id: 'ctrl_2',
    branch: 'control',
    tier: 2,
    title: 'Scroll Immunity',
    description: 'Log 60m+ focus today while keeping distraction minutes under 60m.',
    perkLabel: '+140 Aura bonus',
    spCost: 1,
    auraBonus: 140,
    prereqs: ['ctrl_1'],
    requirement: { minFocusMin: 60, maxDistractionMin: 60 },
    requirementLabel: '60m+ focus · ≤60m scroll',
  },
  {
    id: 'ctrl_3',
    branch: 'control',
    tier: 3,
    title: 'Plot Armour Forge',
    description: 'Maintain a 5+ day streak with 90m+ deep work logged.',
    perkLabel: '+1 Shield Charge · +220 Aura',
    spCost: 2,
    auraBonus: 220,
    prereqs: ['ctrl_2'],
    requirement: { minFocusMin: 90, minStreak: 5 },
    requirementLabel: '90m+ focus · 5d streak',
  },
  {
    id: 'ctrl_4',
    branch: 'control',
    tier: 4,
    title: 'Monk Mode Protocol',
    description: 'Reach 850+ Cook Score with distraction minutes capped at ≤45m.',
    perkLabel: '+380 Aura bonus',
    spCost: 3,
    auraBonus: 380,
    prereqs: ['ctrl_3'],
    requirement: { minCookScore: 850, maxDistractionMin: 45 },
    requirementLabel: '850+ Cook Score · ≤45m scroll',
  },

  // Branch 3: Shipping
  {
    id: 'ship_1',
    branch: 'shipping',
    tier: 1,
    title: 'Proof of Work',
    description: 'Verify ownership of at least 1 coding profile.',
    perkLabel: '+75 Aura bonus',
    spCost: 1,
    auraBonus: 75,
    prereqs: [],
    requirement: { minVerifiedPlatforms: 1 },
    requirementLabel: '1+ verified platform',
  },
  {
    id: 'ship_2',
    branch: 'shipping',
    tier: 2,
    title: 'Commit Velocity',
    description: 'Push 5+ verified weekly commits or earn 200+ verified XP.',
    perkLabel: '+140 Aura bonus',
    spCost: 1,
    auraBonus: 140,
    prereqs: ['ship_1'],
    requirement: { minCommitsWeek: 5 },
    requirementLabel: '5+ verified weekly commits',
  },
  {
    id: 'ship_3',
    branch: 'shipping',
    tier: 3,
    title: 'Multi-Stack Proof',
    description: 'Verify 2+ platforms and hit a 7-day consistency streak.',
    perkLabel: '+240 Aura bonus',
    spCost: 2,
    auraBonus: 240,
    prereqs: ['ship_2'],
    requirement: { minVerifiedPlatforms: 2, minStreak: 7 },
    requirementLabel: '2+ verified platforms · 7d streak',
  },
  {
    id: 'ship_4',
    branch: 'shipping',
    tier: 4,
    title: 'Kitchen Architect',
    description: 'Reach 950+ Cook Score with at least 2 verified platforms.',
    perkLabel: '+420 Aura bonus',
    spCost: 3,
    auraBonus: 420,
    prereqs: ['ship_3'],
    requirement: { minCookScore: 950, minVerifiedPlatforms: 2 },
    requirementLabel: '950+ Cook Score · 2+ verified',
  },
];

export const SKILL_NODE_MAP = new Map<string, SkillNodeDef>(
  SKILL_TREE_NODES.map((n) => [n.id, n])
);

export interface CanonMilestoneDef {
  id: string;
  title: string;
  description: string;
  category: CanonEventCategory;
  auraBonus: number;
  grantsShield?: boolean;
  check: (input: LoreTelemetryInput, unlockedSkills: string[]) => boolean;
}

export const CANON_MILESTONES: CanonMilestoneDef[] = [
  {
    id: 'canon_first_platform',
    title: 'First Verified Receipt',
    description: 'Verified account ownership on a coding platform. Fake grind officially impossible.',
    category: 'milestone',
    auraBonus: 120,
    check: (input) => input.verifiedPlatformsCount >= 1,
  },
  {
    id: 'canon_monk_50',
    title: 'Fifty Minutes Clean',
    description: 'Completed 50+ minutes of distraction-free Lock In output in a single shift.',
    category: 'breakthrough',
    auraBonus: 100,
    check: (input) => input.focusMinToday >= 50,
  },
  {
    id: 'canon_week_streak',
    title: '7-Day Unbroken Lock In',
    description: 'Held a 7-day coding or focus streak. Earned +1 Plot Armour shield charge.',
    category: 'clutch',
    auraBonus: 220,
    grantsShield: true,
    check: (input) => input.streakDays >= 7,
  },
  {
    id: 'canon_century_100',
    title: 'Problem Centurion',
    description: 'Crossed 100 cumulative problems solved across connected profiles.',
    category: 'milestone',
    auraBonus: 240,
    check: (input) => input.problemsTotal >= 100,
  },
  {
    id: 'canon_head_chef_950',
    title: 'Head Chef Awakening',
    description: 'Reached 950+ Cook Score on verified metrics. Earned +1 Plot Armour shield charge.',
    category: 'breakthrough',
    auraBonus: 320,
    grantsShield: true,
    check: (input) => input.cookScore >= 950,
  },
  {
    id: 'canon_skill_master',
    title: 'Halfway Up the Skill Tree',
    description: 'Unlocked 6 verified skill nodes across the Kitchen discipline branches.',
    category: 'pact',
    auraBonus: 260,
    check: (_input, unlockedSkills) => unlockedSkills.length >= 6,
  },
];

export const CANON_MILESTONE_MAP = new Map<string, CanonMilestoneDef>(
  CANON_MILESTONES.map((m) => [m.id, m])
);

export const DEFAULT_LORE_STATE: LoreState = {
  uid: 'demo-user',
  toastStage: 0,
  auraPoints: 0,
  auraRank: 'Kitchen Ghost',
  shieldCharges: 0,
  lastShieldUsedDate: '',
  unlockedSkills: [],
  awardedMilestones: [],
  skillPointsSpent: 0,
};

export const SAMPLE_DEMO_LORE_STATE: LoreState = {
  uid: 'demo-user',
  toastStage: 3,
  auraPoints: 2376,
  auraRank: 'Night Shift Aura',
  shieldCharges: 2,
  lastShieldUsedDate: '',
  unlockedSkills: ['alg_1', 'alg_2', 'ctrl_1', 'ctrl_2', 'ctrl_3', 'ship_1'],
  awardedMilestones: [
    'canon_first_platform',
    'canon_monk_50',
    'canon_week_streak',
    'canon_century_100',
    'canon_skill_master',
  ],
  skillPointsSpent: 7,
};

export const SAMPLE_DEMO_CANON_EVENTS: CanonEvent[] = [
  {
    id: 'canon-sample-1',
    uid: 'demo-user',
    title: '7-Day Unbroken Lock In',
    description: 'Held a 7-day coding or focus streak. Earned +1 Plot Armour shield charge.',
    category: 'clutch',
    auraDelta: 220,
    cookScoreSnapshot: 842,
    verified: true,
    dateKey: new Date().toISOString().slice(0, 10),
    createdAtMs: Date.now() - 2 * 3600 * 1000,
  },
  {
    id: 'canon-sample-2',
    uid: 'demo-user',
    title: 'Declared GPA Comeback Pact',
    description: 'Cut short-form video under 45m/day and committed to 2 daily Graph/DP problems.',
    category: 'pact',
    auraDelta: 0,
    cookScoreSnapshot: 790,
    verified: false,
    dateKey: new Date(Date.now() - 3 * 86400 * 1000).toISOString().slice(0, 10),
    createdAtMs: Date.now() - 3 * 86400 * 1000,
  },
];

export function getAuraRank(auraPoints: number): string {
  for (const r of AURA_RANKS) {
    if (auraPoints >= r.minAura) return r.label;
  }
  return 'Kitchen Ghost';
}

export function getToastStage(params: {
  auraPoints: number;
  streakDays: number;
  unlockedSkillsCount: number;
  hasEarnedSignal: boolean;
}): ToastStage {
  if (!params.hasEarnedSignal) return 0;
  for (let i = TOAST_STAGES.length - 1; i >= 1; i -= 1) {
    const def = TOAST_STAGES[i];
    if (
      params.auraPoints >= def.minAura &&
      params.streakDays >= def.minStreak &&
      params.unlockedSkillsCount >= def.minSkills
    ) {
      return def.stage;
    }
  }
  return 1;
}

export function checkSkillRequirements(
  req: SkillRequirement,
  input: LoreTelemetryInput
): { met: boolean; unmetReasons: string[] } {
  const unmetReasons: string[] = [];
  if (req.minVerifiedXp !== undefined && input.verifiedXp < req.minVerifiedXp) {
    unmetReasons.push(`Need ${req.minVerifiedXp} verified XP (have ${input.verifiedXp})`);
  }
  if (req.minFocusMin !== undefined && input.focusMinToday < req.minFocusMin) {
    unmetReasons.push(`Need ${req.minFocusMin}m focus today (have ${input.focusMinToday}m)`);
  }
  if (req.minStreak !== undefined && input.streakDays < req.minStreak) {
    unmetReasons.push(`Need ${req.minStreak}d streak (have ${input.streakDays}d)`);
  }
  if (req.minProblems !== undefined && input.problemsTotal < req.minProblems) {
    unmetReasons.push(`Need ${req.minProblems} solved problems (have ${input.problemsTotal})`);
  }
  if (req.minCommitsWeek !== undefined && input.commitsWeek < req.minCommitsWeek) {
    unmetReasons.push(`Need ${req.minCommitsWeek} weekly commits (have ${input.commitsWeek})`);
  }
  if (
    req.minVerifiedPlatforms !== undefined &&
    input.verifiedPlatformsCount < req.minVerifiedPlatforms
  ) {
    unmetReasons.push(
      `Need ${req.minVerifiedPlatforms} verified platform(s) (have ${input.verifiedPlatformsCount})`
    );
  }
  if (req.minCookScore !== undefined && input.cookScore < req.minCookScore) {
    unmetReasons.push(`Need ${req.minCookScore} Cook Score (have ${input.cookScore})`);
  }
  if (req.maxDistractionMin !== undefined && input.distractionMinToday > req.maxDistractionMin) {
    unmetReasons.push(
      `Keep scroll ≤${req.maxDistractionMin}m (at ${input.distractionMinToday}m)`
    );
  }
  return { met: unmetReasons.length === 0, unmetReasons };
}

export function computeEarnedSkillPoints(auraPoints: number, verifiedPlatformsCount: number): number {
  return Math.min(50, Math.floor(Math.max(0, auraPoints) / 250) + Math.min(5, verifiedPlatformsCount));
}

export function getShieldCooldownStatus(lastShieldUsedDate: string, todayStr?: string): {
  onCooldown: boolean;
  daysRemaining: number;
  nextEligibleDate: string;
} {
  if (!lastShieldUsedDate || !/^\d{4}-\d{2}-\d{2}$/.test(lastShieldUsedDate)) {
    return { onCooldown: false, daysRemaining: 0, nextEligibleDate: '' };
  }
  const today = todayStr ?? new Date().toISOString().slice(0, 10);
  const lastMs = Date.parse(`${lastShieldUsedDate}T00:00:00Z`);
  const nowMs = Date.parse(`${today}T00:00:00Z`);
  if (Number.isNaN(lastMs) || Number.isNaN(nowMs)) {
    return { onCooldown: false, daysRemaining: 0, nextEligibleDate: '' };
  }
  const diffDays = Math.floor((nowMs - lastMs) / 86400000);
  if (diffDays < 7) {
    const remaining = Math.max(1, 7 - diffDays);
    const nextDate = new Date(lastMs + 7 * 86400000).toISOString().slice(0, 10);
    return { onCooldown: true, daysRemaining: remaining, nextEligibleDate: nextDate };
  }
  return { onCooldown: false, daysRemaining: 0, nextEligibleDate: '' };
}

export function evaluateLoreProgression(
  input: LoreTelemetryInput,
  prev: LoreState
): {
  nextState: LoreState;
  breakdown: AuraBreakdown;
  earnedSkillPoints: number;
  availableSkillPoints: number;
  newlyTriggeredMilestones: CanonMilestoneDef[];
  shieldsEarnedDelta: number;
} {
  const validSkills = Array.from(
    new Set(prev.unlockedSkills.filter((id) => SKILL_NODE_MAP.has(id)))
  ).slice(0, 24);
  const spentRecomputed = validSkills.reduce(
    (sum, id) => sum + (SKILL_NODE_MAP.get(id)?.spCost ?? 0),
    0
  );

  const hasVerifiedCoding = input.verifiedXp > 0 || input.verifiedPlatformsCount > 0;
  const hasCompletedFocus = input.completedFocusTotalMin > 0;
  const verifiedProblemsForAura = hasVerifiedCoding
    ? input.verifiedProblemsTotal ?? input.problemsTotal
    : 0;
  const verifiedFocusToday = hasCompletedFocus
    ? input.verifiedFocusMinToday ?? Math.min(input.focusMinToday, input.completedFocusTotalMin)
    : 0;
  const verifiedStreak =
    hasVerifiedCoding || hasCompletedFocus ? input.verifiedStreakDays ?? input.streakDays : 0;

  const verifiedMilestoneInput: LoreTelemetryInput = {
    ...input,
    problemsTotal: verifiedProblemsForAura,
    focusMinToday: verifiedFocusToday,
    streakDays: verifiedStreak,
    commitsWeek: hasVerifiedCoding ? input.commitsWeek : 0,
    cookScore: hasVerifiedCoding || hasCompletedFocus ? input.cookScore : 0,
  };

  const prevMilestones = new Set(
    prev.awardedMilestones.filter((id) => CANON_MILESTONE_MAP.has(id))
  );
  const newlyTriggeredMilestones: CanonMilestoneDef[] = [];
  let shieldsEarnedDelta = 0;

  for (const m of CANON_MILESTONES) {
    if (!prevMilestones.has(m.id) && m.check(verifiedMilestoneInput, validSkills)) {
      prevMilestones.add(m.id);
      newlyTriggeredMilestones.push(m);
      if (m.grantsShield) shieldsEarnedDelta += 1;
    }
  }

  const awardedMilestones = Array.from(prevMilestones).slice(0, 24);
  const codingAura = hasVerifiedCoding
    ? Math.max(0, Math.round(input.verifiedXp + Math.min(4000, verifiedProblemsForAura * 4)))
    : 0;
  const focusAura = hasCompletedFocus
    ? Math.max(0, Math.round(verifiedFocusToday * 2 + Math.min(3000, input.completedFocusTotalMin * 0.5)))
    : 0;
  const streakAura =
    hasVerifiedCoding || hasCompletedFocus
      ? Math.max(0, Math.min(15000, verifiedStreak * 45))
      : 0;
  const skillAura = validSkills.reduce(
    (sum, id) => sum + (SKILL_NODE_MAP.get(id)?.auraBonus ?? 0),
    0
  );
  const canonAura = awardedMilestones.reduce(
    (sum, id) => sum + (CANON_MILESTONE_MAP.get(id)?.auraBonus ?? 0),
    0
  );

  const hasEarnedSignal =
    input.verifiedXp > 0 ||
    input.completedFocusTotalMin > 0 ||
    input.verifiedPlatformsCount > 0;

  const totalAura = hasEarnedSignal
    ? Math.min(500000, codingAura + focusAura + streakAura + skillAura + canonAura)
    : 0;

  const auraRank = getAuraRank(totalAura);
  const toastStage = getToastStage({
    auraPoints: totalAura,
    streakDays: verifiedStreak,
    unlockedSkillsCount: validSkills.length,
    hasEarnedSignal,
  });

  const shieldCharges = Math.max(0, Math.min(3, prev.shieldCharges + shieldsEarnedDelta));
  const earnedSkillPoints = computeEarnedSkillPoints(totalAura, input.verifiedPlatformsCount);
  const availableSkillPoints = Math.max(0, earnedSkillPoints - spentRecomputed);

  const nextState: LoreState = {
    uid: prev.uid,
    toastStage,
    auraPoints: totalAura,
    auraRank,
    shieldCharges,
    lastShieldUsedDate: prev.lastShieldUsedDate || '',
    unlockedSkills: validSkills,
    awardedMilestones,
    skillPointsSpent: spentRecomputed,
  };

  return {
    nextState,
    breakdown: {
      codingAura,
      focusAura,
      streakAura,
      skillAura,
      canonAura,
      totalAura,
    },
    earnedSkillPoints,
    availableSkillPoints,
    newlyTriggeredMilestones,
    shieldsEarnedDelta,
  };
}
