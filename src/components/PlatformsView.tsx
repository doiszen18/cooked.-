import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  ExternalLink,
  PenLine,
  RefreshCw,
  ShieldCheck,
  ShieldAlert,
  Unlink,
  XCircle,
} from 'lucide-react';
import type { ActivitySource, PlatformConnection, PlatformId, XpLedgerEntry } from '../types';

interface PlatformsViewProps {
  platforms: PlatformConnection[];
  xpLedger: Record<PlatformId, XpLedgerEntry>;
  githubTokenConfigured: boolean;
  onBack: () => void;
  onSyncPlatform: (platformId: PlatformId, handle: string) => Promise<{ ok: boolean; message: string }>;
  onDisconnectPlatform: (platformId: PlatformId) => Promise<void>;
  onRequestChallenge: (
    platformId: PlatformId,
    handle: string
  ) => Promise<{ ok: boolean; token?: string; instruction?: string; error?: string }>;
  onVerifyOwnership: (
    platformId: PlatformId,
    handle: string,
    expectedToken: string
  ) => Promise<{ ok: boolean; message: string }>;
  onManualPlatformSave: (
    platformId: PlatformId,
    input: { handle: string; problemsSolved: number; streak: number; rating: number }
  ) => Promise<{ ok: boolean; message: string }>;
}

function formatActivitySourceLabel(platformId: PlatformId, source: ActivitySource): string {
  if (source === 'live') {
    if (platformId === 'github') return 'Source: Live GitHub API';
    if (platformId === 'codeforces') return 'Source: Live Codeforces API';
    if (platformId === 'leetcode') return 'Source: Live LeetCode GraphQL';
    return 'Source: Live API';
  }
  if (source === 'partial') return 'Source: Partial Public REST';
  if (source === 'manual') return 'Source: Manual Tracking';
  if (source === 'sample') return 'Source: Sample Preset';
  return 'Source: Unavailable';
}

