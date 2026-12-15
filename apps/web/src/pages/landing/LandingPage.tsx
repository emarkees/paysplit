import { useEffect, useState } from 'react';
import { ArrowRight, Smartphone, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LandingMacbookMockup } from '@/components/landing/LandingMacbookMockup';
import {
  LandingNavbar,
  type LandingInfoTopic,
} from '@/components/landing/LandingNavbar';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const TOPIC_COPY: Record<
  LandingInfoTopic,
  { title: string; subtitle: string; body: string }
> = {
  about: {
    title: 'About PaySplit',
    subtitle: 'Automated salary distribution & goal clarity',
    body: 'PaySplit routes your incoming salary across savings vaults, fixed bills, and beneficiaries using rule-based splits—so every naira already has a job the moment payday arrives.',
  },
  blog: {
    title: 'PaySplit Insights',
    subtitle: 'Guides on automated budgeting & salary splitting',
    body: 'Learn how percentage and fixed-amount split rules keep emergency vaults funded, automate recurring bills, and prevent lifestyle creep without manual transfers.',
  },
  contact: {
    title: 'Contact PaySplit',
    subtitle: 'Support & partnership inquiries',
    body: 'Questions about setting up your virtual salary account, KYC verification, or split rules? Reach our support team at support@paysplit.app or create an account to get started.',
  },
};

function AppleIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className="size-6 shrink-0 text-white"
    >
      <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
    </svg>
  );
}

function GooglePlayIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="size-6 shrink-0"
    >
      <path d="M3.6 2.3C3.2 2.7 3 3.3 3 4.1v15.8c0 .8.2 1.4.6 1.8l.1.1 8.8-8.8v-.2L3.7 2.2l-.1.1z" fill="#32BBFF" />
      <path d="M15.4 16l-2.9-2.9v-.2l2.9-2.9.1.1 3.5 2c1 .6 1 1.5 0 2.1l-3.5 2-.1-.1z" fill="#FFCE00" />
      <path d="M15.5 15.9L12.5 13 3.6 21.9c.3.3.9.4 1.6 0l10.3-6z" fill="#F14336" />
      <path d="M15.5 8.1L5.2 2.1C4.5 1.7 3.9 1.8 3.6 2.1L12.5 11l3-2.9z" fill="#00F076" />
    </svg>
  );
}

interface LandingPageProps {
  /** Renders only the dark Landing backdrop cleanly for blurred desktop auth modal overlays. */
  backdropOnly?: boolean;
}

/**
 * Web Landing Page matching the Figma `Landing Page` frame (`node-id=6418-11594`).
 * Features sticky Top bar, Arimo display headline, store badges, and angled MacBook Pro preview.
 */
