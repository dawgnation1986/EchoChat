import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { RootStackParamList } from '../../navigation';
import { useTheme } from '../../theme/theme-mode';
import { Avatar, Backdrop, FadeIn, Press } from '../../components/ui';
import { LevelBadge } from '../../components/level-badge';
import { ShareQrModal } from '../../components/share-qr';
import { userQr } from '../../lib/qr';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type IconName = keyof typeof Ionicons.glyphMap;

/** 我（微信风）：个人信息卡 + 钱包 / 资料 / 设置等常用入口 */
export function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { user, applyUser, banned } = useAuth();
  const { t } = useTheme();
  const soft = t.mode === 'soft';
  const [qrOpen, setQrOpen] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!user) return undefined;
      let alive = true;
      Api.me()
        .then((data) => {
          if (!alive) return;
          applyUser(data.user);
        })
        .catch(() => undefined);
      return () => {
        alive = false;
      };
    }, [user?.id, applyUser]),
  );

  const cardChrome = {
    backgroundColor: t.card,
    borderRadius: t.radius.card,
    borderWidth: soft ? 0 : StyleSheet.hairlineWidth,
    borderColor: t.line,
  };

  const items: { key: string; label: string; icon: IconName; bg: string; sub?: string; go: () => void }[] = user
    ? [
        { key: 'wallet', label: '钱包', icon: 'wallet', bg: '#07c160', sub: `余额 ￥${Number(user.balance ?? 0).toFixed(2)}`, go: () => navigation.navigate('Recharge') },
        { key: 'coin', label: '回生点', icon: 'diamond', bg: '#7c3aed', sub: `${user.coin ?? 0} 点`, go: () => navigation.navigate('Coin') },
        { key: 'profile', label: '个人资料', icon: 'person', bg: '#2563eb', go: () => navigation.navigate('EditProfile') },
        { key: 'address', label: '收货地址', icon: 'location', bg: '#f97316', go: () => navigation.navigate('Addresses') },
        { key: 'storage', label: '存储空间', icon: 'file-tray-full', bg: '#0891b2', go: () => navigation.navigate('Storage') },
        { key: 'security', label: '安全中心', icon: 'shield-checkmark', bg: '#059669', go: () => navigation.navigate('Security') },
        { key: 'feedback', label: '意见反馈', icon: 'chatbox-ellipses', bg: '#ea580c', go: () => navigation.navigate('Feedback') },
        { key: 'settings', label: '设置', icon: 'settings', bg: '#64748b', go: () => navigation.navigate('Settings') },
      ]
    : [
        { key: 'login', label: '登录 / 注册', icon: 'log-in', bg: '#07c160', go: () => navigation.navigate('Login') },
        { key: 'feedback', label: '意见反馈', icon: 'chatbox-ellipses', bg: '#ea580c', go: () => navigation.navigate('Feedback') },
        { key: 'settings', label: '设置', icon: 'settings', bg: '#64748b', go: () => navigation.navigate('Settings') },
      ];

  return (
    <View style={[styles.root, { backgroundColor: t.bg }]}>
      <Backdrop />
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 112 }} showsVerticalScrollIndicator={false}>
        <View style={styles.topRow}>
          <Text style={[styles.pageTitle, { color: t.text }]}>我</Text>
          <Press
            onPress={() => (user ? setQrOpen(true) : navigation.navigate('Login'))}
            hitSlop={12}
            accessibilityLabel="我的二维码"
          >
            <Ionicons name="qr-code-outline" size={21} color={t.text} />
          </Press>
        </View>

        {banned ? (
          <View style={styles.banBar}>
            <Ionicons name="ban-outline" size={16} color="#b91c1c" />
            <Text style={styles.banText}>账号已被封禁，暂时无法聊天与交易。有疑问可在「意见反馈」联系我们。</Text>
          </View>
        ) : null}

        <FadeIn>
          <Press onPress={() => (user ? navigation.navigate('EditProfile') : navigation.navigate('Login'))}>
            <View style={[styles.profileCard, cardChrome, soft ? t.cardShadow : null]}>
              <Avatar uri={user?.avatar} name={user?.nickname} size={62} />
              <View style={{ flex: 1 }}>
                <View style={styles.nameRow}>
                  <Text style={[styles.nickname, { color: t.text }]} numberOfLines={1}>
                    {user ? user.nickname : '未登录'}
                  </Text>
                  {user && user.level !== undefined ? <LevelBadge level={user.level} size="sm" /> : null}
                </View>
                <Text style={[styles.uid, { color: t.faint }]} numberOfLines={1}>
                  {user ? `ID ${user.id} · @${user.username}` : '登录后同步消息与联系人'}
                </Text>
                <Text style={[styles.bio, { color: t.muted }]} numberOfLines={2}>
                  {user ? user.bio || '还没有填写简介' : '欢迎使用 EchoChat'}
                </Text>
              </View>
              <Ionicons name={user ? 'qr-code-outline' : 'log-in-outline'} size={20} color={t.muted} />
            </View>
          </Press>
        </FadeIn>

        <FadeIn delay={50}>
          <View style={[styles.listCard, cardChrome]}>
            {items.map((item, index) => (
              <Press key={item.key} onPress={item.go}>
                <View
                  style={[
                    styles.row,
                    index < items.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line },
                  ]}
                >
                  <View style={[styles.rowIcon, { backgroundColor: item.bg }]}>
                    <Ionicons name={item.icon} size={16} color="#fff" />
                  </View>
                  <Text style={[styles.rowLabel, { color: t.text }]}>{item.label}</Text>
                  {item.sub ? (
                    <Text style={[styles.rowSub, { color: t.muted }]} numberOfLines={1}>
                      {item.sub}
                    </Text>
                  ) : null}
                  <Ionicons name="chevron-forward" size={16} color={t.faint} />
                </View>
              </Press>
            ))}
          </View>
        </FadeIn>

        <Text style={[styles.foot, { color: t.faint }]}>EchoChat · 简洁的即时聊天</Text>
      </ScrollView>

      {user ? (
        <ShareQrModal
          visible={qrOpen}
          onClose={() => setQrOpen(false)}
          qrValue={userQr(user.id)}
          name={user.nickname || user.username}
          sub={`@${user.username} · ID ${user.id}`}
          avatar={user.avatar}
          tip="扫一扫上面的二维码，加我为好友"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    height: 40,
    marginBottom: 10,
  },
  pageTitle: { fontSize: 22, fontWeight: '700' },
  banBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#fee2e2',
  },
  banText: { flex: 1, fontSize: 12, color: '#b91c1c', lineHeight: 17 },
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: 14, marginHorizontal: 12, padding: 16 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nickname: { fontSize: 18, fontWeight: '700', flexShrink: 1 },
  uid: { fontSize: 11.5, marginTop: 4 },
  bio: { fontSize: 12.5, marginTop: 4 },
  listCard: { marginHorizontal: 12, marginTop: 12, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, height: 52 },
  rowIcon: { width: 30, height: 30, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  rowLabel: { flex: 1, fontSize: 15, fontWeight: '500' },
  rowSub: { fontSize: 12, maxWidth: 150 },
  foot: { textAlign: 'center', fontSize: 11, marginTop: 18 },
});
