import React, { useState } from 'react';
import { Coins, PlusCircle, Rocket, Sparkles, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import type {
  CustomMarketAsset,
  MarketAssetClass,
  ResourceId,
  StockListing,
  StockSector,
} from '../types/game';
import { formatCredits } from '../game/crafting';
import { formatAssetPrice } from '../game/sandboxEconomy';

export interface CreateCustomAssetPayload {
  ticker: string;
  name: string;
  assetClass: MarketAssetClass;
  sector: StockSector;
  basePrice: number;
  sharesOutstanding: number;
  volatility: number;
  yieldPct: number;
  peBase: number;
  networkName: string;
  description: string;
  linkedResources: ResourceId[];
  founderAllocationUnits: number;
}

interface AdminAssetForgeProps {
  listings: StockListing[];
  onCreateAsset: (payload: CreateCustomAssetPayload) => Promise<string | null> | string | null;
  onDeleteCustomAsset: (assetId: string, ticker: string) => void;
  onTriggerCatalyst: (ticker: string, pctDelta: number) => void;
}

const SECTORS_BY_CLASS: Record<MarketAssetClass, StockSector[]> = {
  crypto: ['Crypto', 'DeFi', 'Meme'],
  stock: ['Mining', 'Agriculture', 'Bullion', 'Real Estate', 'Logistics', 'Defense'],
  etf: ['Index ETF', 'Commodity', 'Real Estate'],
  commodity: ['Commodity', 'Bullion', 'Mining', 'Agriculture'],
};

const RESOURCE_BASKETS: Array<{ label: string; resources: ResourceId[] }> = [
  { label: 'Quantum & Aetherium Tech', resources: ['aetherium', 'quantum_core'] },
  { label: 'Gold, Silver & Platinum', resources: ['gold', 'silver', 'platinum'] },
  { label: 'Food & Agriculture', resources: ['solar_grain', 'hydro_greens', 'reef_protein'] },
  { label: 'Battery & Industrial Ore', resources: ['copper_ore', 'lithium_salts', 'cobalt_vein'] },
  { label: 'Energy & Plasma Fuel', resources: ['plasma_isotope', 'antimatter_cell'] },
];

export const AdminAssetForge: React.FC<AdminAssetForgeProps> = ({
  listings,
  onCreateAsset,
  onDeleteCustomAsset,
  onTriggerCatalyst,
}) => {
  const [assetClass, setAssetClass] = useState<MarketAssetClass>('crypto');
  const [ticker, setTicker] = useState('');
  const [name, setName] = useState('');
  const [sector, setSector] = useState<StockSector>('Crypto');
  const [basePrice, setBasePrice] = useState('25');
  const [supply, setSupply] = useState('50000000');
  const [volatility, setVolatility] = useState('2.1');
  const [yieldPct, setYieldPct] = useState('5.5');
  const [peBase, setPeBase] = useState('24');
  const [networkName, setNetworkName] = useState('HyperChain L1');
  const [basketIdx, setBasketIdx] = useState(0);
  const [founderUnits, setFounderUnits] = useState('0');
  const [description, setDescription] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const customListings = listings.filter((l) => l.customCreated);

  const handleClassChange = (next: MarketAssetClass) => {
    setAssetClass(next);
    const defaultSector = SECTORS_BY_CLASS[next][0];
    setSector(defaultSector);
    if (next === 'crypto') {
      setVolatility('2.1');
      setYieldPct('5.5');
      setNetworkName('HyperChain L1');
    } else if (next === 'stock') {
      setVolatility('1.0');
      setYieldPct('2.6');
      setPeBase('16');
      setNetworkName('');
    } else if (next === 'etf') {
      setVolatility('0.75');
      setYieldPct('3.2');
      setPeBase('17');
      setNetworkName('');
    } else {
      setVolatility('1.15');
      setYieldPct('1.5');
      setPeBase('14');
      setNetworkName('');
    }
  };

  const applyQuickPreset = (preset: 'meme' | 'l1' | 'stock' | 'etf') => {
    if (preset === 'meme') {
      setAssetClass('crypto');
      setTicker('MOONX');
      setName('MoonCrate Meme Coin');
      setSector('Meme');
      setBasePrice('0.85');
      setSupply('5000000000');
      setVolatility('3.2');
      setYieldPct('0');
      setNetworkName('MemeNet');
      setFounderUnits('5000');
      setDescription('Hyper-volatile community meme coin driven by frontier hype and short squeezes.');
    } else if (preset === 'l1') {
      setAssetClass('crypto');
      setTicker('ORBT');
      setName('OrbitChain Protocol');
      setSector('DeFi');
      setBasePrice('82');
      setSupply('100000000');
      setVolatility('1.95');
      setYieldPct('7.4');
      setNetworkName('Orbit Proof-of-Stake');
      setFounderUnits('250');
      setDescription('High-throughput orbital smart contract network with native staking rewards.');
    } else if (preset === 'stock') {
      setAssetClass('stock');
      setTicker('APEX');
      setName('Apex Starworks Corp');
      setSector('Mining');
      setBasePrice('145');
      setSupply('45000000');
      setVolatility('1.05');
      setYieldPct('2.8');
      setPeBase('18');
      setNetworkName('');
      setFounderUnits('100');
      setDescription('Deep-space refinery and starship shipyard paying reliable shareholder dividends.');
    } else {
      setAssetClass('etf');
      setTicker('BULL');
      setName('Galactic Bullion ETF');
      setSector('Commodity');
      setBasePrice('210');
      setSupply('30000000');
      setVolatility('0.8');
      setYieldPct('3.4');
      setPeBase('16');
      setNetworkName('');
      setBasketIdx(1);
      setFounderUnits('50');
      setDescription('Diversified precious-metals index fund tracking gold, silver, and platinum reserves.');
    }
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTicker = ticker.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    const cleanName = name.trim().slice(0, 48);
    if (cleanTicker.length < 2) {
      setFeedback('Ticker must be 2–10 uppercase letters or numbers (e.g. BTCX, FLOYD).');
      return;
    }
    if (cleanName.length < 2) {
      setFeedback('Enter a display name for the new asset.');
      return;
    }
    if (listings.some((l) => l.ticker === cleanTicker)) {
      setFeedback(`Ticker ${cleanTicker} is already listed on the exchange.`);
      return;
    }

    const parsedPrice = Math.max(0.05, Math.min(1_000_000_000, Number(basePrice) || 10));
    const parsedSupply = Math.max(1_000, Math.min(1_000_000_000_000, Math.round(Number(supply) || 10_000_000)));
    const parsedVol = Math.max(0.2, Math.min(5, Number(volatility) || 1.5));
    const parsedYield = Math.max(0, Math.min(100, Number(yieldPct) || 0));
    const parsedPe = Math.max(1, Math.min(200, Number(peBase) || 18));
    const parsedFounder = Math.max(0, Math.min(1_000_000, Math.round(Number(founderUnits) || 0)));

    setSubmitting(true);
    setFeedback(null);
    try {
      const err = await onCreateAsset({
        ticker: cleanTicker,
        name: cleanName,
        assetClass,
        sector,
        basePrice: parsedPrice,
        sharesOutstanding: parsedSupply,
        volatility: parsedVol,
        yieldPct: parsedYield,
        peBase: parsedPe,
        networkName: assetClass === 'crypto' ? networkName.trim().slice(0, 32) || 'Custom L1' : '',
        description:
          description.trim().slice(0, 180) ||
          `Admin-launched ${assetClass.toUpperCase()} listed on the Astralis Galactic Exchange.`,
        linkedResources: RESOURCE_BASKETS[basketIdx]?.resources || ['aetherium'],
        founderAllocationUnits: parsedFounder,
      });
      if (err) {
        setFeedback(err);
      } else {
        setFeedback(`Launched ${cleanTicker} (${cleanName}) at ${formatAssetPrice(parsedPrice)} CR — now live for players & AI traders!`);
        setTicker('');
        setName('');
        setDescription('');
        setFounderUnits('0');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Quick Presets + Launch Form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-lg bg-[#0c1324] border border-amber-500/35 p-4 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Rocket className="w-4 h-4 text-amber-400" />
            <h3 className="font-display text-sm font-semibold text-white">
              Admin Market Asset Forge (Coins, Stocks, ETFs &amp; Funds)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-400 mr-1">Quick fill:</span>
            <button
              type="button"
              onClick={() => applyQuickPreset('meme')}
              className="px-2 py-1 rounded bg-slate-800 text-amber-300 hover:bg-slate-700 cursor-pointer"
            >
              Meme Coin
            </button>
            <button
              type="button"
              onClick={() => applyQuickPreset('l1')}
              className="px-2 py-1 rounded bg-slate-800 text-cyan-300 hover:bg-slate-700 cursor-pointer"
            >
              DeFi Coin
            </button>
            <button
              type="button"
              onClick={() => applyQuickPreset('stock')}
              className="px-2 py-1 rounded bg-slate-800 text-emerald-300 hover:bg-slate-700 cursor-pointer"
            >
              Public Stock
            </button>
            <button
              type="button"
              onClick={() => applyQuickPreset('etf')}
              className="px-2 py-1 rounded bg-slate-800 text-purple-300 hover:bg-slate-700 cursor-pointer"
            >
              Bullion ETF
            </button>
          </div>
        </div>

        {/* Asset Class Segmented Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(
            [
              { id: 'crypto', label: 'Crypto Coin / Token' },
              { id: 'stock', label: 'Public Stock' },
              { id: 'etf', label: 'Index ETF' },
              { id: 'commodity', label: 'Commodity Fund' },
            ] as Array<{ id: MarketAssetClass; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleClassChange(item.id)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                assetClass === item.id
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-400 block">Ticker Symbol *</span>
            <input
              type="text"
              maxLength={10}
              value={ticker}
              onChange={(e) => setTicker(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              placeholder={assetClass === 'crypto' ? 'e.g. NOVA' : 'e.g. STAR'}
              className="w-full px-2.5 py-2 rounded-md bg-slate-900 border border-slate-700 font-mono-tabular text-white focus:outline-none focus:border-amber-400"
            />
          </label>

          <label className="space-y-1 sm:col-span-2 lg:col-span-2">
            <span className="text-slate-400 block">Asset / Company / Coin Name *</span>
            <input
              type="text"
              maxLength={48}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={assetClass === 'crypto' ? 'e.g. Nova Quantum Coin' : 'e.g. StarForge Industries'}
              className="w-full px-2.5 py-2 rounded-md bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-amber-400"
            />
          </label>

          <label className="space-y-1">
            <span className="text-slate-400 block">Sector / Category</span>
            <select
              value={sector}
              onChange={(e) => setSector(e.target.value as StockSector)}
              className="w-full px-2.5 py-2 rounded-md bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-amber-400"
            >
              {SECTORS_BY_CLASS[assetClass].map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-slate-400 block">Launch Price (CR)</span>
            <input
              type="number"
              step="any"
              min={0.05}
              max={1000000000}
              value={basePrice}
              onChange={(e) => setBasePrice(e.target.value)}
              className="w-full px-2.5 py-2 rounded-md bg-slate-900 border border-slate-700 font-mono-tabular text-white focus:outline-none focus:border-amber-400"
            />
          </label>

          <label className="space-y-1">
            <span className="text-slate-400 block">
              {assetClass === 'crypto' ? 'Total Coin Supply' : 'Shares Outstanding'}
            </span>
            <input
              type="number"
              min={1000}
              max={1000000000000}
              value={supply}
              onChange={(e) => setSupply(e.target.value)}
              className="w-full px-2.5 py-2 rounded-md bg-slate-900 border border-slate-700 font-mono-tabular text-white focus:outline-none focus:border-amber-400"
            />
          </label>

          <label className="space-y-1">
            <span className="text-slate-400 block">Volatility (0.2x – 4.0x)</span>
            <input
              type="number"
              step="0.1"
              min={0.2}
              max={4}
              value={volatility}
              onChange={(e) => setVolatility(e.target.value)}
              className="w-full px-2.5 py-2 rounded-md bg-slate-900 border border-slate-700 font-mono-tabular text-white focus:outline-none focus:border-amber-400"
            />
          </label>

          <label className="space-y-1">
            <span className="text-slate-400 block">
              {assetClass === 'crypto' ? 'Staking APY (%)' : 'Dividend Yield (%)'}
            </span>
            <input
              type="number"
              step="0.1"
              min={0}
              max={100}
              value={yieldPct}
              onChange={(e) => setYieldPct(e.target.value)}
              className="w-full px-2.5 py-2 rounded-md bg-slate-900 border border-slate-700 font-mono-tabular text-white focus:outline-none focus:border-amber-400"
            />
          </label>

          {assetClass === 'crypto' ? (
            <label className="space-y-1">
              <span className="text-slate-400 block">Blockchain Network</span>
              <input
                type="text"
                maxLength={32}
                value={networkName}
                onChange={(e) => setNetworkName(e.target.value)}
                placeholder="e.g. HyperChain L1"
                className="w-full px-2.5 py-2 rounded-md bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-amber-400"
              />
            </label>
          ) : (
            <label className="space-y-1">
              <span className="text-slate-400 block">Target P/E Ratio</span>
              <input
                type="number"
                min={2}
                max={120}
                value={peBase}
                onChange={(e) => setPeBase(e.target.value)}
                className="w-full px-2.5 py-2 rounded-md bg-slate-900 border border-slate-700 font-mono-tabular text-white focus:outline-none focus:border-amber-400"
              />
            </label>
          )}

          <label className="space-y-1">
            <span className="text-slate-400 block">Linked Sector Drivers</span>
            <select
              value={basketIdx}
              onChange={(e) => setBasketIdx(Number(e.target.value))}
              className="w-full px-2.5 py-2 rounded-md bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-amber-400"
            >
              {RESOURCE_BASKETS.map((b, idx) => (
                <option key={b.label} value={idx}>
                  {b.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-slate-400 block">Founder Mint Allocation</span>
            <input
              type="number"
              min={0}
              max={1000000}
              value={founderUnits}
              onChange={(e) => setFounderUnits(e.target.value)}
              className="w-full px-2.5 py-2 rounded-md bg-slate-900 border border-slate-700 font-mono-tabular text-white focus:outline-none focus:border-amber-400"
            />
          </label>

          <label className="space-y-1 sm:col-span-2 lg:col-span-4">
            <span className="text-slate-400 block">Investor Summary</span>
            <input
              type="text"
              maxLength={180}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain the business model, tokenomics, or economic concept behind this listing..."
              className="w-full px-2.5 py-2 rounded-md bg-slate-900 border border-slate-700 text-white focus:outline-none focus:border-amber-400"
            />
          </label>
        </div>

        {feedback && (
          <div className="px-3 py-2 rounded-md bg-amber-500/10 border border-amber-500/35 text-xs text-amber-200">
            {feedback}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-400">
            Synced to Firestore · Immediately tradable (Long &amp; Short) by players and AI citizens
          </span>
          <button
            type="submit"
            disabled={submitting}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            {submitting ? 'Launching...' : `Launch ${assetClass.toUpperCase()} on Exchange`}
          </button>
        </div>
      </form>

      {/* Admin-Created Assets & Market Catalyst Controls */}
      <div className="rounded-lg bg-[#0c1324] border border-slate-800 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <Coins className="w-4 h-4 text-cyan-400" />
            Admin-Created Listings ({customListings.length}) &amp; Live Catalysts
          </div>
          <span className="text-[11px] text-slate-400">
            Simulate bull runs, flash crashes, or delist custom assets
          </span>
        </div>

        {customListings.length === 0 ? (
          <div className="text-xs text-slate-400 py-2">
            No custom admin coins, stocks, or ETFs launched yet. Use the form above to mint one!
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {customListings.map((item) => (
              <div
                key={item.ticker}
                className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-tabular font-bold text-amber-300">{item.ticker}</span>
                    <span className="font-semibold text-white">{item.name}</span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] uppercase text-cyan-300">
                      {item.assetClass || 'stock'}
                    </span>
                    <span className="text-slate-400">{item.sector}</span>
                  </div>
                  <div className="font-mono-tabular text-[11px] text-slate-400">
                    Price {formatAssetPrice(item.price)} CR · Cap {formatCredits(item.marketCap)} · Vol{' '}
                    {(item.volatility || 1).toFixed(1)}x · Yield {item.dividendYieldPct.toFixed(1)}%
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onTriggerCatalyst(item.ticker, 0.25)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                  >
                    <TrendingUp className="w-3 h-3" />
                    +25% Pump
                  </button>
                  <button
                    type="button"
                    onClick={() => onTriggerCatalyst(item.ticker, -0.25)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-500/15 border border-rose-500/35 text-rose-300 hover:bg-rose-500/25 cursor-pointer"
                  >
                    <TrendingDown className="w-3 h-3" />
                    -25% Crash
                  </button>
                  {item.customAssetId && (
                    <button
                      type="button"
                      onClick={() => onDeleteCustomAsset(item.customAssetId!, item.ticker)}
                      className="flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 text-slate-300 hover:bg-rose-500/20 hover:text-rose-200 cursor-pointer"
                      title="Delist custom asset"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delist
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Quick Catalysts on Top Built-In Crypto & Stocks */}
        <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-2 text-[11px]">
          <span className="flex items-center gap-1 text-slate-400">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            Quick Market Shock:
          </span>
          {listings.slice(0, 6).map((item) => (
            <div key={item.ticker} className="inline-flex items-center rounded bg-slate-900 border border-slate-800 overflow-hidden">
              <span className="px-2 py-1 font-mono-tabular text-slate-200">{item.ticker}</span>
              <button
                type="button"
                onClick={() => onTriggerCatalyst(item.ticker, 0.2)}
                className="px-1.5 py-1 text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                title={`Pump ${item.ticker} +20%`}
              >
                +20%
              </button>
              <button
                type="button"
                onClick={() => onTriggerCatalyst(item.ticker, -0.2)}
                className="px-1.5 py-1 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                title={`Crash ${item.ticker} -20%`}
              >
                -20%
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
