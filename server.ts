import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  CANON_MILESTONE_MAP,
  checkSkillRequirements,
  evaluateLoreProgression,
  getShieldCooldownStatus,
  SKILL_NODE_MAP,
} from './src/data/loreData.ts';
import type { LoreState, LoreTelemetryInput } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const HANDLE_REGEX = /^[a-zA-Z0-9_.\-]{1,64}$/;
const TOKEN_REGEX = /^cooked-verify-[a-f0-9]{8}$/;
const SUPPORTED_PLATFORMS = new Set(['github', 'leetcode', 'hackerrank', 'geeksforgeeks', 'codeforces']);
const ALLOWED_UPSTREAM_HOSTS = new Set([
  'api.github.com',
  'codeforces.com',
  'leetcode.com',
  'www.hackerrank.com',
  'www.geeksforgeeks.org',
]);

// Load Firebase projectId from public web config (zero IAM or service account keys required for verifyIdToken)
let firebaseProjectId = '';
try {
  const cfgRaw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8');
  const cfg = JSON.parse(cfgRaw) as { projectId?: string };
  if (typeof cfg.projectId === 'string' && cfg.projectId.trim()) {
    firebaseProjectId = cfg.projectId.trim();
  }
} catch {
  // Handled gracefully if config missing during isolated unit test
}

const adminApp = firebaseProjectId
  ? getApps()[0] ?? initializeApp({ projectId: firebaseProjectId })
  : getApps()[0] ?? null;

// Ephemeral CSPRNG fallback when CHALLENGE_HMAC_SECRET is not provided in environment
const CHALLENGE_HMAC_KEY =
  process.env.CHALLENGE_HMAC_SECRET && process.env.CHALLENGE_HMAC_SECRET.length >= 16
    ? process.env.CHALLENGE_HMAC_SECRET
    : crypto.randomBytes(32).toString('hex');

interface AuthenticatedRequest extends Request {
  authUid?: string;
  authEmail?: string;
  authEmailVerified?: boolean;
}

function isValidHandle(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const h = raw.trim();
  if (!HANDLE_REGEX.test(h)) return false;
  if (h.includes('..') || h.startsWith('.') || h.endsWith('.')) return false;
  return true;
}

function sanitizeHttpsUrl(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

export function hashActivityKeys(keys: unknown): string {
  const list = Array.isArray(keys)
    ? Array.from(
        new Set(keys.filter((k): k is string => typeof k === 'string' && k.length > 0 && k.length <= 64))
      ).sort()
    : [];
  return crypto.createHash('sha256').update(list.join('\n')).digest('hex');
}

function createNonceStore(maxEntries = 4000) {
  const seen = new Map<string, number>();
  return {
    has(nonce: string): boolean {
      const exp = seen.get(nonce);
      if (exp === undefined) return false;
      if (Date.now() > exp) {
        seen.delete(nonce);
        return false;
      }
      return true;
    },
    consume(nonce: string, expiresAt: number): void {
      const now = Date.now();
      if (seen.size >= maxEntries) {
        for (const [k, exp] of seen.entries()) {
          if (now > exp) seen.delete(k);
        }
      }
      if (seen.size >= maxEntries) {
        const oldestKey = seen.keys().next().value;
        if (oldestKey) seen.delete(oldestKey);
      }
      seen.set(nonce, expiresAt);
    },
  };
}

const consumedChallengeNonces = createNonceStore();
const consumedSyncNonces = createNonceStore();

function signHmac(payload: string): string {
  return crypto.createHmac('sha256', CHALLENGE_HMAC_KEY).update(payload).digest('hex');
}

function verifyHmac(payload: string, sig: string): boolean {
  if (typeof sig !== 'string' || !/^[a-f0-9]{64}$/.test(sig)) return false;
  const expected = signHmac(payload);
  return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(sig, 'hex'));
}

async function fetchWithTimeout(
  url: string,
  expectedHost: string,
  options: RequestInit = {},
  timeoutMs = 7000
) {
  if (!ALLOWED_UPSTREAM_HOSTS.has(expectedHost)) {
    throw new Error('Blocked upstream host.');
  }
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || parsed.hostname !== expectedHost) {
    throw new Error('Invalid upstream URL.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (res.url) {
      const finalHost = new URL(res.url).hostname;
      if (!ALLOWED_UPSTREAM_HOSTS.has(finalHost)) {
        throw new Error('Blocked unexpected upstream redirect.');
      }
    }
    return res;
  } finally {
    clearTimeout(timer);
  }
}

function computeUtcDayStreak(dayKeys: Set<string>): number {
  if (dayKeys.size === 0) return 0;
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const todayStr = todayUtc.toISOString().slice(0, 10);
  const yesterdayUtc = new Date(todayUtc.getTime() - 86400000);
  const yesterdayStr = yesterdayUtc.toISOString().slice(0, 10);

  let cursorMs = dayKeys.has(todayStr)
    ? todayUtc.getTime()
    : dayKeys.has(yesterdayStr)
      ? yesterdayUtc.getTime()
      : -1;

  if (cursorMs < 0) return 0;

  let streak = 0;
  while (dayKeys.has(new Date(cursorMs).toISOString().slice(0, 10)) && streak < 3650) {
    streak += 1;
    cursorMs -= 86400000;
  }
  return streak;
}

function getCookedMeterLevel(cookScore: number, distractionRatio: number): string {
  if (cookScore === 0) return distractionRatio > 1.35 ? 'Absolutely Cooked' : 'Cold Stove';
  if (distractionRatio > 1.35 || cookScore < 350) return 'Absolutely Cooked';
  if (cookScore < 650) return 'Simmering';
  if (cookScore < 950) return 'Cooking';
  return 'Head Chef Energy';
}

export function computeServerScores(params: {
  problemsToday: number;
  commitsWeek: number;
  focusMinToday: number;
  distractionMinToday: number;
  limitMin: number;
  distractionTrackingEnabled?: boolean;
  screenTimeAvailable?: boolean;
  controlSource?: 'unknown' | 'self_reported' | 'verified_android';
  verifiedPlatformXp?: number;
  pendingPlatformXp?: number;
}) {
  const verifiedXp = Math.max(0, Math.min(50000, Math.round(params.verifiedPlatformXp ?? 0)));
  const pendingXp = Math.max(0, Math.min(50000, Math.round(params.pendingPlatformXp ?? 0)));
  const screenTimeAvailable =
    params.screenTimeAvailable === true && params.distractionTrackingEnabled !== false;
  const controlStatus: 'unknown' | 'self_reported' | 'verified_android' = !screenTimeAvailable
    ? 'unknown'
    : params.controlSource === 'verified_android'
      ? 'verified_android'
      : 'self_reported';
  const distractionRatio = screenTimeAvailable
    ? params.distractionMinToday / Math.max(15, params.limitMin)
    : 0;

  const hasEarnedSignal =
    params.problemsToday > 0 ||
    params.commitsWeek > 0 ||
    params.focusMinToday > 0 ||
    verifiedXp > 0;

  if (!hasEarnedSignal) {
    return {
      codingScore: 0,
      controlScore: 0,
      cookScore: 0,
      cookedMeter: {
        score: 0,
        levelLabel: getCookedMeterLevel(0, distractionRatio),
        codingSharePct: 0,
        controlSharePct: 0,
        verifiedXp: 0,
        pendingXp,
        controlStatus,
      },
    };
  }

  const platformBonus = Math.min(1800, Math.round(verifiedXp * 0.6));
  const codingBase =
    params.problemsToday * 55 +
    params.commitsWeek * 8 +
    Math.round(params.focusMinToday * 1.1) +
    platformBonus;
  const codingScore = Math.max(0, Math.min(5000, codingBase));

  const controlScore = screenTimeAvailable
    ? Math.max(100, Math.min(1500, Math.round(980 - distractionRatio * 220)))
    : 0;

  const cookScore = Math.max(
    0,
    Math.min(5000, Math.round(codingScore * 0.58 + controlScore * 0.42))
  );
  const totalShare = Math.max(1, codingScore + controlScore);

  return {
    codingScore,
    controlScore,
    cookScore,
    cookedMeter: {
      score: cookScore,
      levelLabel: getCookedMeterLevel(cookScore, distractionRatio),
      codingSharePct: codingScore > 0 ? Math.round((codingScore / totalShare) * 100) : 0,
      controlSharePct: controlScore > 0 ? Math.round((controlScore / totalShare) * 100) : 0,
      verifiedXp,
      pendingXp,
      controlStatus,
    },
  };
}

function getGitHubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': 'cooked-productivity-app',
    Accept: 'application/vnd.github+json',
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

