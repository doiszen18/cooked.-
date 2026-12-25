import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, Code2, Flame, Mail, Shield, Sparkles, Users } from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import { normalizeSquadInviteCode } from '../services/firestoreService';
import { MONOCHROME_AVATARS } from '../data/sampleData';
import { Avatar } from './Avatar';
import { MagneticButton, MaskedReveal, useMotionPrefs } from './MotionPrimitives';
import { ToastMascot } from './ToastMascot';

const ONBOARDING_SLIDES = [
  {
    index: '01',
    headline: 'Your academic comeback starts here.',
    body: 'Real coding output, GitHub velocity, and focus sessions turned into one undeniable score.',
    micro: 'The comeback is personal.',
  },
  {
    index: '02',
    headline: 'Less scrolling. More solving.',
    body: 'Track LeetCode, Codeforces, and GitHub alongside the daily minutes lost to Instagram and short video.',
    micro: 'Less brainrot. More brain cells.',
  },
  {
    index: '03',
    headline: 'Compete with your friends.',
    body: 'Claim Head Chef in private squads. Try not to end the week tagged Absolutely Cooked.',
    micro: 'Your flop era ends here.',
  },
];

interface SplashScreenProps {
  onDone: () => void;
}

export function SplashScreen({ onDone }: SplashScreenProps) {
  const { reduceMotion } = useMotionPrefs();

  useEffect(() => {
    const timer = setTimeout(onDone, reduceMotion ? 120 : 1050);
    return () => clearTimeout(timer);
  }, [onDone, reduceMotion]);

  return (
    <div className="relative min-h-dvh bg-[var(--bg-deep)] text-[var(--text-primary)] flex flex-col justify-between p-6 md:p-12 overflow-hidden">
      <div className="film-grain pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
      <div className="relative z-10 flex items-center justify-between">
        <span className="text-xs font-mono-num text-[var(--text-secondary)]">2026</span>
        <button
          type="button"
          onClick={onDone}
          className="min-h-[44px] px-3 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
        >
          Skip
        </button>
      </div>

      <div className="relative z-10 max-w-3xl mx-auto w-full text-center space-y-5">
        <MaskedReveal>
          <h1 className="font-display text-6xl sm:text-8xl font-bold tracking-tighter lowercase">
            cooked.
          </h1>
        </MaskedReveal>

        <motion.div
          initial={reduceMotion ? false : { scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.45, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
          className="h-px w-24 bg-[var(--text-primary)] mx-auto origin-center"
        />

        <motion.p
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="text-sm sm:text-base text-[var(--text-secondary)] tracking-wide"
        >
          lock in or get cooked.
        </motion.p>
      </div>

      <div className="relative z-10 text-center">
        <span className="text-xs text-[var(--text-secondary)]">Initializing kitchen</span>
      </div>
    </div>
  );
}

interface OnboardingScreenProps {
  onComplete: () => void;
}

export function OnboardingScreen({ onComplete }: OnboardingScreenProps) {
  const [step, setStep] = useState(0);
  const { reduceMotion } = useMotionPrefs();
  const slide = ONBOARDING_SLIDES[step];
  const isLast = step === ONBOARDING_SLIDES.length - 1;

  return (
    <div className="relative min-h-dvh bg-[var(--bg-deep)] text-[var(--text-primary)] overflow-hidden">
      <div className="film-grain pointer-events-none absolute inset-0 opacity-50" aria-hidden="true" />
      <div className="relative z-10 min-h-dvh flex flex-col justify-between p-6 md:p-12 max-w-3xl mx-auto w-full">
        <div className="flex items-center justify-between">
          <span className="font-display text-lg font-bold tracking-tight lowercase">cooked.</span>
          <button
            type="button"
            onClick={onComplete}
            className="min-h-[44px] px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors editorial-underline"
          >
            Skip
          </button>
        </div>

        <div className="my-auto py-12">
          <AnimatePresence mode="wait">
            <motion.div
              key={slide.index}
              initial={reduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, y: -12 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6"
            >
              <p className="text-xs font-mono-num text-[var(--text-secondary)]">
                {slide.index} / 03 · {slide.micro}
              </p>
              <h1 className="font-display text-4xl sm:text-6xl font-bold tracking-tight leading-[1.05] text-balance">
                {slide.headline}
              </h1>
              <p className="text-base sm:text-lg text-[var(--text-secondary)] max-w-xl leading-relaxed">
                {slide.body}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="space-y-6">
          <div className="flex items-center gap-2">
            {ONBOARDING_SLIDES.map((s, idx) => (
              <button
                key={s.index}
                type="button"
                aria-label={`Slide ${idx + 1}`}
                onClick={() => setStep(idx)}
                className="py-3 flex-1 group"
              >
                <div
                  className={`h-0.5 w-full transition-colors ${
                    idx <= step ? 'bg-[var(--text-primary)]' : 'bg-[var(--border-subtle)]'
                  }`}
                />
              </button>
            ))}
          </div>

          <MagneticButton
            type="button"
            onClick={() => (isLast ? onComplete() : setStep((s) => s + 1))}
            className="w-full min-h-[52px] rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] font-medium text-sm flex items-center justify-center gap-2 transition-transform"
          >
            <span>{isLast ? 'Enter the Kitchen' : 'Continue'}</span>
            <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
          </MagneticButton>
        </div>
      </div>
    </div>
  );
}

interface AuthScreenProps {
  pendingUser: User | null;
  onDemoMode: () => void;
  onAuthSuccess: () => void;
  onBackToLanding?: () => void;
}

function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  const raw = err instanceof Error ? err.message : 'Authentication failed.';
  if (code === 'auth/operation-not-allowed' || raw.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is disabled in Firebase Console. Use Google sign-in, or enable Email/Password under Authentication > Sign-in method.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Invalid email or password. Try again or reset your password.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Wait a few minutes before trying again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network unavailable. Check your connection and try again.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in window closed before completing.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with that email already exists. Try signing in instead.';
  }
  return raw.replace('Firebase: ', '');
}

export function AuthScreen({ pendingUser, onDemoMode, onAuthSuccess, onBackToLanding }: AuthScreenProps) {
  const { mascotEnabled, reduceMotion } = useMotionPrefs();
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  // Complete Google Sign-In redirect result when returning from redirect flow (e.g. standalone PWA)
  useEffect(() => {
    let active = true;
    getRedirectResult(auth)
      .then((res) => {
        if (active && res?.user) {
          onAuthSuccess();
        }
      })
      .catch((err) => {
        if (active) {
          setError(formatAuthError(err));
        }
      });
    return () => {
      active = false;
    };
  }, [onAuthSuccess]);

  const handleGoogle = async () => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onAuthSuccess();
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        setInfo('Redirecting to Google sign-in...');
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirErr) {
          setError(formatAuthError(redirErr));
        }
      } else {
        setError(formatAuthError(err));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    const trimmedEmail = email.trim();

    if (mode === 'reset') {
      if (!trimmedEmail || !trimmedEmail.includes('@')) {
        setError('Enter a valid email address to send a reset link.');
        return;
      }
      setLoading(true);
      try {
        await sendPasswordResetEmail(auth, trimmedEmail);
        setInfo('If an account exists for that email, a password reset link has been sent.');
      } catch (err) {
        const code = (err as { code?: string })?.code ?? '';
        if (code === 'auth/user-not-found') {
          setInfo('If an account exists for that email, a password reset link has been sent.');
        } else {
          setError(formatAuthError(err));
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!trimmedEmail || password.length < 6) {
      setError('Enter a valid email and a password of at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'signin') {
        const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
        if (!cred.user.emailVerified) {
          setInfo('Check your inbox to verify your email before syncing to cloud.');
        } else {
          onAuthSuccess();
        }
      } else {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        await sendEmailVerification(cred.user);
        setInfo('Account created. Verification email sent — check your inbox.');
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleRefreshVerification = async () => {
    if (!auth.currentUser) return;
    setError('');
    setLoading(true);
    try {
      await reload(auth.currentUser);
      if (auth.currentUser.emailVerified) {
        await auth.currentUser.getIdToken(true);
        onAuthSuccess();
      } else {
        setInfo('Still waiting on email verification. Check spam or use Google sign-in.');
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!pendingUser) return;
    setError('');
    setInfo('');
    setLoading(true);
    try {
      await sendEmailVerification(pendingUser);
      setInfo('Verification email re-sent. Check your inbox.');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-dvh bg-[var(--bg-deep)] text-[var(--text-primary)] overflow-hidden">
      <div className="film-grain pointer-events-none absolute inset-0 opacity-50" aria-hidden="true" />
      <svg
        viewBox="0 0 600 600"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -right-28 w-[440px] h-[440px] text-[var(--border-subtle)] opacity-45"
      >
        <circle cx="300" cy="300" r="240" stroke="currentColor" strokeWidth="1" />
        <circle cx="300" cy="300" r="165" stroke="currentColor" strokeWidth="1" strokeDasharray="4 8" />
        <circle cx="300" cy="300" r="95" stroke="currentColor" strokeWidth="1" />
      </svg>

      <div className="relative z-10 min-h-dvh flex flex-col justify-between p-6 md:p-12 max-w-lg mx-auto w-full">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {onBackToLanding && (
              <button
                type="button"
                onClick={onBackToLanding}
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Story</span>
              </button>
            )}
            <span className="font-display text-lg font-bold tracking-tight lowercase">cooked.</span>
          </div>
          <span className="text-xs font-mono-num text-[var(--text-secondary)]">Open Beta</span>
        </div>

        <div className="my-auto py-8 space-y-6">
          <div className="flex items-end justify-between gap-4">
            <div className="space-y-2">
              <MaskedReveal>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
                  Prove you are not cooked.
                </h1>
              </MaskedReveal>
              <p className="text-sm text-[var(--text-secondary)]">
                Sign in to sync your squad standings, Focus sessions, and connected coding platforms.
              </p>
            </div>
            {mascotEnabled && (
              <ToastMascot mood={loading ? 'focused' : 'idle'} size={52} className="shrink-0 hidden sm:block" />
            )}
          </div>

          {pendingUser && !pendingUser.emailVerified ? (
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 space-y-4"
            >
              <div className="space-y-1">
                <p className="text-sm font-medium">Verify your email to unlock cloud sync</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Signed in as {pendingUser.email}. Click the verification link we sent, then refresh below.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleRefreshVerification}
                  className="flex-1 min-h-[44px] rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-sm font-medium"
                >
                  I verified — continue
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleResendVerification}
                  className="min-h-[44px] px-4 rounded-xl border border-[var(--border-subtle)] text-sm"
                >
                  Resend
                </button>
              </div>
            </motion.div>
          ) : (
            <>
              <MagneticButton
                type="button"
                disabled={loading}
                onClick={handleGoogle}
                className="w-full min-h-[50px] rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-sm font-medium flex items-center justify-center gap-2.5 transition-transform disabled:opacity-50"
              >
                <span>Continue with Google</span>
              </MagneticButton>

              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-[var(--border-subtle)]" />
                <span className="text-xs text-[var(--text-secondary)]">or email</span>
                <div className="h-px flex-1 bg-[var(--border-subtle)]" />
              </div>

              <div className="flex p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setInfo('');
                    setMode('signin');
                  }}
                  className={`flex-1 min-h-[40px] rounded-lg text-xs font-medium transition-colors ${
                    mode === 'signin' || mode === 'reset'
                      ? 'bg-[var(--accent-solid)] text-[var(--accent-text)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Email Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setInfo('');
                    setMode('signup');
                  }}
                  className={`flex-1 min-h-[40px] rounded-lg text-xs font-medium transition-colors ${
                    mode === 'signup'
                      ? 'bg-[var(--accent-solid)] text-[var(--accent-text)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <AnimatePresence mode="wait">
                <motion.form
                  key={mode}
                  initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  onSubmit={handleEmailSubmit}
                  className="space-y-3"
                >
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1.5">
                      Email address
                    </label>
                    <div className="relative">
                      <Mail
                        className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 top-1/2 -translate-y-1/2"
                        strokeWidth={1.5}
                      />
                      <input
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@university.edu"
                        className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--text-primary)]"
                      />
                    </div>
                  </div>
                  {mode !== 'reset' && (
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs text-[var(--text-secondary)]">
                          Password
                        </label>
                        {mode === 'signin' && (
                          <button
                            type="button"
                            onClick={() => {
                              setError('');
                              setInfo('');
                              setMode('reset');
                            }}
                            className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] editorial-underline"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>
                      <input
                        type="password"
                        autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full min-h-[46px] px-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--text-primary)]"
                      />
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[46px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--text-primary)] text-sm font-medium transition-colors disabled:opacity-50"
                  >
                    {loading
                      ? 'Processing...'
                      : mode === 'reset'
                        ? 'Send Password Reset Link'
                        : mode === 'signin'
                          ? 'Sign in with Email'
                          : 'Create Email Account'}
                  </button>
                  {mode === 'reset' && (
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setInfo('');
                        setMode('signin');
                      }}
                      className="w-full min-h-[38px] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      Back to Email Sign In
                    </button>
                  )}
                </motion.form>
              </AnimatePresence>
            </>
          )}

          <AnimatePresence>
            {error && (
              <motion.p
                initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduceMotion ? undefined : { opacity: 0 }}
                className="text-xs text-[var(--text-primary)] border border-[var(--text-primary)] bg-[var(--bg-surface)] rounded-xl p-3"
              >
                {error}
              </motion.p>
            )}
          </AnimatePresence>
          {info && (
            <p className="text-xs text-[var(--text-secondary)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-xl p-3">
              {info}
            </p>
          )}
        </div>

        <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between gap-4">
          <span className="text-xs text-[var(--text-secondary)]">Just inspecting the kitchen?</span>
          <button
            type="button"
            onClick={onDemoMode}
            className="min-h-[44px] px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium hover:border-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
          >
            Preview Sample Kitchen
          </button>
        </div>
      </div>
    </div>
  );
}

