/**
 * Weighted drop from boxes.
 */

import type { DropItem, DropResult } from '../types/boxes';
import { BOX_DEFINITIONS } from '../data/boxDefinitions';

function weightedPick<T extends { weight: number }>(items: T[]): T {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let r = Math.random() * total;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return items[items.length - 1];
}

function itemToResult(item: DropItem): DropResult {
  switch (item.kind) {
    case 'XP':
      return { kind: 'XP', amount: item.amount };
    case 'RP_BOOST':
      return { kind: 'RP_BOOST', multiplier: item.multiplier, uses: item.uses };
    case 'FADE_SHIELD':
      return { kind: 'FADE_SHIELD', uses: item.uses };
    case 'EARLY_MULTIPLIER':
      return { kind: 'EARLY_MULTIPLIER', multiplier: item.multiplier, uses: item.uses };
    case 'COSMETIC':
      return { kind: 'COSMETIC', cosmeticId: item.cosmeticId };
    case 'BADGE':
      return { kind: 'BADGE', badgeId: item.badgeId };
  }
}

export function openBox(boxType: 'COMMON' | 'RARE'): DropResult {
  const def = BOX_DEFINITIONS.find((b) => b.type === boxType) ?? BOX_DEFINITIONS[0];
  const item = weightedPick(def.dropTable);
  return itemToResult(item);
}
