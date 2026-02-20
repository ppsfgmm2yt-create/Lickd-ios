import type { Asset } from '../types';
import { totalLicksFromPopularity } from '../engine/supplyTiers';

export function spotifyAlbumToAsset(
  album: { id: string; name: string; artists: { id: string; name: string }[]; images: { url: string }[]; release_date: string; popularity: number; album_type: string },
  artistPop: number,
  artistFollowers?: number
): Asset {
  const cover = album.images?.[0]?.url ?? 'https://placehold.co/400x400/2a2a2a/666';
  const pop = album.popularity ?? 50;
  const price = Math.max(1, Math.round((5 + (pop / 100) * 15) * 100) / 100);
  const exp = Math.round((pop / 100) * 1.2 * 100) / 100;
  const popForSupply = artistPop > 50 ? artistPop : Math.max(artistPop, pop);
  const total = totalLicksFromPopularity(popForSupply, artistFollowers);
  return {
    id: 'album:' + album.id,
    artist: album.artists?.[0]?.name ?? 'Unknown',
    title: album.name,
    coverArtUrl: cover,
    releaseDate: album.release_date ?? '',
    artistPopularity: artistPop,
    currentPopularity: pop,
    popularityHistory: [pop],
    expectationScore: exp,
    volatility: 1.2,
    releaseType: album.album_type === 'single' ? 'single' : 'album',
    basePrice: price,
    displayPrice: price,
    priceHistory: [price],
    totalLicks: total,
    licksSold: 0,
  };
}

export function spotifyTrackToAsset(
  track: { id: string; name: string; artists: { id: string; name: string }[]; album: { images?: { url: string }[]; release_date?: string }; popularity: number },
  artistPop: number,
  artistFollowers?: number
): Asset {
  const cover = track.album?.images?.[0]?.url ?? 'https://placehold.co/400x400/2a2a2a/666';
  const pop = track.popularity ?? 50;
  const price = Math.max(1, Math.round((5 + (pop / 100) * 15) * 100) / 100);
  const exp = Math.round((pop / 100) * 1.2 * 100) / 100;
  const popForSupply = artistPop > 50 ? artistPop : Math.max(artistPop, pop);
  const total = totalLicksFromPopularity(popForSupply, artistFollowers);
  return {
    id: 'track:' + track.id,
    artist: track.artists?.[0]?.name ?? 'Unknown',
    title: track.name,
    coverArtUrl: cover,
    releaseDate: track.album?.release_date ?? '',
    artistPopularity: artistPop,
    currentPopularity: pop,
    popularityHistory: [pop],
    expectationScore: exp,
    volatility: 1.2,
    releaseType: 'single',
    basePrice: price,
    displayPrice: price,
    priceHistory: [price],
    totalLicks: total,
    licksSold: 0,
  };
}

export function finalizeAsset(a: Asset): Asset {
  return { ...a };
}
