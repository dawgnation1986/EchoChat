import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Linking, PermissionsAndroid, Platform } from 'react-native';

import { Api, apiBase, getToken } from './api';
import { useAuth } from './auth';
import { getGetuiCid, startKeepAliveService, stopKeepAliveService } from './native';

const CHANNEL_ID = 'echochat-messages-v3';
const FCM_TOKEN_KEY = 'echox:fcm_token';
const PUSH_ENABLED_KEY = 'echox:push_enabled';

/**
 * 前台通知处理：App 在前台时不弹系统通知（改用应用内顶部通知卡，避免双弹）；
 * 后台 / 锁屏通知由系统直接展示（原生前台服务负责），不经过这里。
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
    for (const legacy of ['echochat-messages', 'echochat-messages-v2']) {
      try {
        await Notifications.deleteNotificationChannelAsync(legacy);
      } catch {
        // 忽略
      }
    }
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: '新消息通知',
      description: '收到私信、群聊消息时提醒',
      importance: Notifications.AndroidImportance.MAX,
      // 悬浮通知 + 声音 + 震动 + 锁屏显示内容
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

/** 申请加入「忽略电池优化」白名单（国产系统保活关键一步） */
export async function requestIgnoreBatteryOptimizations(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const pkg = Constants.expoConfig?.android?.package || 'com.echochat.app';
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const IntentLauncher = require('expo-intent-launcher');
    await IntentLauncher.startActivityAsync('android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', {
      data: `package:${pkg}`,
    });
    return true;
  } catch {
    return false;
  }
}

/** 打开厂商「自启动管理」页（小米/华为/荣耀/OPPO/vivo 等），找不到时退回应用详情页 */
export async function openAutoStartSettings(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const pkg = Constants.expoConfig?.android?.package || 'com.echochat.app';
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const IntentLauncher = require('expo-intent-launcher');
    const pc: any = (Platform as any).constants || {};
    const maker = String(pc.Manufacturer || pc.Brand || '').toLowerCase();
    const targets: { pkg: string; cls: string; action?: string }[] = [];
    if (/xiaomi|redmi|poco/.test(maker)) {
      targets.push({
        pkg: 'com.miui.securitycenter',
        cls: 'com.miui.permcenter.autostart.AutoStartManagementActivity',
        action: 'miui.intent.action.OP_AUTO_START',
      });
    }
    if (/huawei/.test(maker)) {
      targets.push({
        pkg: 'com.huawei.systemmanager',
        cls: 'com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity',
      });
    }
    if (/honor/.test(maker)) {
      targets.push({
        pkg: 'com.hihonor.systemmanager',
        cls: 'com.hihonor.systemmanager.startupmgr.ui.StartupNormalAppListActivity',
      });
    }
    if (/oppo|realme|oneplus/.test(maker)) {
      targets.push({
        pkg: 'com.coloros.safecenter',
        cls: 'com.coloros.safecenter.permission.startup.StartupAppListActivity',
      });
      targets.push({
        pkg: 'com.oppo.safe',
        cls: 'com.oppo.safe.permission.startup.StartupAppListActivity',
      });
    }
    if (/vivo|iqoo/.test(maker)) {
      targets.push({
        pkg: 'com.vivo.permissionmanager',
        cls: 'com.vivo.permissionmanager.activity.BgStartUpManagerActivity',
      });
    }
    if (/meizu/.test(maker)) {
      targets.push({ pkg: 'com.meizu.safe', cls: 'com.meizu.safe.permission.SmartBGActivity' });
    }
    for (const t of targets) {
      try {
        await IntentLauncher.startActivityAsync(t.action ?? 'android.intent.action.MAIN', {
          packageName: t.pkg,
          className: t.cls,
        });
        return true;
      } catch {
        // 该机型没有这个页面，试下一个
      }
    }
    await IntentLauncher.startActivityAsync('android.settings.APPLICATION_DETAILS_SETTINGS', {
      data: `package:${pkg}`,
    });
    return true;
  } catch {
    return false;
  }
}

/** Android 14+ 打开「全屏通知」权限设置（锁屏来电直接弹出接听界面用） */
export async function openFullScreenIntentSettings(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const pkg = Constants.expoConfig?.android?.package || 'com.echochat.app';
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const IntentLauncher = require('expo-intent-launcher');
    try {
      await IntentLauncher.startActivityAsync('android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT', {
        data: `package:${pkg}`,
      });
      return true;
    } catch {
      await IntentLauncher.startActivityAsync('android.settings.APPLICATION_DETAILS_SETTINGS', {
        data: `package:${pkg}`,
      });
      return true;
    }
  } catch {
    return false;
  }
}

/** 服务端 FCM 推送是否已启用（备用方案，当前默认休眠，主要靠原生 WS 服务） */
export async function serverPushActive(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(PUSH_ENABLED_KEY)) === '1';
  } catch {
    return false;
  }
}

/** 注册当前设备的 FCM 推送 token 到后端（备用；原生 WS 服务是主要通道） */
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
    return null;
  }
}

/** 发送一条系统本地通知（备用；主要消息通知由原生前台服务直接发） */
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
    const trigger = Platform.OS === 'android' ? ({ channelId: CHANNEL_ID } as any) : null;
    await Notifications.scheduleNotificationAsync({ content, trigger });
  } catch {
    // 通知失败不影响主流程
  }
}

/**
 * 推送入口：
 * - 登录后启动 Android 原生前台服务（原生连 WebSocket + 拉未读 + 发系统通知，不依赖 JS 后台存活）；
 * - 申请通知权限、建渠道；FCM token 注册保留作为海外备用；退出登录停止原生服务。
 */
export function NotificationWatcher() {
  const { user } = useAuth();

  // 登录后启动原生保活推送服务；退出登录停止并清理会话
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const token = getToken();
    if (user && token) {
      startKeepAliveService(token, apiBase(), user.id);
    } else if (!user) {
      stopKeepAliveService();
    }
    return undefined;
  }, [user?.id]);

  // 个推 CID 上报：登录后轮询原生拿 CID，拿到后注册到后端（离线推送走个推）
  useEffect(() => {
    if (!user || Platform.OS !== 'android') return undefined;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lastCid = '';
    let attempts = 0;
    const tick = async () => {
      if (!alive) return;
      let cid = '';
      try {
        cid = getGetuiCid();
      } catch {
        cid = '';
      }
      if (cid && cid !== lastCid) {
        try {
          await Api.registerPushToken({ token: cid, platform: 'android', device: 'android', provider: 'getui' });
          lastCid = cid;
          await AsyncStorage.setItem('echox:getui_cid', cid).catch(() => undefined);
        } catch {
          // 网络异常，稍后重试
        }
      }
      attempts += 1;
      if (!alive) return;
      const delay = lastCid ? 30000 : attempts < 20 ? 1500 : 10000;
      timer = setTimeout(tick, delay);
    };
    tick();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [user?.id]);

  // 申请权限 / 建渠道 / 备用 FCM token
  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    ensureNotificationChannel().catch(() => undefined);
    (async () => {
      const granted = await ensureNotificationPermission().catch(() => false);
      if (!alive || !granted) return;
      const token = getToken();
      if (Platform.OS === 'android' && token) {
        startKeepAliveService(token, apiBase(), user.id);
      }
      registerPushDevice().catch(() => undefined);
    })();
    return () => {
      alive = false;
    };
  }, [user?.id]);

  return null;
}
