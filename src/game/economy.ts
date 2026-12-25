import type {
  ActiveLoan,
  CitizenRole,
  CreditRating,
  EconomySnapshot,
  LoanOffer,
  OwnedAssetTerms,
  PlanetaryCitizen,
  ResourceId,
  SeizedEnterprise,
  StarSystem,
} from '../types/game';
import { ADMIN_TAX_SHARE, RESOURCES } from './crafting';
import { createRng } from './universe';

export const MAX_LOAN_INTEREST_PCT = 10;
export const ECONOMY_TICK_MS = 20_000; // Live 20s simulation heartbeat

const FIRST_NAMES = [
  'Kael', 'Mira', 'Soren', 'Lyra', 'Dax', 'Vesper', 'Talia', 'Orin',
  'Nadia', 'Cassian', 'Zara', 'Bram', 'Elara', 'Ronan', 'Celine', 'Kieran',
  'Sable', 'Torin', 'Veda', 'Juno', 'Marek', 'Ayla', 'Corvus', 'Hana',
];

const LAST_NAMES = [
  'Vance', 'Korr', 'Solis', 'Mercer', 'Hale', 'Kestrel', 'Draco', 'Okafor',
  'Chen', 'Alvarez', 'Sato', 'Reyes', 'Lindqvist', 'Bauer', 'Kowalski', 'Nadir',
  'Sterling', 'Cross', 'Morrow', 'Valk', 'Tarkin', 'Hollis', 'Aurelius', 'Quin',
];

const ROLE_META: Record<
  CitizenRole,
  { label: string; suitColor: string; businessSuffix: string; consumes: ResourceId[] }
> = {
  prospector: {
    label: 'Prospector',
    suitColor: '#f59e0b',
    businessSuffix: 'Deep-Core Extraction',
    consumes: ['ferrite', 'plasma_isotope', 'cryo_silica'],
  },
  refiner: {
    label: 'Bullion Refiner',
    suitColor: '#e2e8f0',
    businessSuffix: 'Smelting & Assay Works',
    consumes: ['ferrite', 'silver', 'gold'],
  },
  merchant: {
    label: 'Trade Broker',
    suitColor: '#06b6d4',
    businessSuffix: 'Freeport Exchange',
    consumes: ['xeno_spores', 'titanium_alloy', 'photonic_lens'],
  },
  industrialist: {
    label: 'Industrialist',
    suitColor: '#a78bfa',
    businessSuffix: 'Orbital Foundry',
    consumes: ['void_carbon', 'platinum', 'quantum_core'],
  },
  steward: {
    label: 'Colony Steward',
    suitColor: '#10b981',
    businessSuffix: 'Civic Supply Authority',
    consumes: ['aetherium', 'xeno_spores', 'nanoweave'],
  },
};

const ROLES: CitizenRole[] = ['prospector', 'refiner', 'merchant', 'industrialist', 'steward'];

const RATING_BASE_RISK: Record<CreditRating, number> = {
  AAA: 3,
  AA: 6,
  A: 10,
  B: 16,
  C: 24,
};

const LOAN_PURPOSES = [
  'Expand deep-vein gold & platinum drills',
  'Construct automated ore smelter bays',
  'Charter heavy bulk freighter convoy',
  'Open planetary bullion vault & trading floor',
  'Upgrade refinery power conduits for higher output',
  'Finance frontier colony infrastructure expansion',
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 7;
}

export function getCitizenRoleLabel(role: CitizenRole): string {
  return ROLE_META[role].label;
}

export function getMarketCondition(supply: number, demand: number): {
  label: 'Shortage' | 'Tight' | 'Balanced' | 'Surplus';
  tone: 'rose' | 'amber' | 'slate' | 'emerald';
  ratio: number;
} {
  const ratio = demand / Math.max(20, supply);
  if (ratio >= 1.35) return { label: 'Shortage', tone: 'rose', ratio };
  if (ratio >= 1.12) return { label: 'Tight', tone: 'amber', ratio };
  if (ratio <= 0.82) return { label: 'Surplus', tone: 'emerald', ratio };
  return { label: 'Balanced', tone: 'slate', ratio };
}

