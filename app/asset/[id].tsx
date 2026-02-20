import { useLocalSearchParams, useRouter } from 'expo-router';
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, Alert, Image, LayoutAnimation } from 'react-native';
import { spacing, radius, typography, colors } from '../../theme';
import { useState, useEffect } from 'react';
import { AlbumCover } from '../../components/AlbumCover';
import { LivePriceTicker } from '../../components/LivePriceTicker';
import { PriceChart } from '../../components/PriceChart';
import { MarketDepth } from '../../components/MarketDepth';
import { useGame } from '../../store/GameContext';
import { getTopOwnersServer } from '../../services/marketApi';
import { getFriendDropHistoryForAssetServer, type FriendDropHistoryEntry } from '../../services/socialApi';
import { useServerPrice } from '../../hooks/useServerPrice';
import { useServerSupply } from '../../hooks/useServerSupply';

function formatDropDate(iso: string): string {
  try {
    const d = new Date(iso);
    const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
    return `${mon} ${d.getDate()}, ${d.getFullYear()}`;
  } catch {
    return iso;
  }
}

export default function AssetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { assets, user, buyLicks, sellLicks, featuredDrop } = useGame();
  const [licks, setLicks] = useState('');

  const asset = assets.find((a) => a.id === id);
  if (!asset) {
    return (
      <View style={s.container}>
        <Text style={s.error}>Not found</Text>
        <TouchableOpacity onPress={() => router.back()} style={s.btn}><Text style={s.btnText}>Back</Text></TouchableOpacity>
      </View>
    );
  }

  const pos = user?.positions?.find((p) => p.albumId === asset.id);
  const owned = pos?.licks ?? 0;
  const avgEntry = pos ? (pos.totalCost / pos.licks) : undefined;
  const [busy, setBusy] = useState(false);
  const [topOwners, setTopOwners] = useState<Array<{ userId: string; username: string; profilePicture?: string; licksOwned: number }>>([]);
  const [friendDropHistory, setFriendDropHistory] = useState<FriendDropHistoryEntry[]>([]);
  const [expandedOthers, setExpandedOthers] = useState(false);
  const { totalLicks, licksSold, remaining: rem } = useServerSupply(asset.id, {
    totalLicks: asset.totalLicks ?? 10000,
    licksSold: asset.licksSold ?? 0,
  });
  const ownershipPct = totalLicks > 0 ? ((owned / totalLicks) * 100).toFixed(1) : '0';
  const price = useServerPrice(asset.id, {
    basePrice: asset.basePrice ?? 1,
    totalLicks,
    licksSold,
    expectationScore: asset.expectationScore ?? 50,
  });

  useEffect(() => {
    getTopOwnersServer(id!)
      .then((r) => setTopOwners(Array.isArray(r) ? r : []))
      .catch(() => setTopOwners([]));
  }, [id]);

  useEffect(() => {
    getFriendDropHistoryForAssetServer(asset.id)
      .then((r) => (r.ok && r.friends ? setFriendDropHistory(r.friends) : setFriendDropHistory([])))
      .catch(() => setFriendDropHistory([]));
  }, [asset.id]);

  const toggleOthers = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpandedOthers((e) => !e);
  };

  const canAffordOne = (user?.points ?? 0) >= price;
  const soldOut = rem === 0;

  const buy = async () => {
    const n = parseInt(licks, 10);
    if (isNaN(n) || n < 1) { Alert.alert('Error', 'Enter valid licks'); return; }
    if (n > rem) { Alert.alert('Error', `Only ${rem} licks remaining`); return; }
    const totalCost = n * price;
    if (totalCost > (user?.points ?? 0)) { Alert.alert('Error', `Need ${Math.ceil(totalCost).toLocaleString()} pts (you have ${(user?.points ?? 0).toLocaleString()})`); return; }
    setBusy(true);
    try {
      const r = await buyLicks(asset.id, n);
      if (r.ok) setLicks(''); else Alert.alert('Error', r.error ?? 'Purchase failed');
    } finally {
      setBusy(false);
    }
  };

  const sell = async () => {
    const n = parseInt(licks, 10);
    if (isNaN(n) || n < 1 || n > owned) { Alert.alert('Error', 'Enter valid amount'); return; }
    setBusy(true);
    try {
      const r = await sellLicks(asset.id, n);
      if (r.ok) setLicks(''); else Alert.alert('Error', r.error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={s.scroll} contentContainerStyle={s.content}>
      <AlbumCover uri={asset.coverArtUrl} size={200} style={s.cover} />
      <Text style={s.title}>{asset.title}</Text>
      <Text style={s.artist}>{asset.artist}</Text>
      {friendDropHistory.length > 0 && (
        <View style={s.friendDropBlock}>
          <Text style={s.friendDropPrimary}>
            {friendDropHistory[0].username} has been on this drop since {formatDropDate(friendDropHistory[0].firstBuyAt)}
          </Text>
          {friendDropHistory.length > 1 && (
            <>
              <TouchableOpacity onPress={toggleOthers} style={s.viewOthersBtn} activeOpacity={0.7}>
                <Text style={s.viewOthersText}>{expandedOthers ? 'Hide others' : 'View Others'}</Text>
              </TouchableOpacity>
              {expandedOthers && (
                <View style={s.othersList}>
                  {friendDropHistory.slice(1, 3).map((f) => (
                    <Text key={f.userId} style={s.othersItem}>• {f.username} – since {formatDropDate(f.firstBuyAt)}</Text>
                  ))}
                </View>
              )}
            </>
          )}
        </View>
      )}
      <View style={s.meta}>
        <Text style={s.metaText}>Supply: {totalLicks.toLocaleString()} licks</Text>
        {asset.releaseDate && <Text style={s.metaText}>Released: {asset.releaseDate}</Text>}
      </View>
      <View style={s.row}>
        <Text style={s.label}>Price</Text>
        <LivePriceTicker
          price={price}
          basePrice={asset.basePrice ?? 1}
          totalLicks={totalLicks}
          licksSold={licksSold}
          expectationScore={asset.expectationScore ?? 50}
          style={s.value}
        />
      </View>
      <PriceChart
        assetId={asset.id}
        currentPrice={price}
        priceHistory={asset.priceHistory}
        avgEntryPrice={avgEntry}
        featuredAtPrice={featuredDrop?.id === asset.id ? featuredDrop.basePriceAtFeature : undefined}
      />
      <View style={s.row}>
        <Text style={s.label}>You own</Text>
        <Text style={s.value}>{owned} licks ({ownershipPct}%)</Text>
      </View>

      {topOwners.length > 0 && (
        <>
          <Text style={s.sectionTitle}>Top Owners</Text>
          {topOwners.map((o) => (
            <View key={o.userId} style={s.ownerRow}>
              <Image source={{ uri: o.profilePicture || 'https://placehold.co/48x48/333/666?text=' + (o.username?.[0] ?? '?') }} style={s.ownerAvatar} />
              <View style={s.ownerInfo}>
                <Text style={s.ownerName}>{o.username}</Text>
                <Text style={s.ownerLicks}>{Number(o.licksOwned) || 0} licks</Text>
              </View>
              <TouchableOpacity style={s.ownerBtn} onPress={() => router.push({ pathname: `/chat/${o.userId}`, params: { username: o.username } })}>
                <Text style={s.ownerBtnText}>Message</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.ownerBtn, s.ownerBtnTrade]}
                onPress={() => router.push({ pathname: '/trade', params: { toUserId: o.userId, contextAlbumId: id } })}
                disabled={soldOut}
              >
                <Text style={[s.ownerBtnText, soldOut && s.ownerBtnDisabled]}>Trade</Text>
              </TouchableOpacity>
            </View>
          ))}
        </>
      )}
      <MarketDepth lastPrice={price} availableToBuy={rem} totalSupply={totalLicks} volume24h={licksSold} youCanSell={owned} />
      <View style={s.row}>
        <Text style={s.label}>Remaining</Text>
        <Text style={s.value}>{rem}</Text>
      </View>
      <View style={s.scarcityBar}>
        <View style={[s.scarcityFill, { width: `${Math.max(0, totalLicks > 0 ? (rem / totalLicks) * 100 : 0)}%` }]} />
      </View>
      {rem === 0 && <Text style={s.soldOut}>SOLD OUT</Text>}

      <Text style={s.inputLabel}>Amount</Text>
      <TextInput style={s.input} placeholder="Enter amount" placeholderTextColor="#666" value={licks} onChangeText={setLicks} keyboardType="number-pad" />
      <View style={s.btns}>
        <TouchableOpacity style={[s.btn, s.buy]} onPress={buy} disabled={soldOut || !canAffordOne || busy}><Text style={s.btnText}>{busy ? '…' : 'Buy'}</Text></TouchableOpacity>
        <TouchableOpacity style={[s.btn, s.sell]} onPress={sell} disabled={owned === 0 || busy}><Text style={s.btnText}>{busy ? '…' : 'Sell'}</Text></TouchableOpacity>
      </View>
      <TouchableOpacity onPress={() => router.back()} style={s.back}><Text style={s.backText}>Back</Text></TouchableOpacity>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg, padding: spacing.xl, justifyContent: 'center' },
  scroll: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.xl, paddingBottom: spacing.xxxl, alignItems: 'center' },
  error: { color: colors.error, marginBottom: spacing.lg },
  cover: { marginBottom: spacing.lg },
  title: { color: colors.text, ...typography.section, fontSize: 22, textAlign: 'center' },
  artist: { color: colors.textMuted, ...typography.body, marginTop: spacing.xs },
  friendDropBlock: { width: '100%', marginTop: spacing.sm },
  friendDropPrimary: { color: colors.textMuted, ...typography.bodySmall },
  viewOthersBtn: { marginTop: spacing.xs },
  viewOthersText: { color: colors.primary, ...typography.caption, fontWeight: '600' },
  othersList: { marginTop: spacing.xs, marginLeft: spacing.sm },
  othersItem: { color: colors.textMuted, ...typography.caption, marginBottom: spacing.xs },
  meta: { flexDirection: 'row', gap: spacing.lg, marginTop: spacing.sm },
  metaText: { color: colors.textDim, ...typography.caption },
  row: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginTop: spacing.md },
  label: { color: colors.textMuted },
  value: { color: colors.text, fontWeight: '600' },
  inputLabel: { color: colors.textMuted, ...typography.bodySmall, alignSelf: 'flex-start', marginTop: spacing.xl },
  input: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.lg, color: colors.text, ...typography.body, width: '100%', marginTop: spacing.sm },
  btns: { flexDirection: 'row', gap: spacing.lg, marginTop: spacing.lg },
  btn: { flex: 1, paddingVertical: spacing.lg, borderRadius: radius.md, alignItems: 'center' },
  buy: { backgroundColor: colors.primary },
  sell: { backgroundColor: colors.error },
  btnText: { color: colors.text, fontWeight: '700' },
  back: { marginTop: spacing.xxl, padding: spacing.md },
  backText: { color: colors.primary },
  scarcityBar: { width: '100%', height: 8, backgroundColor: '#333', borderRadius: radius.xs, marginTop: spacing.lg, overflow: 'hidden' },
  scarcityFill: { height: '100%', backgroundColor: colors.primary, borderRadius: radius.xs },
  soldOut: { color: colors.error, fontWeight: '700', marginTop: spacing.sm },
  sectionTitle: { color: colors.text, ...typography.section, marginTop: spacing.xl, marginBottom: spacing.md, alignSelf: 'flex-start' },
  ownerRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.sm, width: '100%' },
  ownerAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#333' },
  ownerInfo: { flex: 1, marginLeft: spacing.md },
  ownerName: { color: colors.text, fontWeight: '600' },
  ownerLicks: { color: colors.textMuted, ...typography.caption },
  ownerBtn: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, backgroundColor: '#333', borderRadius: radius.sm, marginLeft: spacing.sm },
  ownerBtnTrade: { backgroundColor: colors.primary },
  ownerBtnText: { color: colors.text, ...typography.caption, fontWeight: '600' },
  ownerBtnDisabled: { color: colors.textDim },
});