export interface ProfileSetupResult {
  username: string;
  displayName: string;
  bio: string;
  avatarUrl: string;
  notifySarcastic: boolean;
  dailyProblemGoal: number;
  dailyFocusGoalMin: number;
  dailyDistractionLimitMin: number;
  starterHandles: {
    github?: string;
    codeforces?: string;
    leetcode?: string;
  };
  privacyPrefs: {
    publicProfile: boolean;
    ghostMode: boolean;
    showUsageToSquad: boolean;
    hideScreenTimeDetails: boolean;
  };
  squadAction?:
    | { mode: 'skip' }
    | { mode: 'create'; name: string; description: string }
    | { mode: 'join'; code: string };
}

interface ProfileSetupScreenProps {
  initialEmail: string;
  initialDisplayName: string;
  initialPhotoUrl: string;
  initialSquadInviteCode?: string;
  onSubmit: (data: ProfileSetupResult) => Promise<void>;
}

const WIZARD_STEPS = [
  { stepNum: 3, key: 'identity', title: 'Claim your handle.', subtitle: 'Step 3 of 9 · Identity' },
  { stepNum: 4, key: 'toast', title: 'Tune your Toast.', subtitle: 'Step 4 of 9 · Mascot & Tone' },
  { stepNum: 5, key: 'goals', title: 'Set daily standards.', subtitle: 'Step 5 of 9 · Learning Goals' },
  { stepNum: 6, key: 'platforms', title: 'Link coding handles.', subtitle: 'Step 6 of 9 · Coding Accounts' },
  { stepNum: 7, key: 'privacy', title: 'Control your footprint.', subtitle: 'Step 7 of 9 · Privacy First' },
  { stepNum: 8, key: 'squad', title: 'Squad up or solo grind.', subtitle: 'Step 8 of 9 · Squad Setup' },
] as const;