export function computeEffectiveDefaultRisk(baseRiskPct: number, interestRatePct: number): number {
  const clampedRate = Math.max(1, Math.min(MAX_LOAN_INTEREST_PCT, interestRatePct));
  // Higher interest rates earn more profit but increase borrower strain slightly
  const ratePenalty = Math.max(0, clampedRate - 4) * 1.45;
  return Math.min(48, Math.round(baseRiskPct + ratePenalty));
}

export function generateGalaxyCitizens(systems: StarSystem[], universeSeed: string): PlanetaryCitizen[] {
  const citizens: PlanetaryCitizen[] = [];
  const ratings: CreditRating[] = ['AAA', 'AA', 'A', 'B', 'C'];

  for (const sys of systems) {
    for (const planet of sys.planets) {
      const rng = createRng(hashSeed(`${universeSeed}:${planet.id}:citizens`));
      const count = 4 + Math.floor(rng() * 4); // 4-7 named AI characters per planet
      for (let idx = 0; idx < count; idx++) {
        const first = FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)];
        const last = LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)];
        const role = ROLES[(idx + Math.floor(rng() * ROLES.length)) % ROLES.length];
        const meta = ROLE_META[role];

        // Pick specialty favoring the planet's precious metals & biome resources
        const specialtyPool: ResourceId[] = [...planet.resources];
        if (planet.metalDeposits.gold >= 50) specialtyPool.push('gold');
        if (planet.metalDeposits.platinum >= 45) specialtyPool.push('platinum');
        if (planet.metalDeposits.silver >= 50) specialtyPool.push('silver');
        const specialtyResource = specialtyPool[Math.floor(rng() * specialtyPool.length)] || 'silver';
        const consumesResource = meta.consumes[Math.floor(rng() * meta.consumes.length)] || 'ferrite';

        const ratingRoll = rng();
        const creditRating: CreditRating =
          ratingRoll < 0.16
            ? ratings[0]
            : ratingRoll < 0.4
              ? ratings[1]
              : ratingRoll < 0.7
                ? ratings[2]
                : ratingRoll < 0.9
                  ? ratings[3]
                  : ratings[4];

        const baseOutput = Math.round((35_000 + rng() * 195_000) * (1 + planet.metalDeposits.gold / 180));
        const capital = Math.round(baseOutput * (6 + rng() * 14));

        citizens.push({
          id: `npc-${planet.id}-${idx}`,
          name: `${first} ${last}`,
          role,
          planetId: planet.id,
          planetName: planet.name,
          systemId: sys.id,
          creditRating,
          specialtyResource,
          consumesResource,
          businessName: `${last} ${meta.businessSuffix}`,
          outputPerMin: baseOutput,
          capital,
          suitColor: meta.suitColor,
        });
      }
    }
  }

  return citizens;
}

