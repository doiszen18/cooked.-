import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, EyeOff, Maximize2, Pause, Play, RotateCcw, Square, Volume2, VolumeX } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import type { FocusSession } from '../types';
import { CelebrationParticles, MagneticButton, triggerHaptic, useMotionPrefs } from './MotionPrimitives';
import { ToastCameo, ToastMascot } from './ToastMascot';

interface LockInViewProps {
  sessions: FocusSession[];
  onRunningChange?: (running: boolean) => void;
  onCompleteSession: (session: {
    label: string;
    durationMinutes: number;
    completedMinutes: number;
    distractionFree: boolean;
    status: 'completed' | 'aborted';
  }) => Promise<void>;
}

type TimerPhase = 'focus' | 'shortBreak' | 'longBreak';
type SoundscapeId = 'off' | 'brown' | 'hum' | 'drone40';

const PRESETS = [15, 25, 50, 90];
const PHASE_META: Record<TimerPhase, { label: string; defaultMin: number }> = {
  focus: { label: 'Focus', defaultMin: 50 },
  shortBreak: { label: 'Short Break', defaultMin: 5 },
  longBreak: { label: 'Long Break', defaultMin: 15 },
};

const SOUNDSCAPES: { id: SoundscapeId; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'brown', label: 'Brown Noise' },
  { id: 'hum', label: 'Warm Hum' },
  { id: 'drone40', label: '40Hz Focus' },
];

