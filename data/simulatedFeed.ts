import type { FeedEvent } from '../types';

const USERS = ['earlybird', 'tastemaker', 'hypebeast', 'vinyl_vibes', 'indie_kid'];

function seed(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export function getSimulatedFeedEvents(assetId: string, featuredDate: string): FeedEvent[] {
  const s = seed(featuredDate + assetId);
  const idx = s % USERS.length;
  const list = [...USERS.slice(idx), ...USERS.slice(0, idx)].slice(0, 5);
  return list.map((username, i) => ({
    type: 'FRIEND_CALLED' as const,
    at: new Date(Date.now() - (i + 1) * 60000).toISOString(),
    username,
    assetId,
    call: ((s + i) % 2 === 0 ? 'HIT' : 'MISS') as 'HIT' | 'MISS',
  }));
}
