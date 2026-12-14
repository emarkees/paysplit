export interface IncomePlanningDraft {
  employerName: string;
  monthlySalaryAmount: string;
  expectedSalaryDay: string;
}

export interface AccentColorOption {
  id: 'green' | 'blue' | 'red' | 'amber' | 'purple';
  label: string;
  dotClass: string;
}

export const WALLET_ACCENT_COLORS: AccentColorOption[] = [
  { id: 'green', label: 'Green', dotClass: 'bg-emerald-500' },
  { id: 'blue', label: 'Blue', dotClass: 'bg-[#33A7F5]' },
  { id: 'red', label: 'Red', dotClass: 'bg-red-700' },
  { id: 'amber', label: 'Amber', dotClass: 'bg-amber-500' },
  { id: 'purple', label: 'Purple', dotClass: 'bg-purple-600' },
];

const INCOME_PLANNING_KEY = 'paysplit_income_planning_draft';
const WALLET_COLORS_KEY = 'paysplit_wallet_accent_colors';

/**
 * Persists UI-only salary planning inputs (employer name & estimated amount)
 * alongside backend `expectedSalaryDay` so returning to Step 1 keeps the user's entries.
 */
export function getIncomePlanningDraft(): IncomePlanningDraft {
  try {
    const raw = localStorage.getItem(INCOME_PLANNING_KEY);
    if (!raw) {
      return {
        employerName: '',
        monthlySalaryAmount: '',
        expectedSalaryDay: '',
      };
    }
    const parsed = JSON.parse(raw) as Partial<IncomePlanningDraft>;
    return {
      employerName:
        typeof parsed.employerName === 'string' ? parsed.employerName : '',
      monthlySalaryAmount:
        typeof parsed.monthlySalaryAmount === 'string'
          ? parsed.monthlySalaryAmount
          : '',
      expectedSalaryDay:
        typeof parsed.expectedSalaryDay === 'string'
          ? parsed.expectedSalaryDay
          : '',
    };
  } catch {
    return {
      employerName: '',
      monthlySalaryAmount: '',
      expectedSalaryDay: '',
    };
  }
}

export function saveIncomePlanningDraft(draft: IncomePlanningDraft): void {
  localStorage.setItem(INCOME_PLANNING_KEY, JSON.stringify(draft));
}

/**
 * Stores the chosen visual accent color per wallet ID so the "Choose Wallet"
 * overlay displays the same color dot chosen during wallet creation.
 */
export function saveWalletAccentColor(
  walletId: string,
  colorId: AccentColorOption['id'],
): void {
  const map = getWalletAccentColorMap();
  map[walletId] = colorId;
  localStorage.setItem(WALLET_COLORS_KEY, JSON.stringify(map));
}

export function getWalletAccentColorClass(
  walletId: string,
  fallbackIndex = 0,
): string {
  const map = getWalletAccentColorMap();
  const savedId = map[walletId];
  const matched = WALLET_ACCENT_COLORS.find((item) => item.id === savedId);
  if (matched) {
    return matched.dotClass;
  }

  return (
    WALLET_ACCENT_COLORS[fallbackIndex % WALLET_ACCENT_COLORS.length]?.dotClass ??
    'bg-emerald-500'
  );
}

function getWalletAccentColorMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(WALLET_COLORS_KEY);
    if (!raw) {
      return {};
    }
    return JSON.parse(raw) as Record<string, string>;
  } catch {
    return {};
  }
}
