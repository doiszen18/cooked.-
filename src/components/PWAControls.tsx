import { useState } from 'react';
import { Download, RefreshCw, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWA';

interface PWAInstallButtonProps {
  darkOnly?: boolean;
  label?: string;
  className?: string;
}

export function PWAInstallButton({
  darkOnly = false,
  label = 'Install App',
  className = '',
}: PWAInstallButtonProps) {
  const { canPromptInstall, isStandalone, isIOS, triggerInstall } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isStandalone) {
    return null;
  }

  const handleClick = async () => {
    if (canPromptInstall) {
      const outcome = await triggerInstall();
      if (outcome !== 'unavailable') return;
    }
    setGuideOpen(true);
  };

  const buttonSurface = darkOnly
    ? 'border-[#303030] bg-[#111111] text-[#F5F5F5] hover:border-[#FFFFFF]'
    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--text-primary)]';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`min-h-[44px] px-4 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 ${buttonSurface} ${className}`}
      >
        <Smartphone className="w-4 h-4 shrink-0" strokeWidth={1.6} />
        <span>{label}</span>
      </button>

      {guideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={() => setGuideOpen(false)}
            className="fixed inset-0 bg-black/75"
            aria-hidden="true"
          />
          <div className="relative z-10 w-full sm:max-w-md bg-[#111111] text-[#F5F5F5] border-t sm:border border-[#303030] rounded-t-3xl sm:rounded-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[11px] font-mono-num text-[#A0A0A0]">Installable PWA</p>
                <h2 id="pwa-install-title" className="font-display text-xl font-bold">
                  Add cooked. to Home Screen
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close install instructions"
                className="min-h-[40px] min-w-[40px] rounded-xl border border-[#303030] flex items-center justify-center hover:border-[#F5F5F5]"
              >
                <X className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-3 text-xs text-[#A0A0A0] leading-relaxed">
                <p className="text-[#F5F5F5]">
                  iOS Safari uses manual Home Screen installation:
                </p>
                <ol className="space-y-2.5 border border-[#242424] bg-[#191919] rounded-xl p-4">
                  <li className="flex items-center gap-2.5">
                    <Share className="w-4 h-4 text-[#F5F5F5] shrink-0" strokeWidth={1.6} />
                    <span>1. Tap the Safari Share button in the toolbar.</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Download className="w-4 h-4 text-[#F5F5F5] shrink-0" strokeWidth={1.6} />
                    <span>2. Scroll down and select Add to Home Screen.</span>
                  </li>
                  <li className="text-[#A0A0A0]">
                    3. Launch from your Home Screen for full standalone view. Note: iOS Web apps cannot read native Apple Screen Time automatically.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-[#A0A0A0] leading-relaxed">
                <p className="text-[#F5F5F5]">
                  Install cooked. directly from your browser bar:
                </p>
                <div className="border border-[#242424] bg-[#191919] rounded-xl p-4 space-y-2">
                  <p>
                    • Desktop Chrome / Edge: click the Install icon in the address bar or browser menu → Install cooked.
                  </p>
                  <p>
                    • Android Chrome: open the browser menu (⋮) → Install app / Add to Home screen.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#FFFFFF] text-[#080808] text-xs font-semibold"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}

interface OfflineBannerProps {
  isOnline: boolean;
}

export function OfflineBanner({ isOnline }: OfflineBannerProps) {
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5"
    >
      <div className="max-w-5xl mx-auto flex items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-[var(--text-primary)] min-w-0">
          <WifiOff className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
          <span className="font-medium truncate">
            the internet is cooked.
          </span>
          <span className="text-[var(--text-secondary)] hidden sm:inline">
            Offline mode — Lock In timer runs locally; cloud sync resumes when back online.
          </span>
        </div>
        <span className="font-mono-num text-[11px] text-[var(--text-secondary)] shrink-0">
          Offline
        </span>
      </div>
    </div>
  );
}

interface SWUpdateToastProps {
  needRefresh: boolean;
  suppressUpdatePrompt: boolean;
  onUpdate: () => void;
  onDismiss: () => void;
}

export function SWUpdateToast({
  needRefresh,
  suppressUpdatePrompt,
  onUpdate,
  onDismiss,
}: SWUpdateToastProps) {
  if (!needRefresh || suppressUpdatePrompt) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 right-4 left-4 sm:left-auto sm:w-96 z-50 border border-[var(--text-primary)] bg-[var(--bg-surface)] text-[var(--text-primary)] rounded-2xl p-4 shadow-lg"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="font-display text-sm font-bold lowercase">fresh out of the oven.</p>
          <p className="text-xs text-[var(--text-secondary)]">
            A newer build of cooked. is ready. Reload when convenient.
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss update notification"
          className="min-h-[34px] min-w-[34px] rounded-lg border border-[var(--border-subtle)] flex items-center justify-center shrink-0"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>
      <div className="flex items-center gap-2 mt-3">
        <button
          type="button"
          onClick={onUpdate}
          className="flex-1 min-h-[38px] rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-xs font-semibold flex items-center justify-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Reload</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="min-h-[38px] px-3.5 rounded-xl border border-[var(--border-subtle)] text-xs font-medium"
        >
          Later
        </button>
      </div>
    </div>
  );
}
