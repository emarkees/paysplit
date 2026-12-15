import { useEffect } from 'react';
import { ChevronRight } from 'lucide-react';
import { WaveModalHeader } from '@/components/ui/WaveModalHeader';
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-[5px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="relative w-full max-w-[430px] overflow-hidden rounded-t-[28px] bg-white pb-8 shadow-xl sm:rounded-3xl">
        <WaveModalHeader
          title={title}
          description={description}
          onClose={onClose}
        />

        <div className="mt-2 max-h-72 space-y-2.5 overflow-y-auto px-6">
          {items.length === 0 ? (
            <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-[14px] text-slate-500">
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
                          'size-5 shrink-0 rounded-full',
                          item.dotClass,
                        )}
                      />
                    ) : null}

                    <div>
                      <p className="text-[14px] font-semibold text-slate-900">
                        {item.title}
                      </p>
                      {item.subtitle ? (
                        <p className="text-[12px] text-slate-400">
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