export async function syncGitHub(handle: string) {
  const headers = getGitHubHeaders();
  const tokenConfigured = Boolean(process.env.GITHUB_TOKEN);

  const userRes = await fetchWithTimeout(
    `https://api.github.com/users/${encodeURIComponent(handle)}`,
    'api.github.com',
    { headers }
  );
  if (userRes.status === 404) {
    return { verified: false, activitySource: 'unavailable' as const, error: 'GitHub username not found.' };
  }
  if (userRes.status === 403 || userRes.status === 429) {
    return {
      verified: false,
      activitySource: 'unavailable' as const,
      error: tokenConfigured
        ? 'GitHub API rate limit reached. Try again shortly.'
        : 'GitHub unauthenticated rate limit (60 req/hr) reached. Configure GITHUB_TOKEN on backend.',
    };
  }
  if (!userRes.ok) {
    return { verified: false, activitySource: 'unavailable' as const, error: `GitHub returned HTTP ${userRes.status}.` };
  }

  const userData = (await userRes.json()) as {
    login?: string;
    name?: string | null;
    bio?: string | null;
    blog?: string | null;
    html_url?: string;
    public_repos?: number;
    followers?: number;
  };

  let repos: Array<{
    name: string;
    description: string;
    language: string;
    stars: number;
    updatedAt: string;
    url: string;
  }> = [];

  try {
    const reposRes = await fetchWithTimeout(
      `https://api.github.com/users/${encodeURIComponent(handle)}/repos?sort=updated&per_page=6&type=owner`,
      'api.github.com',
      { headers }
    );
    if (reposRes.ok) {
      const reposJson = (await reposRes.json()) as Array<{
        name?: string;
        description?: string | null;
        language?: string | null;
        stargazers_count?: number;
        updated_at?: string;
        html_url?: string;
      }>;
      if (Array.isArray(reposJson)) {
        repos = reposJson.slice(0, 6).map((r) => ({
          name: (r.name ?? 'repo').slice(0, 60),
          description: (r.description ?? '').slice(0, 120),
          language: (r.language ?? 'Code').slice(0, 24),
          stars: Math.max(0, r.stargazers_count ?? 0),
          updatedAt: r.updated_at ? r.updated_at.slice(0, 10) : '',
          url: sanitizeHttpsUrl(r.html_url),
        }));
      }
    }
  } catch {
    // Public repo list optional
  }

  let recentCommits = 0;
  let eligibleContributionsWeek = 0;
  const activeDayKeys = new Set<string>();
  const activityKeys: string[] = [];
  const recentEvents: Array<{
    id: string;
    type: string;
    repo: string;
    summary: string;
    createdAt: string;
  }> = [];

  try {
    const eventsRes = await fetchWithTimeout(
      `https://api.github.com/users/${encodeURIComponent(handle)}/events/public?per_page=100`,
      'api.github.com',
      { headers }
    );
    if (eventsRes.ok) {
      const events = (await eventsRes.json()) as Array<{
        id?: string;
        type?: string;
        created_at?: string;
        repo?: { name?: string };
        payload?: { commits?: unknown[]; size?: number; action?: string };
      }>;
      const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      for (const ev of events) {
        if (!ev.created_at || !ev.id) continue;
        const ts = Date.parse(ev.created_at);
        if (Number.isNaN(ts)) continue;
        const dayKey = ev.created_at.slice(0, 10);
        const isEligibleType =
          ev.type === 'PushEvent' ||
          ev.type === 'PullRequestEvent' ||
          ev.type === 'IssuesEvent' ||
          ev.type === 'CreateEvent';

        if (isEligibleType) {
          activeDayKeys.add(dayKey);
          activityKeys.push(`gh_${ev.id}`);
        }

        if (ts >= weekAgo && isEligibleType) {
          if (ev.type === 'PushEvent') {
            const commitCount = Math.max(1, ev.payload?.size ?? ev.payload?.commits?.length ?? 1);
            recentCommits += commitCount;
            eligibleContributionsWeek += commitCount;
          } else {
            eligibleContributionsWeek += 1;
          }
        }

        if (isEligibleType && recentEvents.length < 6) {
          const repoName = ev.repo?.name ?? handle;
          const summary =
            ev.type === 'PushEvent'
              ? `Pushed ${Math.max(1, ev.payload?.size ?? ev.payload?.commits?.length ?? 1)} commit(s)`
              : ev.type === 'PullRequestEvent'
                ? `${ev.payload?.action ?? 'updated'} pull request`
                : ev.type === 'IssuesEvent'
                  ? `${ev.payload?.action ?? 'updated'} issue`
                  : 'Created repository/branch';
          recentEvents.push({
            id: ev.id,
            type: ev.type ?? 'Event',
            repo: repoName.slice(0, 80),
            summary,
            createdAt: dayKey,
          });
        }
      }
    }
  } catch {
    // Public event stream optional
  }

  return {
    verified: true,
    activitySource: 'live' as const,
    dataSource: 'live' as const,
    stats: {
      commits: Math.max(0, recentCommits),
      streak: computeUtcDayStreak(activeDayKeys),
      problemsSolved: Math.max(0, userData.public_repos ?? 0),
      rating: Math.max(0, userData.followers ?? 0),
    },
    details: {
      profileUrl:
        sanitizeHttpsUrl(userData.html_url) ||
        `https://github.com/${encodeURIComponent(handle)}`,
      profileName: (userData.name ?? userData.login ?? handle).slice(0, 64),
      bioSnippet: (userData.bio ?? '').slice(0, 140),
      followers: Math.max(0, userData.followers ?? 0),
      publicRepos: Math.max(0, userData.public_repos ?? 0),
      eligibleContributionsWeek,
      tokenConfigured,
      repos,
      recentEvents,
      activityKeys: activityKeys.slice(0, 250),
      limitations: tokenConfigured
        ? 'Public GitHub repositories and public activity stream via backend GITHUB_TOKEN.'
        : 'Public GitHub REST API (unauthenticated 60 req/hr limit; public activity only).',
    },
  };
}

