import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowDown, ArrowRight, Check, Lock, Sparkles } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { LegalPageId, ToastMood } from '../types';
import { MagneticButton, useMotionPrefs } from './MotionPrimitives';
import { PWAInstallButton } from './PWAControls';
import { ToastMascot } from './ToastMascot';

gsap.registerPlugin(ScrollTrigger);

interface LandingPageProps {
  onEnterKitchen: () => void;
  onPreviewSample: () => void;
  onOpenLegal?: (page: LegalPageId) => void;
}

const DEVICE_SCREENS = [
  {
    id: 'meter',
    label: 'Cooked Meter',
    kicker: 'Sample kitchen preview · Live calculation',
    headline: '842',
    sub: 'Head Chef Energy · 61% Coding / 39% Control',
    rows: [
      { left: 'Coding Output', right: '910 pts' },
      { left: 'Scroll Control', right: '760 pts' },
      { left: 'Verified Platform XP', right: '420 XP' },
    ],
  },
  {
    id: 'chain',
    label: 'Food Chain',
    kicker: 'Sample kitchen preview · Squad ranking',
    headline: '#01 Head Chef',
    sub: 'Rankings update cleanly from verified activity',
    rows: [
      { left: '01 · @mira.sh (Head Chef)', right: '964' },
      { left: '02 · @kael.dev', right: '842' },
      { left: '04 · @noor_404 (Absolutely Cooked)', right: '482' },
    ],
  },
  {
    id: 'receipts',
    label: 'Receipts',
    kicker: 'Sample kitchen preview · Deduplicated ledger',
    headline: '3 Live APIs',
    sub: 'Bio-verified ownership unlocks competitive XP',
    rows: [
      { left: 'GitHub · 7d eligible events', right: '14 commits' },
      { left: 'Codeforces · Unique ACs', right: '1,428 rating' },
      { left: 'LeetCode · E 60 / M 141 / H 52', right: '253 solved' },
    ],
  },
  {
    id: 'lockin',
    label: 'Lock In',
    kicker: 'Sample kitchen preview · Deep focus',
    headline: '49:12',
    sub: 'Timestamp-accurate even in background tabs',
    rows: [
      { left: 'Session', right: 'DP & Graphs' },
      { left: 'Phase', right: 'Focus · 50m' },
      { left: 'Focus Veil', right: 'Active' },
    ],
  },
];

const COMEBACK_STEPS = [
  {
    num: '01',
    title: 'Comeback Arc',
    copy: 'Turn zero-commit weeks into measurable daily momentum with real streak recovery.',
  },
  {
    num: '02',
    title: 'DSA Roadmap',
    copy: 'Track core topic mastery from sliding windows to dynamic programming.',
  },
  {
    num: '03',
    title: 'Brainrot Tax',
    copy: 'Exceed your scroll cap and automatically owe matching deep-focus minutes.',
  },
  {
    num: '04',
    title: 'Lock In Together',
    copy: 'Start silent study shifts and log check-ins directly to your private squad.',
  },
];

const RECEIPT_EVENTS = [
  { time: '09:15', platform: 'Lock In', detail: '50m distraction-free algorithms session completed', delta: '+55 Coding' },
  { time: '14:08', platform: 'LeetCode', detail: '3 Medium DP problems synced via GraphQL', delta: '+60 XP' },
  { time: '18:42', platform: 'GitHub', detail: '4 commits pushed to distributed-kv (bio verified)', delta: '+60 XP' },
  { time: '21:10', platform: 'Control', detail: 'Stayed 14m under daily scroll budget', delta: '+910 Control' },
];

const TOAST_MOOD_CYCLE: ToastMood[] = ['idle', 'focused', 'celebrating', 'headchef', 'cooked'];

