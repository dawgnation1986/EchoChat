import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { AppState, Linking, PermissionsAndroid, Platform } from 'react-native';

import { Api, getToken } from './api';
import { useAuth } from './auth';
import { startKeepAliveService, stopKeepAliveService } from './native';
import { addRealtimeListener } from './realtime';

const CHANNEL_ID = 'echochat-messages-v2';
const LAST_KEY = 'echox:last_unread';
const FCM_TOKEN_KEY = 'echox:fcm_token';
const PUSH_ENABLED_KEY = 'echox:push_enabled';

type NoticePayload = { title: string; body: string; data?: Record<string, unknown> };

/**
 * 前台通知处理：App 在前台时不弹系统通知（改用应用内顶部通知卡，避免双弹）；
 * 后台 / 锁屏通知由系统直接展示，不经过这里。
 */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/** 安卓 8+ 必须先建通知渠道，否则本地通知会被系统静默丢弃 */
export async function ensureNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: '新消息通知',
      description: '收到私信、群聊消息时提醒',
      importance: Notifications.AndroidImportance.MAX,
      // 悬浮通知 + 声音 + 震动 + 锁屏显示内容（必须带 audioAttributes，否则原生 setSound 会抛异常导致渠道创建失败）
      sound: 'default',
      audioAttributes: {
        usage: Notifications.AndroidAudioUsage.NOTIFICATION,
        contentType: Notifications.AndroidAudioContentType.SONIFICATION,
      },
      vibrationPattern: [0, 250, 200, 250],
      enableVibrate: true,
      enableLights: true,
      lightColor: '#07C160',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      showBadge: true,
      bypassDnd: false,
    });
  } catch {
    // 某些旧系统不支持渠道配置，忽略
  }
}

/** 当前是否已有系统通知权限 */
export async function getNotificationPermission(): Promise<boolean> {
  try {
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      const has = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      if (has) return true;
    }
    const current = await Notifications.getPermissionsAsync();
    return !!current.granted;
  } catch {
    return false;
  }
}

/** 服务端 FCM 推送是否已启用（后台配置了服务账号且设备注册成功） */
export async function serverPushActive(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(PUSH_ENABLED_KEY)) === '1';
  } catch {
    return false;
  }
}

/**
 * 注册当前设备的 FCM 推送 token 到后端：
 * - 用 expo-notifications 的 getDevicePushTokenAsync() 拿原生 FCM token；
 * - 后端返回 push_enabled 表示服务端是否配好 Firebase 服务账号；
 * - 返回 null 表示暂不可用（无权限 / Web / 原生模块未初始化）。
 */
export async function registerPushDevice(): Promise<{ token: string; pushEnabled: boolean } | null> {
  try {
    if (Platform.OS === 'web') return null;
    if (!(await getNotificationPermission())) return null;
    if (typeof Notifications.getDevicePushTokenAsync !== 'function') return null;
    const result: any = await Promise.race([
      Notifications.getDevicePushTokenAsync(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('push token timeout')), 8000)),
    ]);
    const raw = result?.data;
    const token = typeof raw === 'string' ? raw : raw && typeof raw.token === 'string' ? raw.token : '';
    if (!token) return null;
    await AsyncStorage.setItem(FCM_TOKEN_KEY, token).catch(() => undefined);
    const res = await Api.registerPushToken({
      token,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      device: Platform.OS,
    });
    const pushEnabled = !!res?.push_enabled;
    await AsyncStorage.setItem(PUSH_ENABLED_KEY, pushEnabled ? '1' : '0').catch(() => undefined);
    return { token, pushEnabled };
  } catch {
    // 没配 google-services.json 或设备不支持 FCM 时忽略，后续继续用 WS 本地通知兜底
    return null;
  }
}

let promptedThisSession = false;
let promptPromise: Promise<boolean> | null = null;

