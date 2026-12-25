import { motion } from 'motion/react';
import { X } from 'lucide-react';
import type { ToastMood, ToastStage } from '../types';
import { useMotionPrefs } from './MotionPrimitives';

interface ToastMascotProps {
  mood?: ToastMood;
  stage?: ToastStage;
  size?: number;
  className?: string;
}

export function ToastMascot({
  mood = 'idle',
  stage = 1,
  size = 64,
  className = '',
}: ToastMascotProps) {
  const { reduceMotion } = useMotionPrefs();

  const bodyMotion = reduceMotion
    ? undefined
    : mood === 'celebrating'
      ? { y: [0, -5, 0], rotate: [0, -2, 2, 0] }
      : mood === 'cooked'
        ? { x: [0, -1.5, 1.5, 0] }
        : mood === 'sleepy'
          ? { y: [0, 1.5, 0] }
          : { y: [0, -2, 0] };

  const bodyTransition = reduceMotion
    ? undefined
    : {
        duration: mood === 'celebrating' ? 1.1 : mood === 'cooked' ? 0.65 : 3.2,
        repeat: Infinity,
        ease: 'easeInOut' as const,
      };

  const showToque = mood === 'headchef' || stage === 4;

  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={`Toast mascot stage ${stage} (${mood})`}
      animate={bodyMotion}
      transition={bodyTransition}
      className={className}
    >
      {/* Stage 3 & 4 Aura Ring */}
      {stage >= 3 && (
        <motion.circle
          cx="40"
          cy="43"
          r="34"
          stroke="currentColor"
          strokeWidth="0.9"
          strokeDasharray="3 4"
          opacity={stage === 4 ? 0.42 : 0.25}
          animate={reduceMotion ? undefined : { rotate: 360 }}
          transition={{ duration: 24, repeat: Infinity, ease: 'linear' }}
          style={{ transformOrigin: '40px 43px' }}
        />
      )}
      {stage === 4 && (
        <circle
          cx="40"
          cy="43"
          r="38"
          stroke="currentColor"
          strokeWidth="0.7"
          opacity="0.18"
        />
      )}

      {/* Head Chef Toque (Stage 4 or headchef mood) */}
      {showToque && (
        <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path
            d="M27 21C22 21 20 15 24 12C26 9 32 10 34 8C37 5 43 5 46 8C48 10 54 9 56 12C60 15 58 21 53 21Z"
            fill="var(--bg-primary)"
          />
          <line x1="28" y1="21" x2="52" y2="21" />
        </g>
      )}

      {/* Heat waves when cooked */}
      {mood === 'cooked' && (
        <g stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.7">
          <motion.path
            d="M27 16C25 12 29 9 27 5"
            animate={reduceMotion ? undefined : { y: [0, -2, 0], opacity: [0.4, 0.9, 0.4] }}
            transition={{ duration: 1.4, repeat: Infinity }}
          />
          <motion.path
            d="M40 14C38 10 42 7 40 3"
            animate={reduceMotion ? undefined : { y: [0, -3, 0], opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 1.4, delay: 0.2, repeat: Infinity }}
          />
          <motion.path
            d="M53 16C51 12 55 9 53 5"
            animate={reduceMotion ? undefined : { y: [0, -2, 0], opacity: [0.4, 0.9, 0.4] }}
            transition={{ duration: 1.4, delay: 0.4, repeat: Infinity }}
          />
        </g>
      )}

      {/* Sleepy Zs */}
      {mood === 'sleepy' && (
        <g stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.8">
          <path d="M56 17H62L56 23H62" />
          <path d="M64 10H68L64 14H68" />
        </g>
      )}

      {/* Confused ? */}
      {mood === 'confused' && (
        <path
          d="M61 15C61 12.5 65 12.5 65 15C65 17 63 17.5 63 19.5M63 22.5H63.1"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}

      {/* Outer Toast Silhouette (Stage 0 = soft dashed raw dough) */}
      <path
        d="M20 33C17 24 26 19 40 19C54 19 63 24 60 33V60C60 63.5 57 66 53.5 66H26.5C23 66 20 63.5 20 60V33Z"
        fill="var(--bg-primary)"
        stroke="currentColor"
        strokeWidth={stage === 0 ? '2' : '2.4'}
        strokeDasharray={stage === 0 ? '4 2.5' : undefined}
        strokeLinejoin="round"
        opacity={stage === 0 ? 0.78 : 1}
      />

      {/* Inner Crumb Border (Stage >= 1) */}
      {stage >= 1 && (
        <path
          d="M24.5 34C22.5 27.5 29 23.5 40 23.5C51 23.5 57.5 27.5 55.5 34V59C55.5 60.5 54.2 61.5 52.8 61.5H27.2C25.8 61.5 24.5 60.5 24.5 59V34Z"
          stroke="currentColor"
          strokeWidth="1.2"
          opacity={stage >= 2 ? 0.36 : 0.25}
        />
      )}

      {/* Stage 2+ Line-Cook Headband */}
      {stage >= 2 && stage < 4 && mood !== 'headchef' && (
        <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M21 29.5H59" />
          <path d="M59 29.5L64 26" />
          <path d="M59 29.5L64.5 31.5" />
        </g>
      )}

      {/* Stage 3+ Sous/Head Chef Apron Lapels */}
      {stage >= 3 && (
        <g stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.65">
          <path d="M29 55L40 64L51 55" />
          <line x1="40" y1="64" x2="40" y2="66" />
        </g>
      )}

      {/* Arms */}
      {mood === 'celebrating' || showToque ? (
        <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M20 45L11 35" />
          <path d="M60 45L69 35" />
        </g>
      ) : (
        <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <path d="M20 48L13 53" />
          <path d="M60 48L67 53" />
        </g>
      )}

      {/* Eyes & Expressions */}
      {mood === 'idle' && (
        <g>
          <circle cx="33" cy="40" r="2.2" fill="currentColor" />
          <circle cx="47" cy="40" r="2.2" fill="currentColor" />
          <path d="M36 48C38.5 50 41.5 50 44 48" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {mood === 'focused' && (
        <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <line x1="27" y1="35" x2="36" y2="37" />
          <line x1="53" y1="35" x2="44" y2="37" />
          <rect x="29" y="38.5" width="7" height="4.5" rx="1.5" fill="currentColor" />
          <rect x="44" y="38.5" width="7" height="4.5" rx="1.5" fill="currentColor" />
          <line x1="36" y1="40.5" x2="44" y2="40.5" strokeWidth="1.6" />
          <line x1="37" y1="49" x2="43" y2="49" />
        </g>
      )}

      {mood === 'celebrating' && (
        <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M30 41C31 38 35 38 36 41" />
          <path d="M44 41C45 38 49 38 50 41" />
          <path d="M34 47C36.5 52 43.5 52 46 47Z" fill="currentColor" />
        </g>
      )}

      {mood === 'headchef' && (
        <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <circle cx="33" cy="40" r="2.2" fill="currentColor" />
          <circle cx="47" cy="40" r="2.2" fill="currentColor" />
          <path d="M34 47.5C37 51.5 43 51.5 46 47.5" />
        </g>
      )}

      {mood === 'confused' && (
        <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="33" cy="40" r="2.5" />
          <circle cx="47" cy="40" r="1.5" fill="currentColor" />
          <line x1="30" y1="34" x2="35" y2="33" />
          <path d="M36 49C38 47.5 42 47.5 44 49" />
        </g>
      )}

      {mood === 'sleepy' && (
        <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M29 41C31 43 35 43 37 41" />
          <path d="M43 41C45 43 49 43 51 41" />
          <circle cx="40" cy="49" r="2.2" />
        </g>
      )}

      {mood === 'cooked' && (
        <g stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
          <path d="M30 38L36 43M36 38L30 43" />
          <path d="M44 38L50 43M50 38L44 43" />
          <path d="M34 49C36 47 38 51 40 49C42 47 44 51 46 49" />
        </g>
      )}
    </motion.svg>
  );
}

export function ToastCameo({
  mood,
  stage = 1,
  title,
  message,
  actionLabel,
  onAction,
  onDismiss,
}: {
  mood: ToastMood;
  stage?: ToastStage;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
}) {
  const { mascotEnabled, reduceMotion } = useMotionPrefs();
  if (!mascotEnabled) return null;

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-4 flex items-center justify-between gap-4"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <ToastMascot mood={mood} stage={stage} size={48} className="shrink-0 text-[var(--text-primary)]" />
        <div className="min-w-0">
          <p className="text-xs font-mono-num text-[var(--text-primary)] font-semibold truncate">{title}</p>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{message}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="min-h-[36px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--text-primary)] text-xs font-medium whitespace-nowrap transition-colors"
          >
            {actionLabel}
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Hide Toast"
            className="min-h-[36px] min-w-[36px] rounded-lg border border-[var(--border-subtle)] flex items-center justify-center shrink-0 hover:border-[var(--text-primary)] transition-colors"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        )}
      </div>
    </motion.div>
  );
}