function isSafeHttpsUrl(url?: string): boolean {
  if (!url) return false;
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

export function PlatformsView({
  platforms,
  xpLedger,
  githubTokenConfigured,
  onBack,
  onSyncPlatform,
  onDisconnectPlatform,
  onRequestChallenge,
  onVerifyOwnership,
  onManualPlatformSave,
}: PlatformsViewProps) {
  const [editingId, setEditingId] = useState<PlatformId | null>(null);
  const [draftHandle, setDraftHandle] = useState('');
  const [syncingId, setSyncingId] = useState<PlatformId | null>(null);
  const [verifyingId, setVerifyingId] = useState<PlatformId | null>(null);
  const [verifyOpenId, setVerifyOpenId] = useState<PlatformId | null>(null);
  const [manualOpenId, setManualOpenId] = useState<PlatformId | null>(null);
  const [manualDraft, setManualDraft] = useState<{
    handle: string;
    problemsSolved: string;
    streak: string;
    rating: string;
  }>({ handle: '', problemsSolved: '0', streak: '0', rating: '0' });
  const [copiedTokenId, setCopiedTokenId] = useState<PlatformId | null>(null);
  const [confirmDisconnectId, setConfirmDisconnectId] = useState<PlatformId | null>(null);
  const [feedback, setFeedback] = useState<{ id: PlatformId; ok: boolean; text: string } | null>(null);

  const handleStartEdit = (p: PlatformConnection) => {
    setEditingId(p.platformId);
    setDraftHandle(p.handle);
    setFeedback(null);
  };

  const handleOpenManual = (p: PlatformConnection) => {
    if (manualOpenId === p.platformId) {
      setManualOpenId(null);
      return;
    }
    setManualOpenId(p.platformId);
    setManualDraft({
      handle: p.handle || '',
      problemsSolved: String(p.problemsSolved || 0),
      streak: String(p.streak || 0),
      rating: String(p.rating || 0),
    });
    setFeedback(null);
  };

  const handleSync = async (platformId: PlatformId, handle: string) => {
    if (!handle.trim()) return;
    setSyncingId(platformId);
    setFeedback(null);
    try {
      const res = await onSyncPlatform(platformId, handle.trim());
      setFeedback({ id: platformId, ok: res.ok, text: res.message });
      if (res.ok) setEditingId(null);
    } finally {
      setSyncingId(null);
    }
  };

  const handleGenerateChallenge = async (p: PlatformConnection) => {
    const targetHandle = (editingId === p.platformId ? draftHandle : p.handle).trim();
    if (!targetHandle) {
      setFeedback({ id: p.platformId, ok: false, text: 'Connect or enter a username first.' });
      return;
    }
    setVerifyingId(p.platformId);
    setFeedback(null);
    try {
      const res = await onRequestChallenge(p.platformId, targetHandle);
      if (res.ok) {
        setVerifyOpenId(p.platformId);
        if (res.instruction) {
          setFeedback({ id: p.platformId, ok: true, text: res.instruction });
        }
      } else {
        setFeedback({ id: p.platformId, ok: false, text: res.error ?? 'Failed to generate code.' });
      }
    } finally {
      setVerifyingId(null);
    }
  };

  const handleConfirmVerify = async (p: PlatformConnection) => {
    if (!p.handle || !p.verificationToken) return;
    setVerifyingId(p.platformId);
    setFeedback(null);
    try {
      const res = await onVerifyOwnership(p.platformId, p.handle, p.verificationToken);
      setFeedback({ id: p.platformId, ok: res.ok, text: res.message });
      if (res.ok) setVerifyOpenId(null);
    } finally {
      setVerifyingId(null);
    }
  };

  const handleSaveManual = async (platformId: PlatformId) => {
    setSyncingId(platformId);
    setFeedback(null);
    try {
      const res = await onManualPlatformSave(platformId, {
        handle: manualDraft.handle,
        problemsSolved: Math.max(0, Math.min(100000, Number(manualDraft.problemsSolved) || 0)),
        streak: Math.max(0, Math.min(10000, Number(manualDraft.streak) || 0)),
        rating: Math.max(0, Math.min(100000, Number(manualDraft.rating) || 0)),
      });
      setFeedback({ id: platformId, ok: res.ok, text: res.message });
      if (res.ok) setManualOpenId(null);
    } finally {
      setSyncingId(null);
    }
  };

  const handleCopyToken = async (platformId: PlatformId, token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      setCopiedTokenId(platformId);
      setTimeout(() => setCopiedTokenId(null), 1800);
    } catch {
      // Clipboard fallback skipped silently
    }
  };

  const ownershipCount = platforms.filter((p) => p.status === 'connected' && p.ownershipVerified).length;
  const liveCount = platforms.filter((p) => p.status === 'connected' && p.activitySource === 'live').length;
  const manualCount = platforms.filter((p) => p.status === 'connected' && p.activitySource === 'manual').length;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center hover:border-[var(--text-primary)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
        </button>
        <div>
          <p className="text-xs text-[var(--text-secondary)]">
            {ownershipCount} Ownership Verified · {liveCount} Live API · {manualCount} Manual
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Connected Platforms
          </h1>
        </div>
      </div>

      <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-4 sm:p-5 space-y-2 text-xs text-[var(--text-secondary)] leading-relaxed">
        <p>
          Ownership verification (bio token) is tracked separately from activity source. Connect a public handle to inspect stats, then verify ownership to credit deduplicated XP toward your leaderboard Cook Score.
        </p>
        <p className="font-mono-num text-[var(--text-primary)]">
          GitHub Backend Token: {githubTokenConfigured ? 'Configured (5,000 req/hr)' : 'Unauthenticated public mode (60 req/hr; never requests user PATs)'}
        </p>
      </div>

      <div className="space-y-4">
        {platforms.map((p) => {
          const isEditing = editingId === p.platformId;
          const isSyncing = syncingId === p.platformId;
          const isVerifying = verifyingId === p.platformId;
          const isManualPlatform = p.platformId === 'hackerrank' || p.platformId === 'geeksforgeeks';
          const ledger = xpLedger[p.platformId];
          const creditedXp = ledger?.awardedXp ?? p.xpAwarded ?? 0;
          const hasHandle = Boolean(p.handle.trim());
          const showVerifyPanel =
            verifyOpenId === p.platformId || (p.status === 'connected' && !p.ownershipVerified && Boolean(p.verificationToken));

          return (
            <div
              key={p.platformId}
              className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 space-y-4"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-lg font-bold">{p.name}</h2>
                    {p.ownershipVerified ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono-num px-2 py-0.5 rounded-md border border-[var(--text-primary)] text-[var(--text-primary)]">
                        <CheckCircle2 className="w-3 h-3" strokeWidth={1.75} />
                        Ownership Verified
                      </span>
                    ) : p.status === 'connected' ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono-num px-2 py-0.5 rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        <ShieldAlert className="w-3 h-3" strokeWidth={1.5} />
                        Ownership Unverified
                      </span>
                    ) : p.status === 'error' ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono-num px-2 py-0.5 rounded-md border border-[var(--border-subtle)] text-[var(--text-primary)]">
                        <XCircle className="w-3 h-3" strokeWidth={1.5} />
                        Sync Error
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono-num px-2 py-0.5 rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        <XCircle className="w-3 h-3" strokeWidth={1.5} />
                        Disconnected
                      </span>
                    )}

                    <span className="text-[11px] font-mono-num px-2 py-0.5 rounded-md bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                      {formatActivitySourceLabel(p.platformId, p.activitySource)}
                    </span>
                  </div>

                  <p className="text-xs text-[var(--text-secondary)]">
                    {hasHandle ? `@${p.handle}` : 'No handle linked'} · Last Synced: {p.lastSyncedLabel} ·{' '}
                    <span className="font-mono-num text-[var(--text-primary)]">{creditedXp} XP credited</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span className="font-mono-num text-sm font-semibold mr-1">{p.metricLabel}</span>

                  {hasHandle && (
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => handleSync(p.platformId, p.handle)}
                      className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} strokeWidth={1.5} />
                      <span>{isSyncing ? 'Syncing' : 'Sync Now'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => (isEditing ? setEditingId(null) : handleStartEdit(p))}
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium whitespace-nowrap shrink-0"
                  >
                    {isEditing ? 'Close' : p.status === 'connected' ? 'Edit Handle' : 'Connect'}
                  </button>

                  {isManualPlatform && (
                    <button
                      type="button"
                      onClick={() => handleOpenManual(p)}
                      className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center gap-1.5 transition-colors"
                    >
                      <PenLine className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>Manual Entry</span>
                    </button>
                  )}

                  {(p.status === 'connected' || p.status === 'error') &&
                    (confirmDisconnectId === p.platformId ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDisconnectPlatform(p.platformId);
                            setConfirmDisconnectId(null);
                            setEditingId(null);
                            setVerifyOpenId(null);
                            setFeedback(null);
                          }}
                          className="min-h-[40px] px-3 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium"
                        >
                          Confirm Unlink
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDisconnectId(null)}
                          className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] text-xs"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDisconnectId(p.platformId)}
                        className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center gap-1.5 transition-colors"
                      >
                        <Unlink className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>Disconnect</span>
                      </button>
                    ))}
                </div>
              </div>

              {isEditing && (
                <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    maxLength={64}
                    value={draftHandle}
                    onChange={(e) => setDraftHandle(e.target.value)}
                    placeholder={`Enter public ${p.name} username`}
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-sm font-mono-num focus:outline-none focus:border-[var(--text-primary)]"
                  />
                  <button
                    type="button"
                    disabled={isSyncing || !draftHandle.trim()}
                    onClick={() => handleSync(p.platformId, draftHandle)}
                    className="min-h-[44px] px-5 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium disabled:opacity-50"
                  >
                    {isSyncing ? 'Syncing...' : 'Connect & Sync'}
                  </button>
                </div>
              )}

              {p.status === 'connected' && !p.ownershipVerified && p.activitySource !== 'sample' && (
                <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="text-xs font-medium text-[var(--text-primary)] flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>Account Ownership Verification</span>
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Verify via a one-time public bio token to unlock competitive leaderboard XP (never uses passwords or PATs).
                      </p>
                    </div>
                    {!p.verificationToken && (
                      <button
                        type="button"
                        disabled={isVerifying}
                        onClick={() => handleGenerateChallenge(p)}
                        className="min-h-[38px] px-3.5 rounded-xl border border-[var(--text-primary)] text-xs font-medium hover:opacity-80 disabled:opacity-50"
                      >
                        {isVerifying ? 'Issuing...' : 'Verify Ownership'}
                      </button>
                    )}
                  </div>

                  {showVerifyPanel && p.verificationToken && (
                    <div className="p-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono-num text-xs font-semibold select-all">{p.verificationToken}</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopyToken(p.platformId, p.verificationToken!)}
                            className="min-h-[34px] px-2.5 rounded-lg border border-[var(--border-subtle)] text-[11px] flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" strokeWidth={1.5} />
                            <span>{copiedTokenId === p.platformId ? 'Copied' : 'Copy Code'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isVerifying}
                            onClick={() => handleConfirmVerify(p)}
                            className="min-h-[34px] px-3 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-text)] text-[11px] font-medium disabled:opacity-50"
                          >
                            {isVerifying ? 'Checking...' : 'Check Profile'}
                          </button>
                        </div>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {p.statusMessage || 'Paste this token into your public profile bio, save, then click Check Profile.'}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {manualOpenId === p.platformId && isManualPlatform && (
                <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-medium text-[var(--text-primary)]">
                      Manual Tracking Only (No Automatic API Fabrication)
                    </p>
                    <span className="text-[11px] font-mono-num text-[var(--text-secondary)]">Conservative XP Cap</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      maxLength={64}
                      value={manualDraft.handle}
                      onChange={(e) => setManualDraft((d) => ({ ...d, handle: e.target.value }))}
                      placeholder="Handle"
                      className="min-h-[40px] px-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-xs font-mono-num"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      value={manualDraft.problemsSolved}
                      onChange={(e) => setManualDraft((d) => ({ ...d, problemsSolved: e.target.value }))}
                      placeholder="Solved"
                      aria-label="Problems solved"
                      className="min-h-[40px] px-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-xs font-mono-num"
                    />
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      value={manualDraft.streak}
                      onChange={(e) => setManualDraft((d) => ({ ...d, streak: e.target.value }))}
                      placeholder="Streak (days)"
                      aria-label="Streak days"
                      className="min-h-[40px] px-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-xs font-mono-num"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      value={manualDraft.rating}
                      onChange={(e) => setManualDraft((d) => ({ ...d, rating: e.target.value }))}
                      placeholder="Score / Rating"
                      aria-label="Score or rating"
                      className="min-h-[40px] px-3 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-xs font-mono-num"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setManualOpenId(null)}
                      className="min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isSyncing}
                      onClick={() => handleSaveManual(p.platformId)}
                      className="min-h-[38px] px-4 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium"
                    >
                      Save Manual Stats
                    </button>
                  </div>
                </div>
              )}

              {p.status === 'connected' && p.details && (
                <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
                  {p.platformId === 'github' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                          <p className="text-[11px] text-[var(--text-secondary)]">7d Contributions</p>
                          <p className="font-mono-num font-semibold mt-0.5">{p.details.eligibleContributionsWeek ?? p.commits}</p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                          <p className="text-[11px] text-[var(--text-secondary)]">Public Repos</p>
                          <p className="font-mono-num font-semibold mt-0.5">{p.details.publicRepos ?? p.problemsSolved}</p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                          <p className="text-[11px] text-[var(--text-secondary)]">Followers</p>
                          <p className="font-mono-num font-semibold mt-0.5">{p.details.followers ?? p.rating}</p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                          <p className="text-[11px] text-[var(--text-secondary)]">Active Streak</p>
                          <p className="font-mono-num font-semibold mt-0.5">{p.streak}d</p>
                        </div>
                      </div>

                      {p.details.repos && p.details.repos.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] text-[var(--text-secondary)] uppercase tracking-wider">Public Repositories</p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {p.details.repos.slice(0, 4).map((repo) =>
                              isSafeHttpsUrl(repo.url) ? (
                                <a
                                  key={repo.name}
                                  href={repo.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] hover:border-[var(--text-primary)] flex items-start justify-between gap-2 transition-colors"
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs font-medium truncate">{repo.name}</p>
                                    <p className="text-[11px] text-[var(--text-secondary)] truncate">
                                      {repo.language} · {repo.stars} stars · {repo.updatedAt}
                                    </p>
                                  </div>
                                  <ExternalLink className="w-3 h-3 shrink-0 text-[var(--text-secondary)] mt-0.5" />
                                </a>
                              ) : (
                                <div
                                  key={repo.name}
                                  className="p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] flex items-start justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs font-medium truncate">{repo.name}</p>
                                    <p className="text-[11px] text-[var(--text-secondary)] truncate">
                                      {repo.language} · {repo.stars} stars · {repo.updatedAt}
                                    </p>
                                  </div>
                                </div>
                              )
                            )}
                          </div>
                        </div>
                      )}

                      {p.details.recentEvents && p.details.recentEvents.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] text-[var(--text-secondary)] uppercase tracking-wider">Eligible Recent Activity</p>
                          <div className="space-y-1">
                            {p.details.recentEvents.slice(0, 4).map((ev) => (
                              <div
                                key={ev.id}
                                className="text-xs flex items-center justify-between gap-2 py-1 border-b border-[var(--border-subtle)] last:border-none"
                              >
                                <span className="truncate">
                                  <span className="font-mono-num">{ev.repo}</span> ·{' '}
                                  <span className="text-[var(--text-secondary)]">{ev.summary}</span>
                                </span>
                                <span className="text-[11px] font-mono-num text-[var(--text-secondary)] shrink-0">
                                  {ev.createdAt}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {p.platformId === 'codeforces' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                          <p className="text-[11px] text-[var(--text-secondary)]">Rank / Max</p>
                          <p className="font-mono-num font-semibold mt-0.5 capitalize truncate">
                            {p.details.rank ?? 'unrated'} ({p.details.maxRating ?? p.rating})
                          </p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                          <p className="text-[11px] text-[var(--text-secondary)]">Unique ACs</p>
                          <p className="font-mono-num font-semibold mt-0.5">{p.problemsSolved}</p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                          <p className="text-[11px] text-[var(--text-secondary)]">Contests</p>
                          <p className="font-mono-num font-semibold mt-0.5">{p.details.totalContests ?? 0}</p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                          <p className="text-[11px] text-[var(--text-secondary)]">Avg / Max Problem</p>
                          <p className="font-mono-num font-semibold mt-0.5">
                            {p.details.avgProblemRating ?? 0} / {p.details.maxProblemRating ?? 0}
                          </p>
                        </div>
                      </div>

                      {p.details.cfDifficulty && (
                        <div className="grid grid-cols-4 gap-2 text-center text-[11px] font-mono-num">
                          <div className="p-2 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                            800-1199: {p.details.cfDifficulty.band800_1199}
                          </div>
                          <div className="p-2 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                            1200-1599: {p.details.cfDifficulty.band1200_1599}
                          </div>
                          <div className="p-2 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                            1600-1999: {p.details.cfDifficulty.band1600_1999}
                          </div>
                          <div className="p-2 rounded-lg bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                            2000+: {p.details.cfDifficulty.band2000Plus}
                          </div>
                        </div>
                      )}

                      {p.details.recentContests && p.details.recentContests.length > 0 && (
                        <div className="space-y-1">
                          <p className="text-[11px] text-[var(--text-secondary)] uppercase tracking-wider">Recent Contests</p>
                          {p.details.recentContests.slice(0, 3).map((c) => {
                            const delta = c.newRating - c.oldRating;
                            return (
                              <div
                                key={c.contestId}
                                className="text-xs flex items-center justify-between gap-2 py-1 border-b border-[var(--border-subtle)] last:border-none"
                              >
                                <span className="truncate">{c.contestName}</span>
                                <span className="font-mono-num text-[11px] text-[var(--text-secondary)] shrink-0">
                                  #{c.rank} · {c.newRating} ({delta >= 0 ? `+${delta}` : delta})
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {p.platformId === 'leetcode' && p.details.lcBreakdown && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                          <p className="text-[11px] text-[var(--text-secondary)]">Easy</p>
                          <p className="font-mono-num font-semibold mt-0.5">{p.details.lcBreakdown.easy}</p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                          <p className="text-[11px] text-[var(--text-secondary)]">Medium</p>
                          <p className="font-mono-num font-semibold mt-0.5">{p.details.lcBreakdown.medium}</p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                          <p className="text-[11px] text-[var(--text-secondary)]">Hard</p>
                          <p className="font-mono-num font-semibold mt-0.5">{p.details.lcBreakdown.hard}</p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                          <p className="text-[11px] text-[var(--text-secondary)]">Active Days</p>
                          <p className="font-mono-num font-semibold mt-0.5">{p.details.lcBreakdown.totalActiveDays}</p>
                        </div>
                      </div>
                      {p.details.recentAc && p.details.recentAc.length > 0 && (
                        <div className="space-y-1">
                          <p className="text-[11px] text-[var(--text-secondary)] uppercase tracking-wider">Recent Accepted</p>
                          {p.details.recentAc.slice(0, 3).map((ac) => (
                            <div key={ac.id} className="text-xs py-1 border-b border-[var(--border-subtle)] last:border-none truncate">
                              {ac.title}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {p.platformId === 'hackerrank' && (
                    <div className="space-y-2">
                      {p.details.hrBadges && p.details.hrBadges.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                          {p.details.hrBadges.slice(0, 3).map((b) => (
                            <div key={b.name} className="p-2.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                              <p className="font-medium truncate">{b.name}</p>
                              <p className="text-[11px] font-mono-num text-[var(--text-secondary)]">
                                {b.solved} solved · {b.stars} stars
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {p.details.limitations && (
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {p.details.limitations}
                    </p>
                  )}
                </div>
              )}

              {(feedback?.id === p.platformId || (p.status === 'error' && p.statusMessage) || (p.status === 'connected' && p.statusMessage && !p.details?.limitations)) && (
                <p className="text-xs text-[var(--text-primary)] bg-[var(--bg-primary)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-2.5">
                  {feedback?.id === p.platformId ? feedback.text : p.statusMessage}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