export async function syncCodeforces(handle: string) {
  const infoRes = await fetchWithTimeout(
    `https://codeforces.com/api/user.info?handles=${encodeURIComponent(handle)}`,
    'codeforces.com'
  );
  if (infoRes.status === 400 || infoRes.status === 404) {
    return { verified: false, activitySource: 'unavailable' as const, error: 'Codeforces handle not found.' };
  }
  if (infoRes.status === 429 || infoRes.status === 503) {
    return { verified: false, activitySource: 'unavailable' as const, error: 'Codeforces API rate limit or temporary outage.' };
  }
  if (!infoRes.ok) {
    return { verified: false, activitySource: 'unavailable' as const, error: `Codeforces returned HTTP ${infoRes.status}.` };
  }

  const infoJson = (await infoRes.json()) as {
    status?: string;
    comment?: string;
    result?: Array<{
      handle?: string;
      rating?: number;
      maxRating?: number;
      rank?: string;
      maxRank?: string;
      firstName?: string;
      lastName?: string;
      organization?: string;
    }>;
  };
  if (infoJson.status !== 'OK' || !infoJson.result?.[0]) {
    return {
      verified: false,
      activitySource: 'unavailable' as const,
      error: infoJson.comment ?? 'Codeforces handle not found.',
    };
  }

  const cfUser = infoJson.result[0];
  let totalContests = 0;
  let recentContests: Array<{
    contestId: number;
    contestName: string;
    rank: number;
    oldRating: number;
    newRating: number;
  }> = [];
  const activityKeys: string[] = [];

  try {
    const ratingRes = await fetchWithTimeout(
      `https://codeforces.com/api/user.rating?handle=${encodeURIComponent(handle)}`,
      'codeforces.com'
    );
    if (ratingRes.ok) {
      const ratingJson = (await ratingRes.json()) as {
        status?: string;
        result?: Array<{
          contestId: number;
          contestName: string;
          rank: number;
          oldRating: number;
          newRating: number;
        }>;
      };
      if (ratingJson.status === 'OK' && Array.isArray(ratingJson.result)) {
        totalContests = ratingJson.result.length;
        for (const c of ratingJson.result.slice(-100)) {
          activityKeys.push(`cf_c_${c.contestId}`);
        }
        recentContests = ratingJson.result
          .slice(-5)
          .reverse()
          .map((c) => ({
            contestId: c.contestId,
            contestName: (c.contestName ?? '').slice(0, 72),
            rank: c.rank,
            oldRating: c.oldRating,
            newRating: c.newRating,
          }));
      }
    }
  } catch {
    // Optional contest history
  }

  const solvedProblems = new Map<
    string,
    { id: string; name: string; rating: number; contestId: number; index: string; ts: number }
  >();
  const activeDayKeys = new Set<string>();
  const nowUtcDate = new Date().toISOString().slice(0, 10);
  const weekAgoSec = Math.floor((Date.now() - 7 * 24 * 60 * 60 * 1000) / 1000);
  let solvedToday = 0;
  let solvedWeek = 0;

  try {
    const statusRes = await fetchWithTimeout(
      `https://codeforces.com/api/user.status?handle=${encodeURIComponent(handle)}&from=1&count=1000`,
      'codeforces.com'
    );
    if (statusRes.ok) {
      const statusJson = (await statusRes.json()) as {
        status?: string;
        result?: Array<{
          verdict?: string;
          creationTimeSeconds?: number;
          problem?: { contestId?: number; index?: string; name?: string; rating?: number };
        }>;
      };
      if (statusJson.status === 'OK' && Array.isArray(statusJson.result)) {
        for (const sub of statusJson.result) {
          if (sub.verdict !== 'OK' || !sub.problem) continue;
          const ts = sub.creationTimeSeconds ?? 0;
          const dayStr = ts > 0 ? new Date(ts * 1000).toISOString().slice(0, 10) : '';
          if (dayStr) activeDayKeys.add(dayStr);

          const key = `cf_p_${sub.problem.contestId ?? 0}_${sub.problem.index ?? ''}`;
          if (!solvedProblems.has(key)) {
            solvedProblems.set(key, {
              id: key,
              name: (sub.problem.name ?? 'Problem').slice(0, 64),
              rating: Math.max(0, sub.problem.rating ?? 0),
              contestId: sub.problem.contestId ?? 0,
              index: (sub.problem.index ?? '').slice(0, 8),
              ts,
            });
            if (dayStr === nowUtcDate) solvedToday += 1;
            if (ts >= weekAgoSec) solvedWeek += 1;
          }
        }
      }
    }
  } catch {
    // Optional submission history
  }

  const cfDifficulty = {
    band800_1199: 0,
    band1200_1599: 0,
    band1600_1999: 0,
    band2000Plus: 0,
    unrated: 0,
  };
  let ratedSum = 0;
  let ratedCount = 0;
  let maxProblemRating = 0;

  for (const prob of solvedProblems.values()) {
    activityKeys.push(prob.id);
    if (prob.rating <= 0) {
      cfDifficulty.unrated += 1;
    } else {
      ratedSum += prob.rating;
      ratedCount += 1;
      if (prob.rating > maxProblemRating) maxProblemRating = prob.rating;
      if (prob.rating < 1200) cfDifficulty.band800_1199 += 1;
      else if (prob.rating < 1600) cfDifficulty.band1200_1599 += 1;
      else if (prob.rating < 2000) cfDifficulty.band1600_1999 += 1;
      else cfDifficulty.band2000Plus += 1;
    }
  }

  const recentProblems = Array.from(solvedProblems.values())
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 6)
    .map(({ ts: _ts, ...rest }) => rest);

  return {
    verified: true,
    activitySource: 'live' as const,
    dataSource: 'live' as const,
    stats: {
      rating: Math.max(0, cfUser.rating ?? cfUser.maxRating ?? 0),
      problemsSolved: solvedProblems.size,
      streak: computeUtcDayStreak(activeDayKeys),
      commits: 0,
    },
    details: {
      profileUrl: `https://codeforces.com/profile/${encodeURIComponent(handle)}`,
      rank: (cfUser.rank ?? 'unrated').slice(0, 32),
      maxRank: (cfUser.maxRank ?? 'unrated').slice(0, 32),
      maxRating: Math.max(0, cfUser.maxRating ?? 0),
      totalContests,
      avgProblemRating: ratedCount > 0 ? Math.round(ratedSum / ratedCount) : 0,
      maxProblemRating,
      solvedToday,
      solvedWeek,
      recentContests,
      cfDifficulty,
      recentProblems,
      activityKeys: activityKeys.slice(0, 400),
      limitations: 'Official Codeforces REST API (latest 1,000 submissions analyzed for unique accepted problems).',
    },
  };
}

export async function syncLeetCode(handle: string) {
  const query = `
    query getFullProfile($username: String!) {
      matchedUser(username: $username) {
        username
        profile { ranking aboutMe reputation }
        userCalendar { streak totalActiveDays }
        submitStatsGlobal {
          acSubmissionNum {
            difficulty
            count
          }
        }
      }
      recentAcSubmissionList(username: $username, limit: 8) {
        id
        title
        titleSlug
        timestamp
      }
    }
  `;
  const res = await fetchWithTimeout('https://leetcode.com/graphql', 'leetcode.com', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Referer: 'https://leetcode.com',
      'User-Agent': 'cooked-productivity-app',
    },
    body: JSON.stringify({ query, variables: { username: handle } }),
  });

  if (res.status === 403 || res.status === 429) {
    return {
      verified: false,
      activitySource: 'unavailable' as const,
      error: `LeetCode GraphQL rate limited or blocked (HTTP ${res.status}). Retry shortly.`,
    };
  }
  if (!res.ok) {
    return {
      verified: false,
      activitySource: 'unavailable' as const,
      error: `LeetCode GraphQL returned HTTP ${res.status}.`,
    };
  }

  const data = (await res.json()) as {
    data?: {
      matchedUser?: {
        profile?: { ranking?: number; aboutMe?: string };
        userCalendar?: { streak?: number; totalActiveDays?: number };
        submitStatsGlobal?: { acSubmissionNum?: Array<{ difficulty: string; count: number }> };
      } | null;
      recentAcSubmissionList?: Array<{
        id: string;
        title: string;
        titleSlug: string;
        timestamp: string;
      }> | null;
    };
  };

  const matched = data.data?.matchedUser;
  if (!matched) {
    return {
      verified: false,
      activitySource: 'unavailable' as const,
      error: 'LeetCode username not found.',
    };
  }

  const acList = matched.submitStatsGlobal?.acSubmissionNum ?? [];
  const getCount = (diff: string) => Math.max(0, acList.find((x) => x.difficulty === diff)?.count ?? 0);
  const allCount = getCount('All');
  const easyCount = getCount('Easy');
  const mediumCount = getCount('Medium');
  const hardCount = getCount('Hard');

  const recentAc = Array.isArray(data.data?.recentAcSubmissionList)
    ? data.data!.recentAcSubmissionList.slice(0, 6).map((item) => ({
        id: String(item.id),
        title: (item.title ?? 'Accepted').slice(0, 72),
        titleSlug: (item.titleSlug ?? '').slice(0, 72),
        timestamp: String(item.timestamp ?? ''),
      }))
    : [];

  return {
    verified: true,
    activitySource: 'live' as const,
    dataSource: 'live' as const,
    stats: {
      problemsSolved: allCount,
      streak: Math.max(0, matched.userCalendar?.streak ?? 0),
      rating: Math.max(0, matched.profile?.ranking ?? 0),
      commits: 0,
    },
    details: {
      profileUrl: `https://leetcode.com/u/${encodeURIComponent(handle)}/`,
      lcBreakdown: {
        easy: easyCount,
        medium: mediumCount,
        hard: hardCount,
        all: allCount,
        totalActiveDays: Math.max(0, matched.userCalendar?.totalActiveDays ?? 0),
      },
      recentAc,
      activityKeys: recentAc.map((a) => `lc_${a.id}`),
      limitations:
        'Public LeetCode GraphQL only (no official LeetCode OAuth/REST API). Recent submissions only populate when public activity is enabled on LeetCode.',
    },
  };
}

