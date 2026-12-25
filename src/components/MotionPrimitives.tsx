import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import { motion, MotionConfig } from 'motion/react';

interface MotionPrefsContextValue {
  lowMotion: boolean;
  setLowMotion: (next: boolean) => void;
  mascotEnabled: boolean;
  setMascotEnabled: (next: boolean) => void;
  systemReduced: boolean;
  reduceMotion: boolean;
}

const MotionPrefsContext = createContext<MotionPrefsContextValue>({
  lowMotion: false,
  setLowMotion: () => {},
  mascotEnabled: true,
  setMascotEnabled: () => {},
  systemReduced: false,
  reduceMotion: false,
});

export function useMotionPrefs() {
  return useContext(MotionPrefsContext);
}

export function triggerHaptic(pattern: number | number[] = 8) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported environments
  }
}

export function MotionPrefsProvider({ children }: { children: ReactNode }) {
  const [lowMotion, setLowMotionState] = useState<boolean>(() => {
    try {
      return localStorage.getItem('cooked_low_motion') === '1';
    } catch {
      return false;
    }
  });

  const [mascotEnabled, setMascotEnabledState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('cooked_mascot');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });

  const [systemReduced, setSystemReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (ev: MediaQueryListEvent) => setSystemReduced(ev.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('low-motion', lowMotion);
    try {
      localStorage.setItem('cooked_low_motion', lowMotion ? '1' : '0');
    } catch {
      // Ignore storage failures
    }
  }, [lowMotion]);

  const setLowMotion = useCallback((next: boolean) => setLowMotionState(next), []);
  const setMascotEnabled = useCallback((next: boolean) => {
    setMascotEnabledState(next);
    try {
      localStorage.setItem('cooked_mascot', next ? '1' : '0');
    } catch {
      // Ignore
    }
  }, []);

  const reduceMotion = lowMotion || systemReduced;

  const value = useMemo(
    () => ({
      lowMotion,
      setLowMotion,
      mascotEnabled,
      setMascotEnabled,
      systemReduced,
      reduceMotion,
    }),
    [lowMotion, setLowMotion, mascotEnabled, setMascotEnabled, systemReduced, reduceMotion]
  );

  return (
    <MotionPrefsContext.Provider value={value}>
      <MotionConfig reducedMotion={lowMotion ? 'always' : 'user'}>{children}</MotionConfig>
    </MotionPrefsContext.Provider>
  );
}

interface MagneticButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  strength?: number;
  haptic?: boolean;
}

export function MagneticButton({
  children,
  className = '',
  strength = 0.22,
  haptic = true,
  onClick,
  onPointerMove,
  onPointerLeave,
  ...rest
}: MagneticButtonProps) {
  const { reduceMotion } = useMotionPrefs();
  const ref = useRef<HTMLButtonElement | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const handleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    onPointerMove?.(e);
    if (reduceMotion || e.pointerType !== 'mouse' || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const relX = (e.clientX - rect.left - rect.width / 2) * strength;
    const relY = (e.clientY - rect.top - rect.height / 2) * strength;
    setOffset({
      x: Math.max(-7, Math.min(7, relX)),
      y: Math.max(-5, Math.min(5, relY)),
    });
  };

  const handleLeave = (e: React.PointerEvent<HTMLButtonElement>) => {
    onPointerLeave?.(e);
    if (offset.x !== 0 || offset.y !== 0) {
      setOffset({ x: 0, y: 0 });
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (haptic && !reduceMotion) triggerHaptic(8);
    onClick?.(e);
  };

  return (
    <button
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      onClick={handleClick}
      style={
        reduceMotion
          ? undefined
          : {
              transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
              transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
            }
      }
      className={`active:scale-[0.98] ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function MaskedReveal({
  children,
  delay = 0,
  className = '',
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const { reduceMotion } = useMotionPrefs();
  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }
  return (
    <div className={`overflow-hidden ${className}`}>
      <motion.div
        initial={{ y: '100%', opacity: 0 }}
        animate={{ y: '0%', opacity: 1 }}
        transition={{ duration: 0.48, delay, ease: [0.16, 1, 0.3, 1] }}
      >
        {children}
      </motion.div>
    </div>
  );
}

export function AnimatedToggle({
  checked,
  onToggle,
  label,
}: {
  checked: boolean;
  onToggle: () => void;
  label?: string;
}) {
  const { reduceMotion } = useMotionPrefs();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => {
        if (!reduceMotion) triggerHaptic(6);
        onToggle();
      }}
      className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
        checked ? 'bg-[var(--accent-solid)]' : 'bg-[var(--bg-primary)] border border-[var(--border-subtle)]'
      }`}
    >
      <motion.span
        layout={!reduceMotion}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        className={`block w-5 h-5 rounded-full ${
          checked ? 'ml-auto bg-[var(--accent-text)]' : 'mr-auto bg-[var(--text-secondary)]'
        }`}
      />
    </button>
  );
}

export function SkeletonBlock({ className = '' }: { className?: string }) {
  const { reduceMotion } = useMotionPrefs();
  return (
    <div
      aria-hidden="true"
      className={`rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] ${
        reduceMotion ? '' : 'animate-pulse'
      } ${className}`}
    />
  );
}

const PARTICLE_VECTORS = [
  { x: -64, y: -56, r: -24, s: 1 },
  { x: 58, y: -62, r: 30, s: 0.85 },
  { x: -82, y: -12, r: -45, s: 0.7 },
  { x: 84, y: -18, r: 42, s: 0.9 },
  { x: -46, y: 52, r: 18, s: 0.8 },
  { x: 52, y: 48, r: -16, s: 0.75 },
  { x: 0, y: -84, r: 0, s: 1 },
  { x: -24, y: -74, r: 15, s: 0.65 },
  { x: 26, y: -72, r: -20, s: 0.65 },
];

export function CelebrationParticles({ active }: { active: boolean }) {
  const { reduceMotion } = useMotionPrefs();
  if (!active || reduceMotion) return null;

  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden" aria-hidden="true">
      {PARTICLE_VECTORS.map((vec, i) => (
        <motion.span
          key={i}
          initial={{ opacity: 0.95, x: 0, y: 0, scale: 0.4, rotate: 0 }}
          animate={{ opacity: 0, x: vec.x, y: vec.y, scale: vec.s, rotate: vec.r }}
          transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
          className={`absolute block ${
            i % 2 === 0
              ? 'w-2 h-2 bg-[var(--text-primary)]'
              : 'w-2.5 h-0.5 bg-[var(--text-secondary)]'
          }`}
        />
      ))}
    </div>
  );
}
