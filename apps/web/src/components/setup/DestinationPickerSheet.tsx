import { useEffect } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface PickerItem {
  id: string;
  title: string;
  subtitle?: string;
  dotClass?: string;
}

interface DestinationPickerSheetProps {
  open: boolean;
  title: string;
  description: string;
  items: PickerItem[];
  selectedId: string;
  emptyMessage: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}

/**
 * Reusable bottom-sheet modal matching Figma's "Choose Beneficiary" and
 * "Choose Wallet" overlays on the Create Split Rule step.
 */
export function DestinationPickerSheet({
  open,
  title,
  description,
  items,
  selectedId,
  emptyMessage,
  onSelect,
  onClose,
}: DestinationPickerSheetProps) {
  useEffect(() => {
    if (!open) {
      return;
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
      }
    }

    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [onClose, open]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="relative w-full max-w-[430px] overflow-hidden rounded-t-3xl bg-white pb-8 shadow-xl sm:rounded-3xl">
        {/* Figma 121px luminosity woodgrain-wave header fading into #FFFFFF */}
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

          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="absolute right-4 top-4 z-10 inline-flex size-8 items-center justify-center rounded-full border border-slate-200 bg-white/90 text-slate-600 shadow-xs transition-colors hover:bg-slate-100"
          >
            <X className="size-4" />
          </button>

          <div className="relative z-10 px-6 text-center">
            <h2 className="text-lg font-bold text-slate-900">{title}</h2>
            <p className="mt-1 text-xs text-slate-500">{description}</p>
          </div>
        </div>

        <div className="mt-2 max-h-72 space-y-2.5 overflow-y-auto px-6">
          {items.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
              {emptyMessage}
            </p>
          ) : (
            items.map((item) => {
              const isSelected = item.id === selectedId;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect(item.id);
                    onClose();
                  }}
                  className={cn(
                    'flex w-full items-center justify-between rounded-2xl border px-4 py-3.5 text-left transition-colors',
                    isSelected
                      ? 'border-[#33A7F5] bg-sky-50/70'
                      : 'border-slate-200 bg-white hover:bg-slate-50',
                  )}
                >
                  <div className="flex items-center gap-3">
                    {item.dotClass ? (
                      <span
                        className={cn(
                          'size-3.5 shrink-0 rounded-full',
                          item.dotClass,
                        )}
                      />
                    ) : null}

                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {item.title}
                      </p>
                      {item.subtitle ? (
                        <p className="text-xs text-slate-500">
                          {item.subtitle}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <ChevronRight className="size-4 shrink-0 text-slate-400" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
