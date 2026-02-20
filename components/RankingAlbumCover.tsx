import { useState, useEffect } from 'react';
import { AlbumCover } from './AlbumCover';
import { getAlbumArtUrl } from '../services/albumArt';

interface Props {
  assetId: string;
  artist: string;
  title: string;
  fallbackUri: string;
  size?: number;
  style?: object;
}

/** Fetches real album art from Cover Art Archive for seed assets; uses fallback for Spotify-sourced assets. */
export function RankingAlbumCover({ assetId, artist, title, fallbackUri, size = 64, style }: Props) {
  const [realUri, setRealUri] = useState<string | null>(null);
  const isSeed = assetId.startsWith('s');

  useEffect(() => {
    if (!isSeed) return;
    getAlbumArtUrl(artist, title).then((url) => {
      if (url) setRealUri(url);
    });
  }, [isSeed, artist, title]);

  const uri = realUri ?? fallbackUri;
  return <AlbumCover uri={uri} size={size} style={style} />;
}
