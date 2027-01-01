import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { User } from '../../shared/lib/api';
import { useAuth } from '../../shared/lib/auth';
import { loadContacts } from '../../shared/lib/contacts';
import { addRealtimeListener } from '../../shared/lib/realtime';
import { refreshBadges, useBadges } from '../../shared/lib/badges';
import { Avatar, Backdrop, Empty, Loader, Press } from '../../shared/components/ui';
import { RootStackParamList } from '../../shared/navigation';
import { useTheme } from '../../shared/theme/theme-mode';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type IconName = keyof typeof Ionicons.glyphMap;

const WX = {
  text: '#111111',
  sub: '#999999',
  line: '#E5E5E5',
  bg: '#EDEDED',
  white: '#FFFFFF',
  header: '#F7F7F7',
};

/** 通讯录（按 wechat-clone-v2 的微信布局）：顶部标题 + 搜索 + 功能入口 + 联系人列表 */
export function ContactsScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { t } = useTheme();
  const { user } = useAuth();
  const badges = useBadges();
  const [contacts, setContacts] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [keyword, setKeyword] = useState('');

  const load = useCallback(async () => {
    if (!user) {
      setContacts([]);
      setLoading(false);
      return;
    }
    try {
      const list = await loadContacts(user.id);
      setContacts(list);
    } catch {
      setContacts([]);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      load();
      refreshBadges(user?.id).catch(() => undefined);
      const off = addRealtimeListener(() => load());
      return () => off();
    }, [load, user?.id]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    if (!kw) return contacts;
    return contacts.filter((u) => `${u.nickname || ''} ${u.username || ''} ${u.id}`.toLowerCase().includes(kw));
  }, [contacts, keyword]);

  const entries: { key: string; label: string; icon: IconName; bg: string; go: () => void; badge?: number }[] = [
    { key: 'add', label: '新的朋友', icon: 'person-add', bg: '#FA9D3B', go: () => navigation.navigate('NewFriends'), badge: badges.contacts },
    { key: 'groups', label: '群聊', icon: 'people', bg: '#07C160', go: () => navigation.navigate('ChatGroups') },
    { key: 'public', label: '公共聊天室', icon: 'chatbubbles', bg: '#10AEFF', go: () => navigation.navigate('Chat') },
    { key: 'scan', label: '扫一扫', icon: 'scan', bg: '#2782D7', go: () => navigation.navigate('QrScan') },
  ];

  return (
    <View style={[styles.root, { backgroundColor: WX.bg }]}>
      <Backdrop />
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }} />
          <Text style={styles.headerTitle}>通讯录</Text>
          <View style={styles.headerActions}>
            <Press onPress={() => navigation.navigate('AddFriend')} hitSlop={10} accessibilityLabel="添加朋友">
              <Ionicons name="person-add-outline" size={23} color="#1A1A1A" />
            </Press>
          </View>
        </View>
        <View style={styles.searchWrap}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={16} color="#B2B2B2" />
            <TextInput
              value={keyword}
              onChangeText={setKeyword}
              placeholder="搜索"
              placeholderTextColor="#B2B2B2"
              style={styles.searchInput}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
        </View>
      </View>

      {!user ? (
        <View style={{ paddingTop: 30 }}>
          <Empty
            icon="lock-closed-outline"
            title="登录后查看通讯录"
            desc="登录后可同步你的好友、粉丝与群聊"
            actionLabel="去登录"
            onAction={() => navigation.navigate('Login')}
          />
        </View>
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: insets.bottom + 84 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#999" />}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ backgroundColor: WX.white }}>
            {entries.map((item, index) => (
              <Press key={item.key} onPress={item.go}>
                <View style={styles.entryRow}>
                  <View style={[styles.entryIcon, { backgroundColor: item.bg }]}>
                    <Ionicons name={item.icon} size={21} color="#FFFFFF" />
                  </View>
                  <View
                    style={[
                      styles.entryBody,
                      index < entries.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
                    ]}
                  >
                    <Text style={styles.entryLabel}>{item.label}</Text>
                    {item.badge && item.badge > 0 ? (
                      <View style={styles.entryBadge}>
                        <Text style={styles.entryBadgeText}>{item.badge > 99 ? '99+' : item.badge}</Text>
                      </View>
                    ) : null}
                    <Ionicons name="chevron-forward" size={17} color="#C7C7CC" />
                  </View>
                </View>
              </Press>
            ))}
          </View>

          <View style={styles.gap} />

          {loading ? (
            <View style={{ backgroundColor: WX.white, paddingVertical: 20 }}>
              <Loader text="加载联系人" />
            </View>
          ) : filtered.length === 0 ? (
            <View style={{ paddingTop: 20 }}>
              <Empty
                icon="people-outline"
                title={keyword ? '没有找到相关联系人' : '还没有联系人'}
                desc={keyword ? '换个关键字试试' : '去添加朋友，对方接受申请后会出现在通讯录'}
                actionLabel="添加朋友"
                onAction={() => navigation.navigate('AddFriend')}
              />
            </View>
          ) : (
            <View style={{ backgroundColor: WX.white }}>
              <Text style={styles.sectionLabel}>联系人</Text>
              {filtered.map((u, index) => (
                <Press key={u.id} onPress={() => navigation.navigate('UserProfile', { id: u.id })}>
                  <View style={styles.contactRow}>
                    <Avatar uri={u.avatar} name={u.nickname} size={42} />
                    <View
                      style={[
                        styles.contactBody,
                        index < filtered.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
                      ]}
                    >
                      <Text style={styles.contactName} numberOfLines={1}>
                        {u.nickname || u.username}
                      </Text>
                    </View>
                  </View>
                </Press>
              ))}
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { backgroundColor: WX.header, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
  headerRow: { height: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 },
  headerTitle: { fontSize: 17, fontWeight: '600', color: '#111111' },
  headerActions: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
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
  entryRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, backgroundColor: WX.white },
  entryIcon: { width: 38, height: 38, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  entryBody: { flex: 1, flexDirection: 'row', alignItems: 'center', marginLeft: 12, paddingRight: 14, height: 56 },
  entryLabel: { fontSize: 16.5, color: WX.text, flex: 1 },
  entryBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FA5151',
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  entryBadgeText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '700' },
  gap: { height: 8, backgroundColor: WX.bg },
  sectionLabel: { fontSize: 12.5, color: WX.sub, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  contactRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, backgroundColor: WX.white },
  contactBody: { flex: 1, marginLeft: 12, paddingRight: 14, height: 56, justifyContent: 'center' },
  contactName: { fontSize: 16.5, color: WX.text },
});
