import React, { createContext, useContext, useCallback, useEffect, useState, useRef } from 'react';
import * as Haptics from 'expo-haptics';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Asset, User, FeaturedDrop, UserCall, FeedEvent, DropState } from '../types';
import { licksRemaining } from '../types';
import { totalLicksFromPopularity } from '../engine/supplyTiers';
import { getAssets } from '../data/assets';
import { runGlobalUpdate } from '../engine/priceUpdate';
import { computePortfolioValue, takePortfolioSnapshot } from '../engine/portfolio';
import { computeRP, daysBetween } from '../engine/rp';
import { levelFromXP, computeXPForResolvedCall } from '../engine/xp';
import { resolveFeaturedOutcome, computeDailyCallRP, computeDailyCallXP } from '../engine/dailyCallResolve';
import { getFeaturedDropForDate, loadStoredFeaturedDrop } from '../services/featuredDrop';
import { syncFeaturedDropToSupabase } from '../services/featuredDropSync';
import { getAlbum, getTrack, getArtist, hasSpotifyConfig } from '../services/spotify';
import { hasSpotifyProxy, getAlbumProxy, getTrackProxy, getArtistProxy } from '../services/spotifyProxy';
import { supabase, hasSupabase } from '../lib/supabase';
import { buyLicksServer, sellLicksServer, placeDailyCallServer, resolveDailyDropServer, placeDropStakeServer, getDailyDropStateServer, resolveDropZeroSumServer, getMyPointsServer, getMyProfileServer } from '../services/marketApi';
import { onAuthStateChange, signOut as authSignOut } from '../services/authApi';
import { openBoxServer, getInventoryServer, awardBoxSelfServer } from '../services/boxApi';
import { upsertAssetToSupabase } from '../services/assetSync';
import { checkCommonBoxEarn, checkRareBoxEarn } from '../engine/boxEarn';
import type { UserInventory, DropResult } from '../types/boxes';
import { useNotifications } from './NotificationContext';
import { displayPriceFromBase } from '../engine/scarcity';
import { spotifyAlbumToAsset, spotifyTrackToAsset, finalizeAsset } from '../services/spotifyToAsset';

const KEY = '@musicinvestor_v8';
const FEED_KEY = '@musicinvestor_feed';
const RECENT_KEY = '@musicinvestor_recent';
const POINTS = 10000;

