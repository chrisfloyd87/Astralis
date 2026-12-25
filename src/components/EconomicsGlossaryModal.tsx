import React, { useMemo, useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import { ECONOMICS_GLOSSARY, type GlossaryEntry } from '../game/sandboxEconomy';

interface EconomicsGlossaryModalProps {
  onClose: () => void;
}

const CATEGORIES: Array<'All' | GlossaryEntry['category']> = [
  'All',
  'Personal Finance',
  'Markets',
  'Investing',
  'Macroeconomics',
];

export const EconomicsGlossaryModal: React.FC<EconomicsGlossaryModalProps> = ({ onClose }) => {
  const [category, setCategory] = useState<'All' | GlossaryEntry['category']>('All');
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ECONOMICS_GLOSSARY.filter((entry) => {
      if (category !== 'All' && entry.category !== category) return false;
      if (!q) return true;
      return (
        entry.term.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.inGameTip.toLowerCase().includes(q)
      );
    });
  }, [category, search]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#040710]/88 p-2 sm:p-4 md:p-6">
      <div className="w-full max-w-4xl max-h-[90dvh] rounded-xl bg-[#090f1d] border border-slate-800 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-4 sm:px-6 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-4 h-4 text-cyan-400" />
            <h2 className="font-display text-base sm:text-lg font-bold text-white">
              Economics Field Glossary
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label="Close economics glossary"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 sm:px-6 py-3 border-b border-slate-800 bg-[#0b1222]">
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  category === cat
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search concepts..."
            className="w-full sm:w-48 px-3 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
          />
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="divide-y divide-slate-800 border border-slate-800 rounded-lg bg-[#0c1324]">
            {filtered.map((item) => (
              <article key={item.id} className="p-4 sm:p-5 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-sm font-semibold text-white">{item.term}</h3>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <span className="text-xs text-cyan-300">{item.category}</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{item.summary}</p>
                <div className="text-xs font-mono-tabular text-amber-300">{item.formulaOrRule}</div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  <strong className="text-slate-200 font-medium">In Astralis:</strong> {item.inGameTip}
                </p>
              </article>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