export function generateLoanOffers(
  citizens: PlanetaryCitizen[],
  activeLoans: ActiveLoan[],
  seizedEnterprises: SeizedEnterprise[],
  currentSystemId: string,
  tickCycle = 0,
): LoanOffer[] {
  const busyBorrowerIds = new Set(
    activeLoans.filter((l) => l.status === 'active' || l.status === 'defaulted').map((l) => l.borrowerId),
  );
  const seizedNames = new Set(seizedEnterprises.map((s) => s.name));

  // Prioritize citizens in the current system first, plus high-value borrowers galaxy-wide
  const localCitizens = citizens.filter((c) => c.systemId === currentSystemId && !busyBorrowerIds.has(c.id));
  const externalCitizens = citizens.filter((c) => c.systemId !== currentSystemId && !busyBorrowerIds.has(c.id));
  const pool = [...localCitizens.slice(0, 8), ...externalCitizens.slice(0, 8)];

  const offers: LoanOffer[] = [];
  for (let i = 0; i < pool.length; i++) {
    const c = pool[i];
    const rng = createRng(hashSeed(`${c.id}:offer:${Math.floor(tickCycle / 3)}`));

    // Principal scaled to be accessible early (25K - 2.5M) up to larger planet deals
    const scaleTier = i % 3 === 0 ? 0.28 : i % 3 === 1 ? 0.9 : 2.1;
    const requestedPrincipal = Math.max(
      25_000,
      Math.round((c.capital * 0.45 * scaleTier) / 5_000) * 5_000,
    );
    const termInstallments = 5 + Math.floor(rng() * 6); // 5-10 live ticks
    const baseDefaultRiskPct = RATING_BASE_RISK[c.creditRating];
    const purpose = LOAN_PURPOSES[Math.floor(rng() * LOAN_PURPOSES.length)];

    const pledgeEnterprise = !seizedNames.has(c.businessName) && rng() > 0.35;
    if (pledgeEnterprise) {
      const incomePerMin = Math.max(12_000, Math.round(requestedPrincipal * 0.085));
      offers.push({
        id: `offer-${c.id}-${Math.floor(tickCycle / 3)}`,
        borrowerId: c.id,
        borrowerName: c.name,
        borrowerRole: c.role,
        creditRating: c.creditRating,
        planetId: c.planetId,
        planetName: c.planetName,
        systemId: c.systemId,
        businessName: c.businessName,
        requestedPrincipal,
        termInstallments,
        baseDefaultRiskPct,
        purpose,
        collateral: {
          type: 'enterprise',
          label: `${c.businessName} (Deed)`,
          estimatedValue: Math.round(requestedPrincipal * 1.35),
          incomePerMin,
          resourceId: c.specialtyResource,
        },
      });
    } else {
      const bullionOrder: ResourceId[] = ['platinum', 'gold', 'silver'];
      const resId = bullionOrder[Math.floor(rng() * bullionOrder.length)];
      const unitVal = RESOURCES[resId].basePrice;
      const quantity = Math.max(4, Math.round((requestedPrincipal * 1.25) / unitVal));
      offers.push({
        id: `offer-${c.id}-${Math.floor(tickCycle / 3)}`,
        borrowerId: c.id,
        borrowerName: c.name,
        borrowerRole: c.role,
        creditRating: c.creditRating,
        planetId: c.planetId,
        planetName: c.planetName,
        systemId: c.systemId,
        businessName: c.businessName,
        requestedPrincipal,
        termInstallments,
        baseDefaultRiskPct,
        purpose,
        collateral: {
          type: 'bullion',
          label: `${quantity}× ${RESOURCES[resId].name}`,
          estimatedValue: quantity * unitVal,
          resourceId: resId,
          quantity,
        },
      });
    }
  }

  return offers;
}

