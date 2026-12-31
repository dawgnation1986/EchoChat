import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError, User } from '../../shared/lib/api';
import { useAuth } from '../../shared/lib/auth';
import { RootStackParamList } from '../../shared/navigation';
import { useTheme } from '../../shared/theme/theme-mode';
import { UserBadges } from '../../shared/components/user-badge';
import { Avatar, Backdrop, Empty, FadeIn, Loader, Press, useToast } from '../../shared/components/ui';
import { formatCount } from '../../shared/lib/utils';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Props = NativeStackScreenProps<RootStackParamList, 'UserProfile'>;

type ProfileUser = User & {
  source_count?: number;
  download_sum?: number;
  favorite_sum?: number;
};

/** 用户资料页（EchoChat）：头像资料 / 关注 / 私信 / 送礼物 */
export function UserProfileScreen({ route }: Props) {
  const { id } = route.params;
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user: me } = useAuth();
  const { t } = useTheme();
  const [profile, setProfile] = useState<ProfileUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [isSelf, setIsSelf] = useState(false);
  const [following, setFollowing] = useState(false);
  const [follows, setFollows] = useState(0);
  const [fans, setFans] = useState(0);
  const [followBusy, setFollowBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [detail, social] = await Promise.all([Api.userDetail(id), Api.userProfile(id)]);
      setProfile(detail.user as ProfileUser);
      setIsSelf(social.is_self);
      setFollowing(social.is_following);
      setFollows(social.stats.follows ?? 0);
      setFans(social.stats.fans ?? 0);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const mine = isSelf || (!!me && me.id === id);

  const toggleFollow = async () => {
    if (!me) return navigation.navigate('Login');
    if (followBusy) return;
    setFollowBusy(true);
    try {
      const data = following ? await Api.unfollow(id) : await Api.follow(id);
      setFollowing(data.following);
      setFans(data.fans);
      toast.show(data.following ? '已关注' : '已取消关注');
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '操作失败');
    } finally {
      setFollowBusy(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: t.bg }]}>
      <Backdrop />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 48 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      >
        <View style={[styles.hero, { paddingTop: insets.top + 8, backgroundColor: t.card, borderBottomColor: t.line }]}>
          <View style={styles.navRow}>
            <Press onPress={() => navigation.goBack()} hitSlop={10}>
              <Ionicons name="chevron-back" size={22} color={t.text} />
            </Press>
            <Text style={[styles.navTitle, { color: t.text }]}>个人主页</Text>
            <View style={{ width: 22 }} />
          </View>

          {profile ? (
            <View style={styles.heroBody}>
              <Avatar uri={profile.avatar} name={profile.nickname} size={64} />
              <View style={{ flex: 1 }}>
                <View style={styles.nameRow}>
                  <Text style={[styles.nickname, { color: t.text }]} numberOfLines={1}>
                    {profile.nickname}
                  </Text>
                  <UserBadges user={profile} size="md" />
                </View>
                <Text style={[styles.uid, { color: t.faint }]} numberOfLines={1}>
                  ID {profile.id} · @{profile.username}
                </Text>
                <Text style={[styles.bio, { color: t.muted }]} numberOfLines={3}>
                  {profile.bio || '这个人很酷，还没有写简介'}
                </Text>
                {mine ? (
                  <Press onPress={() => navigation.navigate('EditProfile')} style={{ marginTop: 10 }}>
                    <View style={[styles.actionBtn, { borderColor: t.line, backgroundColor: t.sunken }]}>
                      <Text style={[styles.actionText, { color: t.accent }]}>编辑资料</Text>
                    </View>
                  </Press>
                ) : (
                  <View style={styles.actionRow}>
                    <Press onPress={toggleFollow} disabled={followBusy}>
                      <View
                        style={[
                          styles.actionBtn,
                          following
                            ? { borderColor: t.line, backgroundColor: t.sunken }
                            : { borderColor: t.accent, backgroundColor: t.accent },
                        ]}
                      >
                        <Ionicons name={following ? 'checkmark' : 'add'} size={14} color={following ? t.muted : '#fff'} />
                        <Text style={[styles.actionText, { color: following ? t.muted : '#fff' }]}>
                          {following ? '已关注' : '关注'}
                        </Text>
                      </View>
                    </Press>
                    <Press onPress={() => navigation.navigate('DM', { id, nickname: profile.nickname })}>
                      <View style={[styles.actionBtn, { borderColor: t.line, backgroundColor: t.sunken }]}>
                        <Ionicons name="chatbubble-ellipses-outline" size={14} color={t.accent} />
                        <Text style={[styles.actionText, { color: t.accent }]}>发消息</Text>
                      </View>
                    </Press>
                    <Press
                      onPress={async () => {
                        try {
                          const r = await Api.sendFriendRequest(id);
                          toast.show(r.status === 1 ? '对方也向你发送了申请，已直接成为好友' : '好友申请已发送，等待对方确认');
                        } catch (error) {
                          toast.show(error instanceof ApiError ? error.message : '发送申请失败');
                        }
                      }}
                    >
                      <View style={[styles.actionBtn, { borderColor: t.line, backgroundColor: t.sunken }]}>
                        <Ionicons name="person-add-outline" size={14} color={t.accent} />
                        <Text style={[styles.actionText, { color: t.accent }]}>加好友</Text>
                      </View>
                    </Press>
                    <Press onPress={() => navigation.navigate('GiftPicker', { toId: id, toName: profile.nickname })}>
                      <View style={[styles.actionBtn, { borderColor: t.line, backgroundColor: t.sunken }]}>
                        <Ionicons name="gift-outline" size={14} color={t.accent} />
                        <Text style={[styles.actionText, { color: t.accent }]}>礼物</Text>
                      </View>
                    </Press>
                  </View>
                )}
              </View>
            </View>
          ) : null}
        </View>

        {loading ? <Loader text="加载中" /> : null}

        {!loading && !profile ? (
          <Empty
            icon="person-remove-outline"
            title={failed ? '加载失败' : '用户不存在'}
            desc="换个用户看看吧"
            actionLabel="返回"
            onAction={() => navigation.goBack()}
          />
        ) : null}

        {profile ? (
          <FadeIn>
            <View style={[styles.card, { backgroundColor: t.card, borderColor: t.line }]}>
              <View style={styles.statRow}>
                <Press onPress={() => navigation.navigate('Follows', { id, type: 'following' })} style={styles.statItem}>
                  <Text style={[styles.statValue, { color: t.text }]}>{formatCount(follows)}</Text>
                  <Text style={[styles.statLabel, { color: t.faint }]}>关注</Text>
                </Press>
                <View style={[styles.divider, { backgroundColor: t.line }]} />
                <Press onPress={() => navigation.navigate('Follows', { id, type: 'fans' })} style={styles.statItem}>
                  <Text style={[styles.statValue, { color: t.text }]}>{formatCount(fans)}</Text>
                  <Text style={[styles.statLabel, { color: t.faint }]}>粉丝</Text>
                </Press>
              </View>
            </View>
          </FadeIn>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: { paddingHorizontal: 16, paddingBottom: 18, borderBottomWidth: StyleSheet.hairlineWidth },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 40 },
  navTitle: { fontSize: 15, fontWeight: '600' },
  heroBody: { flexDirection: 'row', alignItems: 'flex-start', gap: 13, marginTop: 8 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  nickname: { fontSize: 18, fontWeight: '700' },
  uid: { fontSize: 11, marginTop: 4 },
  bio: { fontSize: 12.5, marginTop: 4, lineHeight: 18 },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    borderWidth: 1,
  },
  actionText: { fontSize: 12, fontWeight: '600' },
  card: { margin: 16, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  statRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
  statItem: { flex: 1, alignItems: 'center', gap: 3 },
  statValue: { fontSize: 17, fontWeight: '700' },
  statLabel: { fontSize: 11.5 },
  divider: { width: StyleSheet.hairlineWidth, height: 26 },
});
