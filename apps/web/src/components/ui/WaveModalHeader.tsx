import { X } from 'lucide-react';

interface WaveModalHeaderProps {
  title: string;
  description?: string;
  onClose?: () => void;
}

/**
 * Shared 121px luminosity woodgrain-wave header matching the Figma
 * Create Wallet, Add Beneficiary, and Destination Picker overlay headers.
 */
export function WaveModalHeader({
  title,
  description,
  onClose,
}: WaveModalHeaderProps) {
  return (
    <div className="relative flex h-[121px] flex-col items-center justify-center px-6 pt-4">
      <svg
        aria-hidden="true"
        viewBox="0 0 390 121"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 size-full text-slate-300 opacity-50 mix-blend-luminosity"
      >
        <path
          d="M0 18C75 34 140 6 220 22C295 37 345 14 390 26M0 42C85 58 155 24 235 44C305 62 350 36 390 50M0 68C95 84 165 48 250 70C315 86 355 64 390 76M0 94C90 108 175 78 265 96C325 108 360 90 390 100"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <path
          d="M-10 8C60 22 130 -4 210 12C290 28 340 4 395 16M-10 55C80 70 150 38 230 56C305 74 352 48 395 62"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      </svg>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,rgba(255,255,255,0)_0%,rgba(255,255,255,0.7)_65%,rgba(255,255,255,0.89)_85%,#ffffff_100%)]"
      />

      {onClose ? (
        <button
          type="button"
          onClick={onClose}
          aria-label={`Close ${title}`}
          className="absolute right-4 top-4 z-10 inline-flex size-8 items-center justify-center rounded-full border border-slate-200 bg-white/90 text-slate-600 shadow-xs transition-colors hover:bg-slate-100"
        >
          <X className="size-4" />
        </button>
      ) : null}

      <div className="relative z-10 px-6 text-center">
        <h2 className="text-[20px] font-semibold leading-[28px] text-slate-900">
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-[14px] text-slate-500">{description}</p>
        ) : null}
      </div>
    </div>
  );
}