export function LandingPage({ backdropOnly = false }: LandingPageProps) {
  const [activeTopic, setActiveTopic] = useState<LandingInfoTopic | null>(null);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showMobileAppModal, setShowMobileAppModal] = useState(false);

  useEffect(() => {
    if (backdropOnly) {
      return;
    }

    function handleBeforeInstallPrompt(event: Event) {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt,
      );
    };
  }, [backdropOnly]);

  async function handleStoreBadgeClick() {
    if (installPrompt) {
      await installPrompt.prompt();
      setInstallPrompt(null);
      return;
    }
    setShowMobileAppModal(true);
  }

  return (
    <div className="relative flex min-h-screen w-full flex-col overflow-x-hidden bg-gradient-to-b from-[#000000] to-[#121212] text-white">
      {/* Ambient Radial Cyan-Blue Glows matching Figma background layers */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div
          className="absolute -bottom-32 -left-32 size-[640px] rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(51, 167, 245, 0.34) 0%, rgba(51, 167, 245, 0.14) 45%, rgba(51, 167, 245, 0) 74%)',
          }}
        />
        <div
          className="absolute right-[6%] top-[24%] size-[540px] rounded-full blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(51, 167, 245, 0.22) 0%, rgba(51, 167, 245, 0) 70%)',
          }}
        />
      </div>

      <LandingNavbar onSelectTopic={setActiveTopic} />

      {/* Main Hero Section */}
      <main className="relative z-10 flex flex-1 flex-col justify-between">
        <section className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 items-center gap-12 px-5 pb-10 pt-8 sm:px-8 lg:grid-cols-[493px_minmax(0,1fr)] lg:gap-8 lg:px-[50px] lg:pb-0 lg:pt-10">
          {/* Left Hero Copy & App Badges */}
          <div className="max-w-[493px] self-center">
            <h1
              className="text-[42px] font-normal leading-[1.06] tracking-normal text-white sm:text-[56px] lg:text-[70px] lg:leading-[68px]"
              style={{ fontFamily: '"Arimo", "Inter", sans-serif' }}
            >
              We automate salary partitions that ignite financial clarity.
            </h1>

            <div className="mt-8 flex flex-wrap items-center gap-2 sm:mt-10">
              <button
                type="button"
                onClick={handleStoreBadgeClick}
                className="inline-flex h-[58px] min-w-[174px] cursor-pointer items-center gap-3 rounded-[10px] border border-white/15 bg-[#121212]/90 px-4 text-left transition-colors hover:border-[#33A7F5]/60 hover:bg-[#191d24]"
              >
                <AppleIcon />
                <span className="flex flex-col leading-none">
                  <span className="text-[11px] font-normal text-white/80">
                    Download on the
                  </span>
                  <span className="mt-1 text-[17px] font-semibold text-white">
                    App Store
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={handleStoreBadgeClick}
                className="inline-flex h-[58px] min-w-[174px] cursor-pointer items-center gap-3 rounded-[10px] border border-white/15 bg-[#121212]/90 px-4 text-left transition-colors hover:border-[#33A7F5]/60 hover:bg-[#191d24]"
              >
                <GooglePlayIcon />
                <span className="flex flex-col leading-none">
                  <span className="text-[11px] font-normal text-white/80">
                    Download on the
                  </span>
                  <span className="mt-1 text-[17px] font-semibold text-white">
                    Google play
                  </span>
                </span>
              </button>
            </div>
          </div>

          {/* Right Angled MacBook Pro Mockup */}
          <div className="flex w-full items-end justify-end self-end">
            <LandingMacbookMockup />
          </div>
        </section>

        {/* Metallic Desk Ledge Strip matching the bottom surface under the MacBook */}
        <div
          aria-hidden="true"
          className="h-8 w-full border-t border-white/10 bg-gradient-to-r from-[#05070a] via-[#1f2630] to-[#0a0d12] lg:h-12"
        />
      </main>

      {/* Info Modal for Top Nav Links (About PaySplit, Blog, Contact) */}
      {!backdropOnly && activeTopic ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="landing-topic-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#12151b] p-6 text-white shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="landing-topic-title"
                  className="text-[20px] font-semibold text-white"
                >
                  {TOPIC_COPY[activeTopic].title}
                </h2>
                <p className="mt-1 text-[13px] text-[#85CAF9]">
                  {TOPIC_COPY[activeTopic].subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTopic(null)}
                aria-label="Close dialog"
                className="inline-flex size-9 items-center justify-center rounded-full border border-white/15 text-slate-300 hover:bg-white/10"
              >
                <X className="size-4" />
              </button>
            </div>

            <p className="mt-4 text-[14px] leading-relaxed text-slate-300">
              {TOPIC_COPY[activeTopic].body}
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setActiveTopic(null)}
                className="h-11 rounded-[12px] border border-white/15 px-4 text-[16px] font-medium text-slate-200 hover:bg-white/5"
              >
                Close
              </button>
              <Link
                to="/register"
                className="inline-flex h-11 items-center gap-2 rounded-[12px] bg-[#33A7F5] px-4 text-[16px] font-medium text-white hover:bg-[#2986C4]"
              >
                <span>Get Started</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      {/* Mobile App / PWA Install Modal when Store Badges are Clicked */}
      {!backdropOnly && showMobileAppModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="landing-mobile-app-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#12151b] p-6 text-white shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="inline-flex items-center gap-2.5">
                <span className="flex size-10 items-center justify-center rounded-xl bg-[#33A7F5]/15 text-[#33A7F5]">
                  <Smartphone className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="landing-mobile-app-title"
                    className="text-[20px] font-semibold text-white"
                  >
                    PaySplit Mobile PWA
                  </h2>
                  <p className="text-[13px] text-slate-400">
                    iOS &amp; Android ready
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMobileAppModal(false)}
                aria-label="Close mobile app modal"
                className="inline-flex size-9 items-center justify-center rounded-full border border-white/15 text-slate-300 hover:bg-white/10"
              >
                <X className="size-4" />
              </button>
            </div>

            <p className="mt-4 text-[14px] leading-relaxed text-slate-300">
              PaySplit runs as an installable Progressive Web App. Open this site
              in Safari or Chrome on your phone and tap{' '}
              <span className="font-semibold text-white">Add to Home Screen</span>{' '}
              for the native mobile app experience, or launch the web app directly
              below.
            </p>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowMobileAppModal(false)}
                className="h-11 rounded-[12px] border border-white/15 px-4 text-[16px] font-medium text-slate-200 hover:bg-white/5"
              >
                Close
              </button>
              <Link
                to="/splash"
                className="inline-flex h-11 items-center gap-2 rounded-[12px] bg-[#33A7F5] px-4 text-[16px] font-medium text-white hover:bg-[#2986C4]"
              >
                <span>Open Mobile Experience</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
