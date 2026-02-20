import { useLocalSearchParams, useRouter } from 'expo-router';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { useState, useEffect, useCallback } from 'react';
import { AlbumCover } from '../../components/AlbumCover';
import { useGame } from '../../store/GameContext';
import { getArtist, getArtistAlbums, bestImage } from '../../services/spotify';
import { getArtistProxy, getArtistAlbumsProxy, hasSpotifyProxy } from '../../services/spotifyProxy';
import { hasSpotifyConfig } from '../../services/spotify';

type Album = { id: string; name: string; artists: { id: string; name: string }[]; images: { url: string }[]; release_date: string; album_type: string };

export default function ArtistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { addTrackedAsset } = useGame();
  const [artist, setArtist] = useState<{ name: string; images?: { url: string }[] } | null>(null);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      let artistData: { name?: string; images?: { url: string }[] };
      let albumsData: Album[];
      if (hasSpotifyProxy()) {
        try {
          artistData = await getArtistProxy(id);
          albumsData = await getArtistAlbumsProxy(id, 10);
        } catch (proxyErr) {
          if (hasSpotifyConfig()) {
            artistData = await getArtist(id);
            albumsData = await getArtistAlbums(id, 10);
          } else throw proxyErr;
        }
      } else {
        artistData = await getArtist(id);
        albumsData = await getArtistAlbums(id, 10);
      }
      setArtist({ name: artistData.name ?? '', images: artistData.images });
      setAlbums(albumsData);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const onAlbumPress = async (album: Album) => {
    setAddingId(album.id);
    try {
      const added = await addTrackedAsset({ type: 'album', data: { id: album.id, artists: album.artists } });
      if (added?.id) router.push('/asset/' + added.id);
      else Alert.alert('Error', 'Could not add album. Try again.');
    } finally {
      setAddingId(null);
    }
  };

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color="#22c55e" />
      </View>
    );
  }
  if (error || !artist) {
    return (
      <View style={s.center}>
        <Text style={s.error}>{error ?? 'Artist not found'}</Text>
        <TouchableOpacity onPress={() => router.back()} style={s.back}>
          <Text style={s.backText}>Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const coverUrl = bestImage(artist.images ?? []);

  return (
    <ScrollView style={s.scroll} contentContainerStyle={s.content}>
      <View style={s.header}>
        <AlbumCover uri={coverUrl || 'https://placehold.co/120x120/333/666?text=?'} size={120} style={s.avatar} />
        <Text style={s.name}>{artist.name}</Text>
        <Text style={s.sub}>Buy licks on albums & singles</Text>
      </View>
      <Text style={s.section}>Albums & Singles</Text>
      <View style={s.grid}>
        {albums.map((album) => {
          const img = album.images?.[0]?.url ?? '';
          const isAdding = addingId === album.id;
          return (
            <TouchableOpacity key={album.id} style={s.tile} onPress={() => onAlbumPress(album)} activeOpacity={0.8} disabled={isAdding}>
              <AlbumCover uri={img} size={120} style={s.tileCover} />
              <Text style={s.tileTitle} numberOfLines={2}>{album.name}</Text>
              <Text style={s.tileYear}>{album.release_date?.slice(0, 4) ?? ''}</Text>
              {isAdding ? (
                <ActivityIndicator size="small" color="#22c55e" style={s.tileSpinner} />
              ) : (
                <Text style={s.buyHint}>Tap to buy licks</Text>
              )}
            </TouchableOpacity>
          );
        })}
      </View>
      <TouchableOpacity onPress={() => router.back()} style={s.back}>
        <Text style={s.backText}>Back</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, backgroundColor: '#0a0a0a', justifyContent: 'center', alignItems: 'center' },
  scroll: { flex: 1, backgroundColor: '#0a0a0a' },
  content: { padding: 20, paddingBottom: 40 },
  header: { alignItems: 'center', marginBottom: 24 },
  avatar: { borderRadius: 60 },
  name: { color: '#fff', fontSize: 24, fontWeight: '700', marginTop: 16, textAlign: 'center' },
  sub: { color: '#888', fontSize: 14, marginTop: 4 },
  section: { color: '#888', fontSize: 14, marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  tile: { width: '50%', padding: 6, alignItems: 'center' },
  tileCover: { borderRadius: 8 },
  tileTitle: { color: '#fff', fontSize: 14, fontWeight: '600', marginTop: 8, textAlign: 'center' },
  tileYear: { color: '#666', fontSize: 12, marginTop: 2 },
  buyHint: { color: '#22c55e', fontSize: 12, marginTop: 6, fontWeight: '500' },
  tileSpinner: { marginTop: 8 },
  error: { color: '#ef4444', marginBottom: 16 },
  back: { marginTop: 24, padding: 12, alignSelf: 'center' },
  backText: { color: '#22c55e', fontSize: 16 },
});
