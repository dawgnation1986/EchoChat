import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { addRealtimeListener } from '../lib/realtime';
import { navigationRef } from '../navigation';
import { Avatar, Press } from './ui';

type PopupPayload = {
  key: string;
  title: string;
  body: string;
  avatar?: string;
  scene: 'dm' | 'group';
  targetId: number;
};

let current: PopupPayload | null = null;
const listeners = new Set<(p: PopupPayload | null) => void>();

function emit(next: PopupPayload | null) {
  current = next;
  listeners.forEach((fn) => {
    try {
      fn(next);
    } catch {
      // ignore
    }
  });
}

function parseTs(s?: string): number {
  if (!s) return 0;
  const t = Date.parse(String(s).replace(' ', 'T'));
  return Number.isNaN(t) ? 0 : t;
}

/**
 * 前台新消息顶部弹窗通知（参考 wechat-clone-v2 的 PhoneCalling 顶部悬浮通知思路）：
 * 监听 WebSocket 的 dm_update / group_update，有未读时在顶部弹出消息通知卡，点击直接进入对应聊天。
 */
export function MessagePopupWatcher() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) {
      emit(null);
      return undefined;
    }
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lastKey = '';

    const check = async () => {
      if (AppState.currentState !== 'active') return;
      try {
        const [dm, gr, pref] = await Promise.all([
          Api.dmConversations().catch(() => ({ list: [] as any[] })),
          Api.groups().catch(() => ({ list: [] as any[] })),
          Api.conversationPrefs().catch(() => ({ list: [] as any[] })),
        ]);
        const prefMap: Record<string, any> = {};
        for (const p of pref.list || []) prefMap[`${p.scene}:${p.target_id}`] = p;
        let best: (PopupPayload & { ts: number }) | null = null;
        for (const d of dm.list || []) {
          const p = prefMap[`dm:${d.user?.id}`];
          if (p?.muted || p?.hidden || Number(d.unread || 0) <= 0) continue;
          const ts = parseTs(d.updated_at);
          if (!best || ts > best.ts) {
            best = {
              key: `dm:${d.user?.id}:${d.unread}:${d.last_message || ''}`,
              title: d.user?.nickname || d.user?.username || '新消息',
              body: d.last_message || '[新消息]',
              avatar: d.user?.avatar || '',
              scene: 'dm',
              targetId: Number(d.user?.id || 0),
              ts,
            };
          }
        }
        for (const g of gr.list || []) {
          const p = prefMap[`group:${g.id}`];
          if (p?.muted || p?.hidden || g.muted || Number(g.unread || 0) <= 0) continue;
          const ts = parseTs(g.last_time);
          if (!best || ts > best.ts) {
            best = {
              key: `group:${g.id}:${g.unread}:${g.last_message || ''}`,
              title: g.name || '群聊',
              body: g.last_message || '[新消息]',
              avatar: g.avatar || '',
              scene: 'group',
              targetId: Number(g.id || 0),
              ts,
            };
          }
        }
        if (!best) return;
        const route = navigationRef.isReady() ? navigationRef.getCurrentRoute() : null;
        if (route?.name === 'DM' && Number((route.params as any)?.id) === best.targetId) return;
        if (route?.name === 'GroupChat' && Number((route.params as any)?.id) === best.targetId) return;
        if (best.key === lastKey) return;
        lastKey = best.key;
        emit(best);
      } catch {
        // 忽略网络异常
      }
    };

    const off = addRealtimeListener((ev) => {
      if (!['dm_update', 'group_update', 'public_update'].includes(ev.type)) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(check, 380);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, [user?.id]);

  return null;
}

/** 顶部消息通知卡（挂在 App 根部，盖在页面顶部，点击进入聊天） */
export function MessagePopupHost() {
  const insets = useSafeAreaInsets();
  const [popup, setPopup] = useState<PopupPayload | null>(current);
  const anim = useRef(new Animated.Value(0)).current;
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hide = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    emit(null);
    Animated.timing(anim, { toValue: 0, duration: 180, easing: Easing.in(Easing.quad), useNativeDriver: true }).start();
  }, [anim]);

  useEffect(() => {
    const onChange = (next: PopupPayload | null) => {
      setPopup(next);
      if (next) {
        anim.setValue(0);
        Animated.spring(anim, { toValue: 1, speed: 20, bounciness: 4, useNativeDriver: true }).start();
        if (hideTimer.current) clearTimeout(hideTimer.current);
        hideTimer.current = setTimeout(() => {
          emit(null);
          Animated.timing(anim, { toValue: 0, duration: 200, useNativeDriver: true }).start();
        }, 3800);
      }
    };
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [anim]);

  if (!popup) return null;

  const open = () => {
    const target = popup;
    hide();
    if (!navigationRef.isReady()) return;
    const nav = navigationRef as any;
    if (target.scene === 'group') {
      nav.navigate('GroupChat', { id: target.targetId });
    } else {
      nav.navigate('DM', { id: target.targetId, nickname: target.title });
    }
  };

  return (
    <View pointerEvents="box-none" style={[styles.host, { paddingTop: insets.top + 6 }]}>
      <Animated.View
        style={{
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }],
        }}
      >
        <Press onPress={open} hitSlop={4}>
          <View style={styles.card}>
            <Avatar uri={popup.avatar} name={popup.title} size={42} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <View style={styles.titleRow}>
                <Text style={styles.title} numberOfLines={1}>
                  {popup.title}
                </Text>
                <Text style={styles.time}>现在</Text>
              </View>
              <Text style={styles.body} numberOfLines={1}>
                {popup.body}
              </Text>
            </View>
          </View>
        </Press>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 95, elevation: 95, paddingHorizontal: 10 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { flex: 1, fontSize: 15, fontWeight: '600', color: '#111111', marginRight: 8 },
  time: { fontSize: 11, color: '#B2B2B2' },
  body: { fontSize: 13.5, color: '#666666', marginTop: 3 },
});
