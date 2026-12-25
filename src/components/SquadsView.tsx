import { useState } from 'react';
import { Ban, Check, Copy, Link2, LogOut, Plus, RefreshCw, Send, UserMinus, UserPlus, Users } from 'lucide-react';
import { SAMPLE_SQUAD } from '../data/sampleData';
import { normalizeSquadInviteCode } from '../services/firestoreService';
import type { LeaderboardEntry, SquadData } from '../types';
import { Avatar } from './Avatar';

interface SquadsViewProps {
  squads: SquadData[];
  activeSquadId: string;
  currentUserUid: string;
  onSelectSquad: (id: string) => void;
  onCreateSquad: (name: string, description: string) => Promise<void>;
  onJoinSquad: (code: string) => Promise<{ ok: boolean; alreadyMember?: boolean; error?: string }>;
  onLeaveSquad: (squadId: string) => Promise<void>;
  onRemoveMember?: (squadId: string, memberUid: string) => Promise<{ ok: boolean; error?: string }>;
  onRevokeInvite?: (squadId: string) => Promise<{ ok: boolean; error?: string }>;
  onRegenerateInvite?: (squadId: string) => Promise<{ ok: boolean; inviteCode?: string; error?: string }>;
  onPostFeed: (squadId: string, text: string) => Promise<void>;
  onCreateChallenge: (squadId: string, title: string, metric: string, target: number) => Promise<void>;
  onIncrementChallenge: (squadId: string, challengeId: string) => Promise<void>;
  onInspectMember: (member: LeaderboardEntry) => void;
  isDemoMode: boolean;
}