/**
 * 申请系统通知权限：
 * - Android 13+ 直接走 POST_NOTIFICATIONS 运行时权限，确保一定会弹系统授权框；
 * - 不再用本地标记「问过一次」永久拦截；每次冷启动如果仍未授权且系统还允许询问，就会再次申请；
 * - 同一进程内只弹一次，避免启动页/协议页/监听器重复触发。
 */
export async function ensureNotificationPermission(force = false): Promise<boolean> {
  try {
    if (Platform.OS === 'web') return false;
    await ensureNotificationChannel();
    if (await getNotificationPermission()) return true;
    const current = await Notifications.getPermissionsAsync().catch(() => null);
    if (!force && (promptedThisSession || (current && current.canAskAgain === false))) return false;
    if (promptPromise) return promptPromise;
    promptedThisSession = true;
    promptPromise = (async () => {
      if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
        try {
          const has = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
          if (!has) {
            const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS, {
              title: '开启消息通知',
              message: '允许 EchoChat 发送通知，收到新消息时可以及时提醒你',
              buttonPositive: '允许',
              buttonNegative: '暂不',
            });
            if (res === PermissionsAndroid.RESULTS.GRANTED) return true;
            if (res === PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) return false;
            // 用户拒绝且系统仍可询问时，以当前权限状态为准，避免同一会话连续弹两次
            return await getNotificationPermission();
          }
        } catch {
          // 原生权限调用异常时退回 expo-notifications 的申请流程
        }
      }
      const asked = await Notifications.requestPermissionsAsync();
      return !!asked.granted;
    })();
    try {
      return await promptPromise;
    } finally {
      promptPromise = null;
    }
  } catch {
    return false;
  }
}

/** 用户同意用户协议后调用：仅在从未申请过时弹一次系统授权框 */
export async function askNotificationPermissionOnce(): Promise<boolean> {
  return ensureNotificationPermission();
}

/** 打开系统通知设置页（用户永久拒绝后引导去开启） */
export function openNotificationSettings(): void {
  if (Platform.OS === 'web') return;
  Linking.openSettings().catch(() => undefined);
}

/** 发送一条系统本地通知（Android 指定通知渠道，点击可跳到对应聊天） */
export async function pushLocalNotice(title: string, body: string, data?: Record<string, unknown>): Promise<void> {
  try {
    const content: Notifications.NotificationContentInput = {
      title,
      body,
      data: data || {},
      sound: 'default',
      color: '#07C160',
      priority: Notifications.AndroidNotificationPriority.HIGH,
      vibrate: [0, 250, 200, 250],
    };
    // Android 用带 channelId 的即时触发器；iOS 用 null 立即触发
    const trigger = Platform.OS === 'android' ? ({ channelId: CHANNEL_ID } as any) : null;
    await Notifications.scheduleNotificationAsync({ content, trigger });
  } catch {
    // 通知失败不影响主流程
  }
}

function parseTs(s?: string): number {
  if (!s) return 0;
  const t = Date.parse(String(s).replace(' ', 'T'));
  return Number.isNaN(t) ? 0 : t;
}

/**
 * 消息推送监听：
 * - 完全由 WebSocket 实时事件驱动（dm_update / group_update），不做 60 秒轮询；
 * - 应用在后台（非 active）时，收到新消息立即发系统通知（标题=联系人/群名，内容=消息预览）；
 * - 应用在前台时由 MessagePopupWatcher 的顶部通知卡负责，避免系统通知+顶部卡片重复；
 * - 被静音 / 免打扰 / 已隐藏的会话不提醒。
 */
