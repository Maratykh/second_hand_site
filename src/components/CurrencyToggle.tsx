import React from 'react';
import { useStore } from '../context/StoreContext';
import type { CurrencyCode } from '../types/store';

interface CurrencyToggleProps {
  className?: string;
}

const CURRENCY_OPTIONS: readonly CurrencyCode[] = ['BYN', 'RUB'];

export const CurrencyToggle: React.FC<CurrencyToggleProps> = ({ className = '' }) => {
  const { currency, setCurrency } = useStore();

  return (
    <div
      role="group"
      aria-label="Переключатель валюты"
      className={`inline-flex items-stretch bg-[#09090B] border border-zinc-800 p-0.5 shrink-0 ${className}`}
    >
      {CURRENCY_OPTIONS.map((code) => {
        const selected = currency === code;
        return (
          <button
            key={code}
            type="button"
            aria-pressed={selected}
            onClick={() => setCurrency(code)}
            className={`px-2.5 py-1 text-[11px] font-mono font-bold tracking-wider uppercase border transition-colors cursor-pointer ${
              selected
                ? 'bg-[#A3E635]/15 text-[#A3E635] border-[#A3E635]/45'
                : 'border-transparent text-zinc-400 hover:text-white'
            }`}
          >
            {code}
          </button>
        );
      })}
    </div>
  );
};
