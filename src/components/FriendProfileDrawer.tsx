import { useEffect, useState } from 'react';
import { Ban, Flag, Volume2, VolumeX, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { LeaderboardEntry } from '../types';
import { Avatar } from './Avatar';

interface FriendProfileDrawerProps {
  member: LeaderboardEntry | null;
  isDemoMode?: boolean;
  isBlocked?: boolean;
  isMuted?: boolean;
  onClose: () => void;
  onBlockUser?: (uid: string) => Promise<void> | void;
  onToggleMuteUser?: (uid: string) => Promise<void> | void;
  onReportUser?: (member: LeaderboardEntry) => void;
}

export function FriendProfileDrawer({
  member,
  isDemoMode = false,
  isBlocked = false,
  isMuted = false,
  onClose,
  onBlockUser,
  onToggleMuteUser,
  onReportUser,
}: FriendProfileDrawerProps) {
  const [confirmBlock, setConfirmBlock] = useState(false);

  useEffect(() => {
    setConfirmBlock(false);
  }, [member?.uid]);

  const canModerate = Boolean(member && !member.isCurrentUser && member.dataSource !== 'sample' && !isDemoMode);

  return (
    <AnimatePresence>
      {member && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60"
          />
          <motion.div
            initial={{ opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full sm:max-w-md bg-[var(--bg-primary)] border-t sm:border border-[var(--border-subtle)] rounded-t-3xl sm:rounded-2xl p-6 space-y-5"
          >
            <div className="w-10 h-1 rounded-full bg-[var(--border-subtle)] mx-auto sm:hidden" />

            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <Avatar src={member.avatarUrl} name={member.displayName} size="lg" />
                <div className="min-w-0">
                  <p className="text-xs text-[var(--text-secondary)]">
                    {member.dataSource === 'sample' ? 'Sample Friend' : 'Squad Member'}
                  </p>
                  <h3 className="font-display text-xl font-bold truncate">{member.displayName}</h3>
                  <p className="text-xs font-mono-num text-[var(--text-secondary)]">@{member.username}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close profile"
                className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--border-subtle)] flex items-center justify-center"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            <p className="text-sm text-[var(--text-secondary)]">{member.bio}</p>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-xl p-3.5">
                <p className="text-xs text-[var(--text-secondary)]">Cook Score</p>
                <p className="font-display text-2xl font-bold tabular-nums mt-0.5">{member.cookScore}</p>
              </div>
              <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-xl p-3.5">
                <p className="text-xs text-[var(--text-secondary)]">Solved Today</p>
                <p className="font-display text-2xl font-bold tabular-nums mt-0.5">{member.problemsToday}</p>
              </div>
              <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-xl p-3.5">
                <p className="text-xs text-[var(--text-secondary)]">GitHub / wk</p>
                <p className="font-display text-2xl font-bold tabular-nums mt-0.5">{member.githubCommitsWeek}</p>
              </div>
              <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-xl p-3.5">
                <p className="text-xs text-[var(--text-secondary)]">Scroll Today (Self-Reported)</p>
                <p className="font-display text-2xl font-bold tabular-nums mt-0.5">{member.distractionMinToday}m</p>
              </div>
            </div>

            {canModerate && (onBlockUser || onToggleMuteUser || onReportUser) && (
              <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {onReportUser && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = member;
                        onClose();
                        onReportUser(target);
                      }}
                      className="min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] hover:border-[var(--text-primary)] text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <Flag className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>Report User</span>
                    </button>
                  )}
                  {onToggleMuteUser && (
                    <button
                      type="button"
                      onClick={async () => {
                        await onToggleMuteUser(member.uid);
                      }}
                      className="min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] hover:border-[var(--text-primary)] text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      {isMuted ? (
                        <Volume2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5" strokeWidth={1.5} />
                      )}
                      <span>{isMuted ? 'Unmute Feed' : 'Mute Feed'}</span>
                    </button>
                  )}
                </div>

                {onBlockUser &&
                  (confirmBlock ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          await onBlockUser(member.uid);
                          setConfirmBlock(false);
                          onClose();
                        }}
                        className="min-h-[38px] px-3 rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-medium"
                      >
                        Confirm Block
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmBlock(false)}
                        className="min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isBlocked}
                      onClick={() => setConfirmBlock(true)}
                      className="min-h-[38px] px-3 rounded-xl border border-[var(--border-subtle)] hover:border-[var(--text-primary)] text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Ban className="w-3.5 h-3.5" strokeWidth={1.5} />
                      <span>{isBlocked ? 'Blocked' : 'Block User'}</span>
                    </button>
                  ))}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

