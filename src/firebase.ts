import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  CloudPilotSummary,
  CustomMarketAsset,
  MarketAssetClass,
  PilotProfile,
  ResourceId,
  SpaceStation,
  StockSector,
  TradeRoute,
} from './types/game';

export const ADMIN_EMAIL = 'drchrisfloyd13@gmail.com';
export const ADMIN_STARTING_CREDITS = 10_000_000;

export function isAdminAccount(user: User | null | undefined): boolean {
  if (!user || !user.email || !user.emailVerified) return false;
  return user.email.toLowerCase() === ADMIN_EMAIL;
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connectivity test (Firestore skill requirement)
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutPilot() {
  return signOut(auth);
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
}

export async function ensureAdminRecord(uid: string): Promise<void> {
  const path = `admins/${uid}`;
  try {
    const ref = doc(db, 'admins', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        role: 'admin',
        grantedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function loadCloudPilotProfile(uid: string): Promise<PilotProfile | null> {
  const path = `pilots/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'pilots', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      callsign: String(data.callsign || 'Commander').slice(0, 24),
      universeSeed: String(data.universeSeed || 'ORION-4096').slice(0, 48),
      currentSystemId: String(data.currentSystemId || 'sys-0').slice(0, 32),
      credits: Number(data.credits) || 0,
      bountiesClaimed: Number(data.bountiesClaimed) || 0,
      discoveredSystems: Array.isArray(data.discoveredSystems) ? data.discoveredSystems.slice(0, 32) : ['sys-0'],
      discoveredPlanets: Array.isArray(data.discoveredPlanets) ? data.discoveredPlanets.slice(0, 128) : [],
      ship: data.ship,
      inventory: data.inventory,
      factionRep: data.factionRep,
      ownedStations: data.ownedStations && typeof data.ownedStations === 'object' ? data.ownedStations : {},
      ownedPlanets: data.ownedPlanets && typeof data.ownedPlanets === 'object' ? data.ownedPlanets : {},
      taxesCollected: Number(data.taxesCollected) || 0,
      adminTaxPool: Number(data.adminTaxPool) || 0,
      reinvestedTotal: Number(data.reinvestedTotal) || 0,
      docsVapeOwned: Boolean(data.docsVapeOwned),
      loans: Array.isArray(data.loans) ? data.loans.slice(0, 40) : [],
      seizedEnterprises: Array.isArray(data.seizedEnterprises)
        ? data.seizedEnterprises.slice(0, 40)
        : [],
      economySnapshot:
        data.economySnapshot && typeof data.economySnapshot === 'object'
          ? data.economySnapshot
          : undefined,
      homeProperty:
        data.homeProperty && typeof data.homeProperty === 'object'
          ? data.homeProperty
          : undefined,
      realEstate: Array.isArray(data.realEstate) ? data.realEstate.slice(0, 40) : [],
      stockPortfolio:
        data.stockPortfolio && typeof data.stockPortfolio === 'object'
          ? data.stockPortfolio
          : {},
      mercenaries:
        data.mercenaries && typeof data.mercenaries === 'object'
          ? data.mercenaries
          : undefined,
      lifestyle:
        data.lifestyle && typeof data.lifestyle === 'object'
          ? data.lifestyle
          : undefined,
      role: data.role === 'admin' ? 'admin' : 'pilot',
      adminStarterGranted: Boolean(data.adminStarterGranted),
      flightHours: 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudPilotProfile(
  uid: string,
  profile: PilotProfile,
  isNew: boolean,
  isAdmin = false,
): Promise<void> {
  const path = `pilots/${uid}`;
  const safeMercenaries = profile.mercenaries
    ? {
        ...profile.mercenaries,
        raidLog: Array.isArray(profile.mercenaries.raidLog)
          ? profile.mercenaries.raidLog.slice(0, 12)
          : [],
      }
    : undefined;
  const safeLifestyle = profile.lifestyle
    ? {
        ...profile.lifestyle,
        activeSubscriptions: Array.isArray(profile.lifestyle.activeSubscriptions)
          ? profile.lifestyle.activeSubscriptions.slice(0, 20)
          : [],
        ownedTemptations: Array.isArray(profile.lifestyle.ownedTemptations)
          ? profile.lifestyle.ownedTemptations.slice(0, 20)
          : [],
      }
    : undefined;

  const baseFields = {
    callsign: (profile.callsign || 'Commander').trim().slice(0, 24) || 'Commander',
    universeSeed: (profile.universeSeed || 'ORION-4096').trim().slice(0, 48) || 'ORION-4096',
    currentSystemId: (profile.currentSystemId || 'sys-0').slice(0, 32),
    credits: Math.max(0, Math.round(profile.credits)),
    bountiesClaimed: Math.max(0, Math.round(profile.bountiesClaimed)),
    discoveredSystems: profile.discoveredSystems.slice(0, 32),
    discoveredPlanets: profile.discoveredPlanets.slice(0, 128),
    ship: profile.ship,
    inventory: profile.inventory,
    factionRep: profile.factionRep,
    ownedStations: profile.ownedStations || {},
    ownedPlanets: profile.ownedPlanets || {},
    taxesCollected: Math.max(0, Math.round(profile.taxesCollected || 0)),
    reinvestedTotal: Math.max(0, Math.round(profile.reinvestedTotal || 0)),
    docsVapeOwned: Boolean(profile.docsVapeOwned),
    loans: Array.isArray(profile.loans) ? profile.loans.slice(0, 40) : [],
    seizedEnterprises: Array.isArray(profile.seizedEnterprises)
      ? profile.seizedEnterprises.slice(0, 40)
      : [],
    realEstate: Array.isArray(profile.realEstate) ? profile.realEstate.slice(0, 40) : [],
    stockPortfolio: profile.stockPortfolio || {},
    ...(profile.economySnapshot ? { economySnapshot: profile.economySnapshot } : {}),
    ...(profile.homeProperty ? { homeProperty: profile.homeProperty } : {}),
    ...(safeMercenaries ? { mercenaries: safeMercenaries } : {}),
    ...(safeLifestyle ? { lifestyle: safeLifestyle } : {}),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isNew) {
      await setDoc(doc(db, 'pilots', uid), {
        ownerId: uid,
        ...baseFields,
        role: isAdmin ? 'admin' : 'pilot',
        adminStarterGranted: isAdmin ? Boolean(profile.adminStarterGranted) : false,
        ...(isAdmin ? { adminTaxPool: Math.max(0, Math.round(profile.adminTaxPool || 0)) } : {}),
        createdAt: serverTimestamp(),
      });
    } else if (isAdmin) {
      await updateDoc(doc(db, 'pilots', uid), {
        ...baseFields,
        role: 'admin',
        adminStarterGranted: Boolean(profile.adminStarterGranted),
        adminTaxPool: Math.max(0, Math.round(profile.adminTaxPool || 0)),
      });
    } else {
      await updateDoc(doc(db, 'pilots', uid), baseFields);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function listAllCloudPilots(): Promise<CloudPilotSummary[]> {
  const path = 'pilots';
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: d.id,
        callsign: String(data.callsign || 'Commander').slice(0, 24),
        role: data.role === 'admin' ? 'admin' : 'pilot',
        credits: Number(data.credits) || 0,
        universeSeed: String(data.universeSeed || 'ORION-4096').slice(0, 48),
        bountiesClaimed: Number(data.bountiesClaimed) || 0,
        taxesCollected: Number(data.taxesCollected) || 0,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdatePilotCredits(pilotUid: string, nextCredits: number): Promise<void> {
  const safeUid = sanitizeId(pilotUid);
  const path = `pilots/${safeUid}`;
  try {
    await updateDoc(doc(db, 'pilots', safeUid), {
      credits: Math.max(0, Math.round(nextCredits)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadCloudStations(uid: string): Promise<SpaceStation[]> {
  const path = 'stations';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId),
        ownerName: String(data.ownerName || 'Commander').slice(0, 24),
        name: String(data.name || 'Outpost').slice(0, 40),
        systemId: String(data.systemId || 'sys-0').slice(0, 32),
        position: Array.isArray(data.position) && data.position.length === 3
          ? [Number(data.position[0]) || 0, Number(data.position[1]) || 0, Number(data.position[2]) || 0]
          : [100, 15, 100],
        modules: Array.isArray(data.modules) ? data.modules.slice(0, 10) : ['docking_ring'],
        factionId: data.factionId || 'kestrel',
        tradeVolume: Number(data.tradeVolume) || 0,
      } as SpaceStation;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudStation(uid: string, station: SpaceStation, isNew: boolean): Promise<void> {
  const safeId = sanitizeId(station.id);
  const path = `stations/${safeId}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'stations', safeId), {
        ownerId: uid,
        ownerName: (station.ownerName || 'Commander').trim().slice(0, 24) || 'Commander',
        name: (station.name || 'Orbital Outpost').trim().slice(0, 40) || 'Orbital Outpost',
        systemId: station.systemId.slice(0, 32),
        position: station.position.slice(0, 3).map((n) => Number(n) || 0),
        modules: station.modules.slice(0, 10),
        factionId: station.factionId,
        tradeVolume: Math.max(0, Math.round(station.tradeVolume)),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'stations', safeId), {
        name: (station.name || 'Orbital Outpost').trim().slice(0, 40) || 'Orbital Outpost',
        modules: station.modules.slice(0, 10),
        tradeVolume: Math.max(0, Math.round(station.tradeVolume)),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function loadCloudTradeRoutes(uid: string): Promise<TradeRoute[]> {
  const path = 'tradeRoutes';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId),
        fromStationId: String(data.fromStationId),
        toStationId: String(data.toStationId),
        fromSystemId: String(data.fromSystemId),
        toSystemId: String(data.toSystemId),
        commodity: data.commodity,
        profitPerMinute: Number(data.profitPerMinute) || 0,
        active: Boolean(data.active),
      } as TradeRoute;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudTradeRoute(uid: string, route: TradeRoute): Promise<void> {
  const safeId = sanitizeId(route.id);
  const path = `tradeRoutes/${safeId}`;
  try {
    await setDoc(doc(db, 'tradeRoutes', safeId), {
      ownerId: uid,
      fromStationId: sanitizeId(route.fromStationId),
      toStationId: sanitizeId(route.toStationId),
      fromSystemId: route.fromSystemId.slice(0, 32),
      toSystemId: route.toSystemId.slice(0, 32),
      commodity: route.commodity.slice(0, 32),
      profitPerMinute: Math.max(0, Math.round(route.profitPerMinute)),
      active: Boolean(route.active),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudTradeRoute(routeId: string): Promise<void> {
  const safeId = sanitizeId(routeId);
  const path = `tradeRoutes/${safeId}`;
  try {
    await deleteDoc(doc(db, 'tradeRoutes', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function resetCloudPilotData(
  uid: string,
  freshProfile: PilotProfile,
  isAdmin = false,
): Promise<void> {
  const safeUid = sanitizeId(uid);
  try {
    // Remove player's owned stations & trade routes from the previous character
    const [stationSnap, routeSnap] = await Promise.all([
      getDocs(query(collection(db, 'stations'), where('ownerId', '==', safeUid), limit(30))),
      getDocs(query(collection(db, 'tradeRoutes'), where('ownerId', '==', safeUid), limit(30))),
    ]);

    await Promise.all([
      ...stationSnap.docs.map((d) => deleteDoc(doc(db, 'stations', d.id))),
      ...routeSnap.docs.map((d) => deleteDoc(doc(db, 'tradeRoutes', d.id))),
    ]);

    // Delete old pilot profile document so stale optional fields (e.g. economySnapshot) are completely cleared
    await deleteDoc(doc(db, 'pilots', safeUid));

    // Create the brand-new character document
    await saveCloudPilotProfile(safeUid, freshProfile, true, isAdmin);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pilots/${safeUid}`);
  }
}

export async function loadCloudMarketAssets(): Promise<CustomMarketAsset[]> {
  const path = 'marketAssets';
  try {
    const q = query(collection(db, path), where('published', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const validClasses: MarketAssetClass[] = ['stock', 'crypto', 'etf', 'commodity'];
      const assetClass: MarketAssetClass = validClasses.includes(data.assetClass)
        ? data.assetClass
        : 'crypto';
      return {
        id: d.id,
        ticker: String(data.ticker || 'COIN').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10),
        name: String(data.name || 'Custom Asset').slice(0, 48),
        assetClass,
        sector: (String(data.sector || 'Crypto').slice(0, 24) as StockSector) || 'Crypto',
        basePrice: Math.max(0.05, Number(data.basePrice) || 10),
        sharesOutstanding: Math.max(1000, Math.round(Number(data.sharesOutstanding) || 1_000_000)),
        volatility: Math.max(0.2, Math.min(5, Number(data.volatility) || 1.5)),
        yieldPct: Math.max(0, Math.min(100, Number(data.yieldPct) || 0)),
        peBase: Math.max(1, Math.min(200, Number(data.peBase) || 18)),
        networkName: String(data.networkName || '').slice(0, 32),
        description: String(data.description || 'Admin-launched galactic market asset.').slice(0, 180),
        linkedResources: Array.isArray(data.linkedResources) && data.linkedResources.length > 0
          ? (data.linkedResources.slice(0, 6) as ResourceId[])
          : ['aetherium'],
        published: Boolean(data.published),
        createdBy: String(data.createdBy || ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudMarketAsset(uid: string, asset: CustomMarketAsset): Promise<void> {
  const safeId = sanitizeId(asset.id);
  const path = `marketAssets/${safeId}`;
  const cleanTicker = asset.ticker.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  try {
    await setDoc(doc(db, 'marketAssets', safeId), {
      ticker: cleanTicker.length >= 2 ? cleanTicker : 'NEWX',
      name: (asset.name || 'Custom Asset').trim().slice(0, 48) || 'Custom Asset',
      assetClass: asset.assetClass,
      sector: String(asset.sector || 'Crypto').trim().slice(0, 24) || 'Crypto',
      basePrice: Math.max(0.05, Math.min(1_000_000_000, Number(asset.basePrice) || 10)),
      sharesOutstanding: Math.max(1000, Math.min(1_000_000_000_000, Math.round(asset.sharesOutstanding || 1_000_000))),
      volatility: Math.max(0.2, Math.min(5, Number(asset.volatility) || 1.5)),
      yieldPct: Math.max(0, Math.min(100, Number(asset.yieldPct) || 0)),
      peBase: Math.max(1, Math.min(200, Number(asset.peBase) || 18)),
      networkName: (asset.networkName || '').trim().slice(0, 32),
      description: (asset.description || 'Admin-launched market asset.').trim().slice(0, 180),
      linkedResources: (asset.linkedResources?.length ? asset.linkedResources : ['aetherium']).slice(0, 6),
      published: Boolean(asset.published),
      createdBy: sanitizeId(uid),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCloudMarketAsset(assetId: string): Promise<void> {
  const safeId = sanitizeId(assetId);
  const path = `marketAssets/${safeId}`;
  try {
    await deleteDoc(doc(db, 'marketAssets', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}