export function createActiveLoanFromOffer(offer: LoanOffer, interestRatePct: number): ActiveLoan {
  const rate = Math.max(1, Math.min(MAX_LOAN_INTEREST_PCT, Number(interestRatePct.toFixed(1))));
  const totalDue = Math.round(offer.requestedPrincipal * (1 + rate / 100));
  return {
    id: `loan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    borrowerId: offer.borrowerId,
    borrowerName: offer.borrowerName,
    borrowerRole: offer.borrowerRole,
    creditRating: offer.creditRating,
    planetId: offer.planetId,
    planetName: offer.planetName,
    systemId: offer.systemId,
    principal: offer.requestedPrincipal,
    interestRate: rate,
    totalDue,
    remainingBalance: totalDue,
    installmentsTotal: offer.termInstallments,
    installmentsPaid: 0,
    missedPayments: 0,
    status: 'active',
    collateral: offer.collateral,
  };
}

export function applyPlayerTradeSupplyDemand(
  systems: StarSystem[],
  systemId: string,
  resourceId: ResourceId,
  deltaQty: number, // positive = player bought (reduces supply, raises demand); negative = player sold
): StarSystem[] {
  return systems.map((sys) => {
    if (sys.id !== systemId) return sys;
    const prevState = sys.marketState[resourceId];
    const basePrice = RESOURCES[resourceId].basePrice;
    const curSupply = prevState?.supply ?? 180;
    const curDemand = prevState?.demand ?? 180;

    // Buying tightens supply and nudges demand up; selling floods supply and softens demand
    const absQty = Math.abs(deltaQty);
    const nextSupply = Math.max(
      25,
      Math.min(1800, Math.round(deltaQty > 0 ? curSupply - absQty * 1.15 : curSupply + absQty * 1.15)),
    );
    const nextDemand = Math.max(
      25,
      Math.min(1800, Math.round(deltaQty > 0 ? curDemand + absQty * 0.45 : curDemand - absQty * 0.35)),
    );

    const ratio = Math.max(0.45, Math.min(2.65, nextDemand / Math.max(25, nextSupply)));
    const nextPrice = Math.max(25, Math.round(basePrice * ratio));
    const prevPrice = prevState?.price || basePrice;
    const changePct = Number((((nextPrice - prevPrice) / Math.max(1, prevPrice)) * 100).toFixed(1));

    // Active commerce also grows the sector GDP slightly
    const tradeVolumeCredits = absQty * nextPrice;
    const gdpBump = Math.round(tradeVolumeCredits * 18);
    const nextSectorGdp = sys.sectorGdp + gdpBump;

    return {
      ...sys,
      sectorGdp: nextSectorGdp,
      growthMultiplier: Number((nextSectorGdp / Math.max(1, sys.baseSectorGdp)).toFixed(4)),
      marketPrices: {
        ...sys.marketPrices,
        [resourceId]: nextPrice,
      },
      marketState: {
        ...sys.marketState,
        [resourceId]: {
          supply: nextSupply,
          demand: nextDemand,
          price: nextPrice,
          priceChangePct: changePct,
        },
      },
    };
  });
}

export function applyEconomySnapshotToSystems(
  systems: StarSystem[],
  snapshot?: EconomySnapshot,
): StarSystem[] {
  if (!snapshot?.systemGrowth) return systems;
  return systems.map((sys) => {
    const mult = Math.max(1, Number(snapshot.systemGrowth[sys.id]) || 1);
    return {
      ...sys,
      growthMultiplier: mult,
      sectorGdp: Math.round(sys.baseSectorGdp * mult),
      planets: sys.planets.map((p) => ({
        ...p,
        growthMultiplier: mult,
        population: Math.round(p.population * (1 + (mult - 1) * 0.65)),
      })),
    };
  });
}

export interface EconomyTickResult {
  nextSystems: StarSystem[];
  nextLoans: ActiveLoan[];
  loanRepaymentCredits: number;
  interestTaxCollected: number;
  seizedEnterprisePayout: number;
  seizedEnterpriseTax: number;
  adminTaxShareEarned: number;
  events: string[];
  snapshot: EconomySnapshot;
}

export function runLiveEconomyTick(params: {
  systems: StarSystem[];
  citizens: PlanetaryCitizen[];
  loans: ActiveLoan[];
  seizedEnterprises: SeizedEnterprise[];
  ownedStations: Record<string, OwnedAssetTerms>;
  ownedPlanets: Record<string, OwnedAssetTerms>;
  reinvestBonus: number;
  tickCount: number;
}): EconomyTickResult {
  const {
    systems,
    citizens,
    loans,
    seizedEnterprises,
    ownedStations,
    ownedPlanets,
    reinvestBonus,
    tickCount,
  } = params;

  const events: string[] = [];

  // Map active funded loans per system/planet so lending visibly fuels planetary growth
  const fundedBySystem = new Map<string, number>();
  const fundedByPlanet = new Map<string, number>();
  for (const loan of loans) {
    if (loan.status === 'active' || loan.status === 'repaid') {
      fundedBySystem.set(loan.systemId, (fundedBySystem.get(loan.systemId) || 0) + 1);
      fundedByPlanet.set(loan.planetId, (fundedByPlanet.get(loan.planetId) || 0) + 1);
    }
  }

  // Group citizen production & consumption per system
  const citizensBySystem = new Map<string, PlanetaryCitizen[]>();
  for (const c of citizens) {
    const arr = citizensBySystem.get(c.systemId) || [];
    arr.push(c);
    citizensBySystem.set(c.systemId, arr);
  }

  // 1. Advance Supply, Demand, Prices, Planetary Population & Galactic GDP
  const systemGrowth: Record<string, number> = {};
  let totalBaseGdp = 0;
  let totalLiveGdp = 0;

  const nextSystems = systems.map((sys) => {
    const sysCitizens = citizensBySystem.get(sys.id) || [];
    const rng = createRng(hashSeed(`${sys.id}:tick:${tickCount}`));
    const activeLoanBoost = (fundedBySystem.get(sys.id) || 0) * 0.0018;
    const ownedInSector =
      Object.values(ownedStations).filter((s) => s.systemId === sys.id).length +
      Object.values(ownedPlanets).filter((p) => p.systemId === sys.id).length * 2;
    const playerInvestBoost = ownedInSector * 0.0012;

    // Citizen activity + reinvestment + player loans compound GDP steadily each 20s tick
    const tickGrowthRate = (0.0008 + activeLoanBoost + playerInvestBoost) * reinvestBonus;
    const nextGrowthMult = Number(Math.min(5, sys.growthMultiplier * (1 + tickGrowthRate)).toFixed(5));
    const nextSectorGdp = Math.round(sys.baseSectorGdp * nextGrowthMult);
    systemGrowth[sys.id] = nextGrowthMult;
    totalBaseGdp += sys.baseSectorGdp;
    totalLiveGdp += nextSectorGdp;

    // Aggregate AI production (supply) & consumption (demand)
    const prodDelta: Partial<Record<ResourceId, number>> = {};
    const consDelta: Partial<Record<ResourceId, number>> = {};
    for (const c of sysCitizens) {
      prodDelta[c.specialtyResource] = (prodDelta[c.specialtyResource] || 0) + 4 + Math.floor(rng() * 5);
      consDelta[c.consumesResource] = (consDelta[c.consumesResource] || 0) + 4 + Math.floor(rng() * 6);
    }

    const nextMarketPrices = { ...sys.marketPrices };
    const nextMarketState = { ...sys.marketState };

    for (const res of Object.values(RESOURCES)) {
      const cur = sys.marketState[res.id] || {
        supply: 180,
        demand: 180,
        price: sys.marketPrices[res.id] || res.basePrice,
        priceChangePct: 0,
      };
      // Mean reversion toward growing sector baseline + AI citizen supply/demand waves
      const targetLevel = Math.round(180 * nextGrowthMult);
      const waveSupply = (prodDelta[res.id] || 0) + Math.round((rng() - 0.48) * 18);
      const waveDemand = (consDelta[res.id] || 0) + Math.round((rng() - 0.44) * 20);
      const revertSupply = Math.round((targetLevel - cur.supply) * 0.07);
      const revertDemand = Math.round((targetLevel - cur.demand) * 0.07);

      const nextSupply = Math.max(30, Math.min(2000, cur.supply + waveSupply + revertSupply));
      const nextDemand = Math.max(30, Math.min(2000, cur.demand + waveDemand + revertDemand));
      const ratio = Math.max(0.45, Math.min(2.65, nextDemand / Math.max(25, nextSupply)));
      // Rising GDP lifts baseline commodity demand mildly
      const gdpDemandBoost = 1 + Math.min(0.6, (nextGrowthMult - 1) * 0.25);
      const nextPrice = Math.max(25, Math.round(res.basePrice * ratio * gdpDemandBoost));
      const priceChangePct = Number((((nextPrice - cur.price) / Math.max(1, cur.price)) * 100).toFixed(1));

      nextMarketPrices[res.id] = nextPrice;
      nextMarketState[res.id] = {
        supply: nextSupply,
        demand: nextDemand,
        price: nextPrice,
        priceChangePct,
      };
    }

    const nextPlanets = sys.planets.map((p) => {
      const pLoans = fundedByPlanet.get(p.id) || 0;
      const pGrowth = Number(Math.min(5, p.growthMultiplier * (1 + tickGrowthRate + pLoans * 0.0012)).toFixed(5));
      const popGain = Math.max(40, Math.round(p.population * (0.0009 + pLoans * 0.0015)));
      return {
        ...p,
        growthMultiplier: pGrowth,
        population: p.population + popGain,
      };
    });

    return {
      ...sys,
      sectorGdp: nextSectorGdp,
      growthMultiplier: nextGrowthMult,
      planets: nextPlanets,
      marketPrices: nextMarketPrices,
      marketState: nextMarketState,
    };
  });

  // 2. Process Active Loan Installments, Interest Payments, and Default Rolls
  let loanRepaymentCredits = 0;
  let interestTaxCollected = 0;

  const nextLoans = loans.map((loan) => {
    if (loan.status !== 'active') return loan;

    const rng = createRng(hashSeed(`${loan.id}:tick:${tickCount}`));
    const baseRisk = RATING_BASE_RISK[loan.creditRating] || 10;
    const effectiveRiskPct = computeEffectiveDefaultRisk(baseRisk, loan.interestRate);
    // Per-tick miss chance scaled from effective annual risk
    const missChance = (effectiveRiskPct / 100) * 0.38;

    if (rng() < missChance) {
      const missed = loan.missedPayments + 1;
      if (missed >= 2) {
        events.push(`${loan.borrowerName} defaulted — collateral ready to seize`);
        return {
          ...loan,
          missedPayments: missed,
          status: 'defaulted' as const,
        };
      }
      events.push(`${loan.borrowerName} missed a loan installment (1 strike)`);
      return {
        ...loan,
        missedPayments: missed,
      };
    }

    const remainingInstallments = Math.max(1, loan.installmentsTotal - loan.installmentsPaid);
    const installmentAmount =
      remainingInstallments === 1
        ? loan.remainingBalance
        : Math.min(loan.remainingBalance, Math.round(loan.totalDue / loan.installmentsTotal));

    const nextBalance = Math.max(0, loan.remainingBalance - installmentAmount);
    const nextPaid = loan.installmentsPaid + 1;
    const repaid = nextBalance <= 0 || nextPaid >= loan.installmentsTotal;

    loanRepaymentCredits += installmentAmount;
    const interestPortion = Math.round(installmentAmount * (loan.interestRate / (100 + loan.interestRate)));
    interestTaxCollected += Math.round(interestPortion * 0.05);

    if (repaid) {
      events.push(`${loan.borrowerName} fully repaid loan (${loan.interestRate}% interest)`);
    }

    return {
      ...loan,
      remainingBalance: nextBalance,
      installmentsPaid: nextPaid,
      status: repaid ? ('repaid' as const) : ('active' as const),
    };
  });

  // 3. Process Seized Enterprise Passive Income (20s = 1/3 minute)
  const seizedPerMin = seizedEnterprises.reduce((sum, e) => sum + e.incomePerMin, 0);
  const seizedEnterprisePayout = Math.round((seizedPerMin / 3) * reinvestBonus);
  const seizedEnterpriseTax = Math.round(seizedEnterprisePayout * 0.08);

  const totalNewTax = interestTaxCollected + seizedEnterpriseTax;
  const adminTaxShareEarned = Math.round(totalNewTax * ADMIN_TAX_SHARE);

  return {
    nextSystems,
    nextLoans,
    loanRepaymentCredits,
    interestTaxCollected,
    seizedEnterprisePayout,
    seizedEnterpriseTax,
    adminTaxShareEarned,
    events,
    snapshot: {
      systemGrowth,
      gdpMultiplier: Number((totalLiveGdp / Math.max(1, totalBaseGdp)).toFixed(5)),
    },
  };
}
