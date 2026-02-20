/**
 * Default drop tables for Common & Rare boxes.
 * Configurable in a single file.
 */

import type { BoxDefinition } from '../types/boxes';

export const BOX_DEFINITIONS: BoxDefinition[] = [
  {
    id: 'common_box',
    type: 'COMMON',
    name: 'Common Box',
    dropTable: [
      { kind: 'XP', amount: 100, weight: 40 },
      { kind: 'XP', amount: 200, weight: 20 },
      { kind: 'RP_BOOST', multiplier: 1.05, uses: 2, weight: 15 },
      { kind: 'FADE_SHIELD', uses: 1, weight: 10 },
      { kind: 'COSMETIC', cosmeticId: 'glow_sm', weight: 10 },
      { kind: 'EARLY_MULTIPLIER', multiplier: 1.1, uses: 1, weight: 5 },
    ],
  },
  {
    id: 'rare_box',
    type: 'RARE',
    name: 'Rare Box',
    dropTable: [
      { kind: 'XP', amount: 500, weight: 25 },
      { kind: 'RP_BOOST', multiplier: 1.15, uses: 2, weight: 20 },
      { kind: 'EARLY_MULTIPLIER', multiplier: 1.25, uses: 1, weight: 15 },
      { kind: 'FADE_SHIELD', uses: 3, weight: 15 },
      { kind: 'COSMETIC', cosmeticId: 'glow_rare', weight: 15 },
      { kind: 'BADGE', badgeId: 'box_master', weight: 10 },
    ],
  },
];

export const COMMON_BOX_ID = 'common_box';
export const RARE_BOX_ID = 'rare_box';
