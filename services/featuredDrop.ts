import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FeaturedDrop } from '../types';
import { getNewReleases, getAlbum, getArtist, bestImage, hasSpotifyConfig } from './spotify';
import { hasSpotifyProxy, getNewReleasesProxy, getAlbumProxy, getArtistProxy } from './spotifyProxy';
import { getAlbumArtUrl } from './albumArt';
import { computeExpectation } from '../engine/expectation';
import { totalLicksFromPopularity } from '../engine/supplyTiers';
import { getAssets } from '../data/assets';

const KEY = '@musicinvestor_featured_v3';

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function price(pop: number) {
  return Math.max(1, Math.round((5 + (pop / 100) * 15) * 100) / 100);
}

export async function getFeaturedDropForDate(date: string): Promise<FeaturedDrop | null> {
  const raw = await AsyncStorage.getItem(KEY);
  const store: Record<string, FeaturedDrop> = raw ? JSON.parse(raw) : {};
  if (store[date]) return store[date];

  const useSpotify = hasSpotifyProxy() || hasSpotifyConfig();
  if (!useSpotify) {
    const fb = await fromAssets(date);
    if (fb) {
      store[date] = fb;
      await AsyncStorage.setItem(KEY, JSON.stringify(store));
      return fb;
    }
    return null;
  }

  try {
    const releases = hasSpotifyProxy() ? await getNewReleasesProxy(30) : await getNewReleases(30);
    const withImg = releases.filter((r: { images?: { url?: string }[] }) => r.images?.[0]?.url);
    if (withImg.length === 0) return null;

    const idx = hash(date) % withImg.length;
    const album = withImg[idx];
    let artistPop = 50;
    if (album.artists?.[0]?.id) {
      try {
        const ap = hasSpotifyProxy() ? await getArtistProxy(album.artists[0].id) : await getArtist(album.artists[0].id);
        artistPop = ap.popularity ?? 50;
      } catch (_) {}
    }

    const full = hasSpotifyProxy() ? await getAlbumProxy(album.id) : await getAlbum(album.id);
    const pop = full.popularity ?? 50;
    const coverUrl = (bestImage(album.images ?? []) || full.images?.[0]?.url) ?? '';
    if (!coverUrl) return null;
    const releaseDate = (full.release_date ?? album.release_date ?? '').trim();

    const today = new Date(date + 'T00:00:00');
    const callEnd = new Date(today);
    callEnd.setHours(12, 0, 0, 0);
    const reveal = new Date(callEnd);
    reveal.setDate(reveal.getDate() + 1);

    const drop: FeaturedDrop = {
      id: 'album:' + album.id,
      type: 'album',
      title: album.name,
      artist: album.artists?.[0]?.name ?? 'Unknown',
      coverUrl,
      releaseDate,
      featuredDate: date,
      callWindowEndsAt: callEnd.toISOString(),
      revealAt: reveal.toISOString(),
      expectationScore: computeExpectation({ currentPopularity: pop, volatility: 1.2, releaseType: album.album_type }),
      basePriceAtFeature: price(pop),
    };

    store[date] = drop;
    await AsyncStorage.setItem(KEY, JSON.stringify(store));
    return drop;
  } catch (_) {
    const fb = await fromAssets(date);
    if (fb) {
      try {
        store[date] = fb;
        await AsyncStorage.setItem(KEY, JSON.stringify(store));
      } catch (_) {}
      return fb;
    }
    return null;
  }
}

async function fromAssets(date: string): Promise<FeaturedDrop | null> {
  const assets = getAssets();
  if (assets.length === 0) return null;
  const idx = hash(date) % assets.length;
  const a = assets[idx];
  const today = new Date(date + 'T00:00:00');
  const callEnd = new Date(today);
  callEnd.setHours(12, 0, 0, 0);
  const reveal = new Date(callEnd);
  reveal.setDate(reveal.getDate() + 1);

  let coverUrl = a.coverArtUrl;
  try {
    const realUrl = await getAlbumArtUrl(a.artist, a.title);
    if (realUrl) coverUrl = realUrl;
  } catch (_) {}

  return {
    id: a.id,
    type: 'album',
    title: a.title,
    artist: a.artist,
    coverUrl,
    releaseDate: a.releaseDate,
    featuredDate: date,
    callWindowEndsAt: callEnd.toISOString(),
    revealAt: reveal.toISOString(),
    expectationScore: a.expectationScore,
    basePriceAtFeature: a.basePrice,
  };
}

export async function loadStoredFeaturedDrop(date: string): Promise<FeaturedDrop | null> {
  const raw = await AsyncStorage.getItem(KEY);
  const store: Record<string, FeaturedDrop> = raw ? JSON.parse(raw) : {};
  return store[date] ?? null;
}
