# App Spec Checklist

## Core Loop (Real-style)
- [x] Home is feed-first
- [x] Daily featured drop with HIT/MISS call buttons
- [x] Call window countdown (Countdown component)
- [x] Call locks after placement (no edits)
- [x] After close: buttons disabled
- [x] After reveal: results shown automatically (Reveal Now button)
- [x] Streaks visible and update correctly
- [x] Live album rankings at top

## Spotify + Covers
- [x] Search works for artist/album/track
- [x] Spotify token via backend proxy (no client secret in app)
- [x] Album covers use `album.images[0].url` / `track.album.images[0].url`
- [x] Placeholder only when no valid URL

## Licks Market
- [x] Buy/sell any quantity (no cooldown)
- [x] Limited supply + sold out behavior
- [x] Scarcity affects price
- [x] Server-authoritative (buy_licks, sell_licks RPCs)
- [x] No negative balances, no overselling (server validates)

## Charts
- [x] Timeframes: 1H / 24H / 7D / 30D / 90D / ALL
- [x] Downsampling via fetchPriceSnapshots
- [x] Chart reload every 60s (not every second)
- [x] Selected timeframe shows % change

## Friends + Trading
- [x] Add friend by username (UI)
- [x] Friend leaderboard (UI)
- [ ] Offer-based trading (schema exists; full UI pending)
- [ ] Trade validation atomic (DB supports)

## RP/XP/Badges/Boxes
- [x] RP changes on call outcomes
- [x] XP increases via activity
- [x] Badges unlock (box_master from rare box)
- [x] Common/Rare boxes: earn + open
- [x] Earn conditions: streak milestones (common), correct streak (rare)

## Performance + Stability
- [x] Intervals in useEffect with cleanup
- [x] No full-list re-render every second
- [x] Feed + rankings stable

## UI Polish
- [x] Consistent spacing (8/12/16/24)
- [x] Typography hierarchy (theme.ts)
- [x] Button/card radius and padding
- [x] Dark mode contrast
- [x] SafeAreaProvider for notches
