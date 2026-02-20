/**
 * Notification model with read/unread state.
 * Backend-safe structure; can be persisted or mocked locally.
 */

export type NotificationType =
  | 'PURCHASE_CONFIRM'
  | 'SALE_CONFIRM'
  | 'PRICE_ALERT'
  | 'DROP_OPENING'
  | 'DROP_CLOSING'
  | 'REVEAL_READY'
  | 'RARE_BOX_PULL'
  | 'COMMON_BOX_PULL'
  | 'LICKS_BOUGHT'
  | 'LICKS_SOLD'
  | 'YOU_CALLED'
  | 'REVEAL_RESULT'
  | 'FRIEND_CALLED'
  | 'BADGE_UNLOCKED'
  | 'SUPPLY_LOW'
  | 'SOLD_OUT'
  | 'GIFT_BOX';

export type Notification = {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  at: string;
  read: boolean;
  assetId?: string;
  payload?: Record<string, unknown>;
};
