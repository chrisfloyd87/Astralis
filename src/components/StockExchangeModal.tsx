import React, { useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Coins,
  Layers,
  Shield,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import type {
  AiStockTradeEvent,
  StockListing,
  StockPosition,
  StockSector,
} from '../types/game';
import { formatCredits } from '../game/crafting';
import { formatAssetPrice } from '../game/sandboxEconomy';
import { AdminAssetForge, type CreateCustomAssetPayload } from './AdminAssetForge';

interface StockExchangeModalProps {
  stocks: StockListing[];
  portfolio: Record<string, StockPosition>;
  aiTrades: AiStockTradeEvent[];
  credits: number;
  isAdmin: boolean;
  onTradeStock: (ticker: string, deltaShares: number) => void;
  onShortStock: (ticker: string, deltaShortShares: number) => void;
  onCreateCustomAsset?: (payload: CreateCustomAssetPayload) => Promise<string | null> | string | null;
  onDeleteCustomAsset?: (assetId: string, ticker: string) => void;
  onTriggerCatalyst?: (ticker: string, pctDelta: number) => void;
  onOpenGlossary: () => void;
  onClose: () => void;
}

type MarketTab = 'stocks' | 'crypto' | 'funds' | 'admin_forge';

const STOCK_SECTORS: Array<'All' | StockSector> = [
  'All',
  'Agriculture',
  'Mining',
  'Bullion',
  'Real Estate',
  'Logistics',
  'Defense',
];

const CRYPTO_SECTORS: Array<'All' | StockSector> = ['All', 'Crypto', 'DeFi', 'Meme'];

const FUND_SECTORS: Array<'All' | StockSector> = ['All', 'Index ETF', 'Commodity'];

function MiniSparkline({ values, positive }: { values: number[]; positive: boolean }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(0.0001, max - min);
  const w = 96;
  const h = 28;
  const points = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - 3 - ((v - min) / span) * (h - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const stroke = positive ? '#10b981' : '#f43f5e';
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0" aria-hidden="true">
      <polyline fill="none" stroke={stroke} strokeWidth="1.75" points={points} />
    </svg>
  );
}

export const StockExchangeModal: React.FC<StockExchangeModalProps> = ({
  stocks,
  portfolio,
  aiTrades,
  credits,
  isAdmin,
  onTradeStock,
  onShortStock,
  onCreateCustomAsset,
  onDeleteCustomAsset,
  onTriggerCatalyst,
  onOpenGlossary,
  onClose,
}) => {
  const [marketTab, setMarketTab] = useState<MarketTab>('stocks');
  const [sector, setSector] = useState<'All' | StockSector>('All');
  const [query, setQuery] = useState('');
  const [onlyOwned, setOnlyOwned] = useState(false);
  const [deskMode, setDeskMode] = useState<'long' | 'short'>('long');
  const [showAiTape, setShowAiTape] = useState(true);

  const counts = useMemo(() => {
    let stockCount = 0;
    let cryptoCount = 0;
    let fundCount = 0;
    for (const s of stocks) {
      const cls = s.assetClass || 'stock';
      if (cls === 'crypto') cryptoCount += 1;
      else if (cls === 'etf' || cls === 'commodity') fundCount += 1;
      else stockCount += 1;
    }
    return { stockCount, cryptoCount, fundCount };
  }, [stocks]);

  const summary = useMemo(() => {
    let longValue = 0;
    let longCost = 0;
    let shortCollateralTotal = 0;
    let shortUnrealizedPnl = 0;
    let yieldPerMin = 0;

    for (const s of stocks) {
      const pos = portfolio[s.ticker];
      if (!pos) continue;
      if (pos.shares > 0) {
        longValue += pos.shares * s.price;
        longCost += pos.shares * pos.avgCost;
        const rate = s.assetClass === 'crypto' ? (s.stakingApyPct ?? s.dividendYieldPct) : s.dividendYieldPct;
        yieldPerMin += ((pos.shares * s.price * (rate / 100)) / 90) * 3;
      }
      const shortShares = pos.shortShares || 0;
      if (shortShares > 0) {
        const entry = pos.shortAvgEntry || s.price;
        shortCollateralTotal += pos.shortCollateral || 0;
        shortUnrealizedPnl += (entry - s.price) * shortShares;
      }
    }

    const totalCostBasis = longCost + shortCollateralTotal;
    const totalUnrealized = longValue - longCost + shortUnrealizedPnl;
    const totalUnrealizedPct = totalCostBasis > 0 ? (totalUnrealized / totalCostBasis) * 100 : 0;
    const shortEquity = Math.max(0, shortCollateralTotal + shortUnrealizedPnl);

    return {
      marketValue: Math.round(longValue + shortEquity),
      shortCollateralTotal: Math.round(shortCollateralTotal),
      shortUnrealizedPnl: Math.round(shortUnrealizedPnl),
      unrealized: Math.round(totalUnrealized),
      unrealizedPct: totalUnrealizedPct,
      yieldPerMin: Math.round(yieldPerMin),
    };
  }, [stocks, portfolio]);

  const activeSectors =
    marketTab === 'crypto'
      ? CRYPTO_SECTORS
      : marketTab === 'funds'
        ? FUND_SECTORS
        : STOCK_SECTORS;

  const handleSwitchMarketTab = (next: MarketTab) => {
    setMarketTab(next);
    setSector('All');
  };

  const visibleStocks = useMemo(() => {
    if (marketTab === 'admin_forge') return [];
    const q = query.trim().toLowerCase();
    return stocks.filter((s) => {
      const cls = s.assetClass || 'stock';
      if (marketTab === 'stocks' && cls !== 'stock') return false;
      if (marketTab === 'crypto' && cls !== 'crypto') return false;
      if (marketTab === 'funds' && cls !== 'etf' && cls !== 'commodity') return false;
      if (sector !== 'All' && s.sector !== sector) return false;
      const pos = portfolio[s.ticker];
      const hasPosition = (pos?.shares || 0) > 0 || (pos?.shortShares || 0) > 0;
      if (onlyOwned && !hasPosition) return false;
      if (!q) return true;
      return (
        s.ticker.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.sector.toLowerCase().includes(q) ||
        (s.networkName || '').toLowerCase().includes(q)
      );
    });
  }, [stocks, marketTab, sector, query, onlyOwned, portfolio]);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#040710]/88 p-2 sm:p-4 md:p-6">
      <div className="w-full max-w-6xl max-h-[92dvh] rounded-xl bg-[#090f1d] border border-slate-800 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-800">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-white">
              Galactic Stock &amp; Crypto Exchange
            </h2>
            <span className="text-xs font-mono-tabular text-amber-400">
              Cash: {formatCredits(credits)} CR
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowAiTape((s) => !s)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                showAiTape
                  ? 'bg-cyan-500/15 border border-cyan-500/40 text-cyan-200'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-cyan-400" />
              AI Tape ({aiTrades.length})
            </button>
            <button
              onClick={onOpenGlossary}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 text-slate-200 text-xs font-medium hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
              Glossary
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label="Close exchange"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Primary Market Section Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-2.5 border-b border-slate-800 bg-[#070c18]">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <button
              onClick={() => handleSwitchMarketTab('stocks')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                marketTab === 'stocks'
                  ? 'bg-cyan-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Stocks ({counts.stockCount})
            </button>
            <button
              onClick={() => handleSwitchMarketTab('crypto')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                marketTab === 'crypto'
                  ? 'bg-purple-500 text-white'
                  : 'bg-slate-900 text-purple-200 hover:bg-slate-800'
              }`}
            >
              <Coins className="w-3.5 h-3.5" />
              Crypto ({counts.cryptoCount})
            </button>
            <button
              onClick={() => handleSwitchMarketTab('funds')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                marketTab === 'funds'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              ETFs &amp; Funds ({counts.fundCount})
            </button>
            {isAdmin && onCreateCustomAsset && (
              <button
                onClick={() => handleSwitchMarketTab('admin_forge')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  marketTab === 'admin_forge'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-amber-500/15 border border-amber-500/35 text-amber-300 hover:bg-amber-500/25'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                Admin Asset Forge
              </button>
            )}
          </div>

          {marketTab === 'crypto' && (
            <span className="text-[11px] font-mono-tabular text-purple-300/90">
              24/7 High-Volatility Digital Tokens · Staking APY &amp; Margin Shorts Active
            </span>
          )}
        </div>

        {/* Portfolio Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 px-4 sm:px-6 py-3.5 border-b border-slate-800 bg-[#0b1222]">
          <div>
            <div className="text-[11px] text-slate-400">Total Market Equity</div>
            <div className="font-mono-tabular text-sm sm:text-base font-semibold text-white">
              {formatCredits(summary.marketValue)} CR
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Unrealized P&amp;L (Long + Short)</div>
            <div
              className={`font-mono-tabular text-sm sm:text-base font-semibold ${
                summary.unrealized >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {summary.unrealized >= 0 ? '+' : ''}
              {formatCredits(summary.unrealized)} CR ({summary.unrealizedPct >= 0 ? '+' : ''}
              {summary.unrealizedPct.toFixed(1)}%)
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Short Margin &amp; P&amp;L</div>
            <div className="font-mono-tabular text-sm sm:text-base font-semibold text-slate-200">
              {formatCredits(summary.shortCollateralTotal)} CR{' '}
              {summary.shortCollateralTotal > 0 && (
                <span
                  className={`text-xs ${
                    summary.shortUnrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  ({summary.shortUnrealizedPnl >= 0 ? '+' : ''}
                  {formatCredits(summary.shortUnrealizedPnl)})
                </span>
              )}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Dividends &amp; Staking Yield</div>
            <div className="font-mono-tabular text-sm sm:text-base font-semibold text-cyan-300">
              +{formatCredits(summary.yieldPerMin)} CR/min
            </div>
          </div>
        </div>

        {/* Live AI Planetary Citizen Trading Tape */}
        {showAiTape && (
          <div className="px-4 sm:px-6 py-2.5 border-b border-slate-800 bg-[#070d1a]">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                <Activity className="w-3.5 h-3.5 text-cyan-400" />
                Live AI Citizen Order Flow (Stocks &amp; Crypto)
              </div>
              <span className="text-[11px] text-slate-400">
                Planetary citizens trade stocks, stake crypto, chase meme pumps &amp; short squeezes
              </span>
            </div>
            {aiTrades.length === 0 ? (
              <div className="text-xs text-slate-400 font-mono-tabular">
                Awaiting next 20s market tick — AI planetary traders will post live orders automatically.
              </div>
            ) : (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {aiTrades.slice(0, 12).map((t) => {
                  const badgeClass =
                    t.action === 'buy'
                      ? 'text-emerald-300 border-emerald-500/35 bg-emerald-500/10'
                      : t.action === 'cover'
                        ? 'text-cyan-300 border-cyan-500/35 bg-cyan-500/10'
                        : t.action === 'short'
                          ? 'text-rose-300 border-rose-500/35 bg-rose-500/10'
                          : 'text-amber-300 border-amber-500/35 bg-amber-500/10';
                  return (
                    <div
                      key={t.id}
                      className="shrink-0 px-2.5 py-1.5 rounded-md bg-slate-900/90 border border-slate-800 text-[11px] font-mono-tabular flex items-center gap-2"
                    >
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] uppercase font-bold ${badgeClass}`}
                      >
                        {t.action}
                      </span>
                      <span
                        className={`font-semibold ${
                          t.assetClass === 'crypto' ? 'text-purple-300' : 'text-white'
                        }`}
                      >
                        {t.ticker}
                      </span>
                      <span className="text-slate-300">
                        {t.shares.toLocaleString()} @ {formatAssetPrice(t.price)}
                      </span>
                      <span className="text-slate-400">
                        {t.traderName} ({t.planetName}) · {t.reason}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Admin Forge View OR Live Market Listings */}
        {marketTab === 'admin_forge' && isAdmin && onCreateCustomAsset ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <AdminAssetForge
              listings={stocks}
              onCreateAsset={onCreateCustomAsset}
              onDeleteCustomAsset={(id, ticker) => onDeleteCustomAsset?.(id, ticker)}
              onTriggerCatalyst={(ticker, pct) => onTriggerCatalyst?.(ticker, pct)}
            />
          </div>
        ) : (
          <>
            {/* Filter & Order Desk Controls */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 px-4 sm:px-6 py-3 border-b border-slate-800">
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5 lg:pb-0">
                {activeSectors.map((sec) => (
                  <button
                    key={sec}
                    onClick={() => setSector(sec)}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                      sector === sec
                        ? marketTab === 'crypto'
                          ? 'bg-purple-500 text-white font-semibold'
                          : 'bg-cyan-500 text-slate-950 font-semibold'
                        : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {sec}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Long vs Short Desk Segmented Switch */}
                <div className="inline-flex rounded-lg bg-slate-950 border border-slate-800 p-0.5">
                  <button
                    onClick={() => setDeskMode('long')}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      deskMode === 'long'
                        ? marketTab === 'crypto'
                          ? 'bg-purple-500 text-white'
                          : 'bg-cyan-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Long (Buy / Sell)
                  </button>
                  <button
                    onClick={() => setDeskMode('short')}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      deskMode === 'short'
                        ? 'bg-rose-500 text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Short (Bet Down)
                  </button>
                </div>

                <button
                  onClick={() => setOnlyOwned((o) => !o)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    onlyOwned
                      ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  My Positions
                </button>
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search ticker..."
                  className="w-36 sm:w-40 px-3 py-1.5 rounded-md bg-slate-900 border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            {/* Short Desk Info Bar */}
            {deskMode === 'short' && (
              <div className="px-4 sm:px-6 py-2 bg-rose-950/30 border-b border-rose-500/25 text-[11px] text-rose-200 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong>Short Selling Desk:</strong> Lock 100% cash collateral to borrow &amp; sell{' '}
                  {marketTab === 'crypto' ? 'coins' : 'shares'} now. Profit when prices fall; cover anytime.
                </span>
                <span className="font-mono-tabular text-rose-300">
                  Borrow Fee: 0.35%/tick · Margin Call at 85% collateral loss
                </span>
              </div>
            )}

            {/* Asset Listings */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              {visibleStocks.length === 0 ? (
                <div className="rounded-lg border border-slate-800 bg-[#0c1324] p-8 text-center text-sm text-slate-400">
                  No listings match the active filter.
                </div>
              ) : (
                <div className="border border-slate-800 rounded-lg bg-[#0c1324] divide-y divide-slate-800/80">
                  {visibleStocks.map((stock) => {
                    const isCrypto = stock.assetClass === 'crypto';
                    const pos = portfolio[stock.ticker];
                    const sharesHeld = pos?.shares || 0;
                    const shortHeld = pos?.shortShares || 0;
                    const shortEntry = pos?.shortAvgEntry || stock.price;
                    const shortCollateral = pos?.shortCollateral || 0;

                    const delta = stock.price - stock.previousPrice;
                    const deltaPct =
                      stock.previousPrice > 0 ? (delta / stock.previousPrice) * 100 : 0;
                    const positive = delta >= 0;
                    const maxAffordable = Math.floor(credits / Math.max(0.01, stock.price));
                    const longPnl =
                      sharesHeld > 0 ? Math.round((stock.price - pos.avgCost) * sharesHeld) : 0;
                    const shortPnl =
                      shortHeld > 0 ? Math.round((shortEntry - stock.price) * shortHeld) : 0;
                    const shortInt = stock.shortInterestPct ?? 4.5;
                    const vol = stock.volatility ?? 1;
                    const yieldRate = isCrypto
                      ? (stock.stakingApyPct ?? stock.dividendYieldPct)
                      : stock.dividendYieldPct;
                    const quickStep = isCrypto && stock.price < 5 ? 100 : 10;
                    const bulkStep = isCrypto && stock.price < 5 ? 1000 : 100;

                    return (
                      <div
                        key={stock.ticker}
                        className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4 text-xs"
                      >
                        <div className="flex items-start gap-4 min-w-0 flex-1">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`font-mono-tabular font-bold text-sm ${
                                  isCrypto ? 'text-purple-300' : 'text-cyan-300'
                                }`}
                              >
                                {stock.ticker}
                              </span>
                              <span className="font-display font-semibold text-sm text-white">
                                {stock.name}
                              </span>
                              <span className="text-slate-600" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-slate-400">{stock.sector}</span>
                              {stock.networkName && (
                                <span className="px-1.5 py-0.5 rounded bg-purple-500/15 border border-purple-500/30 text-[10px] font-mono-tabular text-purple-200">
                                  {stock.networkName}
                                </span>
                              )}
                              {stock.customCreated && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-mono-tabular text-amber-300">
                                  Admin Launch
                                </span>
                              )}
                              <span
                                className={`font-mono-tabular text-[11px] ${
                                  shortInt >= 14 ? 'text-rose-300 font-semibold' : 'text-slate-400'
                                }`}
                              >
                                SI {shortInt.toFixed(1)}%
                              </span>
                            </div>
                            <p className="text-slate-400 leading-relaxed">{stock.description}</p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tabular text-[11px] text-slate-400">
                              <span>Cap {formatCredits(stock.marketCap)}</span>
                              {isCrypto ? (
                                <>
                                  <span>Vol {vol.toFixed(1)}×</span>
                                  <span>Supply {formatCredits(stock.sharesOutstanding)}</span>
                                  <span className="text-purple-300">
                                    Stake {yieldRate.toFixed(1)}% APY
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span>P/E {stock.peRatio.toFixed(1)}×</span>
                                  <span>EPS {stock.eps.toFixed(2)}</span>
                                  <span className="text-emerald-300">
                                    Div {yieldRate.toFixed(1)}%
                                  </span>
                                </>
                              )}
                              {sharesHeld > 0 && (
                                <span className="text-amber-300">
                                  Long: {sharesHeld.toLocaleString()} (Avg{' '}
                                  {formatAssetPrice(pos.avgCost)} ·{' '}
                                  <span className={longPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                                    {longPnl >= 0 ? '+' : ''}
                                    {formatCredits(longPnl)} CR
                                  </span>
                                  )
                                </span>
                              )}
                              {shortHeld > 0 && (
                                <span className="text-rose-300">
                                  Short: {shortHeld.toLocaleString()} (Entry{' '}
                                  {formatAssetPrice(shortEntry)} · Margin{' '}
                                  {formatCredits(shortCollateral)} ·{' '}
                                  <span className={shortPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                                    {shortPnl >= 0 ? '+' : ''}
                                    {formatCredits(shortPnl)} CR
                                  </span>
                                  )
                                </span>
                              )}
                            </div>
                            {stock.lastAiAction && (
                              <div className="text-[11px] font-mono-tabular text-cyan-300/85">
                                AI Flow: {stock.lastAiAction}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 shrink-0">
                          <div className="flex items-center gap-3">
                            <MiniSparkline values={stock.history} positive={positive} />
                            <div className="text-right min-w-[88px]">
                              <div className="font-mono-tabular text-sm font-bold text-white">
                                {formatAssetPrice(stock.price)} CR
                              </div>
                              <div
                                className={`inline-flex items-center justify-end gap-0.5 font-mono-tabular text-[11px] font-medium ${
                                  positive ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {positive ? (
                                  <TrendingUp className="w-3 h-3" />
                                ) : (
                                  <TrendingDown className="w-3 h-3" />
                                )}
                                {positive ? '+' : ''}
                                {deltaPct.toFixed(1)}%
                              </div>
                            </div>
                          </div>

                          {deskMode === 'long' ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                disabled={maxAffordable < 1}
                                onClick={() => onTradeStock(stock.ticker, 1)}
                                className={`px-2.5 py-1.5 rounded-md font-semibold disabled:bg-slate-800 disabled:text-slate-500 transition-colors cursor-pointer ${
                                  isCrypto
                                    ? 'bg-purple-500 text-white hover:bg-purple-400'
                                    : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                                }`}
                              >
                                Buy 1
                              </button>
                              <button
                                disabled={maxAffordable < quickStep}
                                onClick={() => onTradeStock(stock.ticker, quickStep)}
                                className="px-2.5 py-1.5 rounded-md bg-slate-800 text-slate-100 hover:bg-slate-700 disabled:opacity-35 transition-colors cursor-pointer"
                              >
                                +{quickStep}
                              </button>
                              <button
                                disabled={maxAffordable < bulkStep}
                                onClick={() => onTradeStock(stock.ticker, bulkStep)}
                                className="px-2.5 py-1.5 rounded-md bg-slate-800 text-slate-100 hover:bg-slate-700 disabled:opacity-35 transition-colors cursor-pointer"
                              >
                                +{bulkStep}
                              </button>
                              <button
                                disabled={maxAffordable < 1}
                                onClick={() =>
                                  onTradeStock(
                                    stock.ticker,
                                    Math.min(isCrypto && stock.price < 5 ? 50_000 : 5_000, maxAffordable),
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-md bg-slate-800 text-cyan-300 hover:bg-slate-700 disabled:opacity-35 transition-colors cursor-pointer"
                              >
                                Max
                              </button>
                              <button
                                disabled={sharesHeld < 1}
                                onClick={() => onTradeStock(stock.ticker, -1)}
                                className="px-2.5 py-1.5 rounded-md bg-slate-800 text-amber-300 hover:bg-slate-700 disabled:opacity-35 transition-colors cursor-pointer"
                              >
                                Sell 1
                              </button>
                              <button
                                disabled={sharesHeld < 1}
                                onClick={() => onTradeStock(stock.ticker, -sharesHeld)}
                                className="px-2.5 py-1.5 rounded-md bg-amber-500/20 border border-amber-500/40 text-amber-200 hover:bg-amber-500/30 disabled:opacity-35 transition-colors cursor-pointer"
                              >
                                Sell All
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                disabled={maxAffordable < 1}
                                onClick={() => onShortStock(stock.ticker, 1)}
                                className="px-2.5 py-1.5 rounded-md bg-rose-500 text-white font-semibold hover:bg-rose-400 disabled:bg-slate-800 disabled:text-slate-500 transition-colors cursor-pointer"
                              >
                                Short 1
                              </button>
                              <button
                                disabled={maxAffordable < quickStep}
                                onClick={() => onShortStock(stock.ticker, quickStep)}
                                className="px-2.5 py-1.5 rounded-md bg-slate-800 text-rose-200 hover:bg-slate-700 disabled:opacity-35 transition-colors cursor-pointer"
                              >
                                -{quickStep}
                              </button>
                              <button
                                disabled={maxAffordable < bulkStep}
                                onClick={() => onShortStock(stock.ticker, bulkStep)}
                                className="px-2.5 py-1.5 rounded-md bg-slate-800 text-rose-200 hover:bg-slate-700 disabled:opacity-35 transition-colors cursor-pointer"
                              >
                                -{bulkStep}
                              </button>
                              <button
                                disabled={maxAffordable < 1}
                                onClick={() =>
                                  onShortStock(
                                    stock.ticker,
                                    Math.min(isCrypto && stock.price < 5 ? 25_000 : 2_500, maxAffordable),
                                  )
                                }
                                className="px-2.5 py-1.5 rounded-md bg-slate-800 text-rose-300 hover:bg-slate-700 disabled:opacity-35 transition-colors cursor-pointer"
                              >
                                Max Short
                              </button>
                              <button
                                disabled={shortHeld < 1}
                                onClick={() => onShortStock(stock.ticker, -1)}
                                className="px-2.5 py-1.5 rounded-md bg-slate-800 text-emerald-300 hover:bg-slate-700 disabled:opacity-35 transition-colors cursor-pointer"
                              >
                                Cover 1
                              </button>
                              <button
                                disabled={shortHeld < 1}
                                onClick={() => onShortStock(stock.ticker, -shortHeld)}
                                className="px-2.5 py-1.5 rounded-md bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-35 transition-colors cursor-pointer"
                              >
                                Cover All
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