export function NotificationWatcher() {
  const { user } = useAuth();

  // 登录后启动后台保活服务（Android 前台服务，不依赖代理/Google）；退出登录时停止
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    if (user) {
      startKeepAliveService();
    } else {
      stopKeepAliveService();
    }
    return undefined;
  }, [user?.id]);

  // 启动 / 登录后：建渠道 → 申请权限 → 注册 FCM 设备 token（备用）
  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    ensureNotificationChannel().catch(() => undefined);
    (async () => {
      const granted = await ensureNotificationPermission().catch(() => false);
      if (granted && alive) await registerPushDevice();
    })();
    let tokenSub: { remove: () => void } | null = null;
    try {
      if (typeof Notifications.addPushTokenListener === 'function') {
        tokenSub = Notifications.addPushTokenListener(() => {
          registerPushDevice().catch(() => undefined);
        });
      }
    } catch {
      // 旧版原生模块没有 token 刷新监听时忽略
    }
    return () => {
      alive = false;
      try {
        tokenSub?.remove();
      } catch {
        // 忽略
      }
    };
  }, [user?.id]);

  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lastKey = '';

    const notifyIfBackground = async () => {
      if (!alive || !getToken()) return;
      // 前台：交给应用内顶部通知卡，这里不重复弹系统通知
      if (AppState.currentState === 'active') return;
      // Android 走前台保活 + 本地通知（国内网络无需代理）；非 Android 才用服务端 FCM 推送避免重复
      if (Platform.OS !== 'android' && (await serverPushActive())) return;
      if (!(await getNotificationPermission())) return;
      try {
        const [dm, gr, pref] = await Promise.all([
          Api.dmConversations().catch(() => ({ list: [] as any[] })),
          Api.groups().catch(() => ({ list: [] as any[] })),
          Api.conversationPrefs().catch(() => ({ list: [] as any[] })),
        ]);
        if (!alive) return;
        const prefMap: Record<string, any> = {};
        for (const p of pref.list || []) prefMap[`${p.scene}:${p.target_id}`] = p;

        let best: (NoticePayload & { key: string; ts: number }) | null = null;
        for (const d of dm.list || []) {
          const p = prefMap[`dm:${d.user?.id}`];
          if (p?.muted || p?.hidden || Number(d.unread || 0) <= 0) continue;
          const ts = parseTs(d.updated_at);
          const title = d.user?.nickname || d.user?.username || '新消息';
          const body = d.last_message || '[新消息]';
          const key = `dm:${d.user?.id}:${d.unread}:${body}`;
          if (!best || ts > best.ts) {
            best = {
              key,
              ts,
              title,
              body,
              data: { scene: 'dm', targetId: Number(d.user?.id || 0), title },
            };
          }
        }
        for (const g of gr.list || []) {
          const p = prefMap[`group:${g.id}`];
          if (p?.muted || p?.hidden || g.muted || Number(g.unread || 0) <= 0) continue;
          const ts = parseTs(g.last_time);
          const title = g.name || '群聊';
          const body = g.last_message || '[新消息]';
          const key = `group:${g.id}:${g.unread}:${body}`;
          if (!best || ts > best.ts) {
            best = {
              key,
              ts,
              title,
              body,
              data: { scene: 'group', targetId: Number(g.id || 0), title },
            };
          }
        }
        if (!best) return;
        if (best.key === lastKey) return;
        lastKey = best.key;
        await pushLocalNotice(best.title, best.body, best.data);
        AsyncStorage.setItem(LAST_KEY, String(best.key)).catch(() => undefined);
      } catch {
        // 网络异常时忽略，等下一次 WS 事件
      }
    };

    const scheduleCheck = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void notifyIfBackground();
      }, 350);
    };

    // WebSocket 实时事件驱动（不轮询）
    const offRealtime = addRealtimeListener((ev) => {
      if (ev.type === 'dm_update' || ev.type === 'group_update') scheduleCheck();
    });

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        // 回到前台清掉系统托盘里的本地消息通知（应用内已有会话列表/未读角标）
        Notifications.dismissAllNotificationsAsync().catch(() => undefined);
      }
    });

    return () => {
      alive = false;
      offRealtime();
      appSub.remove();
      if (timer) clearTimeout(timer);
    };
  }, [user?.id]);

  return null;
}