export function LandingPage({ onEnterKitchen, onPreviewSample, onOpenLegal }: LandingPageProps) {
  const { lowMotion, setLowMotion, mascotEnabled, reduceMotion } = useMotionPrefs();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const bgShapeRef = useRef<HTMLDivElement | null>(null);
  const fgLayerRef = useRef<HTMLDivElement | null>(null);

  const [introVisible, setIntroVisible] = useState(!reduceMotion);
  const [introPct, setIntroPct] = useState(0);
  const [activeDeviceIdx, setActiveDeviceIdx] = useState(0);
  const [toastMoodIdx, setToastMoodIdx] = useState(0);

  // Brief non-blocking opening sequence
  useEffect(() => {
    if (reduceMotion) {
      setIntroVisible(false);
      return;
    }

    let rafId = 0;
    const start = performance.now();
    const duration = 680;
    let fontsDone = false;
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        fontsDone = true;
      });
    } else {
      fontsDone = true;
    }

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      const pct = Math.min(100, Math.round(t * 100));
      setIntroPct(pct);
      if (t < 1 || (!fontsDone && elapsed < 1100)) {
        rafId = requestAnimationFrame(tick);
      } else {
        setIntroVisible(false);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [reduceMotion]);

  // GSAP ScrollTrigger sequences & desktop pointer parallax with strict cleanup
  useEffect(() => {
    if (reduceMotion || !rootRef.current) return;

    const ctx = gsap.context(() => {
      // Hero parallax layers
      if (bgShapeRef.current) {
        gsap.to(bgShapeRef.current, {
          yPercent: 24,
          ease: 'none',
          scrollTrigger: {
            trigger: '.hero-stage',
            start: 'top top',
            end: 'bottom top',
            scrub: true,
          },
        });
      }

      if (fgLayerRef.current) {
        gsap.to(fgLayerRef.current, {
          yPercent: -14,
          ease: 'none',
          scrollTrigger: {
            trigger: '.hero-stage',
            start: 'top top',
            end: 'bottom top',
            scrub: true,
          },
        });
      }

      // Chapter 01 floating notifications scatter & fade on scroll
      gsap.utils.toArray<HTMLElement>('.notif-float').forEach((el, idx) => {
        const dir = idx % 2 === 0 ? -1 : 1;
        gsap.fromTo(
          el,
          { opacity: 0.25, y: 40, x: dir * 18 },
          {
            opacity: 0.95,
            y: -30 - idx * 14,
            x: dir * (12 + idx * 8),
            ease: 'none',
            scrollTrigger: {
              trigger: '.chapter-problem',
              start: 'top 80%',
              end: 'bottom 25%',
              scrub: 0.6,
            },
          }
        );
      });

      // Generic reveal-up sections
      gsap.utils.toArray<HTMLElement>('.reveal-line').forEach((el) => {
        gsap.from(el, {
          y: 36,
          opacity: 0,
          duration: 0.75,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: el,
            start: 'top 86%',
            once: true,
          },
        });
      });

      // Chapter 03 device mockup entrance & step trigger
      gsap.from('.device-mockup-frame', {
        y: 56,
        scale: 0.95,
        opacity: 0,
        duration: 0.85,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.chapter-meet',
          start: 'top 78%',
          once: true,
        },
      });

      // Chapter 04 opposite sides head-to-head
      gsap.from('.rival-left', {
        x: -70,
        opacity: 0,
        duration: 0.8,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.chapter-competition',
          start: 'top 75%',
          once: true,
        },
      });
      gsap.from('.rival-right', {
        x: 70,
        opacity: 0,
        duration: 0.8,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.chapter-competition',
          start: 'top 75%',
          once: true,
        },
      });
      gsap.from('.rival-vs', {
        scale: 0.65,
        opacity: 0,
        duration: 0.65,
        delay: 0.12,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.chapter-competition',
          start: 'top 75%',
          once: true,
        },
      });

      // Chapter 05 comeback timeline steps
      gsap.utils.toArray<HTMLElement>('.comeback-step').forEach((el, idx) => {
        gsap.from(el, {
          x: -24,
          opacity: 0,
          duration: 0.6,
          delay: idx * 0.08,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: '.chapter-comeback',
            start: 'top 74%',
            once: true,
          },
        });
      });

      // Chapter 06 sequential receipts
      gsap.utils.toArray<HTMLElement>('.receipt-row').forEach((el, idx) => {
        gsap.from(el, {
          y: 22,
          opacity: 0,
          duration: 0.55,
          delay: idx * 0.1,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: '.chapter-receipts',
            start: 'top 76%',
            once: true,
          },
        });
      });
    }, rootRef);

    return () => ctx.revert();
  }, [reduceMotion]);

  // Subtle desktop cursor-responsive layer on hero
  const handleHeroPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (reduceMotion || e.pointerType !== 'mouse' || !bgShapeRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    gsap.to(bgShapeRef.current, {
      x: nx * -26,
      y: ny * -18,
      duration: 0.6,
      ease: 'power2.out',
      overwrite: 'auto',
    });
  };

  const activeScreen = DEVICE_SCREENS[activeDeviceIdx];
  const currentToastMood = TOAST_MOOD_CYCLE[toastMoodIdx % TOAST_MOOD_CYCLE.length];

  return (
    <div ref={rootRef} className="min-h-dvh bg-[#080808] text-[#F5F5F5] relative selection:bg-[#FFFFFF] selection:text-[#080808]">
      {/* Subtle monochrome film grain overlay */}
      <div className="film-grain pointer-events-none fixed inset-0 z-30 opacity-45" aria-hidden="true" />

      {/* Brief Opening Sequence */}
      <AnimatePresence>
        {introVisible && (
          <motion.div
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-0 z-50 bg-[#080808] text-[#F5F5F5] flex flex-col justify-between p-6 md:p-12"
          >
            <div className="flex items-center justify-between text-xs font-mono-num text-[#A0A0A0]">
              <span>cooked.</span>
              <button
                type="button"
                onClick={() => setIntroVisible(false)}
                className="min-h-[44px] px-3 hover:text-[#FFFFFF] transition-colors"
              >
                Skip
              </button>
            </div>
            <div className="max-w-4xl mx-auto w-full text-center space-y-4">
              <div className="overflow-hidden">
                <motion.p
                  initial={{ y: '100%' }}
                  animate={{ y: '0%' }}
                  transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                  className="font-display text-6xl sm:text-8xl font-bold tracking-tighter lowercase"
                >
                  cooked.
                </motion.p>
              </div>
              <p className="font-mono-num text-xs text-[#A0A0A0] tabular-nums">
                {String(introPct).padStart(2, '0')}%
              </p>
            </div>
            <div className="text-center text-xs text-[#505050]">lock in or get cooked.</div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-40 bg-[#080808]/90 backdrop-blur-sm border-b border-[#191919]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="font-display text-xl font-bold tracking-tight lowercase text-[#FFFFFF] whitespace-nowrap shrink-0">
            cooked.
          </a>

          <nav aria-label="Story navigation" className="hidden md:flex items-center gap-7 text-xs font-medium text-[#A0A0A0]">
            <a href="#problem" className="editorial-underline hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0">
              The Problem
            </a>
            <a href="#reality" className="editorial-underline hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0">
              Reality Check
            </a>
            <a href="#meet" className="editorial-underline hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0">
              Meet Cooked
            </a>
            <a href="#receipts" className="editorial-underline hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0">
              The Receipts
            </a>
          </nav>

          <div className="shrink-0">
            <MagneticButton
              type="button"
              onClick={onEnterKitchen}
              className="min-h-[42px] px-5 rounded-lg bg-[#FFFFFF] text-[#080808] text-xs font-semibold hover:bg-[#F5F5F5] transition-colors whitespace-nowrap shrink-0"
            >
              Enter the Kitchen
            </MagneticButton>
          </div>
        </div>
      </header>

      {/* HERO SECTION */}
      <section
        id="top"
        onPointerMove={handleHeroPointerMove}
        className="hero-stage relative min-h-[calc(100dvh-64px)] flex flex-col justify-between px-5 sm:px-8 py-12 md:py-16 overflow-hidden border-b border-[#191919]"
      >
        {/* Parallax Depth Layer: Abstract Monochrome Geometric Monoliths */}
        <div
          ref={bgShapeRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
        >
          <svg
            viewBox="0 0 1200 720"
            className="w-[1150px] max-w-none h-auto opacity-30 text-[#505050]"
            fill="none"
          >
            <circle cx="600" cy="360" r="290" stroke="currentColor" strokeWidth="1" />
            <circle cx="600" cy="360" r="190" stroke="currentColor" strokeWidth="1" strokeDasharray="4 6" />
            <line x1="120" y1="360" x2="1080" y2="360" stroke="currentColor" strokeWidth="0.75" />
            <line x1="600" y1="40" x2="600" y2="680" stroke="currentColor" strokeWidth="0.75" />
            <rect x="410" y="170" width="380" height="380" stroke="currentColor" strokeWidth="0.8" transform="rotate(14 600 360)" />
          </svg>
        </div>

        <div className="relative z-10 max-w-7xl mx-auto w-full flex items-center justify-between text-xs font-mono-num text-[#A0A0A0]">
          <span>Competitive Social Productivity</span>
          <button
            type="button"
            onClick={onEnterKitchen}
            className="editorial-underline hover:text-[#FFFFFF] transition-colors min-h-[36px]"
          >
            Skip to Sign In
          </button>
        </div>

        <div ref={fgLayerRef} className="relative z-10 max-w-7xl mx-auto w-full my-auto py-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-9 space-y-6">
              <div className="overflow-hidden">
                <h1 className="font-display text-[clamp(4.4rem,16vw,12rem)] font-bold tracking-tighter leading-[0.88] lowercase text-[#FFFFFF]">
                  cooked.
                </h1>
              </div>
              <p className="font-display text-2xl sm:text-4xl font-medium tracking-tight text-[#A0A0A0] text-balance">
                lock in or get cooked.
              </p>
            </div>

            <div className="lg:col-span-3 flex flex-col items-start lg:items-end gap-4">
              {mascotEnabled && (
                <button
                  type="button"
                  onClick={() => setToastMoodIdx((i) => i + 1)}
                  title="Tap Toast to switch mood"
                  className="group flex items-center gap-3 p-3 rounded-xl border border-[#242424] bg-[#111111] hover:border-[#505050] transition-colors text-left"
                >
                  <ToastMascot mood={currentToastMood} size={46} className="text-[#F5F5F5]" />
                  <div>
                    <p className="text-xs font-semibold text-[#F5F5F5]">Toast</p>
                    <p className="text-[11px] font-mono-num text-[#A0A0A0] capitalize">{currentToastMood}</p>
                  </div>
                </button>
              )}

              <MagneticButton
                type="button"
                onClick={onEnterKitchen}
                className="w-full sm:w-auto min-h-[54px] px-7 rounded-xl bg-[#FFFFFF] text-[#080808] text-sm font-semibold flex items-center justify-center gap-2.5"
              >
                <span>enter the kitchen.</span>
                <ArrowRight className="w-4 h-4" strokeWidth={2} />
              </MagneticButton>
            </div>
          </div>
        </div>

        <div className="relative z-10 max-w-7xl mx-auto w-full flex items-center justify-between text-xs text-[#A0A0A0]">
          <a href="#problem" className="inline-flex items-center gap-2 hover:text-[#FFFFFF] transition-colors min-h-[44px]">
            <ArrowDown className={`w-3.5 h-3.5 ${reduceMotion ? '' : 'animate-bounce'}`} strokeWidth={1.75} />
            <span>Scroll the story</span>
          </a>
          <button
            type="button"
            onClick={onPreviewSample}
            className="editorial-underline hover:text-[#FFFFFF] transition-colors min-h-[44px]"
          >
            Preview Sample Kitchen
          </button>
        </div>
      </section>

      {/* CHAPTER 01 — THE PROBLEM */}
      <section id="problem" className="chapter-problem relative py-28 sm:py-40 px-5 sm:px-8 border-b border-[#191919] overflow-hidden">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-xs font-mono-num text-[#A0A0A0]">Chapter 01 · The Problem</p>
            <h2 className="reveal-line font-display text-4xl sm:text-6xl lg:text-7xl font-bold tracking-tight leading-[0.98] text-[#FFFFFF] text-balance">
              you said five more minutes.
            </h2>
            <p className="reveal-line font-display text-3xl sm:text-5xl font-semibold tracking-tight text-[#A0A0A0] text-balance">
              that was three hours ago.
            </p>
            <p className="text-sm text-[#A0A0A0] max-w-xl leading-relaxed pt-2">
              Illustrative example: 3h 14m of infinite scroll while three problem sets and an empty GitHub contribution graph sit untouched.
            </p>
          </div>

          <div className="lg:col-span-5 grid grid-cols-1 gap-3.5">
            {[
              { app: 'Infinite Feed', note: 'Illustrative example · 42 short videos queued', metric: '01h 48m' },
              { app: 'Late-Night Reels', note: 'Illustrative example · 18 tabs open, zero code shipped', metric: '01h 26m' },
              { app: 'Unread Drafts', note: 'Illustrative example · Terminal idle since 20:15', metric: '00 commits' },
            ].map((item) => (
              <div
                key={item.app}
                className="notif-float p-5 rounded-xl border border-[#242424] bg-[#111111] flex items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-semibold text-[#F5F5F5] truncate">{item.app}</p>
                  <p className="text-xs text-[#A0A0A0] truncate">{item.note}</p>
                </div>
                <span className="font-mono-num text-sm font-semibold text-[#FFFFFF] shrink-0">{item.metric}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CHAPTER 02 — THE REALITY CHECK */}
      <section id="reality" className="chapter-reality border-b border-[#191919]">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2">
          <div className="p-8 sm:p-14 lg:p-20 bg-[#111111] border-b md:border-b-0 md:border-r border-[#242424] space-y-8">
            <p className="text-xs font-mono-num text-[#A0A0A0]">Chapter 02 · Left Side (Illustrative Example)</p>
            <h2 className="reveal-line font-display text-5xl sm:text-6xl font-bold tracking-tight text-[#A0A0A0]">
              scrolling.
            </h2>
            <div className="space-y-4 pt-4 border-t border-[#242424]">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-[#A0A0A0]">Daily scroll time</span>
                <span className="font-display text-3xl font-bold font-mono-num text-[#A0A0A0]">194m</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-[#A0A0A0]">Verified problems solved</span>
                <span className="font-display text-3xl font-bold font-mono-num text-[#505050]">0</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-[#A0A0A0]">Food Chain verdict</span>
                <span className="font-mono-num text-sm text-[#A0A0A0]">Absolutely Cooked</span>
              </div>
            </div>
          </div>

          <div className="p-8 sm:p-14 lg:p-20 bg-[#191919] space-y-8">
            <p className="text-xs font-mono-num text-[#F5F5F5]">Chapter 02 · Right Side (Illustrative Example)</p>
            <h2 className="reveal-line font-display text-5xl sm:text-6xl font-bold tracking-tight text-[#FFFFFF]">
              actually cooking.
            </h2>
            <div className="space-y-4 pt-4 border-t border-[#303030]">
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-[#A0A0A0]">Lock In focus shift</span>
                <span className="font-display text-3xl font-bold font-mono-num text-[#FFFFFF]">115m</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-[#A0A0A0]">Verified problems & commits</span>
                <span className="font-display text-3xl font-bold font-mono-num text-[#FFFFFF]">6 / 14</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs text-[#A0A0A0]">Food Chain verdict</span>
                <span className="font-mono-num text-sm text-[#FFFFFF]">Head Chef</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CHAPTER 03 — MEET COOKED */}
      <section id="meet" className="chapter-meet py-24 sm:py-36 px-5 sm:px-8 border-b border-[#191919]">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5 space-y-6">
            <p className="text-xs font-mono-num text-[#A0A0A0]">Chapter 03 · Meet cooked.</p>
            <h2 className="reveal-line font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#FFFFFF] text-balance">
              One monochrome command center for real output.
            </h2>
            <p className="text-sm text-[#A0A0A0] leading-relaxed">
              Switch between live views inside the interactive kitchen preview below—from the Cooked Meter and Food Chain rankings to bio-verified Receipts and Lock In focus timers.
            </p>

            <div className="grid grid-cols-2 gap-2">
              {DEVICE_SCREENS.map((scr, idx) => (
                <button
                  key={scr.id}
                  type="button"
                  onClick={() => setActiveDeviceIdx(idx)}
                  className={`min-h-[44px] px-4 rounded-xl border text-left text-xs font-medium transition-colors ${
                    activeDeviceIdx === idx
                      ? 'bg-[#FFFFFF] text-[#080808] border-[#FFFFFF]'
                      : 'bg-[#111111] text-[#A0A0A0] border-[#242424] hover:border-[#505050] hover:text-[#FFFFFF]'
                  }`}
                >
                  {scr.label}
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="device-mockup-frame border border-[#303030] bg-[#111111] rounded-3xl p-5 sm:p-8 space-y-6">
              <div className="flex items-center justify-between border-b border-[#242424] pb-4">
                <span className="font-display text-base font-bold lowercase text-[#FFFFFF]">cooked.</span>
                <span className="text-[11px] font-mono-num text-[#A0A0A0]">{activeScreen.kicker}</span>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={activeScreen.id}
                  initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-6"
                >
                  <div>
                    <p className="text-xs text-[#A0A0A0]">{activeScreen.label}</p>
                    <p className="font-display text-5xl sm:text-6xl font-bold tracking-tighter text-[#FFFFFF] mt-1">
                      {activeScreen.headline}
                    </p>
                    <p className="text-xs text-[#A0A0A0] mt-2">{activeScreen.sub}</p>
                  </div>

                  <div className="divide-y divide-[#242424] border-t border-[#242424]">
                    {activeScreen.rows.map((r) => (
                      <div key={r.left} className="py-3.5 flex items-center justify-between gap-4 text-xs sm:text-sm">
                        <span className="text-[#F5F5F5]">{r.left}</span>
                        <span className="font-mono-num font-semibold text-[#A0A0A0]">{r.right}</span>
                      </div>
                    ))}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </section>

      {/* CHAPTER 04 — THE COMPETITION */}
      <section className="chapter-competition py-24 sm:py-36 px-5 sm:px-8 border-b border-[#191919] overflow-hidden">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="text-center space-y-3 max-w-2xl mx-auto">
            <p className="text-xs font-mono-num text-[#A0A0A0]">Chapter 04 · Cook-offs, Academic Rivals & Squad vs Squad</p>
            <h2 className="reveal-line font-display text-4xl sm:text-6xl font-bold tracking-tight text-[#FFFFFF] text-balance">
              the academic beef is official.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-center">
            <div className="rival-left md:col-span-5 p-6 sm:p-8 rounded-2xl border border-[#242424] bg-[#111111] space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-display text-2xl font-bold text-[#FFFFFF]">@mira.sh</span>
                <span className="text-xs font-mono-num text-[#A0A0A0]">Head Chef · #1</span>
              </div>
              <div className="h-2 w-full bg-[#191919] rounded-full overflow-hidden">
                <div className="h-full bg-[#FFFFFF] w-[88%]" />
              </div>
              <p className="text-xs font-mono-num text-[#A0A0A0]">
                Illustrative rival: 964 pts · 8 problems today · 18m scroll
              </p>
            </div>

            <div className="rival-vs md:col-span-1 text-center py-2">
              <span className="font-display text-4xl font-bold tracking-tighter text-[#FFFFFF]">VS</span>
            </div>

            <div className="rival-right md:col-span-5 p-6 sm:p-8 rounded-2xl border border-[#242424] bg-[#111111] space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-display text-2xl font-bold text-[#F5F5F5]">@kael.dev</span>
                <span className="text-xs font-mono-num text-[#A0A0A0]">Challenger · #2 (+1)</span>
              </div>
              <div className="h-2 w-full bg-[#191919] rounded-full overflow-hidden">
                <div className="h-full bg-[#A0A0A0] w-[76%]" />
              </div>
              <p className="text-xs font-mono-num text-[#A0A0A0]">
                Illustrative rival: 842 pts · 5 problems today · 48m scroll
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* CHAPTER 05 — THE COMEBACK */}
      <section className="chapter-comeback py-24 sm:py-36 px-5 sm:px-8 border-b border-[#191919]">
        <div className="max-w-5xl mx-auto space-y-12">
          <div className="space-y-3">
            <p className="text-xs font-mono-num text-[#A0A0A0]">Chapter 05 · Comeback Arc</p>
            <h2 className="reveal-line font-display text-4xl sm:text-6xl font-bold tracking-tight text-[#FFFFFF] text-balance">
              your flop era ends here.
            </h2>
          </div>

          <div className="border-l border-[#303030] pl-6 sm:pl-10 space-y-8">
            {COMEBACK_STEPS.map((step) => (
              <div key={step.num} className="comeback-step relative space-y-1.5">
                <span
                  aria-hidden="true"
                  className="absolute -left-[33px] sm:-left-[49px] top-1 w-4 h-4 rounded-full bg-[#080808] border border-[#FFFFFF] flex items-center justify-center"
                >
                  <Check className="w-2.5 h-2.5 text-[#FFFFFF]" strokeWidth={2.5} />
                </span>
                <p className="text-xs font-mono-num text-[#A0A0A0]">{step.num}</p>
                <h3 className="font-display text-2xl font-bold text-[#FFFFFF]">{step.title}</h3>
                <p className="text-sm text-[#A0A0A0] max-w-xl leading-relaxed">{step.copy}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CHAPTER 06 — THE RECEIPTS */}
      <section id="receipts" className="chapter-receipts py-24 sm:py-36 px-5 sm:px-8 border-b border-[#191919]">
        <div className="max-w-5xl mx-auto space-y-10">
          <div className="space-y-3">
            <p className="text-xs font-mono-num text-[#A0A0A0]">Chapter 06 · Verified Activity Timeline</p>
            <h2 className="reveal-line font-display text-4xl sm:text-6xl font-bold tracking-tight text-[#FFFFFF] text-balance">
              the receipts don&apos;t lie.
            </h2>
            <p className="text-xs text-[#A0A0A0]">
              Sample receipt format. Real accounts populate exclusively from live GitHub, Codeforces, LeetCode, and Lock In completions with duplicate XP blocked.
            </p>
          </div>

          <div className="border border-[#242424] bg-[#111111] rounded-2xl divide-y divide-[#242424]">
            {RECEIPT_EVENTS.map((ev) => (
              <div key={ev.time} className="receipt-row p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-4 min-w-0">
                  <span className="font-mono-num text-xs text-[#505050] shrink-0">{ev.time}</span>
                  <span className="font-mono-num text-xs text-[#FFFFFF] shrink-0 w-24">{ev.platform}</span>
                  <span className="text-sm text-[#A0A0A0] truncate">{ev.detail}</span>
                </div>
                <span className="font-mono-num text-xs font-semibold text-[#FFFFFF] shrink-0">{ev.delta}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CHAPTER */}
      <section className="min-h-[82dvh] flex flex-col justify-between px-5 sm:px-8 py-20 sm:py-28 bg-[#080808]">
        <div className="max-w-7xl mx-auto w-full my-auto space-y-10">
          <div className="space-y-2">
            <h2 className="reveal-line font-display text-5xl sm:text-7xl lg:text-8xl font-bold tracking-tighter leading-[0.95] text-[#A0A0A0]">
              less scrolling.
            </h2>
            <h2 className="reveal-line font-display text-5xl sm:text-7xl lg:text-8xl font-bold tracking-tighter leading-[0.95] text-[#F5F5F5]">
              more solving.
            </h2>
            <h2 className="reveal-line font-display text-5xl sm:text-7xl lg:text-8xl font-bold tracking-tighter leading-[0.95] text-[#FFFFFF]">
              start cooking.
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <MagneticButton
              type="button"
              onClick={onEnterKitchen}
              className="min-h-[58px] px-8 rounded-xl bg-[#FFFFFF] text-[#080808] text-base font-semibold flex items-center gap-3"
            >
              <span>enter the kitchen.</span>
              <ArrowRight className="w-4 h-4" strokeWidth={2} />
            </MagneticButton>

            <button
              type="button"
              onClick={onPreviewSample}
              className="min-h-[58px] px-6 rounded-xl border border-[#303030] hover:border-[#FFFFFF] text-sm font-medium text-[#F5F5F5] transition-colors flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" strokeWidth={1.5} />
              <span>Explore Sample Kitchen</span>
            </button>

            <PWAInstallButton darkOnly label="Install App" className="min-h-[58px] px-6 rounded-xl text-sm" />
          </div>

          <p className="text-xs text-[#A0A0A0] max-w-2xl leading-relaxed">
            Installable monochrome PWA across desktop, Android, and iOS Home Screen. Browser &amp; iOS Damage Reports are privacy-first self-reported logs; automatic OS screen-time requires the native Android UsageStatsManager companion.
          </p>
        </div>

        <footer className="max-w-7xl mx-auto w-full pt-12 border-t border-[#191919] flex flex-wrap items-center justify-between gap-4 text-xs text-[#A0A0A0]">
          <div className="flex items-center gap-3">
            <span className="font-display font-bold text-[#FFFFFF] lowercase">cooked.</span>
            <span>·</span>
            <span className="font-mono-num text-[11px] text-[#A0A0A0]">Open Beta</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Lock className="w-3 h-3" /> Private by default
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            {onOpenLegal && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenLegal('about')}
                  className="editorial-underline hover:text-[#FFFFFF] transition-colors min-h-[36px]"
                >
                  About
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegal('privacy')}
                  className="editorial-underline hover:text-[#FFFFFF] transition-colors min-h-[36px]"
                >
                  Privacy
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegal('terms')}
                  className="editorial-underline hover:text-[#FFFFFF] transition-colors min-h-[36px]"
                >
                  Terms
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegal('guidelines')}
                  className="editorial-underline hover:text-[#FFFFFF] transition-colors min-h-[36px]"
                >
                  Guidelines
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegal('deletion')}
                  className="editorial-underline hover:text-[#FFFFFF] transition-colors min-h-[36px]"
                >
                  Data Deletion
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegal('acknowledgements')}
                  className="editorial-underline hover:text-[#FFFFFF] transition-colors min-h-[36px]"
                >
                  Acknowledgements
                </button>
                <button
                  type="button"
                  onClick={() => onOpenLegal('bug')}
                  className="editorial-underline hover:text-[#FFFFFF] transition-colors min-h-[36px]"
                >
                  Report Bug
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setLowMotion(!lowMotion)}
              className="editorial-underline hover:text-[#FFFFFF] transition-colors min-h-[36px]"
            >
              Low Motion: {lowMotion ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              onClick={onEnterKitchen}
              className="editorial-underline hover:text-[#FFFFFF] transition-colors min-h-[36px]"
            >
              Sign In
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