export function SquadsView({
  squads,
  activeSquadId,
  currentUserUid,
  onSelectSquad,
  onCreateSquad,
  onJoinSquad,
  onLeaveSquad,
  onRemoveMember,
  onRevokeInvite,
  onRegenerateInvite,
  onPostFeed,
  onCreateChallenge,
  onIncrementChallenge,
  onInspectMember,
  isDemoMode,
}: SquadsViewProps) {
  const activeSquad = squads.find((s) => s.id === activeSquadId) ?? squads[0];
  const [modalMode, setModalMode] = useState<'none' | 'create' | 'join' | 'challenge'>('none');
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);
  const [squadName, setSquadName] = useState('');
  const [squadDesc, setSquadDesc] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [feedText, setFeedText] = useState('');
  const [challengeTitle, setChallengeTitle] = useState('');
  const [challengeMetric, setChallengeMetric] = useState('problems');
  const [challengeTarget, setChallengeTarget] = useState('40');
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const copyTextToClipboard = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fall back to execCommand inside restricted iframes
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  };

  const handleCopy = async (type: 'code' | 'link') => {
    if (!activeSquad || activeSquad.inviteRevoked) return;
    setActionError('');
    const text =
      type === 'code'
        ? activeSquad.inviteCode
        : `${window.location.origin}/?invite=${encodeURIComponent(activeSquad.inviteCode)}`;
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 1800);
    } else {
      setActionError(`Copy blocked by browser. Share code manually: ${activeSquad.inviteCode}`);
    }
  };

  const handleRevoke = async () => {
    if (!activeSquad || !onRevokeInvite) return;
    setActionError('');
    setActionSuccess('');
    setSubmitting(true);
    try {
      const res = await onRevokeInvite(activeSquad.id);
      if (!res.ok) {
        setActionError(res.error ?? 'Could not revoke invitation code.');
      } else {
        setActionSuccess('Invite code revoked. Old links and codes are now disabled.');
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not revoke invitation code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegenerate = async () => {
    if (!activeSquad || !onRegenerateInvite) return;
    setActionError('');
    setActionSuccess('');
    setSubmitting(true);
    try {
      const res = await onRegenerateInvite(activeSquad.id);
      if (!res.ok) {
        setActionError(res.error ?? 'Could not regenerate invitation code.');
      } else {
        setActionSuccess(`New invite code active: ${res.inviteCode ?? ''}. Previous code revoked.`);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not regenerate invitation code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    if (squadName.trim().length < 2) {
      setActionError('Squad name must be at least 2 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateSquad(squadName, squadDesc);
      setSquadName('');
      setSquadDesc('');
      setModalMode('none');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not create squad.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError('');
    setActionSuccess('');
    const normalized = normalizeSquadInviteCode(joinCode);
    if (!normalized) {
      setActionError('Enter a valid squad invite code or invite link.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await onJoinSquad(joinCode);
      if (!res.ok) {
        setActionError(res.error ?? 'Could not join squad.');
      } else {
        setJoinCode('');
        setModalMode('none');
        setActionSuccess('Joined squad successfully.');
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not join squad.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSquad || !feedText.trim()) return;
    setActionError('');
    try {
      await onPostFeed(activeSquad.id, feedText);
      setFeedText('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not post update.');
    }
  };

  const handleCreateChallengeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSquad || challengeTitle.trim().length < 2) {
      setActionError('Challenge title must be at least 2 characters.');
      return;
    }
    setActionError('');
    setSubmitting(true);
    try {
      await onCreateChallenge(
        activeSquad.id,
        challengeTitle,
        challengeMetric,
        Math.max(1, parseInt(challengeTarget, 10) || 25)
      );
      setChallengeTitle('');
      setModalMode('none');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not create challenge.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[var(--text-secondary)]">
            Private Squads · {isDemoMode ? 'Sample Mode' : 'Cloud Synced'}
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight">Squads</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActionError('');
              setModalMode(modalMode === 'join' ? 'none' : 'join');
            }}
            className="min-h-[44px] px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <UserPlus className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Join Code</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActionError('');
              setModalMode(modalMode === 'create' ? 'none' : 'create');
            }}
            className="min-h-[44px] px-4 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium flex items-center gap-1.5 active:scale-[0.98] transition-transform"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2} />
            <span>New Squad</span>
          </button>
        </div>
      </div>

      {actionError && (
        <p className="text-xs text-[var(--text-primary)] border border-[var(--text-primary)] bg-[var(--bg-surface)] rounded-xl p-3">
          {actionError}
        </p>
      )}
      {actionSuccess && (
        <p className="text-xs text-[var(--text-primary)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-xl p-3">
          {actionSuccess}
        </p>
      )}

      {squads.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {squads.map((sq) => (
            <button
              key={sq.id}
              type="button"
              onClick={() => onSelectSquad(sq.id)}
              className={`min-h-[40px] px-4 rounded-xl border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                sq.id === activeSquad?.id
                  ? 'bg-[var(--accent-solid)] text-[var(--accent-text)] border-transparent'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
              }`}
            >
              {sq.name} {sq.isSample ? '· Sample' : ''}
            </button>
          ))}
        </div>
      )}

      {modalMode === 'create' && (
        <form
          onSubmit={handleCreateSubmit}
          className="border border-[var(--text-primary)] bg-[var(--bg-surface)] rounded-2xl p-5 space-y-4"
        >
          <h2 className="font-display text-lg font-bold">Create a private squad</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              minLength={2}
              maxLength={64}
              placeholder="Squad name (e.g. cs-304-survivors)"
              value={squadName}
              onChange={(e) => setSquadName(e.target.value)}
              className="min-h-[46px] px-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--text-primary)]"
            />
            <input
              type="text"
              maxLength={160}
              placeholder="Rule or stakes (optional)"
              value={squadDesc}
              onChange={(e) => setSquadDesc(e.target.value)}
              className="min-h-[46px] px-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--text-primary)]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalMode('none')}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--border-subtle)] text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-5 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium"
            >
              {submitting ? 'Creating...' : 'Create Squad'}
            </button>
          </div>
        </form>
      )}

      {modalMode === 'join' && (
        <form
          onSubmit={handleJoinSubmit}
          className="border border-[var(--text-primary)] bg-[var(--bg-surface)] rounded-2xl p-5 space-y-4"
        >
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold">Join via invite code</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Paste a squad code (e.g. COOK7K4M) or full invite link. Case and spaces are normalized automatically.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              required
              maxLength={160}
              placeholder="Enter invite code or paste invite link"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-sm font-mono-num focus:outline-none focus:border-[var(--text-primary)]"
            />
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[46px] px-5 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium disabled:opacity-50"
            >
              {submitting ? 'Joining...' : 'Join Squad'}
            </button>
          </div>
        </form>
      )}

      {!activeSquad ? (
        <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-8 text-center space-y-4">
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="font-display text-xl font-bold tracking-tight">No squads joined yet</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Create a private squad to generate an invite link, or enter a friend&apos;s invite code to compete in The Food Chain.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalMode('join')}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] text-xs font-medium"
            >
              Join with Code
            </button>
            <button
              type="button"
              onClick={() => setModalMode('create')}
              className="min-h-[44px] px-5 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium"
            >
              Create Squad
            </button>
          </div>
        </section>
      ) : (
        <>
          <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs text-[var(--text-secondary)]">
                  {activeSquad.isSample ? 'Sample Squad' : 'Live Squad'} · {activeSquad.members.length} members
                </p>
                <h2 className="font-display text-2xl font-bold tracking-tight">{activeSquad.name}</h2>
                <p className="text-sm text-[var(--text-secondary)]">{activeSquad.description}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {activeSquad.inviteRevoked ? (
                  <span className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] text-xs font-mono-num text-[var(--text-secondary)] flex items-center gap-1.5">
                    <Ban className="w-3.5 h-3.5" strokeWidth={1.5} />
                    <span>Invite Revoked</span>
                  </span>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleCopy('code')}
                      className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-primary)] text-xs font-mono-num flex items-center gap-2 transition-colors"
                    >
                      {copiedType === 'code' ? (
                        <Check className="w-3.5 h-3.5" strokeWidth={2} />
                      ) : (
                        <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                      )}
                      <span>{copiedType === 'code' ? 'Copied Code' : `Copy Code · ${activeSquad.inviteCode}`}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy('link')}
                      className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center gap-1.5 transition-colors"
                    >
                      <Link2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>{copiedType === 'link' ? 'Link Copied' : 'Copy Invite Link'}</span>
                    </button>
                  </>
                )}
                {!(isDemoMode && activeSquad.isSample) && activeSquad.ownerId === currentUserUid && (
                  <>
                    {onRegenerateInvite && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleRegenerate()}
                        className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>{activeSquad.inviteRevoked ? 'New Invite' : 'Regenerate'}</span>
                      </button>
                    )}
                    {onRevokeInvite && !activeSquad.inviteRevoked && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleRevoke()}
                        className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
                      >
                        <Ban className="w-3.5 h-3.5" strokeWidth={1.5} />
                        <span>Revoke</span>
                      </button>
                    )}
                  </>
                )}
                {!(isDemoMode && activeSquad.isSample) && (
                  confirmLeave ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={async () => {
                          setSubmitting(true);
                          setActionError('');
                          try {
                            await onLeaveSquad(activeSquad.id);
                            setConfirmLeave(false);
                          } catch (err) {
                            setActionError(err instanceof Error ? err.message : 'Unable to leave squad.');
                          } finally {
                            setSubmitting(false);
                          }
                        }}
                        className="min-h-[44px] px-3.5 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium"
                      >
                        {activeSquad.ownerId === currentUserUid ? 'Confirm Disband' : 'Confirm Leave'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmLeave(false)}
                        className="min-h-[44px] px-3 rounded-xl border border-[var(--border-subtle)] text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmLeave(true)}
                      className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center gap-1.5 transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>{activeSquad.ownerId === currentUserUid ? 'Disband' : 'Leave'}</span>
                    </button>
                  )
                )}
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <section className="lg:col-span-5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold">Group Challenges</h3>
                <button
                  type="button"
                  onClick={() => setModalMode(modalMode === 'challenge' ? 'none' : 'challenge')}
                  className="min-h-[40px] px-3 rounded-lg border border-[var(--border-subtle)] text-xs font-medium hover:border-[var(--text-primary)] transition-colors"
                >
                  + Add
                </button>
              </div>

              {modalMode === 'challenge' && (
                <form
                  onSubmit={handleCreateChallengeSubmit}
                  className="p-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] space-y-3"
                >
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    placeholder="Challenge title"
                    value={challengeTitle}
                    onChange={(e) => setChallengeTitle(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      maxLength={32}
                      value={challengeMetric}
                      onChange={(e) => setChallengeMetric(e.target.value)}
                      placeholder="Unit (e.g. problems)"
                      className="min-h-[42px] px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                    />
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={challengeTarget}
                      onChange={(e) => setChallengeTarget(e.target.value)}
                      placeholder="Target"
                      className="min-h-[42px] px-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono-num"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full min-h-[40px] rounded-lg bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium"
                  >
                    Launch Challenge
                  </button>
                </form>
              )}

              {activeSquad.challenges.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)] py-4">
                  No active challenges yet. Launch one to put pressure on the squad.
                </p>
              ) : (
                <div className="space-y-4">
                  {activeSquad.challenges.map((ch) => {
                    const pct = Math.min(100, Math.round((ch.currentValue / Math.max(1, ch.targetValue)) * 100));
                    return (
                      <div key={ch.id} className="space-y-2 pb-4 border-b border-[var(--border-subtle)] last:border-b-0 last:pb-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium">{ch.title}</p>
                            <p className="text-xs font-mono-num text-[var(--text-secondary)] mt-0.5">
                              {ch.currentValue} / {ch.targetValue} {ch.metric} · {ch.endsLabel}
                            </p>
                          </div>
                          {ch.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => onIncrementChallenge(activeSquad.id, ch.id)}
                              className="min-h-[36px] px-3 rounded-lg border border-[var(--border-subtle)] hover:border-[var(--text-primary)] text-xs font-mono-num shrink-0"
                            >
                              +1
                            </button>
                          )}
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[var(--bg-primary)] overflow-hidden">
                          <div
                            style={{ width: `${pct}%` }}
                            className="h-full bg-[var(--text-primary)] transition-all duration-300"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
                <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <Users className="w-3.5 h-3.5" strokeWidth={1.5} />
                  <span>Roster (tap for profile)</span>
                </div>
                <div className="space-y-1">
                  {activeSquad.members.map((m) => {
                    const canRemove =
                      Boolean(onRemoveMember) &&
                      !(isDemoMode && activeSquad.isSample) &&
                      activeSquad.ownerId === currentUserUid &&
                      m.uid !== currentUserUid;
                    const confirming = confirmRemoveUid === m.uid;
                    return (
                      <div
                        key={m.uid}
                        className="w-full min-h-[52px] px-2.5 py-2 rounded-xl hover:bg-[var(--bg-primary)] flex items-center justify-between gap-2 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => onInspectMember(m)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left"
                        >
                          <Avatar src={m.avatarUrl} name={m.displayName} size="xs" />
                          <span className="text-sm font-medium truncate">
                            @{m.username}
                            {m.isCurrentUser ? ' (you)' : m.uid === activeSquad.ownerId ? ' · owner' : ''}
                          </span>
                        </button>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-mono-num text-[var(--text-secondary)]">
                            {m.cookScore}
                          </span>
                          {canRemove && (
                            confirming ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={submitting}
                                  onClick={async () => {
                                    if (!onRemoveMember) return;
                                    setActionError('');
                                    setActionSuccess('');
                                    setSubmitting(true);
                                    try {
                                      const res = await onRemoveMember(activeSquad.id, m.uid);
                                      if (!res.ok) {
                                        setActionError(res.error ?? 'Could not remove member.');
                                      } else {
                                        setActionSuccess(`Removed @${m.username} from ${activeSquad.name}.`);
                                      }
                                      setConfirmRemoveUid(null);
                                    } catch (err) {
                                      setActionError(
                                        err instanceof Error ? err.message : 'Could not remove member.'
                                      );
                                    } finally {
                                      setSubmitting(false);
                                    }
                                  }}
                                  className="min-h-[32px] px-2.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-text)] text-[11px] font-medium disabled:opacity-50"
                                >
                                  Remove
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveUid(null)}
                                  className="min-h-[32px] px-2 rounded-lg border border-[var(--border-subtle)] text-[11px]"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Remove @${m.username}`}
                                onClick={() => setConfirmRemoveUid(m.uid)}
                                className="min-h-[32px] min-w-[32px] rounded-lg border border-[var(--border-subtle)] hover:border-[var(--text-primary)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                              >
                                <UserMinus className="w-3.5 h-3.5" strokeWidth={1.6} />
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            <section className="lg:col-span-7 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 space-y-4 flex flex-col justify-between">
              <div className="space-y-4">
                <h3 className="font-display text-lg font-bold">Squad Activity Feed</h3>

                {activeSquad.feed.length === 0 ? (
                  <p className="text-xs text-[var(--text-secondary)] py-6">
                    Quiet in here. Drop a progress update or roast someone.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {activeSquad.feed.map((item) => (
                      <div key={item.id} className="py-3.5 first:pt-0 flex items-start gap-3">
                        <Avatar src={item.avatarUrl} name={item.username} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm leading-snug">
                            <span className="font-medium">@{item.username}</span>{' '}
                            <span className="text-[var(--text-secondary)]">{item.actionText}</span>
                          </p>
                          <p className="text-xs font-mono-num text-[var(--text-secondary)] mt-1">
                            {item.metricText} · {item.timeLabel}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <form onSubmit={handlePost} className="pt-3 border-t border-[var(--border-subtle)] flex items-center gap-2">
                <input
                  type="text"
                  maxLength={140}
                  value={feedText}
                  onChange={(e) => setFeedText(e.target.value)}
                  placeholder="Drop a check-in or roast the squad..."
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--text-primary)]"
                />
                <button
                  type="submit"
                  aria-label="Send update"
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] flex items-center justify-center shrink-0 active:scale-[0.97] transition-transform"
                >
                  <Send className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </form>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
