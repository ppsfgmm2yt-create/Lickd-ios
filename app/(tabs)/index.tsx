import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, ActivityIndicator, Share, Dimensions, Alert } from 'react-native';
import { spacing, radius, typography, colors } from '../../theme';
import { AlbumCover } from '../../components/AlbumCover';
import { RankingAlbumCover } from '../../components/RankingAlbumCover';
import { Countdown } from '../../components/Countdown';
import { useRouter } from 'expo-router';
import { useGame } from '../../store/GameContext';
import { useNotifications } from '../../store/NotificationContext';
import type { FeedEvent } from '../../types';
import { search as spotifySearch, bestImage, hasSpotifyConfig } from '../../services/spotify';
import { searchProxy, hasSpotifyProxy } from '../../services/spotifyProxy';
import type { SpotifySearchResult } from '../../services/spotify';

const COVER = Math.min(Dimensions.get('window').width - 48, 260);
const PLACEHOLDER = 'https://placehold.co/' + COVER + 'x' + COVER + '/1a1a1a/666?text=Album';

type MusicSearchItem =
  | { kind: 'artist'; id: string; name: string; subtext: string; imageUrl: string }
  | { kind: 'album'; id: string; name: string; subtext: string; imageUrl: string; artists: { id: string }[] }
  | { kind: 'track'; id: string; name: string; subtext: string; imageUrl: string; artists: { id: string }[] };

function toMusicSearchItems(d: SpotifySearchResult): MusicSearchItem[] {
  const out: MusicSearchItem[] = [];
  for (const a of d.artists ?? []) {
    out.push({ kind: 'artist', id: a.id, name: a.name, subtext: 'Artist', imageUrl: bestImage(a.images ?? []) });
  }
  for (const a of d.albums ?? []) {
    const names = (a.artists ?? []).map((x) => x.name).join(', ');
    out.push({
      kind: 'album',
      id: a.id,
      name: a.name,
      subtext: names || 'Album',
      imageUrl: bestImage(a.images ?? []),
      artists: (a.artists ?? []).map((x) => ({ id: x.id })),
    });
  }
  for (const t of d.tracks ?? []) {
    const names = (t.artists ?? []).map((x) => x.name).join(', ');
    const img = t.album?.images?.length ? t.album.images[0].url : '';
    out.push({
      kind: 'track',
      id: t.id,
      name: t.name,
      subtext: names || 'Track',
      imageUrl: img,
      artists: (t.artists ?? []).map((x) => ({ id: x.id })),
    });
  }
  return out;
}

function label(e: FeedEvent): string {
  if (e.type === 'FRIEND_CALLED') return e.username + ' called ' + e.call;
  if (e.type === 'YOU_CALLED') return 'You called ' + e.call;
  if (e.type === 'CALL_WINDOW_CLOSING') return 'Call closing in ' + e.minutesLeft + ' min';
  if (e.type === 'REVEAL_READY') return 'Reveal: ' + e.outcome + ' · +' + e.rpDelta + ' RP';
  if (e.type === 'PRICE_SPIKE') return 'Price +' + e.pct + '%';
  if (e.type === 'BADGE_UNLOCKED') return e.label;
  if (e.type === 'SUPPLY_LOW') return 'Only ' + e.pctRemaining + '% left';
  if (e.type === 'SOLD_OUT') return 'SOLD OUT';
  if (e.type === 'LICKS_BOUGHT') return e.amount + ' licks bought';
  if (e.type === 'TRADE_COMPLETED') return e.summary;
  if (e.type === 'BOX_OPENED') return 'Opened Rare Box: ' + (e.drop?.kind ?? '');
  return '';
}