export async function syncHackerRank(handle: string) {
  try {
    const [profileRes, badgesRes, eloRes] = await Promise.all([
      fetchWithTimeout(
        `https://www.hackerrank.com/rest/hackers/${encodeURIComponent(handle)}`,
        'www.hackerrank.com',
        { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; cooked-app)', Accept: 'application/json' } }
      ),
      fetchWithTimeout(
        `https://www.hackerrank.com/rest/hackers/${encodeURIComponent(handle)}/badges`,
        'www.hackerrank.com',
        { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; cooked-app)', Accept: 'application/json' } }
      ),
      fetchWithTimeout(
        `https://www.hackerrank.com/rest/hackers/${encodeURIComponent(handle)}/scores_elo`,
        'www.hackerrank.com',
        { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; cooked-app)', Accept: 'application/json' } }
      ),
    ]);

    if (profileRes.status === 404) {
      return {
        verified: false,
        activitySource: 'unavailable' as const,
        error: 'HackerRank username not found.',
      };
    }
    if (!profileRes.ok) {
      return {
        verified: false,
        activitySource: 'unavailable' as const,
        error: `HackerRank profile unavailable (HTTP ${profileRes.status}).`,
      };
    }

    const profileJson = (await profileRes.json()) as {
      model?: { username?: string; country?: string; school?: string; short_bio?: string; name?: string };
    };

    const hrBadges: Array<{ name: string; stars: number; solved: number }> = [];
    let badgeSolvedSum = 0;
    if (badgesRes.ok) {
      const badgesJson = (await badgesRes.json()) as {
        models?: Array<{ badge_name?: string; total_stars?: number; solved?: number }>;
      };
      if (Array.isArray(badgesJson.models)) {
        for (const b of badgesJson.models) {
          const solved = Math.max(0, b.solved ?? 0);
          badgeSolvedSum += solved;
          hrBadges.push({
            name: (b.badge_name ?? 'Track').slice(0, 48),
            stars: Math.max(0, b.total_stars ?? 0),
            solved,
          });
        }
      }
    }

    const hrTracks: Array<{ name: string; score: number; rank: number }> = [];
    let bestScore = 0;
    if (eloRes.ok) {
      const eloJson = (await eloRes.json()) as Array<{
        name?: string;
        practice?: { score?: number; rank?: number };
      }>;
      if (Array.isArray(eloJson)) {
        for (const t of eloJson) {
          const score = Math.round(t.practice?.score ?? 0);
          if (score > bestScore) bestScore = score;
          if (score > 0) {
            hrTracks.push({
              name: (t.name ?? 'Domain').slice(0, 40),
              score,
              rank: Math.max(0, t.practice?.rank ?? 0),
            });
          }
        }
      }
    }

    const hasRealMetrics = badgeSolvedSum > 0 || bestScore > 0;
    return {
      verified: true,
      activitySource: (hasRealMetrics ? 'partial' : 'unavailable') as 'partial' | 'unavailable',
      dataSource: 'live' as const,
      note: 'HackerRank public profile & badge totals synced; full submission timestamps require manual tracking because HackerRank offers no public OAuth submission API.',
      stats: {
        problemsSolved: badgeSolvedSum,
        streak: 0,
        rating: bestScore,
        commits: 0,
      },
      details: {
        profileUrl: `https://www.hackerrank.com/profile/${encodeURIComponent(handle)}`,
        profileName: (profileJson.model?.name ?? profileJson.model?.username ?? handle).slice(0, 64),
        hrBadges: hrBadges.slice(0, 6),
        hrTracks: hrTracks.slice(0, 6),
        limitations:
          'Partial public REST access only (domain badges and practice ELO). Full problem history requires manual entry.',
      },
    };
  } catch {
    return {
      verified: false,
      activitySource: 'unavailable' as const,
      error: 'HackerRank public request timed out or failed.',
    };
  }
}

export async function syncGeeksForGeeks(handle: string) {
  const url = `https://www.geeksforgeeks.org/user/${encodeURIComponent(handle)}/`;
  try {
    const res = await fetchWithTimeout(url, 'www.geeksforgeeks.org', {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; cooked-app)' },
    });
    if (res.status === 404) {
      return {
        verified: false,
        activitySource: 'unavailable' as const,
        error: 'GeeksforGeeks handle not found (HTTP 404).',
      };
    }
    if (!res.ok) {
      return {
        verified: false,
        activitySource: 'unavailable' as const,
        error: `GeeksforGeeks profile unavailable (HTTP ${res.status}). Use Manual Tracking below.`,
      };
    }
    const html = await res.text();
    const solvedMatch = html.match(/"total_problems_solved"\s*:\s*(\d+)/);
    const scoreMatch = html.match(/"coding_score"\s*:\s*(\d+)/);
    const streakMatch = html.match(/"pod_solved_longest_streak"\s*:\s*(\d+)/);

    const problemsSolved = solvedMatch ? Math.max(0, parseInt(solvedMatch[1], 10)) : 0;
    const rating = scoreMatch ? Math.max(0, parseInt(scoreMatch[1], 10)) : 0;
    const streak = streakMatch ? Math.max(0, parseInt(streakMatch[1], 10)) : 0;
    const hasStats = problemsSolved > 0 || rating > 0;

    return {
      verified: true,
      activitySource: (hasStats ? 'partial' : 'unavailable') as 'partial' | 'unavailable',
      dataSource: 'live' as const,
      note: hasStats
        ? 'GeeksforGeeks public profile verified.'
        : 'GeeksforGeeks profile URL is live, but automatic stats are unavailable (no official public API; stats render client-side). Use Manual Tracking below.',
      stats: {
        problemsSolved,
        streak,
        rating,
        commits: 0,
      },
      details: {
        profileUrl: url,
        limitations:
          'No official GeeksforGeeks public API exists. Automatic stat extraction is unavailable; use clearly labelled Manual Tracking.',
      },
    };
  } catch {
    return {
      verified: false,
      activitySource: 'unavailable' as const,
      error: 'GeeksforGeeks connection timed out. Use Manual Tracking below.',
    };
  }
}

async function verifyBioOwnership(platformId: string, handle: string, expectedToken: string) {
  if (platformId === 'github') {
    const res = await fetchWithTimeout(
      `https://api.github.com/users/${encodeURIComponent(handle)}`,
      'api.github.com',
      { headers: getGitHubHeaders() }
    );
    if (!res.ok) return { ownershipVerified: false, error: `GitHub returned HTTP ${res.status}.` };
    const data = (await res.json()) as { bio?: string | null; blog?: string | null };
    const haystack = `${data.bio ?? ''} ${data.blog ?? ''}`;
    if (haystack.includes(expectedToken)) {
      return { ownershipVerified: true, matchedField: 'GitHub Bio / Website' };
    }
    return {
      ownershipVerified: false,
      error: `Token ${expectedToken} not found in @${handle}'s public GitHub bio yet.`,
    };
  }

  if (platformId === 'codeforces') {
    const res = await fetchWithTimeout(
      `https://codeforces.com/api/user.info?handles=${encodeURIComponent(handle)}`,
      'codeforces.com'
    );
    if (!res.ok) return { ownershipVerified: false, error: `Codeforces returned HTTP ${res.status}.` };
    const json = (await res.json()) as {
      status?: string;
      result?: Array<{ firstName?: string; lastName?: string; organization?: string }>;
    };
    const u = json.result?.[0];
    if (json.status !== 'OK' || !u) {
      return { ownershipVerified: false, error: 'Codeforces handle not found.' };
    }
    const haystack = `${u.firstName ?? ''} ${u.lastName ?? ''} ${u.organization ?? ''}`;
    if (haystack.includes(expectedToken)) {
      return { ownershipVerified: true, matchedField: 'Codeforces Profile Name / Organization' };
    }
    return {
      ownershipVerified: false,
      error: `Token ${expectedToken} not found in Codeforces First/Last Name or Organization.`,
    };
  }

  if (platformId === 'leetcode') {
    const query = `query getBio($username: String!) { matchedUser(username: $username) { profile { aboutMe } } }`;
    const res = await fetchWithTimeout('https://leetcode.com/graphql', 'leetcode.com', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Referer: 'https://leetcode.com',
        'User-Agent': 'cooked-productivity-app',
      },
      body: JSON.stringify({ query, variables: { username: handle } }),
    });
    if (!res.ok) return { ownershipVerified: false, error: `LeetCode returned HTTP ${res.status}.` };
    const json = (await res.json()) as { data?: { matchedUser?: { profile?: { aboutMe?: string } } | null } };
    const about = json.data?.matchedUser?.profile?.aboutMe ?? '';
    if (about.includes(expectedToken)) {
      return { ownershipVerified: true, matchedField: 'LeetCode About Me' };
    }
    return {
      ownershipVerified: false,
      error: `Token ${expectedToken} not found in LeetCode About Me bio.`,
    };
  }

  if (platformId === 'hackerrank') {
    const res = await fetchWithTimeout(
      `https://www.hackerrank.com/rest/hackers/${encodeURIComponent(handle)}`,
      'www.hackerrank.com',
      { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; cooked-app)', Accept: 'application/json' } }
    );
    if (!res.ok) return { ownershipVerified: false, error: `HackerRank returned HTTP ${res.status}.` };
    const json = (await res.json()) as {
      model?: { short_bio?: string; name?: string; website?: string };
    };
    const haystack = `${json.model?.short_bio ?? ''} ${json.model?.name ?? ''} ${json.model?.website ?? ''}`;
    if (haystack.includes(expectedToken)) {
      return { ownershipVerified: true, matchedField: 'HackerRank Bio' };
    }
    return {
      ownershipVerified: false,
      error: `Token ${expectedToken} not found in HackerRank public bio.`,
    };
  }

  if (platformId === 'geeksforgeeks') {
    const res = await fetchWithTimeout(
      `https://www.geeksforgeeks.org/user/${encodeURIComponent(handle)}/`,
      'www.geeksforgeeks.org',
      { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; cooked-app)' } }
    );
    if (!res.ok) return { ownershipVerified: false, error: `GeeksforGeeks returned HTTP ${res.status}.` };
    const html = await res.text();
    if (html.includes(expectedToken)) {
      return { ownershipVerified: true, matchedField: 'GeeksforGeeks Public Profile' };
    }
    return {
      ownershipVerified: false,
      error: `Token ${expectedToken} not found on public GeeksforGeeks profile.`,
    };
  }

  return { ownershipVerified: false, error: 'Unsupported platform.' };
}

