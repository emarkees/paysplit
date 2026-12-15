import { useNavigate } from 'react-router-dom';
import { SuccessBadge } from '@/components/onboarding/SuccessBadge';
import { Button } from '@/components/ui/button';

interface DestinationSuccessModalProps {
  open: boolean;
  title: string;
  description: string;
  onClose: () => void;
}

/**
 * Confirmation bottom sheet matching Figma "Wallet Created Successfully"
 * overlay with Badge 2 gradient, radial sunburst, "Close", and "Go Home".
 */
export function DestinationSuccessModal({
  open,
  title,
  description,
  onClose,
}: DestinationSuccessModalProps) {
  const navigate = useNavigate();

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
      <div className="relative w-full max-w-[430px] overflow-hidden rounded-t-[28px] bg-white px-6 pb-8 pt-10 shadow-xl sm:rounded-3xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(circle_at_50%_20%,rgba(51,167,245,0.12),transparent_70%)]"
        />

        <div className="relative flex flex-col items-center text-center">
          <SuccessBadge className="size-24" />
          <h2 className="mt-5 text-[20px] font-semibold leading-[28px] text-slate-900">
            {title}
          </h2>
          <p className="mt-1 text-[14px] text-slate-500">{description}</p>
        </div>

        <div className="relative mt-7 grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="h-11 rounded-xl border-slate-200 text-[16px] font-semibold text-[#33A7F5] hover:bg-sky-50"
          >
            Close
          </Button>

          <Button
            type="button"
            onClick={() => {
              onClose();
              navigate('/dashboard');
            }}
            className="h-11 rounded-xl bg-[#33A7F5] text-[16px] font-semibold text-white shadow-none hover:bg-[#2396e3]"
          >
            Go Home
          </Button>
        </div>
      </div>
    </div>
  );
}
