import { useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Download,
  Flag,
  LogOut,
  Moon,
  ShieldAlert,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { ACHIEVEMENTS } from '../data/sampleData';
import type { CoderProfile, LegalPageId, PlatformConnection, SubView, UserAccount } from '../types';
import { Avatar } from './Avatar';
import { AnimatedToggle, useMotionPrefs } from './MotionPrimitives';
import { PWAInstallButton } from './PWAControls';

interface ProfileViewProps {
  profile: CoderProfile;
  account: UserAccount;
  platforms: PlatformConnection[];
  isDemoMode: boolean;
  hasPasswordProvider?: boolean;
  onUpdateProfile: (patch: Partial<CoderProfile>) => Promise<void>;
  onUpdateAccount: (patch: Partial<UserAccount>) => Promise<void>;
  onOpenSubView: (view: SubView) => void;
  onOpenLanding?: () => void;
  onOpenLegal?: (page: LegalPageId) => void;
  onExportData?: () => void;
  onUnblockUser?: (uid: string) => Promise<void>;
  onUnmuteUser?: (uid: string) => Promise<void>;
  onDeleteAccount?: (password?: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function ProfileView({
  profile,
  account,
  platforms,
  isDemoMode,
  hasPasswordProvider = false,
  onUpdateProfile,
  onUpdateAccount,
  onOpenSubView,
  onOpenLanding,
  onOpenLegal,
  onExportData,
  onUnblockUser,
  onUnmuteUser,
  onDeleteAccount,
  onSignOut,
}: ProfileViewProps) {
  const { lowMotion, setLowMotion, mascotEnabled, setMascotEnabled, systemReduced } = useMotionPrefs();
  const [editingBio, setEditingBio] = useState(false);
  const [bioDraft, setBioDraft] = useState(profile.bio);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const handleSaveBio = async () => {
    await onUpdateProfile({ bio: bioDraft.trim() });
    setEditingBio(false);
  };

  const handleConfirmDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onDeleteAccount) return;
    setDeleteError('');
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setDeleteError('Type DELETE in all caps to confirm permanent deletion.');
      return;
    }
    if (hasPasswordProvider && !deletePassword) {
      setDeleteError('Enter your current password to verify your identity.');
      return;
    }
    setDeleting(true);
    try {
      await onDeleteAccount(hasPasswordProvider ? deletePassword : undefined);
      setDeleteModalOpen(false);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete account.');
    } finally {
      setDeleting(false);
    }
  };

  const connectedPlatforms = platforms.filter((p) => p.status === 'connected');
  const blockedUids = account.blockedUids ?? [];
  const mutedUids = account.mutedUids ?? [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs text-[var(--text-secondary)]">
            {isDemoMode ? 'Sample Account' : account.email} · Open Beta
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight">Profile</h1>
        </div>
        <div className="flex items-center gap-2">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => onUpdateAccount({ theme: account.theme === 'dark' ? 'light' : 'dark' })}
            className="min-h-[44px] px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            {account.theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4" strokeWidth={1.5} />
                <span>Light Mode</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4" strokeWidth={1.5} />
                <span>Dark Mode</span>
              </>
            )}
          </button>
        </div>
      </div>

      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Avatar src={profile.avatarUrl} name={profile.displayName} size="xl" />
            <div className="min-w-0 space-y-1">
              <h2 className="font-display text-2xl font-bold truncate">{profile.displayName}</h2>
              <p className="text-xs font-mono-num text-[var(--text-secondary)]">@{profile.username}</p>
            </div>
          </div>
        </div>

        {editingBio ? (
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={160}
              value={bioDraft}
              onChange={(e) => setBioDraft(e.target.value)}
              className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--text-primary)]"
            />
            <button
              type="button"
              onClick={handleSaveBio}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium"
            >
              Save
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-[var(--text-secondary)]">{profile.bio}</p>
            <button
              type="button"
              onClick={() => {
                setBioDraft(profile.bio);
                setEditingBio(true);
              }}
              className="min-h-[40px] px-3 text-xs font-medium border border-[var(--border-subtle)] rounded-lg shrink-0"
            >
              Edit bio
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-[var(--border-subtle)]">
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Cook Score</p>
            <p className="font-display text-2xl font-bold tabular-nums mt-0.5">{profile.cookScore}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Solved Total</p>
            <p className="font-display text-2xl font-bold tabular-nums mt-0.5">{profile.problemsSolvedTotal}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">GitHub / wk</p>
            <p className="font-display text-2xl font-bold tabular-nums mt-0.5">{profile.githubCommitsWeek}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Streak</p>
            <p className="font-display text-2xl font-bold tabular-nums mt-0.5">{profile.streakDays}d</p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onOpenSubView('platforms')}
          className="text-left border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] rounded-2xl p-5 flex items-center justify-between gap-4 transition-colors"
        >
          <div>
            <p className="text-xs text-[var(--text-secondary)]">
              {connectedPlatforms.length} of {platforms.length} linked
            </p>
            <p className="font-display text-lg font-bold mt-0.5">Connected Accounts</p>
          </div>
          <ArrowUpRight className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
        </button>

        <button
          type="button"
          onClick={() => onOpenSubView('damage')}
          className="text-left border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] rounded-2xl p-5 flex items-center justify-between gap-4 transition-colors"
        >
          <div>
            <p className="text-xs text-[var(--text-secondary)]">
              {profile.distractionMinutesToday}m today · {account.dailyDistractionLimitMin}m limit
            </p>
            <p className="font-display text-lg font-bold mt-0.5">Damage Report</p>
          </div>
          <ArrowUpRight className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
        </button>

        <button
          type="button"
          onClick={() => onOpenSubView('wrapped')}
          className="text-left border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] rounded-2xl p-5 flex items-center justify-between gap-4 transition-colors"
        >
          <div>
            <p className="text-xs text-[var(--text-secondary)]">Shareable proof card</p>
            <p className="font-display text-lg font-bold mt-0.5 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" strokeWidth={1.5} />
              <span>Cooked Wrapped</span>
            </p>
          </div>
          <ArrowUpRight className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
        </button>

        <button
          type="button"
          onClick={() => onOpenSubView('roadmap')}
          className="text-left border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] rounded-2xl p-5 flex items-center justify-between gap-4 transition-colors"
        >
          <div>
            <p className="text-xs text-[var(--text-secondary)]">DSA progression &amp; Brainrot Tax</p>
            <p className="font-display text-lg font-bold mt-0.5">Comeback Hub</p>
          </div>
          <ArrowUpRight className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.5} />
        </button>
      </div>

      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-lg font-bold">Achievements</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ACHIEVEMENTS.map((ach) => {
            const unlocked = ach.requirement(profile, account.dailyDistractionLimitMin);
            return (
              <div
                key={ach.id}
                className={`p-4 rounded-xl border ${
                  unlocked
                    ? 'border-[var(--text-primary)] bg-[var(--bg-primary)]'
                    : 'border-[var(--border-subtle)] opacity-60'
                } space-y-1`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">{ach.title}</p>
                  {unlocked ? (
                    <Check className="w-4 h-4 text-[var(--text-primary)] shrink-0" strokeWidth={2} />
                  ) : (
                    <span className="text-[11px] font-mono-num text-[var(--text-secondary)]">Locked</span>
                  )}
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{ach.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold">Motion &amp; Mascot</h2>
          {systemReduced && (
            <span className="text-[11px] font-mono-num text-[var(--text-secondary)]">
              OS prefers-reduced-motion active
            </span>
          )}
        </div>
        <div className="divide-y divide-[var(--border-subtle)]">
          <div className="py-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm">Low-Motion Mode</p>
              <p className="text-xs text-[var(--text-secondary)]">
                Disables continuous transitions, parallax, and particle bursts.
              </p>
            </div>
            <AnimatedToggle
              checked={lowMotion}
              label="Low-Motion Mode"
              onToggle={() => setLowMotion(!lowMotion)}
            />
          </div>
          <div className="py-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm">Toast Mascot Cameos</p>
              <p className="text-xs text-[var(--text-secondary)]">
                Show or hide monochrome Toast reactions across Kitchen and Lock In.
              </p>
            </div>
            <AnimatedToggle
              checked={mascotEnabled}
              label="Toast Mascot Cameos"
              onToggle={() => setMascotEnabled(!mascotEnabled)}
            />
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-3">
          <h2 className="font-display text-lg font-bold">Privacy Settings</h2>
          <div className="divide-y divide-[var(--border-subtle)]">
            {[
              {
                key: 'ghostMode' as const,
                label: 'Ghost Mode (hide from public Food Chain)',
                val: Boolean(account.ghostMode),
              },
              {
                key: 'publicProfile' as const,
                label: 'Appear on public Food Chain',
                val: account.publicProfile,
              },
              {
                key: 'showUsageToSquad' as const,
                label: 'Show screen-time totals to squad',
                val: account.showUsageToSquad,
              },
              {
                key: 'hideScreenTimeDetails' as const,
                label: 'Mask distracting app names',
                val: account.hideScreenTimeDetails,
              },
            ].map((row) => (
              <div key={row.key} className="py-3 flex items-center justify-between gap-3">
                <span className="text-sm">{row.label}</span>
                <AnimatedToggle
                  checked={row.val}
                  label={row.label}
                  onToggle={() => onUpdateAccount({ [row.key]: !row.val })}
                />
              </div>
            ))}
          </div>
        </section>

        <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-3">
          <h2 className="font-display text-lg font-bold">Notification Preferences</h2>
          <div className="divide-y divide-[var(--border-subtle)]">
            {[
              {
                key: 'notifySarcastic' as const,
                label: 'Sarcastic roasts & check-in copy',
                val: account.notifySarcastic !== false,
              },
              { key: 'notifyDailyRoast' as const, label: 'Daily 9 PM roast summary', val: account.notifyDailyRoast },
              { key: 'notifyRankChanges' as const, label: 'Food Chain overtake alerts', val: account.notifyRankChanges },
              { key: 'notifySquadChallenges' as const, label: 'Squad challenge updates', val: account.notifySquadChallenges },
              { key: 'notifyStreakAlerts' as const, label: 'Midnight streak danger warning', val: account.notifyStreakAlerts },
            ].map((row) => (
              <div key={row.key} className="py-3 flex items-center justify-between gap-3">
                <span className="text-sm">{row.label}</span>
                <AnimatedToggle
                  checked={row.val}
                  label={row.label}
                  onToggle={() => onUpdateAccount({ [row.key]: !row.val })}
                />
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Data Controls, Blocked Users & Safety */}
      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold">Data, Safety &amp; Legal</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Export your cloud records as JSON, manage blocked accounts, or permanently delete your data.
            </p>
          </div>
          {onExportData && (
            <button
              type="button"
              onClick={onExportData}
              className="min-h-[40px] px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-primary)] text-xs font-medium inline-flex items-center gap-2 transition-colors"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Export My Data (JSON)</span>
            </button>
          )}
        </div>

        {!isDemoMode && (blockedUids.length > 0 || mutedUids.length > 0) && (
          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
            {blockedUids.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  Blocked Users ({blockedUids.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {blockedUids.map((bUid) => (
                    <div
                      key={bUid}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-xs font-mono-num"
                    >
                      <span className="truncate max-w-[140px]">{bUid}</span>
                      {onUnblockUser && (
                        <button
                          type="button"
                          onClick={() => onUnblockUser(bUid)}
                          className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline"
                        >
                          Unblock
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {mutedUids.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  Muted Feed Users ({mutedUids.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {mutedUids.map((mUid) => (
                    <div
                      key={mUid}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-xs font-mono-num"
                    >
                      <span className="truncate max-w-[140px]">{mUid}</span>
                      {onUnmuteUser && (
                        <button
                          type="button"
                          onClick={() => onUnmuteUser(mUid)}
                          className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline"
                        >
                          Unmute
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {onOpenLegal && (
          <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'about', label: 'About' },
                { id: 'privacy', label: 'Privacy Policy' },
                { id: 'terms', label: 'Terms of Use' },
                { id: 'guidelines', label: 'Community Guidelines' },
                { id: 'deletion', label: 'Data Deletion' },
                { id: 'acknowledgements', label: 'Acknowledgements' },
                { id: 'bug', label: 'Report Bug / Feature' },
                { id: 'contact', label: 'Contact' },
              ] as { id: LegalPageId; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenLegal(item.id)}
                className="min-h-[36px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-primary)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors"
              >
                {item.id === 'bug' && <Flag className="w-3 h-3" strokeWidth={1.6} />}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        )}

        {!isDemoMode && onDeleteAccount && (
          <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-medium flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.6} />
                <span>Delete Account &amp; Cloud Data</span>
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Permanently removes your Firebase Auth user, profile, sessions, platforms, and owned squads.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setDeleteConfirmText('');
                setDeletePassword('');
                setDeleteError('');
                setDeleteModalOpen(true);
              }}
              className="min-h-[40px] px-4 rounded-xl border border-[var(--text-primary)] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--accent-solid)] hover:text-[var(--accent-text)] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
              <span>Delete Account</span>
            </button>
          </div>
        )}
      </section>

      <div className="flex flex-col sm:flex-row gap-3">
        {onOpenLanding && (
          <button
            type="button"
            onClick={onOpenLanding}
            className="sm:w-56 min-h-[48px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] text-sm font-medium transition-colors"
          >
            View Landing Story
          </button>
        )}
        <button
          type="button"
          onClick={onSignOut}
          className="flex-1 min-h-[48px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] text-sm font-medium flex items-center justify-center gap-2 transition-colors"
        >
          <LogOut className="w-4 h-4" strokeWidth={1.5} />
          <span>{isDemoMode ? 'Exit Sample Mode & Sign In' : 'Sign Out'}</span>
        </button>
      </div>

      {/* Permanent Account Deletion Modal */}
      {deleteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={() => !deleting && setDeleteModalOpen(false)}
            className="fixed inset-0 bg-black/75"
            aria-hidden="true"
          />
          <form
            onSubmit={handleConfirmDelete}
            className="relative z-10 w-full sm:max-w-md bg-[var(--bg-primary)] text-[var(--text-primary)] border-t sm:border border-[var(--border-subtle)] rounded-t-3xl sm:rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono-num text-[var(--text-secondary)]">Irreversible Action</p>
                <h3 id="delete-account-title" className="font-display text-xl font-bold">
                  Delete Account &amp; All Data
                </h3>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteModalOpen(false)}
                aria-label="Cancel deletion"
                className="min-h-[38px] min-w-[38px] rounded-xl border border-[var(--border-subtle)] flex items-center justify-center"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              This permanently erases your profile, focus history, connected platform records, XP ledger, and owned squad invites. Consider exporting your JSON data first.
            </p>

            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
                Type DELETE to confirm
              </label>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-mono-num focus:outline-none focus:border-[var(--text-primary)]"
              />
            </div>

            {hasPasswordProvider ? (
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
                  Confirm password
                </label>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--text-primary)]"
                />
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)]">
                You will be asked to verify via Google re-authentication before deletion proceeds.
              </p>
            )}

            {deleteError && (
              <p className="text-xs text-[var(--text-primary)] border border-[var(--text-primary)] bg-[var(--bg-surface)] rounded-xl p-3">
                {deleteError}
              </p>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteModalOpen(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-[var(--border-subtle)] text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={deleting}
                className="flex-1 min-h-[44px] rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-semibold disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

