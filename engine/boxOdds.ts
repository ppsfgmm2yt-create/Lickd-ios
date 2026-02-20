/**
 * Compute odds and expected value from box drop tables.
 */

import type { BoxDefinition, DropItem } from '../types/boxes';
import { BOX_DEFINITIONS } from '../data/boxDefinitions';

function totalWeight(items: DropItem[]): number {
  return items.reduce((s, i) => s + i.weight, 0);
}

export function getBoxOdds(boxType: 'COMMON' | 'RARE'): { item: string; chance: number }[] {
  const def = BOX_DEFINITIONS.find((b) => b.type === boxType);
  if (!def) return [];
  const total = totalWeight(def.dropTable);
  if (total === 0) return [];
  return def.dropTable.map((d) => {
    let label = '';
    if (d.kind === 'XP') label = `${d.amount} XP`;
    else if (d.kind === 'RP_BOOST') label = `${d.multiplier}x RP (${d.uses} uses)`;
    else if (d.kind === 'FADE_SHIELD') label = `Fade Shield (${d.uses})`;
    else if (d.kind === 'EARLY_MULTIPLIER') label = `${d.multiplier}x Early (${d.uses})`;
    else if (d.kind === 'COSMETIC') label = 'Cosmetic';
    else if (d.kind === 'BADGE') label = 'Badge';
    else label = 'Other';
    return { item: label, chance: (d.weight / total) * 100 };
  });
}

export function getBoxEV(boxType: 'COMMON' | 'RARE'): string {
  const def = BOX_DEFINITIONS.find((b) => b.type === boxType);
  if (!def) return '—';
  const total = totalWeight(def.dropTable);
  if (total === 0) return '—';
  let ev = 0;
  for (const d of def.dropTable) {
    const p = d.weight / total;
    if (d.kind === 'XP') ev += p * d.amount;
  }
  return `~${Math.round(ev)} XP avg`;
}
