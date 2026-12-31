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
import { Avatar, Backdrop, Empty, Loader, Press, useToast } from '../../shared/components/ui';
import { RootStackParamList } from '../../shared/navigation';
import { useTheme } from '../../shared/theme/theme-mode';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type IconName = keyof typeof Ionicons.glyphMap;

/** 联系人页（微信通讯录）：新的朋友 / 群聊 / 添加朋友 / 扫一扫 + 联系人列表 */
export function ContactsScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { t } = useTheme();
  const toast = useToast();
  const { user } = useAuth();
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
      const off = addRealtimeListener(() => load());
      return () => off();
    }, [load]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    if (!kw) return contacts;
    return contacts.filter((u) =>
      `${u.nickname || ''} ${u.username || ''} ${u.id}`.toLowerCase().includes(kw),
    );
  }, [contacts, keyword]);

  const entries: { key: string; label: string; icon: IconName; bg: string; go: () => void; needLogin?: boolean }[] = [
    { key: 'add', label: '新的朋友', icon: 'person-add', bg: '#fa9d3b', go: () => navigation.navigate('AddFriend') },
    { key: 'groups', label: '群聊', icon: 'people', bg: '#07c160', go: () => navigation.navigate('ChatGroups') },
    { key: 'scan', label: '扫一扫', icon: 'scan', bg: '#10aeff', go: () => navigation.navigate('QrScan') },
    { key: 'public', label: '公共聊天室', icon: 'chatbubbles', bg: '#2563eb', go: () => navigation.navigate('Chat') },
  ];

  return (
    <View style={[styles.root, { backgroundColor: t.bg }]}>
      <Backdrop />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 90 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={{ paddingTop: insets.top + 10 }}>
          <View style={styles.headRow}>
            <Text style={[styles.pageTitle, { color: t.text }]}>联系人</Text>
            <Press onPress={() => navigation.navigate('AddFriend')} hitSlop={10} accessibilityLabel="添加朋友">
              <Ionicons name="person-add-outline" size={21} color={t.text} />
            </Press>
          </View>

          {!user ? (
            <View style={{ padding: 16 }}>
              <Empty
                icon="lock-closed-outline"
                title="登录后查看联系人"
                desc="登录后可同步你的好友、粉丝与群聊"
                actionLabel="去登录"
                onAction={() => navigation.navigate('Login')}
              />
            </View>
          ) : (
            <>
              <View style={[styles.entries, { backgroundColor: t.card, borderColor: t.line }]}>
                {entries.map((item, index) => (
                  <Press
                    key={item.key}
                    onPress={() => {
                      if (item.needLogin && !user) return navigation.navigate('Login');
                      item.go();
                    }}
                  >
                    <View
                      style={[
                        styles.entryRow,
                        index < entries.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line },
                      ]}
                    >
                      <View style={[styles.entryIcon, { backgroundColor: item.bg }]}>
                        <Ionicons name={item.icon} size={17} color="#fff" />
                      </View>
                      <Text style={[styles.entryLabel, { color: t.text }]}>{item.label}</Text>
                      <Ionicons name="chevron-forward" size={16} color={t.faint} />
                    </View>
                  </Press>
                ))}
              </View>

              <View style={[styles.searchBox, { backgroundColor: t.sunken, borderColor: t.line }]}>
                <Ionicons name="search-outline" size={15} color={t.faint} />
                <TextInput
                  value={keyword}
                  onChangeText={setKeyword}
                  placeholder="搜索联系人"
                  placeholderTextColor={t.faint}
                  style={[styles.searchInput, { color: t.text }]}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                {keyword ? (
                  <Press onPress={() => setKeyword('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={15} color={t.faint} />
                  </Press>
                ) : null}
              </View>

              {loading ? (
                <Loader text="加载联系人" />
              ) : filtered.length === 0 ? (
                <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
                  <Empty
                    icon="people-outline"
                    title={keyword ? '没有匹配的联系人' : '还没有联系人'}
                    desc={keyword ? '换个关键字试试' : '去添加朋友或关注更多人'}
                    actionLabel="添加朋友"
                    onAction={() => navigation.navigate('AddFriend')}
                  />
                </View>
              ) : (
                <View style={[styles.listCard, { backgroundColor: t.card, borderColor: t.line }]}>
                  {filtered.map((u, index) => (
                    <Press
                      key={u.id}
                      onPress={() => navigation.navigate('UserProfile', { id: u.id })}
                    >
                      <View
                        style={[
                          styles.contactRow,
                          index < filtered.length - 1 && {
                            borderBottomWidth: StyleSheet.hairlineWidth,
                            borderBottomColor: t.line,
                          },
                        ]}
                      >
                        <Avatar uri={u.avatar} name={u.nickname} size={42} />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.contactName, { color: t.text }]} numberOfLines={1}>
                            {u.nickname || u.username}
                          </Text>
                          <Text style={[styles.contactSub, { color: t.faint }]} numberOfLines={1}>
                            @{u.username}
                          </Text>
                        </View>
                        <Press
                          onPress={() => navigation.navigate('DM', { id: u.id, nickname: u.nickname })}
                          hitSlop={8}
                          accessibilityLabel="发消息"
                        >
                          <Ionicons name="chatbubble-ellipses-outline" size={20} color={t.accent} />
                        </Press>
                      </View>
                    </Press>
                  ))}
                </View>
              )}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    height: 44,
    marginBottom: 8,
  },
  pageTitle: { fontSize: 22, fontWeight: '700' },
  entries: { marginHorizontal: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  entryRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, height: 52, gap: 12 },
  entryIcon: { width: 30, height: 30, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  entryLabel: { flex: 1, fontSize: 15, fontWeight: '500' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginHorizontal: 12,
    marginTop: 12,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 0 },
  listCard: { marginHorizontal: 12, marginTop: 12, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  contactName: { fontSize: 15, fontWeight: '500' },
  contactSub: { fontSize: 11.5, marginTop: 2 },
});
