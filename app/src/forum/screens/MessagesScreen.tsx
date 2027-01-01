import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError, ConversationPref, DMConversation, GroupListItem } from '../../shared/lib/api';
import { useAuth } from '../../shared/lib/auth';
import { addRealtimeListener } from '../../shared/lib/realtime';
import { timeAgo } from '../../shared/lib/utils';
import { Avatar, Backdrop, Empty, Loader, Press, useToast } from '../../shared/components/ui';
import { RootStackParamList } from '../../shared/navigation';
import { useTheme } from '../../shared/theme/theme-mode';

type Nav = NativeStackNavigationProp<RootStackParamList>;

type Conv = {
  key: string;
  scene: 'public' | 'helper' | 'dm' | 'group';
  targetId: number;
  name: string;
  sub?: string;
  avatar?: string;
  preview: string;
  time: string;
  updatedTs: number;
  unread: number;
  pinned: boolean;
  muted: boolean;
  hidden: boolean;
  unreadMark: boolean;
  isPublic?: boolean;
};

const WX = {
  green: '#07C160',
  red: '#FA5151',
  text: '#111111',
  sub: '#999999',
  line: '#E5E5E5',
  bg: '#EDEDED',
  rowBg: '#FFFFFF',
  pinnedBg: '#F7F7F7',
  headerBg: '#F7F7F7',
};

function parseTs(s?: string): number {
  if (!s) return 0;
  const t = Date.parse(String(s).replace(' ', 'T'));
  return Number.isNaN(t) ? 0 : t;
}

