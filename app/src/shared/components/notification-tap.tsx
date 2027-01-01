import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';

import { navigationRef } from '../navigation';

/**
 * 点击系统通知（本地/推送）时跳到对应聊天：
 * 通知 data 里带 { scene: 'dm' | 'group', targetId, title }。
 */
export function NotificationTapHandler() {
  useEffect(() => {
    if (typeof Notifications.addNotificationResponseReceivedListener !== 'function') return undefined;
    const open = (resp: Notifications.NotificationResponse | null) => {
      const data: any = resp?.notification?.request?.content?.data || {};
      const scene = String(data.scene || '');
      const targetId = Number(data.targetId || 0);
      if (!targetId) return;
      let tries = 0;
      const go = () => {
        if (!navigationRef.isReady()) {
          tries += 1;
          if (tries <= 12) setTimeout(go, 250);
          return;
        }
        try {
          if (scene === 'group') {
            (navigationRef as any).navigate('GroupChat', { id: targetId });
          } else if (scene === 'dm') {
            (navigationRef as any).navigate('DM', {
              id: targetId,
              nickname: data.title ? String(data.title) : undefined,
            });
          }
        } catch {
          // 忽略跳转异常
        }
      };
      go();
    };
    Notifications.getLastNotificationResponseAsync()
      .then(open)
      .catch(() => undefined);
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => {
      try {
        sub.remove();
      } catch {
        // 忽略
      }
    };
  }, []);
  return null;
}
