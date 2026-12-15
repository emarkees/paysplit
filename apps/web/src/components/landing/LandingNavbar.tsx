import { useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PaySplitLogo } from '@/components/onboarding/PaySplitLogo';
import { useAuth } from '@/context/useAuth';

export type LandingInfoTopic = 'about' | 'blog' | 'contact';

interface LandingNavbarProps {
  onSelectTopic: (topic: LandingInfoTopic) => void;
}

const NAV_TOPICS: Array<{ id: LandingInfoTopic; label: string }> = [
  { id: 'about', label: 'About PaySplit' },
  { id: 'blog', label: 'Blog' },
  { id: 'contact', label: 'Contact' },
];

/**
 * Sticky top navigation bar matching the Figma Landing Page Top bar (102px desktop height).
 */
export function LandingNavbar({ onSelectTopic }: LandingNavbarProps) {
  const { isAuthenticated } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  function handleTopicClick(topic: LandingInfoTopic) {
    setMobileMenuOpen(false);
    onSelectTopic(topic);
  }

  return (
    <header className="sticky top-0 z-40 w-full backdrop-blur-md">
      <div className="mx-auto flex h-[84px] w-full max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:h-[102px] lg:px-[50px]">
        {/* Brand Lockup */}
        <Link
          to="/"
          className="inline-flex w-auto items-center gap-[9px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5] lg:w-[240px]"
        >
          <PaySplitLogo variant="circle" className="size-[30px] shrink-0" />
          <span className="text-[19px] font-semibold tracking-tight text-white">
            Paysplit
          </span>
        </Link>

        {/* Desktop Nav Links */}
        <nav
          aria-label="Primary landing navigation"
          className="hidden items-center gap-[40px] md:flex"
        >
          {NAV_TOPICS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleTopicClick(item.id)}
              className="cursor-pointer text-[16px] font-normal leading-6 text-[#FAF9F6] transition-colors hover:text-[#33A7F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#33A7F5]"
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Desktop Auth Actions */}
        <div className="hidden items-center justify-end gap-5 md:flex lg:w-[240px] lg:justify-between">
          <Link
            to={isAuthenticated ? '/dashboard' : '/login'}
            className="inline-flex items-center gap-1.5 text-[16px] font-medium text-[#FAF9F6] transition-colors hover:text-[#33A7F5]"
          >
            <span>{isAuthenticated ? 'Dashboard' : 'Login'}</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>

          <Link
            to={isAuthenticated ? '/dashboard' : '/register'}
            className="inline-flex h-[52px] items-center justify-center gap-2 rounded-[12px] bg-[#33A7F5] px-4 text-[16px] font-medium text-white transition-colors hover:bg-[#2986C4] lg:h-[60px]"
          >
            <span>{isAuthenticated ? 'Open App' : 'Get Started'}</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileMenuOpen}
          className="inline-flex size-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white md:hidden"
        >
          {mobileMenuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileMenuOpen ? (
        <div className="border-t border-white/10 bg-[#0c0e12]/95 px-5 py-5 backdrop-blur-xl md:hidden">
          <nav
            aria-label="Mobile landing navigation"
            className="flex flex-col gap-3"
          >
            {NAV_TOPICS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTopicClick(item.id)}
                className="py-2 text-left text-[16px] font-normal text-[#FAF9F6] transition-colors hover:text-[#33A7F5]"
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="mt-4 flex flex-col gap-3 border-t border-white/10 pt-4">
            <Link
              to={isAuthenticated ? '/dashboard' : '/login'}
              onClick={() => setMobileMenuOpen(false)}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-[12px] border border-white/15 text-[16px] font-medium text-white"
            >
              <span>{isAuthenticated ? 'Dashboard' : 'Login'}</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link
              to={isAuthenticated ? '/dashboard' : '/register'}
              onClick={() => setMobileMenuOpen(false)}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-[12px] bg-[#33A7F5] text-[16px] font-medium text-white"
            >
              <span>{isAuthenticated ? 'Open App' : 'Get Started'}</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}
