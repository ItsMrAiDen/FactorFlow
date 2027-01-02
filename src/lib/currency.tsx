import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { CurrencyUnit } from '../types';
import { TOMAN_TO_RIAL, formatRial, formatToman } from './format';

const CURRENCY_UNIT_STORAGE = 'factorflow_currency_unit_v1';

export function getSavedCurrencyUnit(): CurrencyUnit {
  try {
    const val = localStorage.getItem(CURRENCY_UNIT_STORAGE);
    if (val === 'rial' || val === 'toman') return val;
  } catch {
    // ignore
  }
  return 'toman';
}

interface CurrencyContextValue {
  unit: CurrencyUnit;
  isRial: boolean;
  setUnit: (next: CurrencyUnit) => void;
  toggleUnit: () => void;
  /** Converts a stored Toman amount to the active display/input unit (whole numbers). */
  toInputValue: (tomanAmount: number) => number;
  /** Converts a typed amount in the active unit back to stored whole Tomans. */
  toStoredToman: (inputAmount: number) => number;
  formatPrimary: (tomanAmount: number) => string;
  formatSecondary: (tomanAmount: number) => string;
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({ children }: { children: ReactNode }) {
  const [unit, setUnitState] = useState<CurrencyUnit>(() => getSavedCurrencyUnit());

  useEffect(() => {
    try {
      localStorage.setItem(CURRENCY_UNIT_STORAGE, unit);
    } catch {
      // ignore
    }
  }, [unit]);

  const setUnit = (next: CurrencyUnit) => setUnitState(next);
  const toggleUnit = () => setUnitState((prev) => (prev === 'toman' ? 'rial' : 'toman'));
  const isRial = unit === 'rial';

  const value: CurrencyContextValue = {
    unit,
    isRial,
    setUnit,
    toggleUnit,
    toInputValue: (tomanAmount) =>
      Math.round((Number.isFinite(tomanAmount) ? tomanAmount : 0) * (isRial ? TOMAN_TO_RIAL : 1)),
    toStoredToman: (inputAmount) =>
      Math.round((Number.isFinite(inputAmount) ? inputAmount : 0) / (isRial ? TOMAN_TO_RIAL : 1)),
    formatPrimary: (tomanAmount) => (isRial ? formatRial(tomanAmount) : formatToman(tomanAmount)),
    formatSecondary: (tomanAmount) => (isRial ? formatToman(tomanAmount) : formatRial(tomanAmount)),
  };

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency(): CurrencyContextValue {
  const ctx = useContext(CurrencyContext);
  if (!ctx) {
    return {
      unit: 'toman',
      isRial: false,
      setUnit: () => {},
      toggleUnit: () => {},
      toInputValue: (n) => Math.round(n),
      toStoredToman: (n) => Math.round(n),
      formatPrimary: formatToman,
      formatSecondary: formatRial,
    };
  }
  return ctx;
}