function getAllowedOrigin(origin: string | undefined, hostHeader: string | undefined): string | null {
  if (!origin) return null;
  const appUrl = process.env.APP_URL?.replace(/\/+$/, '');
  if (appUrl && origin === appUrl) return origin;
  if (origin === 'http://localhost:3000' || origin === 'http://127.0.0.1:3000') return origin;
  try {
    const parsed = new URL(origin);
    if (hostHeader && parsed.host === hostHeader) return origin;
    if (parsed.protocol === 'https:' && parsed.hostname.endsWith('.run.app')) return origin;
  } catch {
    return null;
  }
  return null;
}

function createRateLimiter(windowMs: number, maxRequests: number) {
  const hits = new Map<string, number[]>();
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = req.authUid || req.ip || 'anon';
    const timestamps = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (timestamps.length >= maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
      res.status(429).json({ error: 'Too many requests. Slow down and try again shortly.' });
      return;
    }
    timestamps.push(now);
    hits.set(key, timestamps);
    if (hits.size > 5000) {
      for (const [k, list] of hits.entries()) {
        if (list.every((t) => now - t >= windowMs)) hits.delete(k);
      }
    }
    next();
  };
}

async function requireVerifiedAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }
  if (!adminApp) {
    res.status(503).json({ error: 'Authentication verifier unavailable.' });
    return;
  }

  try {
    const decoded = await getAuth(adminApp).verifyIdToken(idToken);
    if (!decoded.email_verified || typeof decoded.email !== 'string' || !decoded.email.trim()) {
      res.status(403).json({ error: 'Verify your email address before syncing.' });
      return;
    }
    req.authUid = decoded.uid;
    req.authEmail = decoded.email.trim().toLowerCase();
    req.authEmailVerified = true;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid authentication token.' });
  }
}