export function LockInView({ sessions, onRunningChange, onCompleteSession }: LockInViewProps) {
  const { mascotEnabled, reduceMotion } = useMotionPrefs();

  const [phase, setPhase] = useState<TimerPhase>('focus');
  const [focusDurationMin, setFocusDurationMin] = useState(50);
  const [durationMin, setDurationMin] = useState(50);
  const [customInput, setCustomInput] = useState('50');
  const [label, setLabel] = useState('Algorithms & Data Structures');
  const [distractionFree, setDistractionFree] = useState(true);
  const [soundscape, setSoundscape] = useState<SoundscapeId>('off');
  const [secondsLeft, setSecondsLeft] = useState(50 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [veilOpen, setVeilOpen] = useState(false);
  const [justCompletedMsg, setJustCompletedMsg] = useState<string | null>(null);
  const [celebrating, setCelebrating] = useState(false);

  // Wall-clock deadline so backgrounded tabs never lose accuracy
  const endAtMsRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const stopAudio = useCallback(() => {
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const startAudio = useCallback(
    (kind: SoundscapeId) => {
      stopAudio();
      if (kind === 'off' || typeof window === 'undefined') return;
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;

      try {
        const ctx = new AudioCtor();
        audioCtxRef.current = ctx;
        const master = ctx.createGain();
        master.gain.value = 0.05;
        master.connect(ctx.destination);

        if (kind === 'brown') {
          const bufferSize = ctx.sampleRate * 2;
          const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
          const data = buffer.getChannelData(0);
          let lastOut = 0;
          for (let i = 0; i < bufferSize; i += 1) {
            const white = Math.random() * 2 - 1;
            data[i] = (lastOut + 0.02 * white) / 1.02;
            lastOut = data[i];
            data[i] *= 2.8;
          }
          const src = ctx.createBufferSource();
          src.buffer = buffer;
          src.loop = true;
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 340;
          src.connect(filter);
          filter.connect(master);
          src.start();
        } else if (kind === 'hum') {
          const osc1 = ctx.createOscillator();
          const osc2 = ctx.createOscillator();
          osc1.type = 'sine';
          osc2.type = 'triangle';
          osc1.frequency.value = 110;
          osc2.frequency.value = 165;
          const subGain = ctx.createGain();
          subGain.gain.value = 0.45;
          osc1.connect(subGain);
          osc2.connect(subGain);
          subGain.connect(master);
          osc1.start();
          osc2.start();
        } else if (kind === 'drone40') {
          const oscL = ctx.createOscillator();
          const oscR = ctx.createOscillator();
          oscL.type = 'sine';
          oscR.type = 'sine';
          oscL.frequency.value = 200;
          oscR.frequency.value = 240;
          oscL.connect(master);
          oscR.connect(master);
          oscL.start();
          oscR.start();
        }
      } catch {
        stopAudio();
      }
    },
    [stopAudio]
  );

  // Sync audio playback strictly to running focus state + soundscape toggle
  useEffect(() => {
    if (isRunning && soundscape !== 'off') {
      startAudio(soundscape);
    } else {
      stopAudio();
    }
    return () => stopAudio();
  }, [isRunning, soundscape, startAudio, stopAudio]);

  // Inform App shell when a Lock In session is active so PWA update toast waits
  useEffect(() => {
    onRunningChange?.(isRunning);
    return () => {
      onRunningChange?.(false);
    };
  }, [isRunning, onRunningChange]);

  // Wall-clock tick & visibility synchronization
  useEffect(() => {
    if (!isRunning) {
      endAtMsRef.current = null;
      return;
    }

    if (endAtMsRef.current === null) {
      endAtMsRef.current = Date.now() + secondsLeft * 1000;
    }

    const syncFromClock = () => {
      if (endAtMsRef.current === null) return;
      const remaining = Math.max(0, Math.ceil((endAtMsRef.current - Date.now()) / 1000));
      setSecondsLeft(remaining);
    };

    const id = window.setInterval(syncFromClock, 500);
    document.addEventListener('visibilitychange', syncFromClock);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', syncFromClock);
    };
  }, [isRunning]); // eslint-disable-line react-hooks/exhaustive-deps

  const exitFullscreenSafe = useCallback(() => {
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  const enterFullscreenVeil = useCallback(() => {
    setVeilOpen(true);
    if (typeof document !== 'undefined' && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {
        // Fallback overlay works seamlessly even when iframe blocks native fullscreen
      });
    }
  }, []);

  // Trigger completion when timer hits zero
  useEffect(() => {
    if (!isRunning || secondsLeft > 0) return;
    endAtMsRef.current = null;
    setIsRunning(false);
    setHasStarted(false);
    setVeilOpen(false);
    exitFullscreenSafe();
    if (!reduceMotion) triggerHaptic([12, 40, 14]);

    if (phase === 'focus') {
      setSecondsLeft(durationMin * 60);
      setCelebrating(true);
      setJustCompletedMsg(
        `Locked in ${durationMin}m on ${label.trim() || 'Deep Work'}. Focus ledger updated.`
      );
      window.setTimeout(() => setCelebrating(false), 1200);
      void onCompleteSession({
        label: label.trim() || 'Deep Work',
        durationMinutes: durationMin,
        completedMinutes: durationMin,
        distractionFree,
        status: 'completed',
      });
    } else {
      // Break complete -> return ready for focus
      setPhase('focus');
      setDurationMin(focusDurationMin);
      setSecondsLeft(focusDurationMin * 60);
      setJustCompletedMsg('Break finished. Back to the stove whenever you are ready.');
    }
  }, [
    isRunning,
    secondsLeft,
    phase,
    durationMin,
    focusDurationMin,
    label,
    distractionFree,
    onCompleteSession,
    exitFullscreenSafe,
    reduceMotion,
  ]);

  const handlePhaseChange = (nextPhase: TimerPhase) => {
    if (isRunning) return;
    endAtMsRef.current = null;
    setPhase(nextPhase);
    setHasStarted(false);
    const nextMin = nextPhase === 'focus' ? focusDurationMin : PHASE_META[nextPhase].defaultMin;
    setDurationMin(nextMin);
    setSecondsLeft(nextMin * 60);
  };

  const handleSelectDuration = (mins: number) => {
    if (isRunning) return;
    const bounded = Math.max(5, Math.min(180, Math.round(mins)));
    if (phase === 'focus') {
      setFocusDurationMin(bounded);
    }
    setDurationMin(bounded);
    setCustomInput(String(bounded));
    setSecondsLeft(bounded * 60);
    setHasStarted(false);
  };

  const handleToggleRun = () => {
    if (isRunning) {
      endAtMsRef.current = null;
      setIsRunning(false);
      return;
    }
    setJustCompletedMsg(null);
    if (!hasStarted) setHasStarted(true);
    endAtMsRef.current = Date.now() + secondsLeft * 1000;
    setIsRunning(true);
    if (distractionFree) {
      enterFullscreenVeil();
    }
  };

  const handleFinishEarly = async () => {
    const elapsedSec = durationMin * 60 - secondsLeft;
    const completedMinutes = Math.max(1, Math.round(elapsedSec / 60));
    endAtMsRef.current = null;
    setIsRunning(false);
    setHasStarted(false);
    setVeilOpen(false);
    exitFullscreenSafe();

    if (phase !== 'focus') {
      setPhase('focus');
      setDurationMin(focusDurationMin);
      setSecondsLeft(focusDurationMin * 60);
      return;
    }

    setSecondsLeft(durationMin * 60);
    setCelebrating(true);
    setJustCompletedMsg(`Logged ${completedMinutes}m focus block.`);
    window.setTimeout(() => setCelebrating(false), 1100);
    await onCompleteSession({
      label: label.trim() || 'Deep Work',
      durationMinutes: durationMin,
      completedMinutes,
      distractionFree,
      status: completedMinutes >= Math.floor(durationMin * 0.5) ? 'completed' : 'aborted',
    });
  };

  const handleReset = () => {
    endAtMsRef.current = null;
    setIsRunning(false);
    setHasStarted(false);
    setVeilOpen(false);
    exitFullscreenSafe();
    setSecondsLeft(durationMin * 60);
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const totalSec = Math.max(1, durationMin * 60);
  const progressRatio = Math.min(1, Math.max(0, (totalSec - secondsLeft) / totalSec));
  const progressPct = Math.round(progressRatio * 100);

  const radius = 104;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progressRatio);

  if (veilOpen && isRunning) {
    return (
      <div className="fixed inset-0 z-50 bg-[#080808] text-[#F5F5F5] flex flex-col justify-between p-6 sm:p-12 overflow-hidden">
        <div className="film-grain pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />

        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono-num text-[#A0A0A0]">
              {phase === 'focus' ? 'Distraction-Free Lock In' : PHASE_META[phase].label}
            </span>
            {soundscape !== 'off' && (
              <span className="text-xs font-mono-num text-[#A0A0A0] hidden sm:inline">
                · Audio: {SOUNDSCAPES.find((s) => s.id === soundscape)?.label}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setVeilOpen(false);
              exitFullscreenSafe();
            }}
            className="min-h-[44px] px-4 rounded-xl border border-[#303030] text-xs font-medium text-[#F5F5F5] hover:border-[#F5F5F5] transition-colors whitespace-nowrap shrink-0"
          >
            Minimize Veil
          </button>
        </div>

        <div className="relative z-10 max-w-xl mx-auto w-full flex flex-col items-center text-center space-y-6">
          <p className="text-sm text-[#A0A0A0]">
            {phase === 'focus' ? label || 'Deep Work' : `${PHASE_META[phase].label} · Step away from feeds`}
          </p>

          <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
            {!reduceMotion && (
              <div
                aria-hidden="true"
                className="breathing-ring absolute inset-3 rounded-full border border-[#303030]"
              />
            )}
            <svg viewBox="0 0 240 240" className="w-full h-full -rotate-90">
              <circle cx="120" cy="120" r={radius} stroke="#242424" strokeWidth="3" fill="none" />
              <circle
                cx="120"
                cy="120"
                r={radius}
                stroke="#FFFFFF"
                strokeWidth="3.5"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-500 ease-linear"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
              <span className="font-display text-6xl sm:text-7xl font-bold tracking-tighter font-mono-num">
                {formattedTime}
              </span>
              <span className="text-xs font-mono-num text-[#A0A0A0]">{progressPct}% complete</span>
            </div>
          </div>

          {mascotEnabled && (
            <div className="flex items-center gap-3 text-xs text-[#A0A0A0]">
              <ToastMascot mood={phase === 'focus' ? 'focused' : 'sleepy'} size={44} className="text-[#F5F5F5]" />
              <span>{phase === 'focus' ? 'Put the phone face down. Ship something real.' : 'Breathe. Next shift awaits.'}</span>
            </div>
          )}
        </div>

        <div className="relative z-10 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleToggleRun}
            className="min-h-[48px] px-6 rounded-xl border border-[#303030] text-sm font-medium flex items-center gap-2 hover:border-[#F5F5F5]"
          >
            <Pause className="w-4 h-4" strokeWidth={1.75} />
            <span>Pause</span>
          </button>
          <button
            type="button"
            onClick={handleFinishEarly}
            className="min-h-[48px] px-6 rounded-xl bg-[#FFFFFF] text-[#080808] text-sm font-medium flex items-center gap-2"
          >
            <Check className="w-4 h-4" strokeWidth={2} />
            <span>{phase === 'focus' ? 'Complete' : 'End Break'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs text-[var(--text-secondary)]">Deep Work Timer · Wall-clock accurate · Works offline</p>
          <h1 className="font-display text-3xl font-bold tracking-tight">Lock In</h1>
        </div>

        <div className="flex items-center p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
          {(['focus', 'shortBreak', 'longBreak'] as TimerPhase[]).map((p) => (
            <button
              key={p}
              type="button"
              disabled={isRunning}
              onClick={() => handlePhaseChange(p)}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                phase === p
                  ? 'bg-[var(--accent-solid)] text-[var(--accent-text)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {PHASE_META[p].label}
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {justCompletedMsg && (
          <ToastCameo
            mood="celebrating"
            title="Shift recorded"
            message={justCompletedMsg}
            onDismiss={() => setJustCompletedMsg(null)}
          />
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="relative lg:col-span-7 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-6 sm:p-8 flex flex-col justify-between gap-7 overflow-hidden">
          <CelebrationParticles active={celebrating} />

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {phase === 'focus' ? (
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center p-1 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                    {PRESETS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        disabled={isRunning}
                        onClick={() => handleSelectDuration(p)}
                        className={`min-h-[38px] px-3.5 rounded-lg text-xs font-mono-num font-medium transition-colors whitespace-nowrap shrink-0 ${
                          durationMin === p
                            ? 'bg-[var(--accent-solid)] text-[var(--accent-text)]'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {p}m
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 px-2.5 min-h-[46px] rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)]">
                    <input
                      type="number"
                      min={5}
                      max={180}
                      disabled={isRunning}
                      aria-label="Custom minutes"
                      value={customInput}
                      onChange={(e) => {
                        setCustomInput(e.target.value);
                        const parsed = parseInt(e.target.value, 10);
                        if (!Number.isNaN(parsed) && parsed >= 5 && parsed <= 180) {
                          setFocusDurationMin(parsed);
                          setDurationMin(parsed);
                          setSecondsLeft(parsed * 60);
                          setHasStarted(false);
                        }
                      }}
                      className="w-12 bg-transparent text-xs font-mono-num text-center focus:outline-none disabled:opacity-60"
                    />
                    <span className="text-[11px] text-[var(--text-secondary)]">min</span>
                  </div>
                </div>
              ) : (
                <span className="text-xs font-mono-num text-[var(--text-secondary)]">
                  Recovery block · Does not inflate focus score
                </span>
              )}

              <button
                type="button"
                onClick={() => setDistractionFree((v) => !v)}
                className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  distractionFree
                    ? 'border-[var(--text-primary)] bg-[var(--bg-primary)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                <EyeOff className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Focus Veil {distractionFree ? 'On' : 'Off'}</span>
              </button>
            </div>

            {phase === 'focus' && (
              <input
                type="text"
                maxLength={80}
                disabled={isRunning}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="What are you locking in on?"
                className="w-full min-h-[46px] px-4 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--text-primary)] disabled:opacity-70"
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                {soundscape === 'off' ? (
                  <VolumeX className="w-3.5 h-3.5" strokeWidth={1.5} />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[var(--text-primary)]" strokeWidth={1.75} />
                )}
                <span>Ambient synth</span>
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                {SOUNDSCAPES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSoundscape(s.id)}
                    className={`min-h-[34px] px-2.5 rounded-lg border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      soundscape === s.id
                        ? 'border-[var(--text-primary)] bg-[var(--bg-primary)] text-[var(--text-primary)]'
                        : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="py-2 flex flex-col items-center justify-center">
            <div className="relative w-56 h-56 sm:w-64 sm:h-64 flex items-center justify-center">
              {isRunning && !reduceMotion && (
                <div
                  aria-hidden="true"
                  className="breathing-ring absolute inset-2 rounded-full border border-[var(--border-subtle)]"
                />
              )}
              <svg viewBox="0 0 240 240" className="w-full h-full -rotate-90">
                <circle
                  cx="120"
                  cy="120"
                  r={radius}
                  stroke="var(--border-subtle)"
                  strokeWidth="3"
                  fill="none"
                />
                <circle
                  cx="120"
                  cy="120"
                  r={radius}
                  stroke="var(--text-primary)"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className="transition-[stroke-dashoffset] duration-300 ease-linear"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1">
                <span className="font-display text-5xl sm:text-6xl font-bold tracking-tighter font-mono-num leading-none">
                  {formattedTime}
                </span>
                <span className="text-[11px] font-mono-num text-[var(--text-secondary)]">
                  {isRunning ? `${progressPct}% locked in` : PHASE_META[phase].label}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <MagneticButton
              type="button"
              onClick={handleToggleRun}
              className="flex-1 min-h-[52px] rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-sm font-medium flex items-center justify-center gap-2 transition-transform"
            >
              {isRunning ? (
                <>
                  <Pause className="w-4 h-4" strokeWidth={1.75} />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" strokeWidth={1.75} />
                  <span>{hasStarted ? 'Resume' : phase === 'focus' ? 'Start Lock In' : 'Start Break'}</span>
                </>
              )}
            </MagneticButton>

            {isRunning && !veilOpen && (
              <button
                type="button"
                onClick={enterFullscreenVeil}
                aria-label="Enter fullscreen focus veil"
                className="min-h-[52px] min-w-[52px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-primary)] flex items-center justify-center"
              >
                <Maximize2 className="w-4 h-4" strokeWidth={1.5} />
              </button>
            )}

            {hasStarted && (
              <>
                <button
                  type="button"
                  onClick={handleFinishEarly}
                  className="min-h-[52px] px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Square className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>{phase === 'focus' ? 'Log Now' : 'End'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  aria-label="Reset timer"
                  className="min-h-[52px] min-w-[52px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-primary)] flex items-center justify-center"
                >
                  <RotateCcw className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </>
            )}
          </div>
        </section>

        <section className="lg:col-span-5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Session History</h2>
            <span className="text-xs font-mono-num text-[var(--text-secondary)]">
              {sessions.length} logged
            </span>
          </div>

          {sessions.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-6">
              No sessions recorded yet. Lock in for 15 minutes to start your ledger.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {sessions.map((s) => (
                <div key={s.id} className="py-3.5 first:pt-0 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{s.label}</p>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      {s.timestampLabel} · {s.distractionFree ? 'Focus veil' : 'Standard'} ·{' '}
                      {s.status === 'completed' ? 'Completed' : 'Ended early'}
                    </p>
                  </div>
                  <span className="font-mono-num text-sm font-semibold shrink-0">
                    {s.completedMinutes}m
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