function ensureAsset(a: Asset): Asset {
  const base = a.basePrice ?? 1;
  const total = a.totalLicks ?? 10000;
  const sold = a.licksSold ?? 0;
  return { ...a, basePrice: base, displayPrice: a.displayPrice ?? base, totalLicks: total, licksSold: sold };
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function createUser(name: string): User {
  return {
    username: (name || 'Player').trim(),
    points: POINTS,
    positions: [],
    purchaseHistory: [],
    sellHistory: [],
    rankingPoints: 0,
    xp: 0,
    dailyCallStreak: 0,
    correctCallStreak: 0,
    lastCallDate: null,
    userCalls: [],
  };
}

const Ctx = createContext<{
  user: User | null;
  assets: Asset[];
  recentlySearched: Asset[];
  isLoading: boolean;
  portfolioValue: number;
  setUsername: (n: string) => void;
  buyLicks: (id: string, n: number) => Promise<{ ok: boolean; error?: string }>;
  sellLicks: (id: string, n: number) => Promise<{ ok: boolean; error?: string }>;
  addTrackedAsset: (item: { type: 'album' | 'track'; data: { id: string; artists?: { id: string }[] } }) => Promise<Asset | null>;
  featuredDrop: FeaturedDrop | null;
  feedEvents: FeedEvent[];
  isLoadingDrop: boolean;
  loadFeaturedDrop: () => Promise<void>;
  placeDailyCall: (c: 'HIT' | 'MISS') => Promise<{ ok: boolean; error?: string }>;
  placeDropStake: (side: 'HIT' | 'MISS', stakeAmount: number) => Promise<{ ok: boolean; error?: string }>;
  resolveFeaturedDrop: () => Promise<{ resolved: boolean }>;
  userCallForToday: UserCall | null;
  dropState: DropState | null;
  callWindowOpen: boolean;
  revealReady: boolean;
  inventory: UserInventory;
  loadInventory: () => Promise<void>;
  openBox: (boxType: 'COMMON' | 'RARE') => Promise<{ ok: boolean; drop?: DropResult; error?: string }>;
  isAuthenticated: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<boolean>;
} | null>(null);

const EMPTY_INVENTORY: UserInventory = {
  userId: '',
  commonBoxes: 0,
  rareBoxes: 0,
  boosts: {},
  cosmetics: [],
  badges: [],
};

export function GameProvider({ children }: { children: React.ReactNode }) {
  const { push: pushNotif } = useNotifications();
  const [user, setUser] = useState<User | null>(null);
  const [assets, setAssets] = useState<Asset[]>(() => getAssets().map(ensureAsset));
  const [recentlySearched, setRecentlySearched] = useState<Asset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [featuredDrop, setFeaturedDrop] = useState<FeaturedDrop | null>(null);
  const [feedEvents, setFeedEvents] = useState<FeedEvent[]>([]);
  const [isLoadingDrop, setIsLoadingDrop] = useState(true);
  const [dropState, setDropState] = useState<DropState | null>(null);
  const [inventory, setInventory] = useState<UserInventory | null>(null);
  const tickRef = useRef(0);
  const [dropTick, setDropTick] = useState(0);
  const userRef = useRef(user);
  const assetsRef = useRef(assets);
  userRef.current = user;
  assetsRef.current = assets;

  const persist = useCallback(async (u: User, a: Asset[]) => {
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify({ user: u, assets: a }));
    } catch (_) {}
  }, []);

  const addFeed = useCallback(async (e: FeedEvent) => {
    setFeedEvents((p) => {
      const n = [e, ...p].slice(0, 100);
      AsyncStorage.setItem(FEED_KEY, JSON.stringify(n)).catch(() => {});
      return n;
    });
  }, []);

  const hydrateFromServer = useCallback(async () => {
    if (!supabase) return;
    try {
      const p = await getMyProfileServer();
      if (!p.ok || !p.user) {
        setUser(null);
        return;
      }
      const u = p.user;
      const pos = (p.positions ?? []).map((x) => ({ albumId: x.albumId, licks: x.licks, totalCost: x.totalCost }));
      setUser({
        username: u.username,
        points: u.points ?? 10000,
        positions: pos,
        purchaseHistory: [],
        sellHistory: [],
        rankingPoints: u.rp,
        xp: u.xp,
        dailyCallStreak: u.streak_daily,
        correctCallStreak: u.streak_correct,
        lastCallDate: u.last_call_date ?? null,
        userCalls: [],
        showDropHistoryToFriends: u.show_drop_history_to_friends ?? true,
      });
    } catch {
      setUser(null);
    }
  }, []);

  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    (async () => {
      try {
        const rec = await AsyncStorage.getItem(RECENT_KEY);
        const feed = await AsyncStorage.getItem(FEED_KEY);
        if (rec) try { setRecentlySearched(JSON.parse(rec)); } catch (_) {}
        if (feed) try { setFeedEvents(JSON.parse(feed)); } catch (_) {}

        if (hasSupabase() && supabase) {
          const { data: { session } } = await supabase.auth.getSession();
          setIsAuthenticated(!!session);
          if (session) {
            await hydrateFromServer();
          } else {
            setUser(null);
          }
          unsub = onAuthStateChange(async (event, sess) => {
            setIsAuthenticated(!!sess);
            if (sess) {
              await hydrateFromServer();
            } else {
              setUser(null);
            }
          });
        } else {
          const raw = await AsyncStorage.getItem(KEY);
          if (raw) {
            const { user: u, assets: a } = JSON.parse(raw);
            if (u?.points != null && Array.isArray(u?.positions)) setUser(u);
            if (a?.length) {
              const loaded = a.map(ensureAsset).map((x: Asset) => ({
                ...x,
                totalLicks: totalLicksFromPopularity(x.artistPopularity ?? 50),
              }));
              const seeds = getAssets().map(ensureAsset);
              const seedIds = new Set(seeds.map((x: Asset) => x.id));
              const merged = [...loaded.filter((x: Asset) => !seedIds.has(x.id)), ...seeds];
              setAssets(merged);
            }
          }
        }
      } catch (_) {}
      setIsLoading(false);
    })();
    return () => { if (unsub) unsub(); };
  }, [hydrateFromServer]);

  const signOut = useCallback(async () => {
    await authSignOut();
    setUser(null);
  }, []);

  const refreshProfile = useCallback(async (): Promise<boolean> => {
    if (!supabase) return false;
    try {
      const p = await getMyProfileServer();
      if (!p.ok || !p.user) {
        setUser(null);
        return false;
      }
      const u = p.user;
      const pos = (p.positions ?? []).map((x) => ({ albumId: x.albumId, licks: x.licks, totalCost: x.totalCost }));
      setUser({
        username: u.username,
        points: u.points ?? 10000,
        positions: pos,
        purchaseHistory: [],
        sellHistory: [],
        rankingPoints: u.rp,
        xp: u.xp,
        dailyCallStreak: u.streak_daily,
        correctCallStreak: u.streak_correct,
        lastCallDate: u.last_call_date ?? null,
        userCalls: [],
        showDropHistoryToFriends: u.show_drop_history_to_friends ?? true,
      });
      setIsAuthenticated(true);
      return true;
    } catch {
      setUser(null);
      return false;
    }
  }, []);

  const loadFeaturedDrop = useCallback(async () => {
    if (!user) return;
    const d = today();
    setIsLoadingDrop(true);
    try {
      let drop = await loadStoredFeaturedDrop(d);
      if (!drop) drop = await getFeaturedDropForDate(d);
      setFeaturedDrop(drop);
      if (supabase && drop) {
        try { await syncFeaturedDropToSupabase(drop); } catch (_) {}
      }
      const { data: { session } } = await (supabase?.auth.getSession() ?? Promise.resolve({ data: { session: null } }));
      if (supabase && session) {
        const ds = await getDailyDropStateServer(d);
        if (ds.ok && ds.status) {
          setDropState({
            status: ds.status as 'OPEN' | 'LOCKED' | 'RESOLVED',
            closeTime: ds.closeTime ?? drop?.callWindowEndsAt ?? '',
            result: (ds.result as 'HIT' | 'MISS') ?? undefined,
            totalHitStake: ds.totalHitStake ?? 0,
            totalMissStake: ds.totalMissStake ?? 0,
            mySide: (ds.mySide as 'HIT' | 'MISS') ?? undefined,
            myStake: ds.myStake,
            hitPct: ds.hitPct ?? 50,
          });
        } else {
          setDropState(null);
        }
      } else {
        setDropState(null);
      }
    } catch (_) {}
    setIsLoadingDrop(false);
  }, [user]);

  useEffect(() => {
    if (user) loadFeaturedDrop();
  }, [user, loadFeaturedDrop]);

  const loadInventory = useCallback(async () => {
    if (!supabase) {
      setInventory({ ...EMPTY_INVENTORY, userId: '' });
      return;
    }
    try {
      const r = await getInventoryServer();
      if (r.ok && r.commonBoxes != null) {
        setInventory({
          userId: '',
          commonBoxes: r.commonBoxes,
          rareBoxes: r.rareBoxes ?? 0,
          boosts: (r.boosts as Record<string, { uses: number; multiplier?: number }>) ?? {},
          cosmetics: (r.cosmetics as string[]) ?? [],
          badges: [],
        });
      } else {
        setInventory({ ...EMPTY_INVENTORY, userId: '' });
      }
    } catch {
      setInventory({ ...EMPTY_INVENTORY, userId: '' });
    }
  }, []);

  useEffect(() => {
    if (user && supabase) loadInventory();
  }, [user, loadInventory]);

  const openBox = useCallback(async (boxType: 'COMMON' | 'RARE') => {
    if (!user || !inventory) return { ok: false, error: 'No inventory' };
    const count = boxType === 'COMMON' ? inventory.commonBoxes : inventory.rareBoxes;
    if (count < 1) return { ok: false, error: 'No boxes' };
    const r = await openBoxServer(boxType);
    if (!r.ok) return { ok: false, error: r.error };
    await loadInventory();
    if (r.drop && r.drop.kind === 'XP') {
      const amt = r.drop.amount;
      setUser((u) => (u ? { ...u, xp: (u.xp ?? 0) + amt } : null));
    }
    if (r.drop && r.drop.kind === 'GIFT_BOX') {
      const pts = await getMyPointsServer();
      if (pts.ok && pts.points != null) setUser((u) => (u ? { ...u, points: pts.points! } : null));
      pushNotif('GIFT_BOX', 'Gift Box!', `+${r.drop.amount ?? 500} points`, {});
    }
    if (boxType === 'RARE' && r.drop) {
      addFeed({ type: 'BOX_OPENED', at: new Date().toISOString(), boxType: 'RARE', drop: r.drop as { kind: string; [k: string]: unknown } });
      const dropLabel = r.drop.kind === 'XP' ? `+${r.drop.amount} XP` : r.drop.kind;
      pushNotif('RARE_BOX_PULL', 'Rare box opened!', dropLabel, { dropKind: r.drop.kind });
    } else if (r.drop) {
      const dropLabel = r.drop.kind === 'XP' ? `+${r.drop.amount} XP` : r.drop.kind;
      pushNotif('COMMON_BOX_PULL', 'Common box opened', dropLabel, { dropKind: r.drop.kind });
    }
    return { ok: true, drop: r.drop };
  }, [user, inventory, loadInventory, addFeed, pushNotif]);

  const userCallForToday = user && featuredDrop
    ? (dropState?.mySide
        ? { featuredDate: featuredDrop.featuredDate, assetId: featuredDrop.id, call: dropState.mySide, placedAt: new Date().toISOString(), locked: true as const, resolved: dropState.status === 'RESOLVED', outcome: (dropState.result && dropState.mySide === dropState.result ? 'WIN' : dropState.result ? 'LOSS' : undefined) as 'WIN' | 'LOSS' | undefined }
        : (user.userCalls ?? []).find((c) => c.featuredDate === featuredDrop.featuredDate && c.assetId === featuredDrop.id) ?? null)
    : null;

  const now = new Date();
  const _dropTick = dropTick;
  const callWindowOpen = featuredDrop ? now.getTime() < new Date(featuredDrop.callWindowEndsAt).getTime() : false;
  const revealPassed = featuredDrop ? now >= new Date(featuredDrop.revealAt) : false;
  const revealReady = !!revealPassed && !!featuredDrop;

  const placeDailyCall = useCallback(async (call: 'HIT' | 'MISS') => {
    if (!user || !featuredDrop || !callWindowOpen || userCallForToday) return { ok: false, error: 'Cannot call' };
    const { data: { session } } = await (supabase?.auth.getSession() ?? Promise.resolve({ data: { session: null } }));
    if (supabase && session) {
      const r = await placeDailyCallServer(call);
      if (!r.ok) return r;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const uc: UserCall = { featuredDate: featuredDrop.featuredDate, assetId: featuredDrop.id, call, placedAt: new Date().toISOString(), locked: true };
    const last = user.lastCallDate ?? '';
    const streak = !last ? 1 : daysBetween(last, today()) === 1 ? (user.dailyCallStreak ?? 0) + 1 : 1;
    const nu: User = { ...user, userCalls: [...(user.userCalls ?? []), uc], dailyCallStreak: streak, lastCallDate: today() };
    setUser(nu);
    persist(nu, assets);
    addFeed({ type: 'YOU_CALLED', at: uc.placedAt, assetId: featuredDrop.id, call });
    pushNotif('YOU_CALLED', 'Call placed', `You called ${call} on today's drop`, { assetId: featuredDrop.id, call });
    if (supabase && checkCommonBoxEarn(nu, { type: 'STREAK_MILESTONE', streak })) {
      awardBoxSelfServer('COMMON', 1).then((r) => { if (r.ok) loadInventory(); });
    }
    return { ok: true };
  }, [user, featuredDrop, callWindowOpen, userCallForToday, assets, persist, addFeed, loadInventory, pushNotif]);

  const placeDropStake = useCallback(async (side: 'HIT' | 'MISS', stakeAmount: number) => {
    if (!user || !featuredDrop || !callWindowOpen || userCallForToday || !dropState || dropState.status !== 'OPEN') return { ok: false, error: 'Cannot stake' };
    if (stakeAmount < 1 || stakeAmount > (user.points ?? 0)) return { ok: false, error: 'Invalid stake' };
    const { data: { session } } = await (supabase?.auth.getSession() ?? Promise.resolve({ data: { session: null } }));
    if (!supabase || !session) return { ok: false, error: 'Not signed in' };
    const r = await placeDropStakeServer(side, stakeAmount);
    if (!r.ok) return r;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const newHit = side === 'HIT' ? dropState.totalHitStake + stakeAmount : dropState.totalHitStake;
    const newMiss = side === 'MISS' ? dropState.totalMissStake + stakeAmount : dropState.totalMissStake;
    const total = newHit + newMiss;
    setDropState((ds) => ds ? { ...ds, totalHitStake: newHit, totalMissStake: newMiss, mySide: side, myStake: stakeAmount, hitPct: total > 0 ? Math.round((newHit / total) * 1000) / 10 : 50 } : null);
    setUser((u) => u ? { ...u, points: r.newBalance ?? u.points - stakeAmount } : null);
    persist({ ...user, points: r.newBalance ?? user.points - stakeAmount }, assets);
    addFeed({ type: 'YOU_CALLED', at: new Date().toISOString(), assetId: featuredDrop.id, call: side });
    pushNotif('YOU_CALLED', 'Stake placed', `${side} · ${stakeAmount} pts`, { assetId: featuredDrop.id, call: side });
    return { ok: true };
  }, [user, featuredDrop, callWindowOpen, userCallForToday, dropState, assets, persist, addFeed, pushNotif]);

  const resolveFeaturedDrop = useCallback(async () => {
    if (!featuredDrop || !revealPassed || !user) return { resolved: false };
    const { data: { session } } = await (supabase?.auth.getSession() ?? Promise.resolve({ data: { session: null } }));

    if (supabase && session) {
      const r = await resolveDropZeroSumServer(featuredDrop.featuredDate);
      if (!r.ok || !r.resolved) return { resolved: false };
      const outcome = (r.outcome === 'HIT' ? 'HIT' : 'MISS') as 'HIT' | 'MISS';
      await loadFeaturedDrop();
      const pts = await getMyPointsServer();
      if (pts.ok && pts.points != null) {
        const nu = { ...user, points: pts.points };
        setUser(nu);
        persist(nu, assets);
      }
      const win = dropState?.mySide && dropState.mySide === outcome;
      addFeed({ type: 'REVEAL_READY', at: new Date().toISOString(), assetId: featuredDrop.id, outcome: win ? 'WIN' : 'LOSS', rpDelta: 0, xpDelta: 0 });
      pushNotif('REVEAL_RESULT', win ? 'You won!' : 'Result', win ? 'Payout received' : 'Better luck next time', { outcome: win ? 'WIN' : 'LOSS', assetId: featuredDrop.id });
      return { resolved: true };
    }

    const calls = user.userCalls ?? [];
    const ex = calls.find((c) => c.featuredDate === featuredDrop.featuredDate && c.assetId === featuredDrop.id);
    if (ex?.resolved) return { resolved: false };
    const asset = assets.find((a) => a.id === featuredDrop.id);
    const outcome = resolveFeaturedOutcome(featuredDrop, asset?.basePrice ?? featuredDrop.basePriceAtFeature);
    const newCalls = [...calls];
    const idx = newCalls.findIndex((c) => c.featuredDate === featuredDrop.featuredDate && c.assetId === featuredDrop.id);
    if (idx >= 0) {
      const uc = newCalls[idx];
      const win = (uc.call === 'HIT' && outcome === 'HIT') || (uc.call === 'MISS' && outcome === 'MISS');
      const rp = computeDailyCallRP(win ? 'WIN' : 'LOSS', featuredDrop.expectationScore);
      const xp = computeDailyCallXP(win ? 'WIN' : 'LOSS');
      newCalls[idx] = { ...uc, resolved: true, outcome: win ? 'WIN' : 'LOSS', rpDelta: rp, xpDelta: xp };
      const newCorrectStreak = win ? (user.correctCallStreak ?? 0) + 1 : 0;
      const nu: User = { ...user, userCalls: newCalls, rankingPoints: (user.rankingPoints ?? 0) + rp, xp: (user.xp ?? 0) + xp, correctCallStreak: newCorrectStreak };
      setUser(nu);
      persist(nu, assets);
      addFeed({ type: 'REVEAL_READY', at: new Date().toISOString(), assetId: featuredDrop.id, outcome: win ? 'WIN' : 'LOSS', rpDelta: rp, xpDelta: xp });
      pushNotif('REVEAL_RESULT', win ? 'You won!' : 'Result', `${win ? 'WIN' : 'LOSS'} · +${rp} RP`, { outcome: win ? 'WIN' : 'LOSS', rpDelta: rp, xpDelta: xp, assetId: featuredDrop.id });
      if (win && checkRareBoxEarn(nu, { type: 'CORRECT_STREAK_MILESTONE', streak: newCorrectStreak })) {
        awardBoxSelfServer('RARE', 1).then((r) => { if (r.ok) loadInventory(); });
      }
    }
    return { resolved: true };
  }, [featuredDrop, revealPassed, user, dropState, assets, persist, addFeed, loadFeaturedDrop, loadInventory, pushNotif]);

  useEffect(() => {
    if (!featuredDrop) return;
    const end = new Date(featuredDrop.callWindowEndsAt).getTime();
    const id = setInterval(() => {
      const now = Date.now();
      if (end - now < 10 * 60 * 1000 && end > now) setDropTick((t) => t + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [featuredDrop]);

  useEffect(() => {
    const id = setInterval(() => {
      tickRef.current += 1;
      const next = runGlobalUpdate(assetsRef.current, tickRef.current);
      setAssets(next);
      setUser((u) => {
        if (!u) return u;
        const hist = takePortfolioSnapshot(u, next, tickRef.current);
        if (hist !== (u.portfolioValueHistory ?? [])) {
          const nu = { ...u, portfolioValueHistory: hist };
          persist(nu, next);
          return nu;
        }
        return u;
      });
    }, 5000);
  }, [persist]);

  const setUsername = useCallback((name: string) => {
    const u = createUser(name);
    setUser(u);
    persist(u, assets);
  }, [persist, assets]);

  const buyLicks = useCallback(async (albumId: string, licks: number) => {
    if (!user) return { ok: false, error: 'No user' };
    const asset = assets.find((a) => a.id === albumId);
    if (!asset) return { ok: false, error: 'Not found' };
    const rem = licksRemaining(asset);
    if (licks < 1 || licks > rem) return { ok: false, error: 'Invalid amount' };

    const { data: { session } } = await (supabase?.auth.getSession() ?? Promise.resolve({ data: { session: null } }));
    if (supabase && session) {
      const r = await buyLicksServer(albumId, licks);
      if (!r.ok) return { ok: false, error: r.error };
      const price = r.price ?? displayPriceFromBase(asset.basePrice ?? 1, asset.totalLicks ?? 10000, (asset.licksSold ?? 0) + licks, asset.expectationScore ?? 50);
      const newSold = (asset.licksSold ?? 0) + licks;
      const newAssets = assets.map((a) => (a.id === albumId ? { ...a, licksSold: newSold, displayPrice: price } : a));
      const pos = [...(user.positions ?? [])];
      const i = pos.findIndex((p) => p.albumId === albumId);
      const owned = pos[i]?.licks ?? 0;
      const totalCost = (pos[i]?.totalCost ?? 0) + licks * price;
      if (i >= 0) pos[i] = { ...pos[i], licks: owned + licks, totalCost };
      else pos.push({ albumId, licks: licks, totalCost: licks * price });
      const nu: User = { ...user, points: r.newBalance ?? user.points - licks * price, positions: pos };
      setUser(nu);
      setAssets(newAssets);
      persist(nu, newAssets);
      addFeed({ type: 'LICKS_BOUGHT', at: new Date().toISOString(), assetId: albumId, amount: licks });
      pushNotif('PURCHASE_CONFIRM', 'Purchase confirmed', `${licks} licks bought`, { assetId: albumId, amount: licks, price });
      return { ok: true };
    }

    const price = displayPriceFromBase(asset.basePrice ?? 1, asset.totalLicks ?? 10000, asset.licksSold ?? 0, asset.expectationScore ?? 50);
    const cost = licks * price;
    if (cost > user.points) return { ok: false, error: 'Not enough points' };
    const ownershipCap = Math.max(1, Math.floor((asset.totalLicks ?? 10000) * 0.75));
    const owned = user.positions?.find((p) => p.albumId === albumId)?.licks ?? 0;
    if (owned + licks > ownershipCap) return { ok: false, error: 'Ownership cap exceeded (max 75%)' };

    const pos = [...(user.positions ?? [])];
    const i = pos.findIndex((p) => p.albumId === albumId);
    if (i >= 0) pos[i] = { ...pos[i], licks: pos[i].licks + licks, totalCost: pos[i].totalCost + cost };
    else pos.push({ albumId, licks, totalCost: cost });

    const nu: User = { ...user, points: user.points - cost, positions: pos, purchaseHistory: [{ albumId, licks, entryPrice: price, timestamp: new Date().toISOString() }, ...(user.purchaseHistory ?? [])] };
    const newSold = (asset.licksSold ?? 0) + licks;
    const newAssets = assets.map((a) => (a.id === albumId ? { ...a, licksSold: newSold } : a));
    setUser(nu);
    setAssets(newAssets);
    persist(nu, newAssets);
    addFeed({ type: 'LICKS_BOUGHT', at: new Date().toISOString(), assetId: albumId, amount: licks });
    pushNotif('PURCHASE_CONFIRM', 'Purchase confirmed', `${licks} licks bought`, { assetId: albumId, amount: licks, price });
    return { ok: true };
  }, [user, assets, persist, addFeed, pushNotif]);

  const sellLicks = useCallback(async (albumId: string, licksToSell: number) => {
    if (!user) return { ok: false, error: 'No user' };
    const pos = user.positions?.find((p) => p.albumId === albumId);
    if (!pos || licksToSell > pos.licks) return { ok: false, error: 'Invalid' };
    const asset = assets.find((a) => a.id === albumId);
    if (!asset) return { ok: false, error: 'Not found' };

    const { data: { session } } = await (supabase?.auth.getSession() ?? Promise.resolve({ data: { session: null } }));
    if (supabase && session) {
      const r = await sellLicksServer(albumId, licksToSell);
      if (!r.ok) return { ok: false, error: r.error };
      const newPos = pos.licks === licksToSell ? (user.positions ?? []).filter((p) => p.albumId !== albumId) : (user.positions ?? []).map((p) => p.albumId === albumId ? { ...p, licks: p.licks - licksToSell, totalCost: p.totalCost * (1 - licksToSell / p.licks) } : p);
      const nu: User = { ...user, points: r.newBalance ?? user.points, positions: newPos };
      const newSold = Math.max(0, (asset.licksSold ?? 0) - licksToSell);
      const newAssets = assets.map((a) => (a.id === albumId ? { ...a, licksSold: newSold } : a));
      setUser(nu);
      setAssets(newAssets);
      persist(nu, newAssets);
      const price = r.price ?? displayPriceFromBase(asset.basePrice ?? 1, asset.totalLicks ?? 10000, asset.licksSold ?? 0, asset.expectationScore ?? 50);
      pushNotif('SALE_CONFIRM', 'Sale confirmed', `${licksToSell} licks sold`, { assetId: albumId, amount: licksToSell, price });
      return { ok: true };
    }

    const price = displayPriceFromBase(asset.basePrice ?? 1, asset.totalLicks ?? 10000, asset.licksSold ?? 0, asset.expectationScore ?? 50);
    const proceeds = licksToSell * price;
    const rp = computeRP({ profitPts: 0, avgEntryPrice: pos.totalCost / pos.licks, sellPrice: price, licksSold: licksToSell, daysHeld: 0, expectationScore: asset.expectationScore });

    const newPos = pos.licks === licksToSell ? (user.positions ?? []).filter((p) => p.albumId !== albumId) : (user.positions ?? []).map((p) => p.albumId === albumId ? { ...p, licks: p.licks - licksToSell, totalCost: p.totalCost * (1 - licksToSell / p.licks) } : p);
    const xp = computeXPForResolvedCall({ profitPts: 0, daysHeld: 0, isFirstActionToday: true });
    const nu: User = {
      ...user,
      points: user.points + proceeds,
      positions: newPos,
      sellHistory: [{ albumId, licksSold: licksToSell, sellPrice: price, timestamp: new Date().toISOString() }, ...(user.sellHistory ?? [])],
      rankingPoints: (user.rankingPoints ?? 0) + rp,
      xp: (user.xp ?? 0) + xp,
    };
    const newSold = Math.max(0, (asset.licksSold ?? 0) - licksToSell);
    const newAssets = assets.map((a) => (a.id === albumId ? { ...a, licksSold: newSold } : a));
    setUser(nu);
    setAssets(newAssets);
    persist(nu, newAssets);
    pushNotif('SALE_CONFIRM', 'Sale confirmed', `${licksToSell} licks sold`, { assetId: albumId, amount: licksToSell, price });
    return { ok: true };
  }, [user, assets, persist, pushNotif]);

  const addTrackedAsset = useCallback(async (item: { type: 'album' | 'track'; data: { id: string; artists?: { id: string; name?: string }[] } }) => {
    try {
      const useProxy = hasSpotifyProxy();
      const fetchArtist = async (artistId: string) => {
        if (useProxy) {
          try {
            return await getArtistProxy(artistId);
          } catch {
            if (hasSpotifyConfig()) return await getArtist(artistId);
            throw new Error('Artist fetch failed');
          }
        }
        return await getArtist(artistId);
      };
      const fetchAlbum = async (albumId: string) => {
        if (useProxy) {
          try {
            return await getAlbumProxy(albumId);
          } catch {
            if (hasSpotifyConfig()) return await getAlbum(albumId);
            throw new Error('Album fetch failed');
          }
        }
        return await getAlbum(albumId);
      };
      const fetchTrack = async (trackId: string) => {
        if (useProxy) {
          try {
            return await getTrackProxy(trackId);
          } catch {
            if (hasSpotifyConfig()) return await getTrack(trackId);
            throw new Error('Track fetch failed');
          }
        }
        return await getTrack(trackId);
      };

      let artistPop = 50;
      let artistFollowers: number | undefined;
      if (item.data.artists?.[0]?.id) {
        const ap = await fetchArtist(item.data.artists[0].id);
        artistPop = ap.popularity ?? 50;
        artistFollowers = typeof ap.followers === 'number' ? ap.followers : (ap as { followers?: { total?: number } }).followers?.total;
      }
      let asset: Asset;
      if (item.type === 'album') {
        const alb = await fetchAlbum(item.data.id);
        asset = spotifyAlbumToAsset({ ...alb, id: item.data.id, artists: alb.artists ?? [], images: alb.images ?? [], release_date: alb.release_date ?? '', popularity: alb.popularity ?? 50, album_type: alb.album_type ?? 'album' }, artistPop, artistFollowers);
        asset.id = 'album:' + item.data.id;
      } else {
        const tr = await fetchTrack(item.data.id);
        asset = spotifyTrackToAsset(tr, artistPop, artistFollowers);
        asset.id = 'track:' + item.data.id;
      }
      asset = finalizeAsset(asset);
      if (assets.find((a) => a.id === asset.id)) return asset;

      if (supabase) upsertAssetToSupabase(asset).catch(() => {});

      const newAssets = [asset, ...assets.filter((a) => a.id !== asset.id)];
      setAssets(newAssets);
      if (user) persist(user, newAssets);

      const newRecent = [asset, ...recentlySearched.filter((a) => a.id !== asset.id)].slice(0, 20);
      setRecentlySearched(newRecent);
      AsyncStorage.setItem(RECENT_KEY, JSON.stringify(newRecent)).catch(() => {});

      return asset;
    } catch (_) {
      return null;
    }
  }, [assets, user, recentlySearched, persist]);

  const portfolioValue = React.useMemo(() => (user && assets.length ? computePortfolioValue(user, assets) : 0), [user, assets]);

  return (
    <Ctx.Provider
      value={{
        user,
        assets,
        recentlySearched,
        isLoading,
        portfolioValue,
        setUsername,
        buyLicks,
        sellLicks,
        addTrackedAsset,
        featuredDrop,
        feedEvents,
        isLoadingDrop,
        loadFeaturedDrop,
        placeDailyCall,
        placeDropStake,
        resolveFeaturedDrop,
        userCallForToday: userCallForToday ?? null,
        dropState,
        callWindowOpen,
        revealReady,
        inventory: inventory ?? EMPTY_INVENTORY,
        loadInventory,
        openBox,
        isAuthenticated,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useGame() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useGame must be inside GameProvider');
  return c;
}
