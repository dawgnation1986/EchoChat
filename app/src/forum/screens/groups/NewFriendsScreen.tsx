import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError, FriendRequestItem } from '../../../shared/lib/api';
import { useAuth } from '../../../shared/lib/auth';
import { Avatar, Backdrop, Empty, Loader, Press, TopBar, useToast } from '../../../shared/components/ui';
import { RootStackParamList } from '../../../shared/navigation';
import { timeAgo } from '../../../shared/lib/utils';
import { refreshBadges } from '../../../shared/lib/badges';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const WX = { text: '#111111', sub: '#999999', line: '#E5E5E5', bg: '#EDEDED', white: '#FFFFFF', green: '#07C160', link: '#576B95' };

/** 新的朋友（微信风）：收到的好友申请可接受/拒绝，已发送的申请展示状态 */
export function NewFriendsScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();
  const [list, setList] = useState<FriendRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [acting, setActing] = useState(0);

  const load = useCallback(async (silent = false) => {
    if (!user) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const data = await Api.friendRequests();
      setList(data.list || []);
      refreshBadges(user?.id).catch(() => undefined);
    } catch (error) {
      if (!silent) toast.show(error instanceof ApiError ? error.message : '加载好友申请失败');
    } finally {
      setLoading(false);
    }
  }, [toast, user]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  };

  const accept = async (item: FriendRequestItem) => {
    if (acting) return;
    setActing(item.id);
    try {
      const res = await Api.acceptFriendRequest(item.id);
      toast.show(res.status === 1 ? '已添加为好友' : '你们已经是好友了');
      await load(true);
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '操作失败');
    } finally {
      setActing(0);
    }
  };

  const decline = async (item: FriendRequestItem) => {
    if (acting) return;
    setActing(item.id);
    try {
      await Api.declineFriendRequest(item.id);
      toast.show('已拒绝该申请');
      await load(true);
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '操作失败');
    } finally {
      setActing(0);
    }
  };

  if (!user) {
    return (
      <View style={styles.root}>
        <Backdrop />
        <TopBar title="新的朋友" onBack={() => navigation.goBack()} />
        <Empty icon="lock-closed-outline" title="登录后查看好友申请" actionLabel="去登录" onAction={() => navigation.navigate('Login')} />
      </View>
    );
  }

  const incoming = list.filter((r) => r.direction === 'in');
  const outgoing = list.filter((r) => r.direction === 'out');

  const renderRow = (item: FriendRequestItem) => {
    const u = item.user;
    const pendingIn = item.direction === 'in' && item.status === 0;
    return (
      <View key={item.id} style={styles.row}>
        <Press onPress={() => u && navigation.navigate('UserProfile', { id: u.id })}>
          <Avatar uri={u?.avatar} name={u?.nickname || u?.username} size={44} />
        </Press>
        <View style={styles.rowBody}>
          <Text style={styles.name} numberOfLines={1}>
            {u?.nickname || u?.username || '用户'}
          </Text>
          <Text style={styles.idLine} numberOfLines={1}>
            EchoChat ID: {u?.username || '-'}
          </Text>
          {item.message ? (
            <Text style={styles.msg} numberOfLines={1}>
              {item.message}
            </Text>
          ) : null}
        </View>
        {pendingIn ? (
          <View style={styles.actions}>
            <Press onPress={() => decline(item)} disabled={!!acting}>
              <View style={styles.declineBtn}>
                <Text style={styles.declineText}>拒绝</Text>
              </View>
            </Press>
            <Press onPress={() => accept(item)} disabled={!!acting}>
              <View style={styles.acceptBtn}>
                {acting === item.id ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.acceptText}>接受</Text>
                )}
              </View>
            </Press>
          </View>
        ) : (
          <Text style={styles.stateText}>
            {item.status === 1 ? '已添加' : item.status === 2 ? '已拒绝' : item.direction === 'out' ? '等待验证' : '已过期'}
          </Text>
        )}
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <Backdrop />
      <TopBar
        title="新的朋友"
        onBack={() => navigation.goBack()}
        right={
          <Press onPress={() => navigation.navigate('AddFriend')} hitSlop={8}>
            <Text style={styles.topAction}>添加朋友</Text>
          </Press>
        }
      />
      {loading && list.length === 0 ? (
        <Loader text="加载好友申请" />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#999" />}
        >
          {list.length === 0 ? (
            <View style={{ paddingTop: 40 }}>
              <Empty
                icon="person-add-outline"
                title="还没有好友申请"
                desc="搜索 EchoChat ID 或昵称，向对方发送添加申请"
                actionLabel="添加朋友"
                onAction={() => navigation.navigate('AddFriend')}
              />
            </View>
          ) : (
            <>
              {incoming.length > 0 ? (
                <>
                  <View style={styles.gap} />
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>收到的申请</Text>
                    {incoming.map(renderRow)}
                  </View>
                </>
              ) : null}
              {outgoing.length > 0 ? (
                <>
                  <View style={styles.gap} />
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>我发出的申请</Text>
                    {outgoing.map(renderRow)}
                  </View>
                </>
              ) : null}
            </>
          )}
          {incoming.length === 0 && outgoing.length > 0 ? (
            <Text style={styles.tip}>接受申请后，双方会互相关注并出现在通讯录里</Text>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  topAction: { fontSize: 15, color: WX.link, paddingHorizontal: 4 },
  gap: { height: 10, backgroundColor: WX.bg },
  section: { backgroundColor: WX.white, paddingHorizontal: 14 },
  sectionTitle: { fontSize: 12.5, color: WX.sub, paddingTop: 12, paddingBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
  rowBody: { flex: 1, marginLeft: 12 },
  name: { fontSize: 16, color: WX.text, fontWeight: '500' },
  idLine: { fontSize: 12.5, color: WX.sub, marginTop: 3 },
  msg: { fontSize: 12.5, color: '#555555', marginTop: 3 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 8 },
  declineBtn: { height: 32, paddingHorizontal: 12, borderRadius: 6, backgroundColor: '#F2F2F2', alignItems: 'center', justifyContent: 'center' },
  declineText: { fontSize: 13.5, color: '#555555' },
  acceptBtn: { height: 32, paddingHorizontal: 14, borderRadius: 6, backgroundColor: WX.green, alignItems: 'center', justifyContent: 'center', minWidth: 56 },
  acceptText: { fontSize: 13.5, color: '#FFFFFF', fontWeight: '600' },
  stateText: { fontSize: 13, color: WX.sub },
  tip: { fontSize: 12, color: WX.sub, textAlign: 'center', marginTop: 18, paddingHorizontal: 30 },
});
