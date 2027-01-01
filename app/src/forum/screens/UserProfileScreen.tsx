import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError, MomentItem, User } from '../../shared/lib/api';
import { useAuth } from '../../shared/lib/auth';
import { RootStackParamList } from '../../shared/navigation';
import { useTheme } from '../../shared/theme/theme-mode';
import { UserBadges } from '../../shared/components/user-badge';
import { Avatar, Backdrop, Empty, Loader, Press, TopBar, useToast } from '../../shared/components/ui';
import { formatCount, timeAgo } from '../../shared/lib/utils';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Props = NativeStackScreenProps<RootStackParamList, 'UserProfile'>;

const WX = { text: '#111111', sub: '#999999', line: '#E5E5E5', bg: '#EDEDED', white: '#FFFFFF', green: '#07C160', link: '#576B95', red: '#FA5151' };

/** 个人主页（微信同款资料卡布局）：头像昵称 ID + 发消息/加好友/礼物/关注 + 朋友圈动态 + 资料 */
export function UserProfileScreen({ route }: Props) {
  const { id } = route.params;
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user: me } = useAuth();
  const { t } = useTheme();
  const [profile, setProfile] = useState<User | null>(null);
  const [moments, setMoments] = useState<MomentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [isSelf, setIsSelf] = useState(false);
  const [following, setFollowing] = useState(false);
  const [isFriend, setIsFriend] = useState(false);
  const [follows, setFollows] = useState(0);
  const [fans, setFans] = useState(0);
  const [followBusy, setFollowBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [detail, social, feed] = await Promise.all([
        Api.userDetail(id),
        Api.userProfile(id),
        Api.moments(id).catch(() => ({ list: [] as MomentItem[] })),
      ]);
      setProfile(detail.user as User);
      setIsSelf(social.is_self);
      setFollowing(social.is_following);
      setIsFriend(!!social.is_friend);
      setFollows(social.stats.follows ?? 0);
      setFans(social.stats.fans ?? 0);
      setMoments((feed.list || []).filter((m) => Number(m.user_id) === Number(id)).slice(0, 3));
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

  const addFriend = async () => {
    if (!me) return navigation.navigate('Login');
    try {
      const r = await Api.sendFriendRequest(id);
      if (r.status === 1) {
        setIsFriend(true);
        setFollowing(true);
        toast.show('对方也向你发送了申请，已直接成为好友');
      } else {
        toast.show('好友申请已发送，等待对方确认');
      }
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '发送申请失败');
    }
  };

  if (loading) {
    return (
      <View style={styles.root}>
        <Backdrop />
        <TopBar title="个人主页" onBack={() => navigation.goBack()} />
        <Loader text="加载中" />
      </View>
    );
  }

  if (!profile) {
    return (
      <View style={styles.root}>
        <Backdrop />
        <TopBar title="个人主页" onBack={() => navigation.goBack()} />
        <View style={{ paddingTop: 40 }}>
          <Empty
            icon="person-remove-outline"
            title={failed ? '加载失败' : '用户不存在'}
            desc="换个用户看看吧"
            actionLabel="返回"
            onAction={() => navigation.goBack()}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Backdrop />
      <TopBar title="个人主页" onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
            tintColor="#999"
          />
        }
      >
        {/* 资料卡头部 */}
        <View style={styles.headerCard}>
          <View style={styles.headRow}>
            <Avatar uri={profile.avatar} name={profile.nickname || profile.username} size={64} />
            <View style={{ flex: 1, marginLeft: 16 }}>
              <View style={styles.nameRow}>
                <Text style={styles.nickname} numberOfLines={1}>
                  {profile.nickname || profile.username}
                </Text>
                <UserBadges user={profile} size="md" />
              </View>
              <Text style={styles.idLine} numberOfLines={1}>
                EchoChat ID: {profile.username}
              </Text>
              <Text style={styles.bio} numberOfLines={2}>
                {profile.bio || '这个人很酷，还没有写简介'}
              </Text>
            </View>
          </View>

          {mine ? (
            <Press onPress={() => navigation.navigate('EditProfile')}>
              <View style={styles.selfBtn}>
                <Ionicons name="create-outline" size={16} color="#FFFFFF" />
                <Text style={styles.selfBtnText}>编辑资料</Text>
              </View>
            </Press>
          ) : (
            <View style={styles.actionRow}>
              <Press onPress={() => navigation.navigate('DM', { id, nickname: profile.nickname })} style={{ flex: 1 }}>
                <View style={styles.msgBtn}>
                  <Ionicons name="chatbubble-ellipses-outline" size={15} color="#FFFFFF" />
                  <Text style={styles.msgBtnText}>发消息</Text>
                </View>
              </Press>
              {!isFriend ? (
                <Press onPress={addFriend}>
                  <View style={styles.actionBtn}>
                    <Ionicons name="person-add-outline" size={15} color={WX.link} />
                    <Text style={styles.actionText}>加好友</Text>
                  </View>
                </Press>
              ) : null}
              <Press onPress={() => navigation.navigate('GiftPicker', { toId: id, toName: profile.nickname })}>
                <View style={styles.actionBtn}>
                  <Ionicons name="gift-outline" size={15} color={WX.link} />
                  <Text style={styles.actionText}>礼物</Text>
                </View>
              </Press>
              <Press onPress={toggleFollow} disabled={followBusy}>
                <View style={[styles.actionBtn, following && { backgroundColor: '#F2F2F2' }]}>
                  <Ionicons name={following ? 'checkmark' : 'add'} size={15} color={following ? '#999999' : WX.link} />
                  <Text style={[styles.actionText, following && { color: '#999999' }]}>{following ? '已关注' : '关注'}</Text>
                </View>
              </Press>
            </View>
          )}
        </View>

        <View style={styles.gap} />

        {/* 朋友圈：点进去看对方的朋友圈（封面/资料/动态都是对方的） */}
        <Press
          onPress={() =>
            navigation.navigate(
              'Moments',
              mine ? { from: 'Profile' } : { userId: id, from: 'Discover' },
            )
          }
        >
          <View style={styles.section}>
            <View style={styles.sectionHead}>
              <Text style={styles.sectionTitle}>朋友圈</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={styles.sectionHint}>{moments.length > 0 ? '查看全部' : ''}</Text>
                <Ionicons name="chevron-forward" size={16} color="#C7C7CC" />
              </View>
            </View>
            {moments.length === 0 ? (
              <Text style={styles.noMoment}>还没有发表过朋友圈动态</Text>
            ) : (
              moments.map((m) => (
                <View key={m.id} style={styles.momentItem}>
                  {m.content ? (
                    <Text style={styles.momentText} numberOfLines={2}>
                      {m.content}
                    </Text>
                  ) : null}
                  <View style={styles.momentMediaRow}>
                    {m.video ? (
                      <View style={styles.momentVideo}>
                        <Ionicons name="play-circle" size={26} color="#FFFFFF" />
                      </View>
                    ) : null}
                    {m.images.slice(0, 4).map((uri) => (
                      <Image key={uri} source={{ uri }} style={styles.momentThumb} contentFit="cover" />
                    ))}
                    <Text style={styles.momentTime}>{m.created_at ? timeAgo(m.created_at) : ''}</Text>
                  </View>
                </View>
              ))
            )}
          </View>
        </Press>

        <View style={styles.gap} />

        {/* 资料 */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { marginBottom: 4 }]}>更多信息</Text>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>个性签名</Text>
            <Text style={styles.infoValue} numberOfLines={1}>
              {profile.bio || '未填写'}
            </Text>
          </View>
          <Press onPress={() => navigation.navigate('Follows', { id, type: 'following' })}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>关注</Text>
              <View style={styles.infoRight}>
                <Text style={styles.infoValue}>{formatCount(follows)} 人</Text>
                <Ionicons name="chevron-forward" size={16} color="#C7C7CC" />
              </View>
            </View>
          </Press>
          <Press onPress={() => navigation.navigate('Follows', { id, type: 'fans' })}>
            <View style={[styles.infoRow, { borderBottomWidth: 0 }]}>
              <Text style={styles.infoLabel}>粉丝</Text>
              <View style={styles.infoRight}>
                <Text style={styles.infoValue}>{formatCount(fans)} 人</Text>
                <Ionicons name="chevron-forward" size={16} color="#C7C7CC" />
              </View>
            </View>
          </Press>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  headerCard: { backgroundColor: WX.white, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 16 },
  headRow: { flexDirection: 'row', alignItems: 'flex-start' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  nickname: { fontSize: 20, fontWeight: '600', color: WX.text, flexShrink: 1 },
  idLine: { fontSize: 13, color: WX.sub, marginTop: 5 },
  bio: { fontSize: 13.5, color: '#666666', marginTop: 6, lineHeight: 19 },
  selfBtn: { marginTop: 16, height: 40, borderRadius: 8, backgroundColor: WX.green, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  selfBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  msgBtn: { height: 38, borderRadius: 6, backgroundColor: WX.green, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  msgBtnText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '600' },
  actionBtn: { height: 38, paddingHorizontal: 10, borderRadius: 6, backgroundColor: '#F2F2F2', flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionText: { fontSize: 13.5, color: WX.link, fontWeight: '500' },
  gap: { height: 10, backgroundColor: WX.bg },
  section: { backgroundColor: WX.white, paddingHorizontal: 16, paddingVertical: 14 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  sectionTitle: { fontSize: 16, fontWeight: '600', color: WX.text },
  sectionHint: { fontSize: 12.5, color: WX.sub, marginRight: 2 },
  noMoment: { fontSize: 13, color: WX.sub, paddingVertical: 10 },
  momentItem: { paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#F0F0F0' },
  momentText: { fontSize: 14.5, color: WX.text, lineHeight: 21, marginBottom: 6 },
  momentMediaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 },
  momentThumb: { width: 62, height: 62, borderRadius: 4 },
  momentVideo: { width: 62, height: 62, borderRadius: 4, backgroundColor: '#374151', alignItems: 'center', justifyContent: 'center' },
  momentTime: { fontSize: 12, color: WX.sub, marginLeft: 4 },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 50,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: WX.line,
  },
  infoLabel: { fontSize: 15.5, color: WX.text },
  infoRight: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  infoValue: { fontSize: 14, color: WX.sub, maxWidth: 210 },
});
