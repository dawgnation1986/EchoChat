import { useEffect, useState } from 'react';

import { Api } from './api';
import { useAuth } from './auth';
import { addRealtimeListener } from './realtime';

/** 底栏 / 通讯录红点数据：未读消息数 + 待处理好友申请数 */
export type BadgeState = { messages: number; contacts: number };

let state: BadgeState = { messages: 0, contacts: 0 };
let loading = false;
const listeners = new Set<(s: BadgeState) => void>();

function emit(next: BadgeState) {
  if (next.messages === state.messages && next.contacts === state.contacts) return;
  state = next;
  listeners.forEach((fn) => {
    try {
      fn(state);
    } catch {
      // ignore
    }
  });
}

export function getBadges(): BadgeState {
  return state;
}

export function resetBadges() {
  emit({ messages: 0, contacts: 0 });
}

/** 拉取未读消息（排除免打扰/已删除会话）与待处理好友申请数量 */
export async function refreshBadges(userId?: number): Promise<void> {
  if (!userId) {
    resetBadges();
    return;
  }
  if (loading) return;
  loading = true;
  try {
    const [dm, gr, pref, fr] = await Promise.all([
      Api.dmConversations().catch(() => ({ list: [] as any[] })),
      Api.groups().catch(() => ({ list: [] as any[] })),
      Api.conversationPrefs().catch(() => ({ list: [] as any[] })),
      Api.friendRequests().catch(() => ({ list: [] as any[] })),
    ]);
    const prefMap: Record<string, any> = {};
    for (const p of pref.list || []) prefMap[`${p.scene}:${p.target_id}`] = p;
    let messages = 0;
    for (const d of dm.list || []) {
      const p = prefMap[`dm:${d.user?.id}`];
      if (p?.hidden || p?.muted) continue;
      messages += Number(d.unread || 0);
    }
    for (const g of gr.list || []) {
      const p = prefMap[`group:${g.id}`];
      if (p?.hidden || p?.muted || g.muted) continue;
      messages += Number(g.unread || 0);
    }
    for (const p of pref.list || []) {
      if (p.unread_mark && !p.hidden) messages += 1;
    }
    const contacts = (fr.list || []).filter((r: any) => r.direction === 'in' && Number(r.status) === 0).length;
    emit({ messages, contacts });
  } catch {
    // 网络失败保留旧值
  } finally {
    loading = false;
  }
}

/** 订阅红点变化（底栏 / 通讯录共用）；内部自动注册实时事件与 20 秒轮询兜底 */
export function useBadges(): BadgeState {
  const { user } = useAuth();
  const [s, setS] = useState<BadgeState>(getBadges());

  useEffect(() => {
    if (!user) {
      setS({ messages: 0, contacts: 0 });
      return undefined;
    }
    const onChange = (next: BadgeState) => setS({ ...next });
    listeners.add(onChange);
    refreshBadges(user.id).catch(() => undefined);
    const offRealtime = addRealtimeListener((ev) => {
      if (['dm_update', 'group_update', 'public_update', 'friend_request'].includes(ev.type)) {
        refreshBadges(user.id).catch(() => undefined);
      }
    });
    const timer = setInterval(() => {
      refreshBadges(user.id).catch(() => undefined);
    }, 20000);
    return () => {
      listeners.delete(onChange);
      offRealtime();
      clearInterval(timer);
    };
  }, [user?.id]);

  return s;
}

export function useRefreshBadges() {
  const { user } = useAuth();
  return () => refreshBadges(user?.id);
}
