/**
 * Notification store with unread badge and chronological feed.
 * Persisted to AsyncStorage.
 */

import React, { createContext, useContext, useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Notification, NotificationType } from '../types/notifications';

const NOTIF_KEY = '@musicinvestor_notifications';
const MAX_NOTIFICATIONS = 100;

type NotifPayload = {
  assetId?: string;
  amount?: number;
  price?: number;
  outcome?: string;
  rpDelta?: number;
  xpDelta?: number;
  pct?: number;
  dropKind?: string;
  username?: string;
  call?: string;
  [k: string]: unknown;
};

function makeNotif(
  type: NotificationType,
  title: string,
  body: string,
  payload?: NotifPayload
): Notification {
  return {
    id: `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    type,
    title,
    body,
    at: new Date().toISOString(),
    read: false,
    assetId: payload?.assetId as string | undefined,
    payload,
  };
}

const Ctx = createContext<{
  notifications: Notification[];
  unreadCount: number;
  markAllRead: () => void;
  markRead: (id: string) => void;
  addNotification: (n: Notification) => void;
  push: (type: NotificationType, title: string, body: string, payload?: NotifPayload) => void;
} | null>(null);

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [notifications, setNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(NOTIF_KEY).then((raw) => {
      if (raw) {
        try {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) setNotifications(arr);
        } catch {}
      }
    });
  }, []);

  const persist = useCallback((list: Notification[]) => {
    AsyncStorage.setItem(NOTIF_KEY, JSON.stringify(list.slice(0, MAX_NOTIFICATIONS))).catch(() => {});
  }, []);

  const addNotification = useCallback((n: Notification) => {
    setNotifications((prev) => {
      const next = [n, ...prev].slice(0, MAX_NOTIFICATIONS);
      persist(next);
      return next;
    });
  }, [persist]);

  const push = useCallback((type: NotificationType, title: string, body: string, payload?: NotifPayload) => {
    addNotification(makeNotif(type, title, body, payload));
  }, [addNotification]);

  const markRead = useCallback((id: string) => {
    setNotifications((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, read: true } : n));
      persist(next);
      return next;
    });
  }, [persist]);

  const markAllRead = useCallback(() => {
    setNotifications((prev) => {
      const next = prev.map((n) => ({ ...n, read: true }));
      persist(next);
      return next;
    });
  }, [persist]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <Ctx.Provider value={{ notifications, unreadCount, markAllRead, markRead, addNotification, push }}>
      {children}
    </Ctx.Provider>
  );
}

export function useNotifications() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useNotifications must be inside NotificationProvider');
  return c;
}