export async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  const isProd = process.env.NODE_ENV === 'production';

  // Global security headers (compatible with AI Studio preview iframe + Firebase Google popup)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    const scriptPolicy = isProd
      ? "script-src 'self' https://apis.google.com"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com";
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        scriptPolicy,
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob: https:",
        "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com wss://*.firebaseio.com https://fonts.googleapis.com https://fonts.gstatic.com",
        "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
        "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.run.app",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ')
    );
    next();
  });

  // Strict origin-checked CORS for /api routes
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    const allowed = getAllowedOrigin(origin, req.headers.host);
    if (origin && !allowed) {
      res.status(403).json({ error: 'Cross-origin request denied.' });
      return;
    }
    if (allowed) {
      res.setHeader('Access-Control-Allow-Origin', allowed);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  const generalApiLimiter = createRateLimiter(60_000, 120);
  const syncLimiter = createRateLimiter(60_000, 35);
  const reportLimiter = createRateLimiter(600_000, 10);
  const squadInviteIpLimiter = createRateLimiter(60_000, 20);
  const squadInviteUidHits = new Map<string, number[]>();
  const reportUidHits = new Map<string, number[]>();
  app.use('/api', generalApiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, githubTokenConfigured: Boolean(process.env.GITHUB_TOKEN), betaMode: 'open' });
  });

  app.post('/api/safety/report-check', requireVerifiedAuth, reportLimiter, (req: AuthenticatedRequest, res) => {
    const uid = req.authUid!;
    const now = Date.now();
    const recent = (reportUidHits.get(uid) ?? []).filter((t) => now - t < 600_000);
    if (recent.length >= 5) {
      res.status(429).json({
        ok: false,
        error: 'Too many reports submitted recently. Please wait a few minutes before submitting another.',
      });
      return;
    }
    recent.push(now);
    reportUidHits.set(uid, recent);
    if (reportUidHits.size > 5000) {
      for (const [k, list] of reportUidHits.entries()) {
        if (list.every((t) => now - t >= 600_000)) reportUidHits.delete(k);
      }
    }
    res.json({ ok: true });
  });

  app.post('/api/squads/invite-attempt', requireVerifiedAuth, squadInviteIpLimiter, (req: AuthenticatedRequest, res) => {
    const uid = req.authUid!;
    const now = Date.now();
    const recent = (squadInviteUidHits.get(uid) ?? []).filter((t) => now - t < 60_000);
    if (recent.length >= 10) {
      res.status(429).json({
        ok: false,
        error: 'Too many squad invitation attempts. Please wait a minute before trying again.',
      });
      return;
    }
    recent.push(now);
    squadInviteUidHits.set(uid, recent);
    if (squadInviteUidHits.size > 5000) {
      for (const [k, list] of squadInviteUidHits.entries()) {
        if (list.every((t) => now - t >= 60_000)) squadInviteUidHits.delete(k);
      }
    }

    const action = req.body?.action;
    if (action !== 'join' && action !== 'revoke' && action !== 'regenerate') {
      res.status(400).json({ ok: false, error: 'Invalid squad invitation action.' });
      return;
    }

    if (action === 'join') {
      const raw = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
      let extracted = raw;
      const urlMatch = /[?&]invite=([^&#\s]+)/i.exec(raw);
      if (urlMatch?.[1]) {
        try {
          extracted = decodeURIComponent(urlMatch[1]);
        } catch {
          extracted = urlMatch[1];
        }
      }
      const normalized = extracted.trim().toUpperCase().replace(/\s+/g, '');
      if (normalized.startsWith('CBETA-')) {
        res.status(400).json({
          ok: false,
          error: 'That looks like a legacy beta access code. Enter a 4-16 character Squad Invite Code (for example COOK...) instead.',
        });
        return;
      }
      const cleanCode = normalized.replace(/[^A-Z0-9_-]/g, '');
      if (cleanCode.length < 4 || cleanCode.length > 16) {
        res.status(400).json({
          ok: false,
          error: 'Squad invite code must be 4-16 characters (letters, numbers, - or _).',
        });
        return;
      }
      res.json({ ok: true, normalizedCode: cleanCode });
      return;
    }

    res.json({ ok: true });
  });

  app.post('/api/platforms/challenge', requireVerifiedAuth, syncLimiter, (req: AuthenticatedRequest, res) => {
    const { platformId, handle } = req.body ?? {};
    if (typeof platformId !== 'string' || !SUPPORTED_PLATFORMS.has(platformId) || !isValidHandle(handle)) {
      res.status(400).json({ error: 'Invalid platform or handle format.' });
      return;
    }
    const cleanHandle = handle.trim();
    const uid = req.authUid!;
    const token = `cooked-verify-${crypto.randomBytes(4).toString('hex')}`;
    const nonce = crypto.randomBytes(16).toString('hex');
    const expiresAt = Date.now() + 30 * 60 * 1000;
    const challengeSig = signHmac(
      `challenge:${uid}:${platformId}:${cleanHandle.toLowerCase()}:${token}:${nonce}:${expiresAt}`
    );

    const instruction =
      platformId === 'github'
        ? 'Add this token to your GitHub Bio or Website field, then click Check Profile.'
        : platformId === 'codeforces'
          ? 'Add this token to your Codeforces First Name, Last Name, or Organization in Settings, then click Check Profile.'
          : platformId === 'leetcode'
            ? 'Add this token to your LeetCode About Me / Summary section, then click Check Profile.'
            : 'Add this token to your public profile bio, then click Check Profile.';
    res.json({
      ok: true,
      token,
      challengeReceipt: { nonce, expiresAt, sig: challengeSig },
      instruction,
    });
  });

  app.post('/api/platforms/verify-ownership', requireVerifiedAuth, syncLimiter, async (req: AuthenticatedRequest, res) => {
    const { platformId, handle, expectedToken, challengeReceipt } = req.body ?? {};
    if (
      typeof platformId !== 'string' ||
      !SUPPORTED_PLATFORMS.has(platformId) ||
      !isValidHandle(handle) ||
      typeof expectedToken !== 'string'
    ) {
      res.status(400).json({ ownershipVerified: false, error: 'Missing or invalid required fields.' });
      return;
    }
    const cleanHandle = handle.trim();
    const cleanToken = expectedToken.trim();
    if (!TOKEN_REGEX.test(cleanToken)) {
      res.status(400).json({ ownershipVerified: false, error: 'Invalid verification token format.' });
      return;
    }

    const uid = req.authUid!;
    if (
      !challengeReceipt ||
      typeof challengeReceipt.nonce !== 'string' ||
      !/^[a-f0-9]{16,64}$/.test(challengeReceipt.nonce) ||
      typeof challengeReceipt.expiresAt !== 'number' ||
      typeof challengeReceipt.sig !== 'string'
    ) {
      res.status(400).json({
        ownershipVerified: false,
        error: 'Signed challenge receipt required. Click Verify Ownership to issue a code.',
      });
      return;
    }
    if (Date.now() > challengeReceipt.expiresAt) {
      res.status(400).json({
        ownershipVerified: false,
        error: 'Verification challenge expired. Generate a fresh code.',
      });
      return;
    }
    if (consumedChallengeNonces.has(challengeReceipt.nonce)) {
      res.status(409).json({
        ownershipVerified: false,
        error: 'Verification challenge already used. Generate a fresh code.',
      });
      return;
    }
    const sigOk = verifyHmac(
      `challenge:${uid}:${platformId}:${cleanHandle.toLowerCase()}:${cleanToken}:${challengeReceipt.nonce}:${challengeReceipt.expiresAt}`,
      challengeReceipt.sig
    );
    if (!sigOk) {
      res.status(403).json({
        ownershipVerified: false,
        error: 'Challenge signature mismatch for this account/handle. Generate a new code.',
      });
      return;
    }

    try {
      const result = await verifyBioOwnership(platformId, cleanHandle, cleanToken);
      if (!result.ownershipVerified) {
        res.json(result);
        return;
      }
      consumedChallengeNonces.consume(challengeReceipt.nonce, challengeReceipt.expiresAt);
      const verifiedAt = Date.now();
      const verificationSig = signHmac(
        `verified:${uid}:${platformId}:${cleanHandle.toLowerCase()}:${verifiedAt}`
      );
      res.json({
        ...result,
        verificationProof: { verifiedAt, sig: verificationSig },
      });
    } catch (err) {
      res.status(502).json({
        ownershipVerified: false,
        error: err instanceof Error ? err.message : 'Ownership check failed.',
      });
    }
  });

  app.post('/api/xp/deduplicate', requireVerifiedAuth, syncLimiter, (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    const uid = req.authUid!;
    const platformId = body.platformId;
    const handle = typeof body.handle === 'string' ? body.handle.trim().toLowerCase() : '';
    const requestedOwnership = Boolean(body.ownershipVerified);
    const activitySource = body.activitySource;
    const rawProblems = Number(body.problemsSolved ?? 0);
    const rawCommits = Number(body.commits ?? 0);

    if (!Number.isFinite(rawProblems) || !Number.isFinite(rawCommits) || rawProblems < 0 || rawCommits < 0) {
      res.status(400).json({ error: 'Invalid numeric activity metrics.' });
      return;
    }
    const problemsSolved = Math.min(100000, Math.round(rawProblems));
    const commits = Math.min(100000, Math.round(rawCommits));

    const incomingKeys: string[] = Array.isArray(body.activityKeys)
      ? Array.from(
          new Set(
            body.activityKeys.filter(
              (k: unknown): k is string => typeof k === 'string' && k.length > 0 && k.length <= 64
            )
          )
        )
      : [];

    const prevLedger = body.ledger ?? {};
    const prevXpRaw = Number(prevLedger.awardedXp ?? 0);
    const prevCountRaw = Number(prevLedger.creditedCount ?? 0);
    const prevXp = Number.isFinite(prevXpRaw) ? Math.max(0, Math.min(50000, Math.round(prevXpRaw))) : 0;
    const prevCreditedCount = Number.isFinite(prevCountRaw) ? Math.max(0, Math.min(100000, Math.round(prevCountRaw))) : 0;
    const prevFingerprints: string[] = Array.isArray(prevLedger.fingerprints)
      ? prevLedger.fingerprints.filter((k: unknown): k is string => typeof k === 'string' && k.length <= 64)
      : [];

    if (typeof platformId !== 'string' || !SUPPORTED_PLATFORMS.has(platformId)) {
      res.status(400).json({ error: 'Invalid platformId.' });
      return;
    }

    // Fail-closed HMAC validation for prior XP ledger when a signed ledgerProof is attached
    const lProof = prevLedger.ledgerProof;
    if (lProof !== undefined) {
      const prevDigest = hashActivityKeys(prevFingerprints);
      if (
        !lProof ||
        typeof lProof.issuedAt !== 'number' ||
        !Number.isFinite(lProof.issuedAt) ||
        typeof lProof.sig !== 'string' ||
        !verifyHmac(
          `ledger:${uid}:${platformId}:${prevXp}:${prevCreditedCount}:${prevDigest}:${lProof.issuedAt}`,
          lProof.sig
        )
      ) {
        res.status(403).json({ error: 'Ledger signature mismatch or tampered XP ledger.' });
        return;
      }
    }

    // Fail-closed ownership proof HMAC validation tied to uid, platformId, and handle
    let verifiedClaimAccepted = false;
    const vProof = body.verificationProof;
    if (
      requestedOwnership &&
      vProof &&
      typeof vProof.verifiedAt === 'number' &&
      typeof vProof.sig === 'string' &&
      handle
    ) {
      verifiedClaimAccepted = verifyHmac(
        `verified:${uid}:${platformId}:${handle}:${vProof.verifiedAt}`,
        vProof.sig
      );
    }

    // Verify syncAttestation (one-time nonce + activityKeys SHA-256 binding) for live/partial activity
    const sAtt = body.syncAttestation;
    let liveStatsTrusted = false;
    if (
      sAtt &&
      typeof sAtt.nonce === 'string' &&
      /^[a-f0-9]{16,64}$/.test(sAtt.nonce) &&
      typeof sAtt.syncedAt === 'number' &&
      typeof sAtt.sig === 'string' &&
      handle
    ) {
      if (Date.now() - sAtt.syncedAt > 15 * 60 * 1000) {
        res.status(400).json({ error: 'Sync attestation expired. Run Sync Now to fetch fresh activity.' });
        return;
      }
      if (consumedSyncNonces.has(sAtt.nonce)) {
        res.status(409).json({ error: 'Sync attestation already consumed. Run Sync Now to fetch fresh activity.' });
        return;
      }
      const keysDigest = hashActivityKeys(incomingKeys);
      liveStatsTrusted = verifyHmac(
        `sync:${uid}:${platformId}:${handle}:${activitySource}:${problemsSolved}:${commits}:${keysDigest}:${sAtt.nonce}:${sAtt.syncedAt}`,
        sAtt.sig
      );
      if (!liveStatsTrusted) {
        res.status(403).json({ error: 'Sync attestation signature mismatch or tampered activity payload.' });
        return;
      }
    }

    const seenSet = new Set(prevFingerprints);
    let newXp = 0;
    let duplicateSkipped = 0;
    let nextCreditedCount = prevCreditedCount;
    const isManualSource =
      activitySource === 'manual' && (platformId === 'hackerrank' || platformId === 'geeksforgeeks');

    if (verifiedClaimAccepted && liveStatsTrusted && (activitySource === 'live' || activitySource === 'partial')) {
      consumedSyncNonces.consume(sAtt.nonce, sAtt.syncedAt + 15 * 60 * 1000);
      if (platformId === 'github') {
        for (const key of incomingKeys) {
          if (seenSet.has(key)) {
            duplicateSkipped += 1;
          } else {
            seenSet.add(key);
            newXp += 15;
          }
        }
        if (incomingKeys.length === 0 && commits > prevCreditedCount) {
          newXp += Math.min(250, (commits - prevCreditedCount) * 10);
          nextCreditedCount = commits;
        }
      } else if (platformId === 'codeforces') {
        for (const key of incomingKeys) {
          if (seenSet.has(key)) {
            duplicateSkipped += 1;
          } else {
            seenSet.add(key);
            newXp += key.startsWith('cf_c_') ? 40 : 25;
          }
        }
        if (problemsSolved > nextCreditedCount) {
          nextCreditedCount = problemsSolved;
        }
      } else {
        if (problemsSolved > prevCreditedCount) {
          const delta = Math.min(500, problemsSolved - prevCreditedCount);
          newXp += delta * 20;
          nextCreditedCount = problemsSolved;
        } else if (problemsSolved > 0) {
          duplicateSkipped += problemsSolved;
        }
        for (const key of incomingKeys) {
          if (!seenSet.has(key)) seenSet.add(key);
        }
      }
    } else if (isManualSource) {
      if (problemsSolved > prevCreditedCount) {
        const delta = Math.min(50, problemsSolved - prevCreditedCount);
        newXp += delta * 10;
        nextCreditedCount = problemsSolved;
      } else if (problemsSolved > 0) {
        duplicateSkipped += problemsSolved;
      }
    }

    const maxXpForSource = isManualSource ? 1000 : 50000;
    const nextXp = Math.min(maxXpForSource, prevXp + newXp);
    const boundedFingerprints = Array.from(seenSet).slice(-500);
    const nextLedgerDigest = hashActivityKeys(boundedFingerprints);
    const ledgerIssuedAt = Date.now();
    const ledgerProof = {
      issuedAt: ledgerIssuedAt,
      sig: signHmac(
        `ledger:${uid}:${platformId}:${nextXp}:${nextCreditedCount}:${nextLedgerDigest}:${ledgerIssuedAt}`
      ),
    };

    res.json({
      ok: true,
      newXp,
      duplicateSkipped,
      reverificationRequired: Boolean(requestedOwnership && !verifiedClaimAccepted),
      nextLedger: {
        platformId,
        awardedXp: nextXp,
        creditedCount: nextCreditedCount,
        fingerprints: boundedFingerprints,
        ledgerProof,
      },
    });
  });

  app.post('/api/score/compute', requireVerifiedAuth, syncLimiter, (req: AuthenticatedRequest, res) => {
    const body = req.body ?? {};
    const fields = ['problemsToday', 'commitsWeek', 'focusMinToday', 'distractionMinToday', 'limitMin'] as const;
    for (const f of fields) {
      if (typeof body[f] !== 'number' || !Number.isFinite(body[f])) {
        res.status(400).json({ error: `Invalid numeric field: ${f}` });
        return;
      }
    }

    const problemsToday = Math.round(body.problemsToday);
    const commitsWeek = Math.round(body.commitsWeek);
    const focusMinToday = Math.round(body.focusMinToday);
    const distractionMinToday = Math.round(body.distractionMinToday);
    const limitMin = Math.round(body.limitMin);
    const verifiedPlatformXp = Math.round(Number(body.verifiedPlatformXp ?? 0));
    const pendingPlatformXp = Math.round(Number(body.pendingPlatformXp ?? 0));

    if (
      !Number.isFinite(verifiedPlatformXp) ||
      !Number.isFinite(pendingPlatformXp) ||
      problemsToday < 0 ||
      problemsToday > 250 ||
      commitsWeek < 0 ||
      commitsWeek > 5000 ||
      focusMinToday < 0 ||
      focusMinToday > 1440 ||
      distractionMinToday < 0 ||
      distractionMinToday > 1440 ||
      limitMin < 10 ||
      limitMin > 600 ||
      verifiedPlatformXp < 0 ||
      verifiedPlatformXp > 250000
    ) {
      res.status(400).json({ error: 'Score metrics exceed allowed daily anti-cheat bounds.' });
      return;
    }

    const result = computeServerScores({
      problemsToday,
      commitsWeek,
      focusMinToday,
      distractionMinToday,
      limitMin,
      distractionTrackingEnabled: body.distractionTrackingEnabled !== false,
      screenTimeAvailable: body.screenTimeAvailable === true,
      controlSource:
        body.controlSource === 'verified_android'
          ? 'verified_android'
          : body.screenTimeAvailable === true
            ? 'self_reported'
            : 'unknown',
      verifiedPlatformXp,
      pendingPlatformXp,
    });

    res.json({
      ok: true,
      scores: {
        codingScore: result.codingScore,
        controlScore: result.controlScore,
        cookScore: result.cookScore,
      },
      cookedMeter: result.cookedMeter,
    });
  });

  app.post('/api/sync-platform', requireVerifiedAuth, syncLimiter, async (req: AuthenticatedRequest, res) => {
    const { platformId, handle } = req.body ?? {};
    if (typeof platformId !== 'string' || !SUPPORTED_PLATFORMS.has(platformId) || !isValidHandle(handle)) {
      res.status(400).json({ verified: false, activitySource: 'unavailable', error: 'Invalid platform or handle format.' });
      return;
    }
    const cleanHandle = handle.trim();
    const uid = req.authUid!;

    const attachAttestation = <
      T extends {
        verified: boolean;
        activitySource: string;
        stats?: { problemsSolved: number; commits: number };
        details?: Record<string, unknown>;
      },
    >(
      result: T
    ) => {
      if (!result.verified || !result.stats) return result;
      const syncedAt = Date.now();
      const nonce = crypto.randomBytes(16).toString('hex');
      const rawKeys = Array.isArray(result.details?.activityKeys)
        ? result.details.activityKeys.filter((k): k is string => typeof k === 'string')
        : undefined;
      const keysDigest = hashActivityKeys(rawKeys);
      const sig = signHmac(
        `sync:${uid}:${platformId}:${cleanHandle.toLowerCase()}:${result.activitySource}:${result.stats.problemsSolved}:${result.stats.commits}:${keysDigest}:${nonce}:${syncedAt}`
      );
      return { ...result, syncAttestation: { nonce, syncedAt, sig } };
    };

    try {
      if (platformId === 'github') {
        res.json(attachAttestation(await syncGitHub(cleanHandle)));
        return;
      }
      if (platformId === 'codeforces') {
        res.json(attachAttestation(await syncCodeforces(cleanHandle)));
        return;
      }
      if (platformId === 'leetcode') {
        res.json(attachAttestation(await syncLeetCode(cleanHandle)));
        return;
      }
      if (platformId === 'hackerrank') {
        res.json(attachAttestation(await syncHackerRank(cleanHandle)));
        return;
      }
      if (platformId === 'geeksforgeeks') {
        res.json(attachAttestation(await syncGeeksForGeeks(cleanHandle)));
        return;
      }
      res.status(400).json({ verified: false, activitySource: 'unavailable', error: 'Unsupported platform.' });
    } catch (err) {
      res.status(502).json({
        verified: false,
        activitySource: 'unavailable',
        error: err instanceof Error ? err.message : 'Platform sync failed.',
      });
    }
  });

  const parseLoreTelemetry = (raw: unknown): { ok: true; data: LoreTelemetryInput } | { ok: false; error: string } => {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, error: 'Missing telemetry object.' };
    }
    const r = raw as Record<string, unknown>;
    const num = (key: string, min: number, max: number, def = 0): number | null => {
      const v = r[key] === undefined ? def : Number(r[key]);
      if (!Number.isFinite(v)) return null;
      const rounded = Math.round(v);
      if (rounded < min || rounded > max) return null;
      return rounded;
    };

    const verifiedXp = num('verifiedXp', 0, 250000, 0);
    const problemsTotal = num('problemsTotal', 0, 100000, 0);
    const commitsWeek = num('commitsWeek', 0, 5000, 0);
    const focusMinToday = num('focusMinToday', 0, 1440, 0);
    const completedFocusTotalMin = num('completedFocusTotalMin', 0, 200000, 0);
    const distractionMinToday = num('distractionMinToday', 0, 1440, 0);
    const dailyLimitMin = num('dailyLimitMin', 10, 600, 60);
    const streakDays = num('streakDays', 0, 36500, 0);
    const cookScore = num('cookScore', 0, 5000, 0);
    const verifiedPlatformsCount = num('verifiedPlatformsCount', 0, 5, 0);
    const verifiedProblemsTotal = r.verifiedProblemsTotal !== undefined ? num('verifiedProblemsTotal', 0, 100000, 0) : undefined;
    const verifiedFocusMinToday = r.verifiedFocusMinToday !== undefined ? num('verifiedFocusMinToday', 0, 1440, 0) : undefined;
    const verifiedStreakDays = r.verifiedStreakDays !== undefined ? num('verifiedStreakDays', 0, 36500, 0) : undefined;

    if (
      verifiedXp === null ||
      problemsTotal === null ||
      commitsWeek === null ||
      focusMinToday === null ||
      completedFocusTotalMin === null ||
      distractionMinToday === null ||
      dailyLimitMin === null ||
      streakDays === null ||
      cookScore === null ||
      verifiedPlatformsCount === null ||
      verifiedProblemsTotal === null ||
      verifiedFocusMinToday === null ||
      verifiedStreakDays === null
    ) {
      return { ok: false, error: 'Lore telemetry exceeds allowed anti-cheat bounds.' };
    }

    return {
      ok: true,
      data: {
        verifiedXp,
        problemsTotal,
        commitsWeek,
        focusMinToday,
        completedFocusTotalMin,
        distractionMinToday,
        dailyLimitMin,
        streakDays,
        cookScore,
        verifiedPlatformsCount,
        ...(verifiedProblemsTotal !== undefined ? { verifiedProblemsTotal } : {}),
        ...(verifiedFocusMinToday !== undefined ? { verifiedFocusMinToday } : {}),
        ...(verifiedStreakDays !== undefined ? { verifiedStreakDays } : {}),
      },
    };
  };

  const sanitizeIncomingLoreState = (uid: string, raw: unknown): LoreState => {
    const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const clamp = (val: unknown, min: number, max: number) => {
      const n = Number(val ?? 0);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : min;
    };
    const rawStage = clamp(r.toastStage, 0, 4) as 0 | 1 | 2 | 3 | 4;
    const unlockedSkills = Array.isArray(r.unlockedSkills)
      ? Array.from(
          new Set(r.unlockedSkills.filter((id): id is string => typeof id === 'string' && SKILL_NODE_MAP.has(id)))
        ).slice(0, 24)
      : [];
    const awardedMilestones = Array.isArray(r.awardedMilestones)
      ? Array.from(
          new Set(
            r.awardedMilestones.filter((id): id is string => typeof id === 'string' && CANON_MILESTONE_MAP.has(id))
          )
        ).slice(0, 24)
      : [];
    const lastShieldUsedDate =
      typeof r.lastShieldUsedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.lastShieldUsedDate)
        ? r.lastShieldUsedDate
        : '';

    return {
      uid,
      toastStage: rawStage,
      auraPoints: clamp(r.auraPoints, 0, 500000),
      auraRank: typeof r.auraRank === 'string' && r.auraRank ? r.auraRank.slice(0, 40) : 'Kitchen Ghost',
      shieldCharges: clamp(r.shieldCharges, 0, 3),
      lastShieldUsedDate,
      unlockedSkills,
      awardedMilestones,
      skillPointsSpent: clamp(r.skillPointsSpent, 0, 500),
    };
  };

  app.post('/api/lore/compute', requireVerifiedAuth, syncLimiter, (req: AuthenticatedRequest, res) => {
    const uid = req.authUid!;
    const parsed = parseLoreTelemetry(req.body?.telemetry);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const prev = sanitizeIncomingLoreState(uid, req.body?.loreState);
    const evalRes = evaluateLoreProgression(parsed.data, prev);
    const todayKey = new Date().toISOString().slice(0, 10);

    const newCanonEvents = evalRes.newlyTriggeredMilestones.map((m) => ({
      title: m.title,
      description: m.description,
      category: m.category,
      auraDelta: m.auraBonus,
      cookScoreSnapshot: parsed.data.cookScore,
      verified: true,
      dateKey: todayKey,
    }));

    res.json({
      ok: true,
      loreState: evalRes.nextState,
      breakdown: evalRes.breakdown,
      earnedSkillPoints: evalRes.earnedSkillPoints,
      availableSkillPoints: evalRes.availableSkillPoints,
      newCanonEvents,
    });
  });

  app.post('/api/lore/skill/unlock', requireVerifiedAuth, syncLimiter, (req: AuthenticatedRequest, res) => {
    const uid = req.authUid!;
    const skillId = typeof req.body?.skillId === 'string' ? req.body.skillId.trim() : '';
    const node = SKILL_NODE_MAP.get(skillId);
    if (!node) {
      res.status(400).json({ error: 'Unknown skill node.' });
      return;
    }

    const parsed = parseLoreTelemetry(req.body?.telemetry);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const prev = sanitizeIncomingLoreState(uid, req.body?.loreState);
    if (prev.unlockedSkills.includes(node.id)) {
      res.status(409).json({ error: 'Skill node already unlocked.' });
      return;
    }

    const missingPrereq = node.prereqs.find((p) => !prev.unlockedSkills.includes(p));
    if (missingPrereq) {
      const prereqTitle = SKILL_NODE_MAP.get(missingPrereq)?.title ?? missingPrereq;
      res.status(400).json({ error: `Unlock prerequisite "${prereqTitle}" first.` });
      return;
    }

    const reqCheck = checkSkillRequirements(node.requirement, parsed.data);
    if (!reqCheck.met) {
      res.status(400).json({ error: `Requirement not met: ${reqCheck.unmetReasons[0]}` });
      return;
    }

    const preEval = evaluateLoreProgression(parsed.data, prev);
    if (preEval.availableSkillPoints < node.spCost) {
      res.status(400).json({
        error: `Need ${node.spCost} Skill Point(s) to unlock (have ${preEval.availableSkillPoints}). Farm more Aura.`,
      });
      return;
    }

    const withSkill: LoreState = {
      ...preEval.nextState,
      unlockedSkills: [...preEval.nextState.unlockedSkills, node.id],
      shieldCharges:
        node.id === 'ctrl_3'
          ? Math.min(3, preEval.nextState.shieldCharges + 1)
          : preEval.nextState.shieldCharges,
    };
    const postEval = evaluateLoreProgression(parsed.data, withSkill);
    const todayKey = new Date().toISOString().slice(0, 10);

    const newCanonEvents = [
      {
        title: `Unlocked ${node.title}`,
        description: `${node.perkLabel} — ${node.requirementLabel}`,
        category: 'breakthrough' as const,
        auraDelta: node.auraBonus,
        cookScoreSnapshot: parsed.data.cookScore,
        verified: true,
        dateKey: todayKey,
      },
      ...postEval.newlyTriggeredMilestones.map((m) => ({
        title: m.title,
        description: m.description,
        category: m.category,
        auraDelta: m.auraBonus,
        cookScoreSnapshot: parsed.data.cookScore,
        verified: true,
        dateKey: todayKey,
      })),
    ];

    res.json({
      ok: true,
      loreState: postEval.nextState,
      breakdown: postEval.breakdown,
      earnedSkillPoints: postEval.earnedSkillPoints,
      availableSkillPoints: postEval.availableSkillPoints,
      unlockedNode: { id: node.id, title: node.title, auraBonus: node.auraBonus },
      newCanonEvents,
    });
  });

  app.post('/api/lore/plot-armour/activate', requireVerifiedAuth, syncLimiter, (req: AuthenticatedRequest, res) => {
    const uid = req.authUid!;
    const mode = req.body?.mode;
    if (mode !== 'streak_shield' && mode !== 'tax_half') {
      res.status(400).json({ error: 'Invalid Plot Armour activation mode.' });
      return;
    }

    const parsed = parseLoreTelemetry(req.body?.telemetry);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    const prev = sanitizeIncomingLoreState(uid, req.body?.loreState);
    if (prev.shieldCharges < 1) {
      res.status(400).json({
        error: 'No Plot Armour shield charges available. Earn charges via 7-day streak, Head Chef score, or Monk Control Tier 3.',
      });
      return;
    }

    const todayKey = new Date().toISOString().slice(0, 10);
    const cooldown = getShieldCooldownStatus(prev.lastShieldUsedDate, todayKey);
    if (cooldown.onCooldown) {
      res.status(429).json({
        error: `Plot Armour is on a 7-day cooldown (${cooldown.daysRemaining}d remaining; ready ${cooldown.nextEligibleDate}).`,
      });
      return;
    }

    const nextState: LoreState = {
      ...prev,
      shieldCharges: Math.max(0, prev.shieldCharges - 1),
      lastShieldUsedDate: todayKey,
    };

    const canonEvent =
      mode === 'streak_shield'
        ? {
            title: 'Plot Armour: Streak Shielded',
            description: 'Deployed 1 shield charge to protect consistency streak without fake XP.',
            category: 'clutch' as const,
            auraDelta: 0,
            cookScoreSnapshot: parsed.data.cookScore,
            verified: true,
            dateKey: todayKey,
          }
        : {
            title: 'Plot Armour: Brainrot Tax Halved',
            description: 'Deployed 1 shield charge to cut today’s owed Brainrot Tax debt by 50%.',
            category: 'clutch' as const,
            auraDelta: 0,
            cookScoreSnapshot: parsed.data.cookScore,
            verified: true,
            dateKey: todayKey,
          };

    res.json({
      ok: true,
      mode,
      todayDate: todayKey,
      loreState: nextState,
      canonEvent,
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('sw.js') ||
            filePath.endsWith('registerSW.js') ||
            filePath.endsWith('manifest.webmanifest') ||
            filePath.endsWith('index.html')
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`cooked. server running on http://0.0.0.0:${PORT}`);
  });
}

if (process.env.VITEST !== 'true') {
  startServer();
}