function shortTime(s?: string): string {
  if (!s) return '';
  const ts = parseTs(s);
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const pad = (n: number) => String(n).padStart(2, '0');
  if (sameDay) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  if (d.toDateString() === yest.toDateString()) return '昨天';
  if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}/${d.getDate()}`;
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}

/** 消息页：按 wechat-clone-v2 的微信布局重写（顶部标题 + 搜索框 + 会话列表 + 右上角加号菜单 + 长按会话菜单） */
export function MessagesScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { t } = useTheme();
  const toast = useToast();
  const { user } = useAuth();

  const [dms, setDms] = useState<DMConversation[]>([]);
  const [groups, setGroups] = useState<GroupListItem[]>([]);
  const [prefs, setPrefs] = useState<Record<string, ConversationPref>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');
  const [plusOpen, setPlusOpen] = useState(false);
  const [menuConv, setMenuConv] = useState<Conv | null>(null);
  const plusAnim = useRef(new Animated.Value(0)).current;
  const menuAnim = useRef(new Animated.Value(0)).current;
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchRef = useRef<TextInput>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!user) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const [dm, gr, pref] = await Promise.all([Api.dmConversations(), Api.groups(), Api.conversationPrefs()]);
        setDms(dm.list || []);
        setGroups(gr.list || []);
        const map: Record<string, ConversationPref> = {};
        for (const p of pref.list || []) map[`${p.scene}:${p.target_id}`] = p;
        setPrefs(map);
      } catch (error) {
        if (!silent) toast.show(error instanceof ApiError ? error.message : '加载消息失败');
      } finally {
        setLoading(false);
      }
    },
    [toast, user],
  );

  useFocusEffect(
    useCallback(() => {
      load();
      return () => undefined;
    }, [load]),
  );

  useEffect(() => {
    if (!user) return undefined;
    const unsub = addRealtimeListener((ev) => {
      if (!['dm_update', 'group_update', 'public_update'].includes(ev.type)) return;
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
      refreshTimer.current = setTimeout(() => load(true), 260);
    });
    return () => {
      unsub();
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [user, load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  };

  const openPlus = (open: boolean) => {
    setPlusOpen(open);
    if (open) {
      plusAnim.setValue(0);
      Animated.spring(plusAnim, { toValue: 1, speed: 24, bounciness: 4, useNativeDriver: true }).start();
    }
  };

  const openMenu = (c: Conv) => {
    setMenuConv(c);
    menuAnim.setValue(0);
    Animated.spring(menuAnim, { toValue: 1, speed: 26, bounciness: 3, useNativeDriver: true }).start();
  };

  const closeMenu = () => setMenuConv(null);

  const convs = useMemo(() => {
    const list: Conv[] = [];
    list.push({
      key: 'public',
      scene: 'public',
      targetId: 0,
      name: '公共聊天室',
      avatar: '',
      preview: '所有人都能进入的公共聊天室，点击进入',
      time: '',
      updatedTs: Number.MAX_SAFE_INTEGER,
      unread: 0,
      pinned: true,
      muted: false,
      hidden: false,
      unreadMark: false,
      isPublic: true,
    });
    list.push({
      key: 'helper',
      scene: 'helper',
      targetId: 0,
      name: '文件传输助手',
      avatar: '',
      preview: '文件和消息的临时中转站',
      time: '',
      updatedTs: Number.MAX_SAFE_INTEGER - 1,
      unread: 0,
      pinned: true,
      muted: false,
      hidden: false,
      unreadMark: false,
    });
    for (const g of groups) {
      const pref = prefs[`group:${g.id}`];
      const lastTs = parseTs(g.last_time);
      const prefTs = parseTs(pref?.updated_at);
      list.push({
        key: `group:${g.id}`,
        scene: 'group',
        targetId: g.id,
        name: g.name,
        avatar: g.avatar || '',
        preview: g.last_message || '暂无消息',
        time: shortTime(g.last_time),
        updatedTs: lastTs,
        unread: g.unread || 0,
        pinned: !!pref?.pinned,
        muted: !!g.muted || !!pref?.muted,
        hidden: !!pref?.hidden && prefTs >= lastTs,
        unreadMark: !!pref?.unread_mark,
      });
    }
    for (const d of dms) {
      const pref = prefs[`dm:${d.user.id}`];
      const lastTs = parseTs(d.updated_at);
      const prefTs = parseTs(pref?.updated_at);
      list.push({
        key: `dm:${d.user.id}`,
        scene: 'dm',
        targetId: d.user.id,
        name: d.user.nickname || d.user.username,
        sub: d.user.username,
        avatar: d.user.avatar,
        preview: d.last_message || '',
        time: shortTime(d.updated_at),
        updatedTs: lastTs,
        unread: d.unread || 0,
        pinned: !!pref?.pinned,
        muted: !!pref?.muted,
        hidden: !!pref?.hidden && prefTs >= lastTs,
        unreadMark: !!pref?.unread_mark,
      });
    }
    return list;
  }, [dms, groups, prefs]);

  const visibleConvs = useMemo(() => {
    const kw = query.trim().toLowerCase();
    const filtered = convs.filter((c) => {
      if (!c.isPublic && c.scene !== 'helper' && c.hidden) return false;
      if (!kw) return true;
      return (
        c.name.toLowerCase().includes(kw) ||
        (c.sub || '').toLowerCase().includes(kw) ||
        c.preview.toLowerCase().includes(kw)
      );
    });
    const rank = (c: Conv) => (c.scene === 'public' ? 0 : c.scene === 'helper' ? 1 : 2);
    return filtered.sort((a, b) => {
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.updatedTs - a.updatedTs;
    });
  }, [convs, query]);

  const totalUnread = useMemo(
    () => convs.filter((c) => c.scene !== 'public' && c.scene !== 'helper' && !c.hidden && !c.muted).reduce((sum, c) => sum + (c.unread || 0), 0),
    [convs],
  );

  const openConv = (c: Conv) => {
    if (!c.isPublic && (c.hidden || c.unreadMark)) {
      Api.setConversationPref({ scene: c.scene as 'dm' | 'group', target_id: c.targetId, hidden: 0, unread_mark: 0 }).catch(
        () => undefined,
      );
    }
    if (c.scene === 'public') navigation.navigate('Chat');
    else if (c.scene === 'helper') navigation.navigate('FileHelper');
    else if (c.scene === 'group') navigation.navigate('GroupChat', { id: c.targetId });
    else navigation.navigate('DM', { id: c.targetId, nickname: c.name });
  };

  const applyPref = async (
    c: Conv,
    patch: Partial<Pick<ConversationPref, 'pinned' | 'muted' | 'hidden' | 'unread_mark'>>,
    done: string,
  ) => {
    closeMenu();
    try {
      await Api.setConversationPref({ scene: c.scene as 'dm' | 'group', target_id: c.targetId, ...patch });
      toast.show(done);
      await load(true);
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '操作失败');
    }
  };

  if (!user) {
    return (
      <View style={[styles.root, { backgroundColor: WX.bg }]}>
        <Backdrop />
        <View style={[styles.header, { paddingTop: insets.top }]}>
          <View style={styles.headerRow}>
            <View style={{ width: 26 }} />
            <Text style={styles.headerTitle}>消息</Text>
            <View style={{ width: 26 }} />
          </View>
        </View>
        <Empty
          icon="chatbubbles-outline"
          title="登录后查看消息"
          desc="群聊、私信与公共聊天室都会显示在这里"
          actionLabel="去登录"
          onAction={() => navigation.navigate('Login')}
        />
      </View>
    );
  }

  const menuItems = menuConv
    ? [
        {
          key: 'unread',
          label: menuConv.unreadMark ? '标为已读' : '标为未读',
          icon: (menuConv.unreadMark ? 'mail-open-outline' : 'mail-unread-outline') as keyof typeof Ionicons.glyphMap,
          onPress: () =>
            applyPref(menuConv, { unread_mark: menuConv.unreadMark ? 0 : 1 }, menuConv.unreadMark ? '已标为已读' : '已标为未读'),
        },
        {
          key: 'pin',
          label: menuConv.pinned ? '取消置顶' : '置顶该聊天',
          icon: (menuConv.pinned ? 'arrow-down-outline' : 'arrow-up-outline') as keyof typeof Ionicons.glyphMap,
          onPress: () => applyPref(menuConv, { pinned: menuConv.pinned ? 0 : 1 }, menuConv.pinned ? '已取消置顶' : '已置顶'),
        },
        {
          key: 'mute',
          label: menuConv.muted ? '关闭消息免打扰' : '消息免打扰',
          icon: (menuConv.muted ? 'notifications-outline' : 'notifications-off-outline') as keyof typeof Ionicons.glyphMap,
          onPress: () => applyPref(menuConv, { muted: menuConv.muted ? 0 : 1 }, menuConv.muted ? '已关闭免打扰' : '已开启消息免打扰'),
        },
        {
          key: 'hide',
          label: '删除该聊天',
          icon: 'trash-outline' as const,
          danger: true,
          onPress: () =>
            applyPref(
              menuConv,
              { hidden: 1, unread_mark: 0 },
              '已删除该聊天（不删好友与群，有新消息会重新出现）',
            ),
        },
      ]
    : [];

  return (
    <View style={[styles.root, { backgroundColor: WX.bg }]}>
      <Backdrop />

      {/* 顶部导航：白底、居中标题、右侧搜索 + 加号（参考 wechat-clone-v2） */}
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }} />
          <Text style={styles.headerTitle}>消息{totalUnread > 0 ? `(${totalUnread > 99 ? '99+' : totalUnread})` : ''}</Text>
          <View style={styles.headerActions}>
            <Press onPress={() => searchRef.current?.focus()} hitSlop={10} accessibilityLabel="搜索消息">
              <Ionicons name="search-outline" size={24} color="#1A1A1A" />
            </Press>
            <Press onPress={() => openPlus(!plusOpen)} hitSlop={10} accessibilityLabel="更多操作">
              <Ionicons name={plusOpen ? 'close-circle-outline' : 'add-circle-outline'} size={26} color="#1A1A1A" />
            </Press>
          </View>
        </View>
        <View style={styles.searchWrap}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={16} color="#B2B2B2" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              ref={searchRef}
              placeholder="搜索"
              placeholderTextColor="#B2B2B2"
              style={styles.searchInput}
              autoCorrect={false}
            />
          </View>
        </View>
      </View>

      {loading && convs.length === 0 ? (
        <Loader text="加载消息" />
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: insets.bottom + 84 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#999" />}
          keyboardShouldPersistTaps="handled"
        >
          {visibleConvs.length === 0 ? (
            <View style={{ paddingTop: 40 }}>
              <Empty
                icon="search-outline"
                title={query ? '没有找到相关聊天' : '还没有消息'}
                desc={query ? '换个关键词试试' : '去「联系人」找个朋友聊聊，或者发起群聊'}
              />
            </View>
          ) : (
            <View style={{ backgroundColor: WX.rowBg }}>
              {visibleConvs.map((c, idx) => {
                const unread = c.unread > 0 ? c.unread : c.unreadMark ? 1 : 0;
                return (
                  <Press
                    key={c.key}
                    onPress={() => openConv(c)}
                    onLongPress={c.isPublic || c.scene === 'helper' ? undefined : () => openMenu(c)}
                    delayLongPress={320}
                    style={{ backgroundColor: c.pinned && !c.isPublic ? WX.pinnedBg : WX.rowBg }}
                  >
                    <View style={styles.row}>
                      {c.isPublic ? (
                        <View style={[styles.avatar, styles.publicAvatar]}>
                          <Ionicons name="chatbubbles" size={26} color="#FFFFFF" />
                        </View>
                      ) : c.scene === 'helper' ? (
                        <View style={[styles.avatar, { backgroundColor: '#07C160', alignItems: 'center', justifyContent: 'center' }]}>
                          <Ionicons name="document-text" size={24} color="#FFFFFF" />
                        </View>
                      ) : (
                        <Avatar uri={c.avatar} name={c.name} size={48} />
                      )}
                      <View
                        style={[
                          styles.rowBody,
                          idx < visibleConvs.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
                        ]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rowName} numberOfLines={1}>
                            {c.name}
                          </Text>
                          <Text style={styles.rowPreview} numberOfLines={1}>
                            {c.muted && !c.isPublic ? '[免打扰] ' : ''}
                            {c.preview || '暂无消息'}
                          </Text>
                        </View>
                        <View style={styles.rowRight}>
                          <Text style={styles.rowTime}>{c.time}</Text>
                          {unread > 0 ? (
                            <View style={[styles.badge, c.muted && { backgroundColor: '#B2B2B2' }]}>
                              <Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text>
                            </View>
                          ) : (
                            <View style={{ height: 20 }} />
                          )}
                        </View>
                      </View>
                    </View>
                  </Press>
                );
              })}
            </View>
          )}
          {visibleConvs.length > 0 && !query ? (
            <Text style={styles.listTip}>长按聊天会话可标为未读、置顶、免打扰或删除该聊天</Text>
          ) : null}
        </ScrollView>
      )}

      {/* 右上角 ＋ 下拉菜单 */}
      {plusOpen ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <Pressable style={StyleSheet.absoluteFill} onPress={() => openPlus(false)} />
          <Animated.View
            style={[
              styles.plusMenu,
              {
                top: insets.top + 46,
                opacity: plusAnim,
                transform: [
                  { scale: plusAnim.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
                ],
              },
            ]}
          >
            {[
              { key: 'create', label: '发起群聊', icon: 'chatbubbles-outline' as const, go: () => navigation.navigate('CreateGroup') },
              { key: 'add', label: '添加朋友', icon: 'person-add-outline' as const, go: () => navigation.navigate('AddFriend') },
              { key: 'scan', label: '扫一扫', icon: 'scan-outline' as const, go: () => navigation.navigate('QrScan') },
            ].map((item, i) => (
              <Press
                key={item.key}
                onPress={() => {
                  openPlus(false);
                  item.go();
                }}
              >
                <View style={[styles.plusItem, i < 2 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#3A3A3A' }]}>
                  <Ionicons name={item.icon} size={20} color="#FFFFFF" />
                  <Text style={styles.plusLabel}>{item.label}</Text>
                </View>
              </Press>
            ))}
          </Animated.View>
        </View>
      ) : null}

      {/* 长按会话菜单（微信风底部动作面板） */}
      <Modal visible={!!menuConv} transparent animationType="fade" statusBarTranslucent onRequestClose={closeMenu}>
        <View style={styles.sheetRoot}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeMenu} />
          <Animated.View
            style={[
              styles.sheet,
              {
                paddingBottom: insets.bottom + 10,
                opacity: menuAnim,
                transform: [{ translateY: menuAnim.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
              },
            ]}
          >
            <Text style={styles.sheetTitle} numberOfLines={1}>
              {menuConv?.name}
            </Text>
            {menuItems.map((item) => (
              <Press key={item.key} onPress={item.onPress}>
                <View style={styles.sheetItem}>
                  <Ionicons name={item.icon} size={20} color={item.danger ? WX.red : '#1A1A1A'} />
                  <Text style={[styles.sheetLabel, item.danger && { color: WX.red }]}>{item.label}</Text>
                </View>
              </Press>
            ))}
            <View style={styles.sheetGap} />
            <Press onPress={closeMenu}>
              <View style={styles.sheetItem}>
                <Text style={[styles.sheetLabel, { textAlign: 'center', flex: 1, color: '#1A1A1A' }]}>取消</Text>
              </View>
            </Press>
          </Animated.View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { backgroundColor: WX.headerBg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
  headerRow: { height: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 },
  headerTitle: { fontSize: 17, fontWeight: '600', color: '#111111' },
  headerActions: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 18 },
  searchWrap: { paddingHorizontal: 10, paddingBottom: 8 },
  searchBox: {
    height: 34,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
  },
  searchInput: { flex: 1, fontSize: 15, color: '#111111', paddingVertical: 0 },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 14 },
  avatar: { width: 48, height: 48, borderRadius: 8 },
  publicAvatar: { backgroundColor: '#10AEFF', alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', marginLeft: 12, paddingRight: 14, paddingVertical: 11, minHeight: 64 },
  rowName: { fontSize: 16.5, color: WX.text, fontWeight: '400' },
  rowPreview: { fontSize: 13.5, color: WX.sub, marginTop: 3 },
  rowRight: { alignItems: 'flex-end', marginLeft: 8, minWidth: 56, alignSelf: 'stretch', justifyContent: 'space-between', paddingVertical: 2 },
  rowTime: { fontSize: 11.5, color: '#B2B2B2' },
  badge: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: WX.red,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '600', lineHeight: 14 },
  listTip: { textAlign: 'center', fontSize: 11.5, color: '#B2B2B2', marginTop: 16, paddingHorizontal: 20 },
  plusMenu: {
    position: 'absolute',
    right: 10,
    width: 152,
    backgroundColor: '#4C4C4C',
    borderRadius: 8,
    paddingVertical: 2,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  plusItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, height: 46 },
  plusLabel: { color: '#FFFFFF', fontSize: 15 },
  sheetRoot: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#F7F7F7', borderTopLeftRadius: 14, borderTopRightRadius: 14, overflow: 'hidden', paddingTop: 4 },
  sheetTitle: { textAlign: 'center', fontSize: 12, color: '#999999', paddingVertical: 8, paddingHorizontal: 20 },
  sheetItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 54, backgroundColor: '#FFFFFF', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#EEEEEE' },
  sheetLabel: { fontSize: 16, color: '#1A1A1A' },
  sheetGap: { height: 8, backgroundColor: '#F7F7F7' },
});
