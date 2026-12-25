import { useEffect, useState } from 'react';
import { Check, Flag, Mail, ShieldCheck, X } from 'lucide-react';
import type { LegalPageId, SafetyReportPayload } from '../types';

interface LegalModalProps {
  openPage: LegalPageId | null;
  reportContext?: {
    kind: 'bug' | 'user' | 'feature';
    targetUid?: string;
    targetUsername?: string;
  } | null;
  canSubmitReport: boolean;
  onSelectPage: (page: LegalPageId) => void;
  onClose: () => void;
  onSubmitReport?: (payload: SafetyReportPayload) => Promise<void>;
}

const TABS: { id: LegalPageId; label: string }[] = [
  { id: 'about', label: 'About' },
  { id: 'privacy', label: 'Privacy' },
  { id: 'terms', label: 'Terms' },
  { id: 'guidelines', label: 'Guidelines' },
  { id: 'deletion', label: 'Data Deletion' },
  { id: 'acknowledgements', label: 'Acknowledgements' },
  { id: 'contact', label: 'Contact' },
  { id: 'bug', label: 'Report / Feature' },
];

export function LegalModal({
  openPage,
  reportContext,
  canSubmitReport,
  onSelectPage,
  onClose,
  onSubmitReport,
}: LegalModalProps) {
  const [reportKind, setReportKind] = useState<'bug' | 'feature'>('bug');
  const [reason, setReason] = useState('Bug or sync issue');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [submitErr, setSubmitErr] = useState<string | null>(null);

  useEffect(() => {
    setSubmittedMsg(null);
    setSubmitErr(null);
    if (reportContext?.kind === 'user') {
      setReason('Harassment or abusive bio');
      setDetails('');
    } else if (reportContext?.kind === 'feature') {
      setReportKind('feature');
      setReason('Feature suggestion');
      setDetails('');
    } else if (openPage === 'bug') {
      setReportKind('bug');
      setReason('Bug or sync issue');
      setDetails('');
    } else if (openPage === 'contact') {
      setReportKind('bug');
      setReason('General inquiry');
      setDetails('');
    }
  }, [openPage, reportContext]);

  if (!openPage) return null;

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitErr(null);
    setSubmittedMsg(null);
    if (!details.trim()) {
      setSubmitErr('Please add a brief description before submitting.');
      return;
    }
    if (!onSubmitReport || !canSubmitReport) {
      setSubmitErr('Sign in with a verified account to file an in-app report or feature suggestion.');
      return;
    }
    setSubmitting(true);
    try {
      const payloadKind: SafetyReportPayload['kind'] =
        reportContext?.kind === 'user' ? 'user' : reportKind;
      await onSubmitReport({
        kind: payloadKind,
        targetUid: reportContext?.targetUid,
        targetUsername: reportContext?.targetUsername,
        reason,
        details: details.trim(),
      });
      setDetails('');
      setSubmittedMsg(
        payloadKind === 'feature'
          ? 'Feature suggestion saved privately for review. Thank you.'
          : 'Report logged privately to moderation queue. Thank you.'
      );
    } catch (err) {
      setSubmitErr(err instanceof Error ? err.message : 'Unable to submit report right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/75"
        aria-hidden="true"
      />
      <div className="relative z-10 w-full sm:max-w-2xl max-h-[88dvh] flex flex-col bg-[#111111] text-[#F5F5F5] border-t sm:border border-[#303030] rounded-t-3xl sm:rounded-2xl overflow-hidden">
        <div className="p-5 sm:px-6 border-b border-[#242424] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-[#F5F5F5] shrink-0" strokeWidth={1.75} />
            <h2 id="legal-modal-title" className="font-display text-lg font-bold truncate">
              cooked. · Info, Legal &amp; Safety
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal and safety modal"
            className="min-h-[40px] min-w-[40px] rounded-xl border border-[#303030] flex items-center justify-center hover:border-[#F5F5F5] shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="px-5 sm:px-6 pt-3 pb-2 border-b border-[#242424] flex items-center gap-1.5 overflow-x-auto shrink-0">
          {TABS.map((t) => {
            const active = openPage === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectPage(t.id)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#FFFFFF] text-[#080808]'
                    : 'bg-[#191919] text-[#A0A0A0] border border-[#242424] hover:text-[#FFFFFF]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs sm:text-sm text-[#A0A0A0] leading-relaxed">
          {openPage === 'about' && (
            <div className="space-y-3">
              <h3 className="font-display text-xl font-bold text-[#FFFFFF]">About cooked. (Open Beta)</h3>
              <p>
                cooked. is a social productivity platform for students and developers to build coding skills, challenge friends, and make their academic comeback.
              </p>
              <div className="border border-[#242424] bg-[#191919] rounded-xl p-4 space-y-2 text-xs">
                <p className="text-[#F5F5F5] font-semibold">Telemetry &amp; Honesty Guarantees</p>
                <p>
                  • Public Coding APIs: GitHub, Codeforces, and LeetCode metrics fetch directly from public endpoints; competitive XP requires one-time bio ownership verification.
                </p>
                <p>
                  • Screen Time Scope: Web browsers &amp; iOS PWAs cannot read native device Screen Time. Browser Damage Report values are self-reported manual logs under your control.
                </p>
                <p>
                  • Zero Credentials Stored: cooked. never requests passwords or personal access tokens for connected coding platforms.
                </p>
              </div>
            </div>
          )}

          {openPage === 'privacy' && (
            <div className="space-y-3">
              <h3 className="font-display text-xl font-bold text-[#FFFFFF]">Privacy Policy</h3>
              <p className="text-[11px] font-mono-num border border-[#303030] bg-[#191919] rounded-lg px-3 py-2 text-[#F5F5F5]">
                Notice: Open Beta privacy notice. Formal counsel review recommended prior to general commercial availability.
              </p>
              <p>
                <strong className="text-[#F5F5F5]">1. Account Data:</strong> When you sign in with Google or Email/Password via Firebase Authentication, we store your Firebase UID, email (isolated to your private account record), handle, display name, bio, and monochrome portrait selection.
              </p>
              <p>
                <strong className="text-[#F5F5F5]">2. Privacy-First Defaults:</strong> New accounts start in Ghost Mode with Public Rankings off and squad screen-time sharing disabled until you explicitly opt in.
              </p>
              <p>
                <strong className="text-[#F5F5F5]">3. Productivity &amp; Platform Records:</strong> Focus sessions, manual screen-time logs, connected handles, deduplicated XP ledgers, Lore progression, and squad memberships live in Google Cloud Firestore scoped by ownership and membership rules.
              </p>
              <p>
                <strong className="text-[#F5F5F5]">4. Data Export &amp; Deletion:</strong> Export your full JSON bundle or permanently delete your account and cloud records anytime in Profile Settings.
              </p>
            </div>
          )}

          {openPage === 'terms' && (
            <div className="space-y-3">
              <h3 className="font-display text-xl font-bold text-[#FFFFFF]">Terms of Use</h3>
              <p className="text-[11px] font-mono-num border border-[#303030] bg-[#191919] rounded-lg px-3 py-2 text-[#F5F5F5]">
                Notice: Open Beta terms of use. Obtain formal legal counsel review before general commercial release.
              </p>
              <p>
                <strong className="text-[#F5F5F5]">1. Fair Competition:</strong> Do not falsify bio ownership claims, automate fake commits, or tamper with API payloads. Out-of-bounds or replay attempts are blocked server-side.
              </p>
              <p>
                <strong className="text-[#F5F5F5]">2. Third-Party Platform Access:</strong> Linking public GitHub, Codeforces, LeetCode, HackerRank, or GeeksforGeeks handles queries only public profile resources subject to upstream rate limits and availability.
              </p>
              <p>
                <strong className="text-[#F5F5F5]">3. Acceptable Conduct:</strong> Private squad check-ins, usernames, and bios must comply with Community Guidelines.
              </p>
              <p>
                <strong className="text-[#F5F5F5]">4. Beta Availability:</strong> cooked. Open Beta is provided as-is without uptime warranties for third-party coding APIs.
              </p>
            </div>
          )}

          {openPage === 'guidelines' && (
            <div className="space-y-3">
              <h3 className="font-display text-xl font-bold text-[#FFFFFF]">Community Guidelines</h3>
              <p>
                Competitive accountability in cooked. is meant to challenge procrastination—never to demean people.
              </p>
              <ul className="space-y-2 list-disc pl-5">
                <li>Keep roasts lighthearted. Harassment, slurs, hate speech, threats, or doxxing in bios or squad feeds are prohibited.</li>
                <li>Only verify coding accounts you legitimately own via one-time bio verification.</li>
                <li>Use Mute Feed, Block User, and Report User inside any member drawer if someone violates squad norms.</li>
                <li>Muted users are hidden from squad feed chatter; blocked users are removed from your rankings, feeds, and member drawers.</li>
              </ul>
            </div>
          )}

          {openPage === 'deletion' && (
            <div className="space-y-3">
              <h3 className="font-display text-xl font-bold text-[#FFFFFF]">Account &amp; Data Deletion</h3>
              <p>
                You control your records at all times. Before deleting your account, you can download a complete copy using <strong className="text-[#F5F5F5]">Profile → Export My Data (JSON)</strong>.
              </p>
              <div className="border border-[#242424] bg-[#191919] rounded-xl p-4 space-y-2 text-xs">
                <p className="text-[#F5F5F5] font-semibold">How to Delete Everything Immediately</p>
                <p>1. Open the <strong className="text-[#F5F5F5]">Profile</strong> tab inside the dashboard.</p>
                <p>2. Scroll to <strong className="text-[#F5F5F5]">Data, Safety &amp; Legal → Delete Account &amp; Cloud Data</strong>.</p>
                <p>3. Re-authenticate (password or Google popup) and confirm by typing <span className="font-mono-num text-[#FFFFFF]">DELETE</span>.</p>
              </div>
              <p className="text-xs">
                Deletion immediately removes your Firebase Auth record, private account settings, public profile, connected platform states, XP ledgers, focus sessions, Damage Report entries, Lore state, Canon Events, squad memberships, and squads you own. Need manual assistance? Contact <span className="font-mono-num text-[#F5F5F5]">nishikadas14@gmail.com</span>.
              </p>
            </div>
          )}

          {openPage === 'acknowledgements' && (
            <div className="space-y-3">
              <h3 className="font-display text-xl font-bold text-[#FFFFFF]">Open-Source &amp; Data Acknowledgements</h3>
              <p className="text-xs">
                cooked. is built with open-source software and connects to public developer ecosystems:
              </p>
              <div className="border border-[#242424] bg-[#191919] rounded-xl p-4 space-y-2 text-xs">
                <p><strong className="text-[#F5F5F5]">Frontend &amp; PWA:</strong> React, Vite, TypeScript, Tailwind CSS, Motion, GSAP, Lucide React, and Workbox via vite-plugin-pwa.</p>
                <p><strong className="text-[#F5F5F5]">Backend &amp; Auth:</strong> Express, Firebase Authentication, Firebase Admin SDK, and Google Cloud Firestore.</p>
                <p><strong className="text-[#F5F5F5]">Public Developer APIs:</strong> GitHub REST API, Codeforces Public API, and LeetCode public GraphQL profile statistics. Trademarks belong to their respective owners.</p>
              </div>
            </div>
          )}

          {(openPage === 'contact' || openPage === 'bug') && (
            <div className="space-y-4">
              <div className="space-y-1">
                <h3 className="font-display text-xl font-bold text-[#FFFFFF]">
                  {reportContext?.kind === 'user'
                    ? `Report @${reportContext.targetUsername ?? 'user'}`
                    : openPage === 'bug'
                      ? 'Report a Bug or Suggest a Feature'
                      : 'Contact &amp; Safety'}
                </h3>
                <p className="text-xs text-[#A0A0A0]">
                  {reportContext?.kind === 'user'
                    ? 'Submit a private safety report to the moderation queue. You can also mute or block this user from their profile drawer.'
                    : 'Spotted a sync edge case, visual glitch, or have an Open Beta feature idea? Submit it below.'}
                </p>
              </div>

              <form onSubmit={handleReportSubmit} className="space-y-3">
                {reportContext?.kind !== 'user' && (
                  <div className="flex items-center p-1 rounded-xl bg-[#191919] border border-[#242424]">
                    <button
                      type="button"
                      onClick={() => {
                        setReportKind('bug');
                        setReason(openPage === 'contact' ? 'General inquiry' : 'Bug or sync issue');
                      }}
                      className={`flex-1 min-h-[36px] rounded-lg text-xs font-medium transition-colors ${
                        reportKind === 'bug'
                          ? 'bg-[#FFFFFF] text-[#080808]'
                          : 'text-[#A0A0A0] hover:text-[#FFFFFF]'
                      }`}
                    >
                      Bug / Support
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReportKind('feature');
                        setReason('Feature suggestion');
                      }}
                      className={`flex-1 min-h-[36px] rounded-lg text-xs font-medium transition-colors ${
                        reportKind === 'feature'
                          ? 'bg-[#FFFFFF] text-[#080808]'
                          : 'text-[#A0A0A0] hover:text-[#FFFFFF]'
                      }`}
                    >
                      Suggest a Feature
                    </button>
                  </div>
                )}

                <div>
                  <label className="block text-xs text-[#A0A0A0] mb-1.5">Category / Reason</label>
                  <select
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#191919] border border-[#303030] text-xs text-[#F5F5F5] focus:outline-none focus:border-[#FFFFFF]"
                  >
                    {reportContext?.kind === 'user' ? (
                      <>
                        <option value="Harassment or abusive bio">Harassment or abusive bio</option>
                        <option value="Impersonation or fake platform claim">Impersonation or fake platform claim</option>
                        <option value="Spam squad feed messages">Spam squad feed messages</option>
                      </>
                    ) : reportKind === 'feature' ? (
                      <>
                        <option value="Feature suggestion">Feature suggestion</option>
                        <option value="Coding integration request">Coding integration request</option>
                        <option value="UX or workflow improvement">UX or workflow improvement</option>
                      </>
                    ) : (
                      <>
                        <option value="Bug or sync issue">Bug or sync issue</option>
                        <option value="Security or privacy concern">Security or privacy concern</option>
                        <option value="General inquiry">General inquiry</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-[#A0A0A0] mb-1.5">Details</label>
                  <textarea
                    rows={4}
                    maxLength={1000}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder={
                      reportKind === 'feature'
                        ? 'Describe the workflow or improvement you want in cooked...'
                        : 'Describe what happened or steps to reproduce...'
                    }
                    className="w-full p-3.5 rounded-xl bg-[#191919] border border-[#303030] text-xs text-[#F5F5F5] placeholder:text-[#666666] focus:outline-none focus:border-[#FFFFFF]"
                  />
                </div>

                {submitErr && (
                  <p className="text-xs text-[#F5F5F5] border border-[#F5F5F5] bg-[#191919] rounded-xl p-3">
                    {submitErr}
                  </p>
                )}

                {submittedMsg && (
                  <p className="text-xs text-[#F5F5F5] border border-[#303030] bg-[#191919] rounded-xl p-3 flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{submittedMsg}</span>
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="text-[11px] font-mono-num text-[#777777] space-y-0.5">
                    <span className="inline-flex items-center gap-1.5 text-[#A0A0A0]">
                      <Mail className="w-3.5 h-3.5" />
                      <span>Beta operator: nishikadas14@gmail.com</span>
                    </span>
                    <p>support@cooked.club is a placeholder domain alias; use the form or Gmail above.</p>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[42px] px-5 rounded-xl bg-[#FFFFFF] text-[#080808] text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50"
                  >
                    <Flag className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>
                      {submitting
                        ? 'Submitting...'
                        : reportKind === 'feature'
                          ? 'Submit Feature Idea'
                          : 'Submit Report'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
