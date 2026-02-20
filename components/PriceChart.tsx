/**
 * Multi-timeframe price chart with scrub, markers, % change
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';
import Svg, { Path, Line, Circle } from 'react-native-svg';
import { fetchPriceSnapshots, type Timeframe } from '../services/priceSnapshots';

const TIMEFRAMES: Timeframe[] = ['1H', '24H', '7D', '30D', '90D', 'ALL'];
const CHART_HEIGHT = 140;
const CHART_PADDING = { top: 8, right: 8, bottom: 24, left: 48 };
const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CHART_WIDTH = SCREEN_WIDTH - 40;

type Props = {
  assetId: string;
  currentPrice: number;
  priceHistory?: number[];
  avgEntryPrice?: number;
  featuredAtPrice?: number;
  onTimeframeChange?: (tf: Timeframe) => void;
};

export function PriceChart({
  assetId,
  currentPrice,
  priceHistory,
  avgEntryPrice,
  featuredAtPrice,
  onTimeframeChange,
}: Props) {
  const [timeframe, setTimeframe] = useState<Timeframe>('24H');
  const [data, setData] = useState<{ ts: string; price: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const snapshots = await fetchPriceSnapshots(assetId, timeframe, {
        priceHistory,
        currentPrice,
      });
      setData(snapshots);
    } catch {
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [assetId, timeframe, priceHistory, currentPrice]);

  useEffect(() => {
    load();
    const id = setInterval(load, 5000);
    return () => clearInterval(id);
  }, [load]);

  const setTf = useCallback(
    (tf: Timeframe) => {
      setTimeframe(tf);
      setScrubIndex(null);
      onTimeframeChange?.(tf);
    },
    [onTimeframeChange]
  );

  const displayData = useMemo(() => {
    const base = data[0]?.price || currentPrice || 1;
    const mapped =
      data.length > 0
        ? data.map((d) => ({ ...d, price: d.price > 0 && !Number.isNaN(d.price) ? d.price : base }))
        : currentPrice > 0
          ? [{ ts: new Date().toISOString(), price: currentPrice }]
          : [];
    if (mapped.length > 0 && currentPrice > 0 && !Number.isNaN(currentPrice)) {
      const tail = { ts: new Date().toISOString(), price: currentPrice };
      const prev = mapped[mapped.length - 1];
      const prevAge = prev ? Date.now() - new Date(prev.ts).getTime() : 99999;
      if (prevAge > 60000) return [...mapped, tail];
      return [...mapped.slice(0, -1), tail];
    }
    return mapped;
  }, [data, currentPrice]);

  const { path, minP, maxP, pctChange, scrubPrice, entryY, featuredY } = useMemo(() => {
    if (!displayData.length) {
      const flat = currentPrice || 1;
      return {
        path: `M 0 ${CHART_HEIGHT / 2} L ${CHART_WIDTH} ${CHART_HEIGHT / 2}`,
        minP: flat,
        maxP: flat,
        pctChange: 0,
        scrubPrice: currentPrice,
        entryY: null as number | null,
        featuredY: null as number | null,
      };
    }

    const prices = displayData.map((d) => d.price);
    const minP = Math.min(...prices);
    const maxP = Math.max(...prices);
    const range = maxP - minP || 1;
    const pad = range * 0.1;
    const yMin = minP - pad;
    const yMax = maxP + pad;
    const yRange = yMax - yMin || 1;

    const w = CHART_WIDTH - CHART_PADDING.left - CHART_PADDING.right;
    const h = CHART_HEIGHT - CHART_PADDING.top - CHART_PADDING.bottom;

    const idx = scrubIndex ?? displayData.length - 1;
    const scrubPrice = displayData[Math.min(idx, displayData.length - 1)]?.price ?? currentPrice;

    const points = displayData.map((d, i) => {
      const x = CHART_PADDING.left + (i / Math.max(1, displayData.length - 1)) * w;
      const y = CHART_PADDING.top + h - ((d.price - yMin) / yRange) * h;
      return `${i === 0 ? 'M' : 'L'} ${x} ${y}`;
    });
    const path = points.join(' ');

    const first = displayData[0]?.price ?? currentPrice;
    const last = displayData[displayData.length - 1]?.price ?? currentPrice;
    const pctChange = first > 0 ? ((last - first) / first) * 100 : 0;

    const toY = (p: number) => CHART_PADDING.top + h - ((p - yMin) / yRange) * h;
    const entryY = avgEntryPrice != null && avgEntryPrice > 0 ? toY(avgEntryPrice) : null;
    const featuredY = featuredAtPrice != null && featuredAtPrice > 0 ? toY(featuredAtPrice) : null;

    return { path, minP, maxP, pctChange, scrubPrice, entryY, featuredY };
  }, [displayData, scrubIndex, currentPrice, avgEntryPrice, featuredAtPrice]);

  const priceToShow = scrubIndex !== null ? scrubPrice : (displayData[displayData.length - 1]?.price ?? currentPrice);
  const pctChangeVal = displayData.length >= 2
    ? ((displayData[displayData.length - 1]?.price ?? currentPrice) - (displayData[0]?.price ?? currentPrice)) /
      Math.max(0.01, displayData[0]?.price ?? 1) * 100
    : 0;
  const isUp = pctChangeVal >= 0;

  if (loading && !data.length) {
    return (
      <View style={s.chartWrap}>
        <View style={s.tfRow}>
          {TIMEFRAMES.map((tf) => (
            <TouchableOpacity key={tf} style={s.tfBtn} onPress={() => setTf(tf)}>
              <Text style={s.tfText}>{tf}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={[s.chart, s.chartLoading]}>
          <Text style={s.loadingText}>Loading chart…</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={s.chartWrap}>
      <View style={s.header}>
        <Text style={s.price}>{priceToShow.toFixed(2)} pts</Text>
        <Text style={[s.pct, isUp ? s.pctUp : s.pctDown]}>
          {pctChangeVal >= 0 ? '+' : ''}{pctChangeVal.toFixed(1)}%
        </Text>
      </View>
      <View style={s.tfRow}>
        {TIMEFRAMES.map((tf) => (
          <TouchableOpacity
            key={tf}
            style={[s.tfBtn, timeframe === tf && s.tfBtnActive]}
            onPress={() => setTf(tf)}
          >
            <Text style={[s.tfText, timeframe === tf && s.tfTextActive]}>{tf}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <View
        style={s.chart}
        onTouchStart={(e) => {
          const nx = e.nativeEvent.locationX;
          const w = CHART_WIDTH - CHART_PADDING.left - CHART_PADDING.right;
          const frac = (nx - CHART_PADDING.left) / w;
          const i = Math.round(frac * Math.max(0, displayData.length - 1));
          setScrubIndex(Math.max(0, Math.min(i, displayData.length - 1)));
        }}
        onTouchEnd={() => setScrubIndex(null)}
      >
        <Svg width={CHART_WIDTH} height={CHART_HEIGHT}>
          <Path d={path} stroke="#22c55e" strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {entryY != null && entryY >= 0 && entryY <= CHART_HEIGHT && (
            <Line
              x1={CHART_PADDING.left}
              x2={CHART_WIDTH - CHART_PADDING.right}
              y1={entryY}
              y2={entryY}
              stroke="#f59e0b"
              strokeWidth={1}
              strokeDasharray="4,4"
              opacity={0.7}
            />
          )}
          {featuredY != null && featuredY >= 0 && featuredY <= CHART_HEIGHT && (
            <Line
              x1={CHART_PADDING.left}
              x2={CHART_WIDTH - CHART_PADDING.right}
              y1={featuredY}
              y2={featuredY}
              stroke="#a855f7"
              strokeWidth={1}
              strokeDasharray="2,2"
              opacity={0.6}
            />
          )}
        </Svg>
        {displayData.length === 0 && (
          <View style={s.empty}>
            <Text style={s.emptyText}>No price history yet</Text>
          </View>
        )}
      </View>
      {(avgEntryPrice != null || featuredAtPrice != null) && (
        <View style={s.markers}>
          {avgEntryPrice != null && avgEntryPrice > 0 && (
            <Text style={[s.marker, s.markerEntry]}>— Entry: {avgEntryPrice.toFixed(2)} pts</Text>
          )}
          {featuredAtPrice != null && featuredAtPrice > 0 && (
            <Text style={[s.marker, s.markerFeatured]}>— Featured: {featuredAtPrice.toFixed(2)} pts</Text>
          )}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  chartWrap: { marginVertical: 16 },
  header: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 8 },
  price: { color: '#fff', fontSize: 28, fontWeight: '700' },
  pct: { marginLeft: 12, fontSize: 16, fontWeight: '600' },
  pctUp: { color: '#22c55e' },
  pctDown: { color: '#ef4444' },
  tfRow: { flexDirection: 'row', marginBottom: 8 },
  tfBtn: { paddingHorizontal: 10, paddingVertical: 6, marginRight: 4 },
  tfBtnActive: { backgroundColor: '#22c55e', borderRadius: 6 },
  tfText: { color: '#888', fontSize: 12 },
  tfTextActive: { color: '#fff', fontWeight: '600' },
  chart: { height: CHART_HEIGHT, backgroundColor: '#111', borderRadius: 8 },
  chartLoading: { justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: '#666' },
  empty: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center' },
  emptyText: { color: '#666' },
  markers: { flexDirection: 'row', gap: 16, marginTop: 8, flexWrap: 'wrap' },
  marker: { color: '#888', fontSize: 12 },
  markerEntry: { color: '#f59e0b' },
  markerFeatured: { color: '#a855f7' },
});
