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
    <div className="relative flex min-h-[121px] flex-col items-center justify-end overflow-hidden bg-[#EDEDED] px-6 pb-2 pt-11">
      {/* Figma thick rounded-capsule woodgrain bands in Luminosity grayscale */}
      <svg
        aria-hidden="true"
        viewBox="0 0 390 121"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 size-full"
      >
        <rect width="390" height="121" fill="#EDEDED" />
        <g
          fill="none"
          stroke="#D7D7D7"
          strokeWidth="26"
          strokeLinecap="round"
        >
          {/* Upper-left & upper-right arcs curving gently across the top */}
          <path d="M-24 22 C30 22 86 0 162 -2" />
          <path d="M214 -4 C264 -2 302 2 346 -2" />

          {/* Center-left capsule terminating just above the title (`Create Split Rule`) */}
          <path d="M-26 62 C36 58 84 30 156 26 C182 25 198 28 206 30" />

          {/* Right capsule running gently behind the close halo */}
          <path d="M244 32 C292 26 342 30 412 44" />

          {/* Lower soft bands fading behind the subtitle */}
          <path d="M-16 102 C48 92 92 66 154 64" />
          <path d="M220 72 C276 76 340 68 412 78" />
        </g>
      </svg>

      {/* Figma white bottom-to-top linear gradient fade (`0%` -> `69.93%` -> `89.21%` -> `100%`) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,rgba(255,255,255,0)_0%,rgba(255,255,255,0.45)_42%,rgba(255,255,255,0.8921)_69.93%,#FFFFFF_89.21%,#FFFFFF_100%)]"
      />

      {onClose ? (
        <div className="absolute right-3.5 top-3.5 z-10 flex size-11 items-center justify-center rounded-full bg-white/75 backdrop-blur-[2px]">
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="inline-flex size-6 items-center justify-center rounded-full border-[1.5px] border-slate-800 bg-white text-slate-800 transition-colors hover:bg-slate-100"
          >
            <X className="size-3.5 stroke-[2]" />
          </button>
        </div>
      ) : null}

      <div className="relative z-10 mx-auto w-full max-w-[282px] text-center">
        <h2 className="text-[20px] font-semibold leading-[26px] text-slate-900">
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-[13px] leading-[18px] text-[#475467]">
            {description}
          </p>
        ) : null}
      </div>
    </div>
  );
}