export function ProfileSetupScreen({
  initialEmail,
  initialDisplayName,
  initialPhotoUrl,
  initialSquadInviteCode,
  onSubmit,
}: ProfileSetupScreenProps) {
  const { reduceMotion } = useMotionPrefs();
  const defaultHandle = (initialEmail.split('@')[0] || 'coder').replace(/[^a-zA-Z0-9_.\-]/g, '').slice(0, 20);
  const [wizardIdx, setWizardIdx] = useState(0);

  // Step 3: Identity
  const [username, setUsername] = useState(defaultHandle.length >= 2 ? defaultHandle : 'cooker01');
  const [displayName, setDisplayName] = useState(initialDisplayName || defaultHandle || 'Coder');
  const [bio, setBio] = useState('locking in.');
  const [avatarUrl, setAvatarUrl] = useState(
    initialPhotoUrl && (initialPhotoUrl.startsWith('https://') || initialPhotoUrl.startsWith('/src/assets/images/'))
      ? initialPhotoUrl
      : MONOCHROME_AVATARS[0].url
  );

  // Step 4: Toast customization
  const [notifySarcastic, setNotifySarcastic] = useState(true);
  const [previewMood, setPreviewMood] = useState<'idle' | 'focused' | 'celebrating' | 'cooked'>('focused');

  // Step 5: Goals & budget
  const [dailyProblemGoal, setDailyProblemGoal] = useState(3);
  const [dailyFocusGoalMin, setDailyFocusGoalMin] = useState(90);
  const [dailyDistractionLimitMin, setDailyDistractionLimitMin] = useState(60);

  // Step 6: Optional coding handles
  const [githubHandle, setGithubHandle] = useState('');
  const [codeforcesHandle, setCodeforcesHandle] = useState('');
  const [leetcodeHandle, setLeetcodeHandle] = useState('');

  // Step 7: Privacy-first defaults
  const [publicProfile, setPublicProfile] = useState(false);
  const [showUsageToSquad, setShowUsageToSquad] = useState(false);
  const [hideScreenTimeDetails, setHideScreenTimeDetails] = useState(true);

  // Step 8: Squad setup
  const normalizedInitialInvite = initialSquadInviteCode
    ? normalizeSquadInviteCode(initialSquadInviteCode)
    : '';
  const [squadMode, setSquadMode] = useState<'skip' | 'create' | 'join'>(
    normalizedInitialInvite ? 'join' : 'skip'
  );
  const [squadName, setSquadName] = useState('');
  const [squadDescription, setSquadDescription] = useState('no excuses. ship or get cooked.');
  const [squadCode, setSquadCode] = useState(normalizedInitialInvite);

  const [saving, setSaving] = useState(false);
  const [setupError, setSetupError] = useState('');

  const activeStep = WIZARD_STEPS[wizardIdx];
  const isFinalStep = wizardIdx === WIZARD_STEPS.length - 1;

  const validateIdentity = (): boolean => {
    const cleanU = username.trim();
    if (!/^[a-zA-Z0-9_.\-]{2,32}$/.test(cleanU)) {
      setSetupError('Username must be 2-32 characters using letters, numbers, underscores, dots, or hyphens.');
      return false;
    }
    if (!displayName.trim()) {
      setSetupError('Display name is required.');
      return false;
    }
    return true;
  };

  const handleNext = () => {
    setSetupError('');
    if (wizardIdx === 0 && !validateIdentity()) return;
    setWizardIdx((i) => Math.min(WIZARD_STEPS.length - 1, i + 1));
  };

  const handleBack = () => {
    setSetupError('');
    setWizardIdx((i) => Math.max(0, i - 1));
  };

  const submitFinal = async (overrideSquadMode?: 'skip') => {
    setSetupError('');
    if (!validateIdentity()) {
      setWizardIdx(0);
      return;
    }
    const cleanU = username.trim();
    const chosenSquadMode = overrideSquadMode ?? squadMode;
    if (chosenSquadMode === 'create' && !squadName.trim()) {
      setSetupError('Enter a squad name or choose Skip.');
      return;
    }
    if (chosenSquadMode === 'join' && !squadCode.trim()) {
      setSetupError('Enter an invite code or choose Skip.');
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        username: cleanU,
        displayName: displayName.trim(),
        bio: bio.trim(),
        avatarUrl,
        notifySarcastic,
        dailyProblemGoal: Math.max(1, Math.min(50, dailyProblemGoal)),
        dailyFocusGoalMin: Math.max(15, Math.min(480, dailyFocusGoalMin)),
        dailyDistractionLimitMin: Math.max(10, Math.min(600, dailyDistractionLimitMin)),
        starterHandles: {
          github: githubHandle.trim() || undefined,
          codeforces: codeforcesHandle.trim() || undefined,
          leetcode: leetcodeHandle.trim() || undefined,
        },
        privacyPrefs: {
          publicProfile,
          ghostMode: !publicProfile,
          showUsageToSquad,
          hideScreenTimeDetails,
        },
        squadAction:
          chosenSquadMode === 'create'
            ? { mode: 'create', name: squadName.trim(), description: squadDescription.trim() }
            : chosenSquadMode === 'join'
              ? { mode: 'join', code: normalizeSquadInviteCode(squadCode) }
              : { mode: 'skip' },
      });
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : 'Could not complete setup. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFinalStep) {
      handleNext();
      return;
    }
    await submitFinal();
  };

  return (
    <div className="min-h-dvh bg-[var(--bg-primary)] text-[var(--text-primary)] p-6 md:p-12 max-w-xl mx-auto w-full flex flex-col justify-between">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-display text-lg font-bold tracking-tight lowercase">cooked.</span>
            <span className="text-[10px] font-mono-num uppercase tracking-wider px-2 py-0.5 rounded-full border border-[var(--border-subtle)] text-[var(--text-secondary)]">
              Open Beta
            </span>
          </div>
          <span className="text-xs font-mono-num text-[var(--text-secondary)]">{activeStep.subtitle}</span>
        </div>

        <div className="grid grid-cols-6 gap-1.5" aria-hidden="true">
          {WIZARD_STEPS.map((s, idx) => (
            <div
              key={s.key}
              className={`h-0.5 rounded-full transition-colors ${
                idx <= wizardIdx ? 'bg-[var(--text-primary)]' : 'bg-[var(--border-subtle)]'
              }`}
            />
          ))}
        </div>
      </div>

      <form onSubmit={handleFormSubmit} className="my-auto py-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-3xl font-bold tracking-tight">{activeStep.title}</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {wizardIdx === 0 && 'Choose your handle and monochrome portrait. Verified activity starts at zero.'}
            {wizardIdx === 1 && 'Preview Toast and pick how direct your daily kitchen feedback should be.'}
            {wizardIdx === 2 && 'Set personal daily coding and distraction budgets. Editable anytime in Profile.'}
            {wizardIdx === 3 && 'Optionally pull real public stats now. You can verify ownership later inside Platforms.'}
            {wizardIdx === 4 && 'Privacy starts locked down by default. Opt in only to what you want shared.'}
            {wizardIdx === 5 && 'Create a private squad, join via invite code, or head straight into The Kitchen.'}
          </p>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeStep.key}
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="space-y-5"
          >
            {wizardIdx === 0 && (
              <>
                <div className="flex items-center gap-4">
                  <Avatar src={avatarUrl} name={displayName} size="xl" />
                  <div className="space-y-1 min-w-0">
                    <p className="text-sm font-medium truncate">{displayName || 'Your Name'}</p>
                    <p className="text-xs font-mono-num text-[var(--text-secondary)] truncate">
                      @{username || 'handle'}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs text-[var(--text-secondary)]">
                    Select monochrome portrait
                  </label>
                  <div className="flex items-center gap-3 overflow-x-auto pb-1">
                    {MONOCHROME_AVATARS.map((av) => {
                      const selected = avatarUrl === av.url;
                      return (
                        <button
                          key={av.id}
                          type="button"
                          onClick={() => setAvatarUrl(av.url)}
                          className={`relative rounded-full p-0.5 transition-all shrink-0 ${
                            selected ? 'ring-2 ring-[var(--text-primary)]' : 'opacity-65 hover:opacity-100'
                          }`}
                        >
                          <Avatar src={av.url} name={av.label} size="md" />
                          {selected && (
                            <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[var(--accent-solid)] text-[var(--accent-text)] flex items-center justify-center">
                              <Check className="w-2.5 h-2.5" strokeWidth={2.5} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1.5">Username</label>
                    <input
                      type="text"
                      required
                      maxLength={32}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm font-mono-num focus:outline-none focus:border-[var(--text-primary)]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--text-secondary)] mb-1.5">Display name</label>
                    <input
                      type="text"
                      required
                      maxLength={64}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--text-primary)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1.5">Bio</label>
                  <input
                    type="text"
                    maxLength={160}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--text-primary)]"
                  />
                </div>
              </>
            )}

            {wizardIdx === 1 && (
              <>
                <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 flex items-center gap-4">
                  <ToastMascot mood={previewMood} stage={1} size={72} className="shrink-0" />
                  <div className="space-y-2 min-w-0">
                    <p className="text-xs font-mono-num text-[var(--text-secondary)]">
                      Stage 1 · Apprentice Crumb
                    </p>
                    <p className="text-sm leading-relaxed">
                      {notifySarcastic
                        ? '"Cold stove. Open LeetCode or keep pretending that tab is research."'
                        : '"Kitchen ready. Complete one focus block or problem to spark your streak."'}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {(['focused', 'idle', 'celebrating', 'cooked'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setPreviewMood(m)}
                          className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono-num transition-colors ${
                            previewMood === m
                              ? 'border-[var(--text-primary)] bg-[var(--accent-solid)] text-[var(--accent-text)]'
                              : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setNotifySarcastic(true)}
                    className={`p-4 rounded-2xl border text-left transition-colors ${
                      notifySarcastic
                        ? 'border-[var(--text-primary)] bg-[var(--bg-elevated)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    <p className="text-sm font-medium">Sharp Roast Tone</p>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">
                      Dry Gen-Z accountability nudges when doomscrolling climbs.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNotifySarcastic(false)}
                    className={`p-4 rounded-2xl border text-left transition-colors ${
                      !notifySarcastic
                        ? 'border-[var(--text-primary)] bg-[var(--bg-elevated)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                    }`}
                  >
                    <p className="text-sm font-medium">Direct & Minimal</p>
                    <p className="text-xs text-[var(--text-secondary)] mt-1">
                      Pure metrics and calm reminders without sarcasm.
                    </p>
                  </button>
                </div>
              </>
            )}

            {wizardIdx === 2 && (
              <div className="space-y-4 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium flex items-center gap-1.5">
                      <Flame className="w-4 h-4" strokeWidth={1.5} />
                      <span>Daily problems target</span>
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">Used for your personal readiness meter</p>
                  </div>
                  <div className="flex items-center gap-2 font-mono-num">
                    <button
                      type="button"
                      onClick={() => setDailyProblemGoal((g) => Math.max(1, g - 1))}
                      className="w-9 h-9 rounded-lg border border-[var(--border-subtle)]"
                    >
                      -
                    </button>
                    <span className="w-10 text-center text-sm font-semibold">{dailyProblemGoal}</span>
                    <button
                      type="button"
                      onClick={() => setDailyProblemGoal((g) => Math.min(25, g + 1))}
                      className="w-9 h-9 rounded-lg border border-[var(--border-subtle)]"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium">Daily deep focus goal</p>
                    <p className="text-xs text-[var(--text-secondary)]">Target Lock In minutes per day</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {[60, 90, 120, 180].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setDailyFocusGoalMin(mins)}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono-num ${
                          dailyFocusGoalMin === mins
                            ? 'border-[var(--text-primary)] bg-[var(--accent-solid)] text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium">Daily distraction budget</p>
                    <p className="text-xs text-[var(--text-secondary)]">Ceiling before Brainrot Tax kicks in</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {[30, 45, 60, 90].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setDailyDistractionLimitMin(mins)}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono-num ${
                          dailyDistractionLimitMin === mins
                            ? 'border-[var(--text-primary)] bg-[var(--accent-solid)] text-[var(--accent-text)]'
                            : 'border-[var(--border-subtle)] text-[var(--text-secondary)]'
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {wizardIdx === 3 && (
              <div className="space-y-3 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5">
                <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <Code2 className="w-4 h-4" strokeWidth={1.5} />
                  <span>Public usernames only — cooked. never asks for platform passwords or personal API keys.</span>
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">GitHub username (optional)</label>
                  <input
                    type="text"
                    maxLength={64}
                    placeholder="torvalds"
                    value={githubHandle}
                    onChange={(e) => setGithubHandle(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-sm font-mono-num focus:outline-none focus:border-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">Codeforces handle (optional)</label>
                  <input
                    type="text"
                    maxLength={64}
                    placeholder="tourist"
                    value={codeforcesHandle}
                    onChange={(e) => setCodeforcesHandle(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-sm font-mono-num focus:outline-none focus:border-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-secondary)] mb-1">LeetCode username (optional)</label>
                  <input
                    type="text"
                    maxLength={64}
                    placeholder="leetcode_handle"
                    value={leetcodeHandle}
                    onChange={(e) => setLeetcodeHandle(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-sm font-mono-num focus:outline-none focus:border-[var(--text-primary)]"
                  />
                </div>
              </div>
            )}

            {wizardIdx === 4 && (
              <div className="space-y-3 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5">
                <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] pb-1">
                  <Shield className="w-4 h-4" strokeWidth={1.5} />
                  <span>Privacy-first defaults are pre-selected for private beta safety.</span>
                </div>

                <label className="flex items-start justify-between gap-4 py-2 border-t border-[var(--border-subtle)] cursor-pointer">
                  <div>
                    <p className="text-sm font-medium">Appear on Public Rankings</p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Keep off (Ghost Mode) to stay visible only inside private squads.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={publicProfile}
                    onChange={(e) => setPublicProfile(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[var(--text-primary)]"
                  />
                </label>

                <label className="flex items-start justify-between gap-4 py-2 border-t border-[var(--border-subtle)] cursor-pointer">
                  <div>
                    <p className="text-sm font-medium">Share distraction minutes with squads</p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Off by default: squad members see `0m` until you opt in.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={showUsageToSquad}
                    onChange={(e) => setShowUsageToSquad(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[var(--text-primary)]"
                  />
                </label>

                <label className="flex items-start justify-between gap-4 py-2 border-t border-[var(--border-subtle)] cursor-pointer">
                  <div>
                    <p className="text-sm font-medium">Hide individual app breakdown</p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Keeps specific social apps private on your profile card.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={hideScreenTimeDetails}
                    onChange={(e) => setHideScreenTimeDetails(e.target.checked)}
                    className="mt-1 h-4 w-4 accent-[var(--text-primary)]"
                  />
                </label>
              </div>
            )}

            {wizardIdx === 5 && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'skip', label: 'Start Solo' },
                      { id: 'create', label: 'Create Squad' },
                      { id: 'join', label: 'Join Code' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSetupError('');
                        setSquadMode(opt.id);
                      }}
                      className={`min-h-[44px] rounded-xl border text-xs font-medium transition-colors ${
                        squadMode === opt.id
                          ? 'border-[var(--text-primary)] bg-[var(--accent-solid)] text-[var(--accent-text)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {squadMode === 'skip' && (
                  <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5 flex items-center gap-3 text-xs text-[var(--text-secondary)]">
                    <Users className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                    <span>You can create or join an invite-only squad anytime from the Squads tab.</span>
                  </div>
                )}

                {squadMode === 'create' && (
                  <div className="space-y-3 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5">
                    <div>
                      <label className="block text-xs text-[var(--text-secondary)] mb-1">Squad name</label>
                      <input
                        type="text"
                        maxLength={64}
                        placeholder="late night compilers"
                        value={squadName}
                        onChange={(e) => setSquadName(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--text-primary)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[var(--text-secondary)] mb-1">Description</label>
                      <input
                        type="text"
                        maxLength={160}
                        value={squadDescription}
                        onChange={(e) => setSquadDescription(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-sm focus:outline-none focus:border-[var(--text-primary)]"
                      />
                    </div>
                  </div>
                )}

                {squadMode === 'join' && (
                  <div className="space-y-3 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-2xl p-5">
                    <div>
                      <label className="block text-xs text-[var(--text-secondary)] mb-1">Invite code</label>
                      <input
                        type="text"
                        maxLength={160}
                        placeholder="COOK4A9X or paste invite link"
                        value={squadCode}
                        onChange={(e) => setSquadCode(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-primary)] border border-[var(--border-subtle)] text-sm font-mono-num focus:outline-none focus:border-[var(--text-primary)]"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {setupError && (
          <p className="text-xs text-[var(--text-primary)] border border-[var(--text-primary)] bg-[var(--bg-surface)] rounded-xl p-3">
            {setupError}
          </p>
        )}

        <div className="flex items-center gap-2 pt-2">
          {wizardIdx > 0 && (
            <button
              type="button"
              disabled={saving}
              onClick={handleBack}
              className="min-h-[50px] px-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-sm flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
              <span>Back</span>
            </button>
          )}

          {wizardIdx > 0 && !isFinalStep && (
            <button
              type="button"
              disabled={saving}
              onClick={handleNext}
              className="min-h-[50px] px-4 rounded-xl border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Skip
            </button>
          )}

          {isFinalStep && squadMode !== 'skip' && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void submitFinal('skip')}
              className="min-h-[50px] px-4 rounded-xl border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Skip
            </button>
          )}

          <button
            type="submit"
            disabled={saving}
            className="flex-1 min-h-[50px] rounded-xl bg-[var(--accent-solid)] text-[var(--accent-text)] text-sm font-medium flex items-center justify-center gap-2 active:scale-[0.98] transition-transform disabled:opacity-50"
          >
            {isFinalStep ? (
              <>
                <Sparkles className="w-4 h-4" strokeWidth={1.5} />
                <span>{saving ? 'Preparing The Kitchen...' : 'Enter Dashboard'}</span>
              </>
            ) : (
              <>
                <span>Continue</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
              </>
            )}
          </button>
        </div>
      </form>

      <div className="text-xs text-[var(--text-secondary)]">
        Private email stays hidden from squads and public rankings. Zero fake stats seeded.
      </div>
    </div>
  );
}
