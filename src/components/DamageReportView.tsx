import { ArrowLeft, Minus, Plus, ShieldCheck } from 'lucide-react';
import { FEATURE_FLAGS } from '../config/featureFlags';
import type { AppUsageEntry, LeaderboardEntry, UserAccount } from '../types';

interface DamageReportViewProps {
  appUsage: AppUsageEntry[];
  account: UserAccount;
  friends: LeaderboardEntry[];
  onBack: () => void;
  onUpdateAppUsage: (id: string, minutesToday: number, dailyLimitMinutes: number) => Promise<void>;
  onUpdateAccount: (patch: Partial<UserAccount>) => Promise<void>;
}

const WEEK_DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function DamageReportView({
  appUsage,
  account,
  friends,
  onBack,
  onUpdateAppUsage,
  onUpdateAccount,
}: DamageReportViewProps) {
  const totalToday = appUsage.reduce((acc, a) => acc + a.minutesToday, 0);
  const screenTimeKnown =
    FEATURE_FLAGS.nativeAndroidUsageBridge ||
    (account.distractionTrackingEnabled &&
      appUsage.some((a) => a.dataSource === 'sample' || a.hasManualLog));
  const weeklyTotals = WEEK_DAYS.map((_, dayIdx) =>
    appUsage.reduce((acc, app) => acc + (app.weeklyMinutes[dayIdx] ?? app.minutesToday), 0)
  );
  const maxWeekMin = Math.max(...weeklyTotals, account.dailyDistractionLimitMin, 60);
  const squadAvg = friends.length
    ? Math.round(friends.reduce((acc, f) => acc + f.distractionMinToday, 0) / friends.length)
    : null;
  const cleanestFriend = [...friends].sort((a, b) => a.distractionMinToday - b.distractionMinToday)[0];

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
            {FEATURE_FLAGS.nativeAndroidUsageBridge
              ? 'Native Android UsageStats bridge active'
              : 'Browser Mode · Self-Reported Manual Log (OS bridge disabled in Open Beta)'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Damage Report
          </h1>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-6">
          <div className="space-y-1">
            <span className="text-xs text-[var(--text-secondary)]">Distracting Apps Today</span>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-5xl sm:text-6xl font-bold tracking-tighter tabular-nums">
                {screenTimeKnown ? `${totalToday}m` : 'Unknown'}
              </span>
              {screenTimeKnown && (
                <span className="text-sm text-[var(--text-secondary)] tabular-nums">
                  / {account.dailyDistractionLimitMin}m cap
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-secondary)] pt-1">
              {!screenTimeKnown
                ? 'OS screen time is unavailable in web browsers. Control Score remains Unknown until you log minutes below.'
                : totalToday > account.dailyDistractionLimitMin
                  ? "It's giving procrastination. Cut the feed."
                  : 'Within daily self-reported budget. Keep locking in.'}
            </p>
          </div>

          <div className="space-y-3 pt-4 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">Daily limit target</span>
              <span className="font-mono-num font-semibold">{account.dailyDistractionLimitMin}m</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateAccount({
                    dailyDistractionLimitMin: Math.max(15, account.dailyDistractionLimitMin - 15),
                  })
                }
                className="flex-1 min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] flex items-center justify-center gap-1 text-xs font-mono-num"
              >
                <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>15m</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateAccount({
                    dailyDistractionLimitMin: Math.min(240, account.dailyDistractionLimitMin + 15),
                  })
                }
                className="flex-1 min-h-[42px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] flex items-center justify-center gap-1 text-xs font-mono-num"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>15m</span>
              </button>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold">7-Day Scroll Trend</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                You: {totalToday}m
                {squadAvg !== null ? ` · Squad avg: ${squadAvg}m` : ' · No squad members yet'}
                {cleanestFriend ? ` · Best (@${cleanestFriend.username}): ${cleanestFriend.distractionMinToday}m` : ''}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-36 pt-2">
            {weeklyTotals.map((mins, idx) => {
              const pct = Math.max(12, Math.round((mins / maxWeekMin) * 100));
              const isToday = idx === weeklyTotals.length - 1;
              return (
                <div key={`${WEEK_DAYS[idx]}-${idx}`} className="h-full flex flex-col items-center justify-end gap-1.5">
                  <span className="text-[11px] font-mono-num text-[var(--text-secondary)]">{mins}m</span>
                  <div className="w-full flex-1 flex items-end justify-center">
                    <div
                      style={{ height: `${pct}%` }}
                      className={`w-full max-w-[30px] rounded-md ${
                        isToday ? 'bg-[var(--text-primary)]' : 'bg-[var(--border-subtle)]'
                      }`}
                    />
                  </div>
                  <span className="text-xs font-mono-num text-[var(--text-secondary)]">{WEEK_DAYS[idx]}</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold">Individual App Breakdown</h2>
          <span className="text-[11px] font-mono-num px-2.5 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-primary)] text-[var(--text-secondary)]">
            {appUsage.some((a) => a.dataSource === 'sample') ? 'Sample Preset' : 'Self-Reported · Not OS Telemetry'}
          </span>
        </div>

        <div className="divide-y divide-[var(--border-subtle)]">
          {appUsage.map((app) => {
            const pct = Math.min(100, Math.round((app.minutesToday / Math.max(1, app.dailyLimitMinutes)) * 100));
            const over = app.minutesToday > app.dailyLimitMinutes;
            const logLabel =
              app.dataSource === 'sample'
                ? 'Sample telemetry'
                : app.hasManualLog
                  ? 'Self-reported manual log'
                  : 'Not logged today (0m)';
            return (
              <div key={app.id} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">{app.appName}</p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {app.category} · {logLabel} · {over ? 'Over limit' : 'Safe'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={`Decrease ${app.appName} minutes`}
                      onClick={() =>
                        onUpdateAppUsage(app.id, Math.max(0, app.minutesToday - 5), app.dailyLimitMinutes)
                      }
                      className="min-h-[38px] min-w-[38px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </button>
                    <span className="font-mono-num text-sm font-semibold w-16 text-center">
                      {app.minutesToday}m / {app.dailyLimitMinutes}m
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase ${app.appName} minutes`}
                      onClick={() =>
                        onUpdateAppUsage(app.id, app.minutesToday + 5, app.dailyLimitMinutes)
                      }
                      className="min-h-[38px] min-w-[38px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--bg-primary)] overflow-hidden">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full transition-all duration-300 ${
                      over ? 'bg-[var(--text-primary)]' : 'bg-[var(--text-secondary)]'
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[var(--text-primary)]" strokeWidth={1.75} />
          <h2 className="font-display text-lg font-bold">Permission & Privacy Controls</h2>
        </div>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Automatic mobile app screen-time tracking requires the native Android UsageStatsManager companion. Web browsers and iOS PWAs cannot read Apple Screen Time, so browser entries remain strictly self-reported under your control.
        </p>

        <div className="divide-y divide-[var(--border-subtle)]">
          {[
            {
              key: 'distractionTrackingEnabled' as const,
              title: 'Enable Damage Report scoring',
              desc: 'Factor distracting app minutes into your daily Control score.',
              value: account.distractionTrackingEnabled,
            },
            {
              key: 'showUsageToSquad' as const,
              title: 'Share total scroll time with squad',
              desc: 'Let friends compare daily distraction totals in The Food Chain.',
              value: account.showUsageToSquad,
            },
            {
              key: 'hideScreenTimeDetails' as const,
              title: 'Hide individual app names',
              desc: 'Mask specific apps (like Instagram) and only expose aggregate minutes.',
              value: account.hideScreenTimeDetails,
            },
          ].map((item) => (
            <div key={item.key} className="py-3.5 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-medium">{item.title}</p>
                <p className="text-xs text-[var(--text-secondary)]">{item.desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={item.value}
                onClick={() => onUpdateAccount({ [item.key]: !item.value })}
                className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
                  item.value ? 'bg-[var(--accent-solid)]' : 'bg-[var(--bg-primary)] border border-[var(--border-subtle)]'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full transition-transform ${
                    item.value
                      ? 'translate-x-5 bg-[var(--accent-text)]'
                      : 'translate-x-0 bg-[var(--text-secondary)]'
                  }`}
                />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
