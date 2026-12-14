import {
  useCallback,
  useEffect,
  useRef,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';
import { cn } from '@/lib/utils';

interface OtpCodeInputProps {
  value: string;
  onChange: (nextCode: string) => void;
  onComplete?: (fullCode: string) => void;
  length?: number;
  disabled?: boolean;
  autoPasteFromClipboard?: boolean;
  hasError?: boolean;
}

function extractOtpDigits(raw: string, length: number): string {
  const trimmed = raw.trim();
  const compact = trimmed.replace(/[\s-]/g, '');
  if (new RegExp(`^\\d{${length}}$`).test(compact)) {
    return compact;
  }

  const standaloneMatch = trimmed.match(new RegExp(`\\b(\\d{${length}})\\b`));
  if (standaloneMatch?.[1]) {
    return standaloneMatch[1];
  }

  return raw.replace(/\D/g, '').slice(0, length);
}

/**
 * Six-box numeric OTP input matching Figma "Check Your Email" (`1 | 4 | 1 | 2 | 3 | 4`).
 * Supports keyboard auto-advance, OS one-time-code autofill, paste from any cell,
 * and automatic clipboard detection when returning from Gmail to copy a code.
 */
export function OtpCodeInput({
  value,
  onChange,
  onComplete,
  length = 6,
  disabled = false,
  autoPasteFromClipboard = true,
  hasError = false,
}: OtpCodeInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const lastAutoSubmittedRef = useRef<string>('');

  const digits = Array.from({ length }, (_, index) => value[index] ?? '');

  const applyFullCode = useCallback(
    (rawCode: string, source: 'manual' | 'clipboard' = 'manual') => {
      const cleaned = extractOtpDigits(rawCode, length);
      if (!cleaned) {
        return false;
      }

      if (source === 'clipboard' && cleaned.length !== length) {
        return false;
      }

      if (source === 'clipboard' && cleaned === lastAutoSubmittedRef.current) {
        return false;
      }

      onChange(cleaned);

      const targetIndex = Math.min(cleaned.length, length) - 1;
      if (targetIndex >= 0) {
        inputRefs.current[targetIndex]?.focus();
      }

      if (cleaned.length === length) {
        lastAutoSubmittedRef.current = cleaned;
        onComplete?.(cleaned);
      }

      return true;
    },
    [length, onChange, onComplete],
  );

  const tryReadClipboardOtp = useCallback(async () => {
    if (
      !autoPasteFromClipboard ||
      disabled ||
      typeof navigator === 'undefined' ||
      !navigator.clipboard?.readText
    ) {
      return;
    }

    try {
      const clipboardText = await navigator.clipboard.readText();
      if (!clipboardText) {
        return;
      }
      applyFullCode(clipboardText, 'clipboard');
    } catch {
      // Browsers deny silent clipboard reads without permission; manual Ctrl+V still works.
    }
  }, [applyFullCode, autoPasteFromClipboard, disabled]);

  useEffect(() => {
    if (!autoPasteFromClipboard || disabled) {
      return;
    }

    function handleWindowFocus() {
      void tryReadClipboardOtp();
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        void tryReadClipboardOtp();
      }
    }

    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [autoPasteFromClipboard, disabled, tryReadClipboardOtp]);

  function handleCellChange(index: number, rawValue: string) {
    if (disabled) {
      return;
    }

    const numericOnly = rawValue.replace(/\D/g, '');
    if (numericOnly.length > 1) {
      applyFullCode(numericOnly, 'manual');
      return;
    }

    const nextDigits = [...digits];
    nextDigits[index] = numericOnly;
    const joined = nextDigits.join('');
    onChange(joined);

    if (numericOnly && index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }

    if (joined.length === length && nextDigits.every((digit) => digit !== '')) {
      lastAutoSubmittedRef.current = joined;
      onComplete?.(joined);
    }
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (disabled) {
      return;
    }

    if (event.key === 'Backspace') {
      if (digits[index]) {
        const nextDigits = [...digits];
        nextDigits[index] = '';
        onChange(nextDigits.join(''));
        return;
      }

      if (index > 0) {
        const nextDigits = [...digits];
        nextDigits[index - 1] = '';
        onChange(nextDigits.join(''));
        inputRefs.current[index - 1]?.focus();
      }
      return;
    }

    if (event.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (event.key === 'ArrowRight' && index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    if (disabled) {
      return;
    }
    const pasted = event.clipboardData.getData('text');
    if (!pasted) {
      return;
    }
    event.preventDefault();
    applyFullCode(pasted, 'manual');
  }

  return (
    <div
      className="grid grid-cols-6 gap-2.5 sm:gap-3"
      role="group"
      aria-label="6-digit verification code"
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(element) => {
            inputRefs.current[index] = element;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={index === 0 ? length : 1}
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${index + 1} of ${length}`}
          disabled={disabled}
          value={digit}
          onFocus={(event) => {
            event.target.select();
            if (index === 0 && !value) {
              void tryReadClipboardOtp();
            }
          }}
          onChange={(event) => handleCellChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={handlePaste}
          className={cn(
            'h-12 w-full rounded-xl border bg-white text-center text-lg font-bold text-slate-900 shadow-2xs transition-all focus:border-[#33A7F5] focus:outline-none focus:ring-2 focus:ring-[#33A7F5]/20 disabled:cursor-not-allowed disabled:bg-slate-100',
            hasError
              ? 'border-red-300 focus:border-red-500 focus:ring-red-200'
              : 'border-slate-200',
          )}
        />
      ))}
    </div>
  );
}