export default function HomeScreen() {
  const router = useRouter();
  const { user, assets, featuredDrop, feedEvents, isLoadingDrop, placeDailyCall, placeDropStake, resolveFeaturedDrop, userCallForToday, dropState, callWindowOpen, revealReady, loadFeaturedDrop, addTrackedAsset } = useGame();
  const [stakeInput, setStakeInput] = useState('');
  const { unreadCount } = useNotifications();
  const [soon, setSoon] = useState(false);
  const [, setTick] = useState(0);

  const [musicQuery, setMusicQuery] = useState('');
  const [musicResults, setMusicResults] = useState<MusicSearchItem[]>([]);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicError, setMusicError] = useState<string | null>(null);
  const musicSearchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const runMusicSearch = useCallback(async (q: string) => {
    const trimmed = String(q || '').trim();
    if (!trimmed) {
      setMusicResults([]);
      setMusicError(null);
      return;
    }
    const hasSpotify = hasSpotifyProxy() || hasSpotifyConfig();
    if (!hasSpotify) {
      setMusicError('Spotify not configured');
      setMusicResults([]);
      return;
    }
    setMusicLoading(true);
    setMusicError(null);
    const useDirect = hasSpotifyConfig();
    const useProxy = hasSpotifyProxy();
    try {
      let data;
      if (useDirect) {
        try {
          data = await spotifySearch(trimmed);
        } catch (e) {
          if (useProxy) {
            data = await searchProxy(trimmed);
          } else throw e;
        }
      } else if (useProxy) {
        data = await searchProxy(trimmed);
      } else {
        throw new Error('Spotify not configured');
      }
      setMusicResults(toMusicSearchItems(data));
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Search failed';
      const is401 = String(msg).includes('401');
      setMusicError(
        is401
          ? 'Spotify credentials invalid or expired. Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in Supabase secrets (if using proxy) or in app.config.js.'
          : msg
      );
      setMusicResults([]);
    } finally {
      setMusicLoading(false);
    }
  }, []);

  useEffect(() => {
    if (musicQuery.trim() === '') {
      setMusicResults([]);
      setMusicError(null);
      setMusicLoading(false);
      return;
    }
    if (musicSearchTimeout.current) clearTimeout(musicSearchTimeout.current);
    musicSearchTimeout.current = setTimeout(() => {
      runMusicSearch(musicQuery);
      musicSearchTimeout.current = null;
    }, 300);
    return () => {
      if (musicSearchTimeout.current) clearTimeout(musicSearchTimeout.current);
    };
  }, [musicQuery, runMusicSearch]);

  const onMusicItemPress = useCallback(
    async (item: MusicSearchItem) => {
      if (item.kind === 'artist') {
        router.push('/artist/' + item.id);
        return;
      }
      const asset = await addTrackedAsset({
        type: item.kind,
        data: { id: item.id, artists: item.artists },
      });
      if (asset) router.push('/asset/' + asset.id);
    },
    [router, addTrackedAsset]
  );

  useEffect(() => {
    if (!featuredDrop) return;
    const end = new Date(featuredDrop.callWindowEndsAt).getTime();
    const check = () => {
      const now = Date.now();
      setSoon(end > now && end - now < 2 * 60 * 60 * 1000);
      if (end - now < 10 * 60 * 1000 && end > now) setTick((t) => t + 1);
    };
    check();
    const id = setInterval(check, 1000);
    return () => clearInterval(id);
  }, [featuredDrop]);

  const resolved = userCallForToday?.resolved ? userCallForToday : null;
  const showReveal = revealReady && userCallForToday && !userCallForToday.resolved;

  const feed = useMemo(() => {
    return [...feedEvents].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 50);
  }, [feedEvents]);

  const streakRisk = !!user && (user.lastCallDate ?? '') !== new Date().toISOString().slice(0, 10) && (user.dailyCallStreak ?? 0) > 0 && callWindowOpen;

  const onShare = useCallback(() => {
    if (featuredDrop && userCallForToday) Share.share({ message: 'I called ' + userCallForToday.call + " on " + featuredDrop.title + ' by ' + featuredDrop.artist });
  }, [featuredDrop, userCallForToday]);

  const rawCover = featuredDrop?.coverUrl ?? '';
  const coverUrl = rawCover && (rawCover.startsWith('http://') || rawCover.startsWith('https://')) ? rawCover : PLACEHOLDER;

  const rankings = useMemo(() =>
    [...(assets ?? [])].sort((a, b) => (b.expectationScore ?? 0) - (a.expectationScore ?? 0)).slice(0, 10),
    [assets]
  );

  return (
    <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <View style={s.header}>
        <Text style={s.greeting}>Hey, {user?.username ?? '...'}</Text>
        <View style={s.headerActions}>
          <TouchableOpacity onPress={() => router.push('/notifications')} style={s.iconBtn}>
            <Text style={s.icon}>🔔</Text>
            {unreadCount > 0 && (
              <View style={s.badge}>
                <Text style={s.badgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push('/(tabs)/search')} style={s.iconBtn}>
            <Text style={s.icon}>🔍</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={s.searchWrap}>
        <Text style={s.searchIcon}>🔍</Text>
        <TextInput
          style={s.searchInput}
          placeholder="Search albums, artists, tracks..."
          placeholderTextColor={colors.textDim}
          value={musicQuery}
          onChangeText={setMusicQuery}
          returnKeyType="search"
        />
        {musicLoading && <ActivityIndicator size="small" color={colors.primary} style={s.searchSpinner} />}
      </View>
      {musicError && <Text style={s.searchError}>{musicError}</Text>}
      {musicQuery.trim() !== '' && (musicResults.length > 0 || musicLoading) && (
        <View style={s.searchResults}>
          {musicResults.map((item) => (
            <TouchableOpacity key={item.kind + ':' + item.id} style={s.searchRow} onPress={() => onMusicItemPress(item)} activeOpacity={0.7}>
              <AlbumCover uri={item.imageUrl || ''} size={44} style={s.searchThumb} />
              <View style={s.searchText}>
                <Text style={s.searchRowTitle} numberOfLines={1}>{item.name}</Text>
                <Text style={s.searchRowSub} numberOfLines={1}>{item.subtext}</Text>
              </View>
              <Text style={s.searchKind}>{item.kind === 'artist' ? 'Artist' : item.kind === 'album' ? 'Album' : 'Track'}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {rankings.length > 0 && (
        <>
          <Text style={s.section}>Live Rankings</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.rankingsScroll} contentContainerStyle={s.rankingsContent}>
            {rankings.map((a) => (
              <TouchableOpacity key={a.id} style={s.rankItem} onPress={() => router.push('/asset/' + a.id)}>
                <RankingAlbumCover assetId={a.id} artist={a.artist} title={a.title} fallbackUri={a.coverArtUrl} size={64} style={s.rankCover} />
                <Text style={s.rankTitle} numberOfLines={1}>{a.title}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </>
      )}
      {soon && !userCallForToday && (
        <View style={s.banner}>
          <Text style={s.bannerText}>Don't lose your streak. Call today.</Text>
        </View>
      )}
      {showReveal && (
        <View style={[s.banner, s.bannerGreen]}>
          <Text style={s.bannerText}>Reveal ready — tap below.</Text>
        </View>
      )}

      <Text style={s.section}>Today's Drop</Text>
      <View style={s.card}>
        {isLoadingDrop ? (
          <View style={s.loader}><ActivityIndicator size="large" color="#22c55e" /></View>
        ) : featuredDrop ? (
          <>
            <View style={s.coverWrap}>
              <AlbumCover uri={coverUrl} size={COVER} style={s.cover} />
            </View>
            <Text style={s.title}>{featuredDrop.title}</Text>
            <Text style={s.artist}>{featuredDrop.artist}</Text>
            <View style={s.countdownWrap}>
              <Text style={s.countdownLabel}>Closes in </Text>
              <Countdown iso={featuredDrop.callWindowEndsAt} style={s.countdown} />
            </View>

            {userCallForToday ? (
              <View style={s.locked}>
                <Text style={s.lockedText}>
                  You {dropState?.myStake ? 'staked' : 'called'} {userCallForToday.call}
                  {dropState?.myStake ? ` · ${dropState.myStake} pts` : ''} ✅
                </Text>
                {dropState && (
                  <Text style={s.poolMeta}>
                    Pool: HIT {dropState.totalHitStake} / MISS {dropState.totalMissStake} ({dropState.hitPct}% HIT)
                  </Text>
                )}
                <TouchableOpacity onPress={onShare} style={s.share}><Text style={s.shareText}>Share</Text></TouchableOpacity>
              </View>
            ) : !callWindowOpen ? (
              <Text style={s.closed}>Calls closed</Text>
            ) : dropState && dropState.status === 'OPEN' ? (
              <View style={s.stakeSection}>
                <Text style={s.balanceLabel}>Balance: {(user?.points ?? 0).toLocaleString()} pts</Text>
                <Text style={s.poolMeta}>HIT pool: {dropState.totalHitStake} · MISS pool: {dropState.totalMissStake} ({dropState.hitPct}% HIT)</Text>
                <TextInput style={s.stakeInput} placeholder="Stake amount (min 1, or tap for 100)" placeholderTextColor="#666" value={stakeInput} onChangeText={setStakeInput} keyboardType="number-pad" />
                <View style={s.btns}>
                  <TouchableOpacity
                    style={[s.call, s.hit]}
                    onPress={async () => {
                      const n = parseInt(stakeInput, 10) || 100;
                      if (n < 1) { Alert.alert('Invalid stake', 'Minimum stake is 1 pt.'); return; }
                      if (n > (user?.points ?? 0)) { Alert.alert('Not enough points', `Balance: ${(user?.points ?? 0).toLocaleString()} pts`); return; }
                      const r = await placeDropStake('HIT', n);
                      if (r.ok) setStakeInput('');
                      else Alert.alert('Error', r.error ?? 'Could not place stake');
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={s.emoji}>🔼</Text>
                    <Text style={s.callLabel}>HIT</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[s.call, s.miss]}
                    onPress={async () => {
                      const n = parseInt(stakeInput, 10) || 100;
                      if (n < 1) { Alert.alert('Invalid stake', 'Minimum stake is 1 pt.'); return; }
                      if (n > (user?.points ?? 0)) { Alert.alert('Not enough points', `Balance: ${(user?.points ?? 0).toLocaleString()} pts`); return; }
                      const r = await placeDropStake('MISS', n);
                      if (r.ok) setStakeInput('');
                      else Alert.alert('Error', r.error ?? 'Could not place stake');
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={s.emoji}>🔽</Text>
                    <Text style={s.callLabel}>MISS</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={s.btns}>
                <TouchableOpacity
                  style={[s.call, s.hit]}
                  onPress={async () => {
                    const r = await placeDailyCall('HIT');
                    if (!r.ok) Alert.alert('Error', r.error ?? 'Could not place call');
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={s.emoji}>🔼</Text>
                  <Text style={s.callLabel}>HIT</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.call, s.miss]}
                  onPress={async () => {
                    const r = await placeDailyCall('MISS');
                    if (!r.ok) Alert.alert('Error', r.error ?? 'Could not place call');
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={s.emoji}>🔽</Text>
                  <Text style={s.callLabel}>MISS</Text>
                </TouchableOpacity>
              </View>
            )}

            {showReveal && (
              <TouchableOpacity onPress={() => resolveFeaturedDrop()} style={s.reveal}>
                <Text style={s.revealText}>Reveal Now</Text>
              </TouchableOpacity>
            )}
            {resolved && (
              <View style={s.revealCard}>
                <Text style={[s.outcome, resolved.outcome === 'WIN' ? s.win : s.loss]}>{resolved.outcome}</Text>
                {dropState?.myStake && dropState.result && (
                  <Text style={s.meta}>
                    {resolved.outcome === 'WIN'
                      ? (() => {
                          const wp = dropState.mySide === 'HIT' ? dropState.totalHitStake : dropState.totalMissStake;
                          const lp = dropState.mySide === 'HIT' ? dropState.totalMissStake : dropState.totalHitStake;
                          const payout = wp > 0 ? dropState.myStake! + (dropState.myStake! / wp) * lp : dropState.myStake!;
                          return `Payout: ${Math.round(payout * 100) / 100} pts`;
                        })()
                      : `Lost ${dropState.myStake} pts`}
                  </Text>
                )}
                {!dropState?.myStake && (resolved.rpDelta ?? resolved.xpDelta) != null && (
                  <Text style={s.meta}>+{resolved.rpDelta ?? 0} RP · +{resolved.xpDelta ?? 0} XP</Text>
                )}
                <TouchableOpacity onPress={onShare} style={s.share}><Text style={s.shareText}>Share</Text></TouchableOpacity>
              </View>
            )}
          </>
        ) : (
          <View style={s.noDrop}>
            <Text style={s.noDropText}>No drop today.</Text>
            <TouchableOpacity onPress={loadFeaturedDrop} style={s.retry}><Text style={s.retryText}>Retry</Text></TouchableOpacity>
          </View>
        )}
      </View>

      <View style={s.streak}>
        <Text style={s.streakLabel}>Streak: {user?.dailyCallStreak ?? 0} 🔥</Text>
        <Text style={s.streakLabel}>Correct: {user?.correctCallStreak ?? 0} 🧠</Text>
      </View>
      {streakRisk && <Text style={s.warn}>Streak at risk — call today!</Text>}

      <Text style={s.feedTitle}>Feed</Text>
      {feed.map((e, i) => (
        <View key={e.type + e.at + i} style={[s.feedCard, e.type === 'YOU_CALLED' && s.feedYou]}>
          <Text style={s.feedText}>{label(e)}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.xl, paddingBottom: spacing.xxxl },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.lg },
  greeting: { color: colors.text, ...typography.title, fontSize: 22 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconBtn: { padding: spacing.sm },
  icon: { fontSize: 22 },
  badge: { position: 'absolute', top: 0, right: 0, backgroundColor: colors.error, minWidth: 18, height: 18, borderRadius: 9, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4 },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  banner: { backgroundColor: colors.warning, borderRadius: radius.md, padding: spacing.lg, marginBottom: spacing.lg },
  bannerGreen: { backgroundColor: colors.primary },
  bannerText: { color: '#000', fontWeight: '700', textAlign: 'center' },
  section: { color: colors.textMuted, ...typography.bodySmall, marginBottom: spacing.sm },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: spacing.xl, marginBottom: spacing.xl, alignItems: 'center' },
  loader: { minHeight: 280, justifyContent: 'center', alignItems: 'center' },
  coverWrap: { width: COVER, height: COVER, borderRadius: radius.md, overflow: 'hidden', marginBottom: spacing.lg },
  cover: {},
  title: { color: colors.text, ...typography.section, fontSize: 20, textAlign: 'center' },
  artist: { color: colors.textMuted, ...typography.body, marginTop: spacing.xs },
  countdownWrap: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.sm },
  countdownLabel: { color: colors.textMuted, ...typography.bodySmall },
  countdown: { color: colors.primary, ...typography.body, fontWeight: '600', marginLeft: spacing.xs },
  locked: { marginTop: spacing.lg, alignItems: 'center' },
  lockedText: { color: colors.primary, ...typography.body, fontWeight: '600' },
  share: { marginTop: spacing.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.xl, backgroundColor: '#333', borderRadius: radius.md },
  shareText: { color: colors.text, ...typography.bodySmall },
  closed: { color: colors.textMuted, ...typography.body, marginTop: spacing.lg },
  stakeSection: { width: '100%', marginTop: spacing.lg },
  balanceLabel: { color: colors.textMuted, ...typography.bodySmall, marginBottom: spacing.xs },
  poolMeta: { color: colors.textDim, ...typography.caption, marginTop: spacing.xs, marginBottom: spacing.sm },
  stakeInput: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.lg, color: colors.text, ...typography.body, width: '100%', marginBottom: spacing.md },
  btns: { flexDirection: 'row', gap: spacing.lg, marginTop: spacing.lg },
  call: { flex: 1, paddingVertical: spacing.xl, borderRadius: radius.lg, alignItems: 'center' },
  hit: { backgroundColor: colors.primary },
  miss: { backgroundColor: colors.error },
  emoji: { fontSize: 28 },
  callLabel: { color: colors.text, fontSize: 18, fontWeight: '700', marginTop: spacing.xs },
  reveal: { marginTop: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.xxl, backgroundColor: colors.primary, borderRadius: radius.md },
  revealText: { color: '#000', fontWeight: '700' },
  revealCard: { marginTop: spacing.lg, alignItems: 'center' },
  outcome: { fontSize: 24, fontWeight: '700' },
  win: { color: colors.primary },
  loss: { color: colors.error },
  meta: { color: colors.textMuted, marginTop: spacing.xs },
  noDrop: { alignItems: 'center', paddingVertical: spacing.xxl },
  noDropText: { color: colors.textDim, textAlign: 'center' },
  retry: { marginTop: spacing.md, padding: spacing.md },
  retryText: { color: colors.primary },
  streak: { flexDirection: 'row', gap: spacing.xxl, marginBottom: spacing.sm },
  streakLabel: { color: colors.text, ...typography.body, fontWeight: '600' },
  warn: { color: colors.warning, ...typography.bodySmall, marginBottom: spacing.lg },
  feedTitle: { color: colors.text, ...typography.section, marginBottom: spacing.md },
  feedCard: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.lg, marginBottom: spacing.sm },
  feedYou: { borderWidth: 1, borderColor: colors.primary },
  feedText: { color: colors.text, ...typography.body },
  rankingsScroll: { marginHorizontal: -spacing.xl },
  rankingsContent: { paddingHorizontal: spacing.xl, paddingBottom: spacing.lg },
  rankItem: { width: 80, alignItems: 'center', marginRight: spacing.md },
  rankCover: { borderRadius: radius.sm },
  rankTitle: { color: colors.text, ...typography.caption, marginTop: spacing.xs, textAlign: 'center' },
  searchWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.md, paddingHorizontal: spacing.md, marginBottom: spacing.sm },
  searchIcon: { fontSize: 18, marginRight: spacing.sm },
  searchInput: { flex: 1, paddingVertical: spacing.md, color: colors.text, ...typography.body, minHeight: 44 },
  searchSpinner: { marginLeft: spacing.sm },
  searchError: { color: colors.error, ...typography.caption, marginBottom: spacing.sm },
  searchResults: { marginBottom: spacing.lg },
  searchRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.sm, padding: spacing.sm, marginBottom: spacing.xs },
  searchThumb: { borderRadius: radius.xs },
  searchText: { flex: 1, marginLeft: spacing.md },
  searchRowTitle: { color: colors.text, ...typography.body, fontWeight: '600' },
  searchRowSub: { color: colors.textMuted, ...typography.caption, marginTop: 2 },
  searchKind: { color: colors.textDim, ...typography.caption, marginLeft: spacing.sm },
});
