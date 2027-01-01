import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Linking } from 'react-native';

import { navigationRef } from '../navigation';

function openChat(scene: string, targetId: number, title?: string) {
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
          nickname: title || undefined,
        });
      }
    } catch {
      // 忽略跳转异常
    }
  };
  go();
}

/** 解析原生通知点击的深链：echox://dm/123?title=xxx 或 echox://group/4?title=xxx */
function handleDeepLink(url: string | null) {
  if (!url) return;
  const m = /^echox:\/\/(dm|group)\/(\d+)/i.exec(url);
  if (!m) return;
  const scene = m[1].toLowerCase();
  const targetId = Number(m[2] || 0);
  let title = '';
  try {
    const q = url.split('?')[1] || '';
    const tm = /(?:^|&)title=([^&]*)/.exec(q);
    if (tm) title = decodeURIComponent(tm[1].replace(/\+/g, ' '));
  } catch {
    title = '';
  }
  openChat(scene, targetId, title);
}

/**
 * 点击系统通知跳到对应聊天：
 * - expo-notifications 的推送通知（FCM 备用）走 response 监听；
 * - 原生前台服务发的通知走 echox://dm|group 深链（Linking）。
 */
export function NotificationTapHandler() {
  useEffect(() => {
    const cleanups: (() => void)[] = [];
    if (typeof Notifications.addNotificationResponseReceivedListener === 'function') {
      const open = (resp: Notifications.NotificationResponse | null) => {
        const data: any = resp?.notification?.request?.content?.data || {};
        const scene = String(data.scene || '');
        const targetId = Number(data.targetId || 0);
        if (targetId > 0) {
          openChat(scene, targetId, data.title ? String(data.title) : undefined);
        }
      };
      Notifications.getLastNotificationResponseAsync()
        .then(open)
        .catch(() => undefined);
      try {
        const sub = Notifications.addNotificationResponseReceivedListener(open);
        cleanups.push(() => {
          try {
            sub.remove();
          } catch {
            // 忽略
          }
        });
      } catch {
        // 忽略
      }
    }

    // 原生通知深链（Linking）
    Linking.getInitialURL()
      .then((url) => handleDeepLink(url))
      .catch(() => undefined);
    try {
      const urlSub = Linking.addEventListener('url', (event) => {
        handleDeepLink(event?.url || null);
      });
      cleanups.push(() => {
        try {
          urlSub.remove();
        } catch {
          // 忽略
        }
      });
    } catch {
      // 忽略
    }

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, []);
  return null;
}
