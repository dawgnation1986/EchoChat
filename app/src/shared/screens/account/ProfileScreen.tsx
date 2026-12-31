import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, AppVersion } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { RootStackParamList } from '../../navigation';
import { Avatar, Backdrop, Press, useToast } from '../../components/ui';
import { checkAppUpdate, currentVersionName, UpdateModal } from '../../lib/update';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type IconName = keyof typeof Ionicons.glyphMap;

const WX = {
  text: '#111111',
  sub: '#999999',
  line: '#E5E5E5',
  bg: '#EDEDED',
  white: '#FFFFFF',
};

/** 我（按 wechat-clone-v2 的微信布局）：白色大头像头部 + 服务入口 + 四宫格 + 设置分组 */
export function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const toast = useToast();
  const { user, applyUser, logout } = useAuth();
  const [checking, setChecking] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<AppVersion | null>(null);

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

  const checkUpdate = async () => {
    if (checking) return;
    setChecking(true);
    try {
      const { info, hasUpdate } = await checkAppUpdate();
      if (hasUpdate) setUpdateInfo(info);
      else toast.show(`当前已是最新版本 v${currentVersionName()}`);
    } catch (error: any) {
      toast.show(error?.message || '检查更新失败，请稍后再试');
    } finally {
      setChecking(false);
    }
  };

  const confirmLogout = () => {
    const doLogout = async () => {
      await logout();
      toast.show('已退出登录');
    };
    if (Platform.OS === 'web') {
      // React Native Web 的 Alert 不支持按钮回调，Web 端改用浏览器确认框
      if ((globalThis as any).confirm?.('确定要退出当前账号吗？')) doLogout();
      return;
    }
    Alert.alert('退出登录', '确定要退出当前账号吗？', [
      { text: '取消', style: 'cancel' },
      { text: '退出', style: 'destructive', onPress: doLogout },
    ]);
  };

  const requireLogin = (fn: () => void) => {
    if (!user) {
      navigation.navigate('Login');
      return;
    }
    fn();
  };

  const grid: { key: string; label: string; icon: IconName; color: string; go: () => void }[] = [
    { key: 'favorites', label: '收藏', icon: 'star-outline', color: '#F59E0B', go: () => navigation.navigate('Coming', { title: '收藏', icon: 'star-outline' }) },
    { key: 'moments', label: '朋友圈', icon: 'images-outline', color: '#2782D7', go: () => navigation.navigate('Moments', { from: 'Profile' }) },
    { key: 'cards', label: '卡包', icon: 'card-outline', color: '#07C160', go: () => navigation.navigate('Coming', { title: '卡包', icon: 'card-outline' }) },
    { key: 'emoji', label: '表情', icon: 'happy-outline', color: '#F97316', go: () => navigation.navigate('CustomEmoji') },
  ];

  const rows: { key: string; label: string; icon: IconName; color: string; sub?: string; go: () => void }[] = [
    { key: 'profile', label: '个人资料', icon: 'person-outline', color: '#2782D7', go: () => requireLogin(() => navigation.navigate('EditProfile')) },
    { key: 'address', label: '收货地址', icon: 'location-outline', color: '#F97316', go: () => requireLogin(() => navigation.navigate('Addresses')) },
  ];

  const settingRows: { key: string; label: string; icon: IconName; color: string; go: () => void }[] = [
    { key: 'storage', label: '存储空间', icon: 'file-tray-full-outline', color: '#0891B2', go: () => navigation.navigate('Storage') },
    { key: 'security', label: '安全中心', icon: 'shield-checkmark-outline', color: '#059669', go: () => requireLogin(() => navigation.navigate('Security')) },
    { key: 'feedback', label: '意见反馈', icon: 'chatbox-ellipses-outline', color: '#EA580C', go: () => navigation.navigate('Feedback') },
  ];

  return (
    <View style={[styles.root, { backgroundColor: WX.bg }]}>
      <Backdrop />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 84 }} showsVerticalScrollIndicator={false}>
        {/* 头部：白底头像 + 昵称 + ID + 二维码 */}
        <View style={[styles.head, { paddingTop: insets.top + 24 }]}>
          {user ? (
            <>
              <Press onPress={() => navigation.navigate('EditProfile')}>
                <Avatar uri={user.avatar} name={user.nickname} size={64} />
              </Press>
              <View style={{ flex: 1, marginLeft: 16 }}>
                <Text style={styles.nickname} numberOfLines={1}>
                  {user.nickname}
                </Text>
                <View style={styles.idRow}>
                  <Text style={styles.uid} numberOfLines={1}>
                    EchoChat ID: {user.username}
                  </Text>
                </View>
                <Text style={styles.bio} numberOfLines={1}>
                  {user.bio || '还没有填写个性签名'}
                </Text>
              </View>
              <Press onPress={() => navigation.navigate('QrCard')} hitSlop={10} style={styles.qrBtn} accessibilityLabel="我的二维码">
                <Ionicons name="qr-code-outline" size={19} color="#555555" />
                <Ionicons name="chevron-forward" size={16} color="#C7C7CC" />
              </Press>
            </>
          ) : (
            <Press onPress={() => navigation.navigate('Login')} style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
              <View style={[styles.avatarPlaceholder]}>
                <Ionicons name="person" size={34} color="#B2B2B2" />
              </View>
              <View style={{ flex: 1, marginLeft: 16 }}>
                <Text style={styles.loginTitle}>登录 / 注册</Text>
                <Text style={styles.uid}>登录后同步消息、联系人与钱包</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#C7C7CC" />
            </Press>
          )}
        </View>

        {/* 服务入口 */}
        <Press onPress={() => requireLogin(() => navigation.navigate('Wallet'))}>
          <View style={styles.serviceRow}>
            <View style={[styles.iconWrap, { backgroundColor: '#07C16016' }]}>
              <Ionicons name="wallet" size={21} color="#07C160" />
            </View>
            <View style={styles.serviceBody}>
              <Text style={styles.rowLabel}>服务</Text>
              {user ? <Text style={styles.rowSub}>余额 ￥{Number(user.balance ?? 0).toFixed(2)}</Text> : null}
              <Ionicons name="chevron-forward" size={17} color="#C7C7CC" />
            </View>
          </View>
        </Press>

        {/* 四宫格 */}
        <View style={styles.grid}>
          {grid.map((item) => (
            <Press key={item.key} onPress={item.go} style={styles.gridItem}>
              <View style={[styles.gridIcon, { backgroundColor: `${item.color}14` }]}>
                <Ionicons name={item.icon} size={24} color={item.color} />
              </View>
              <Text style={styles.gridLabel}>{item.label}</Text>
            </Press>
          ))}
        </View>

        <View style={styles.gap} />

        <View style={{ backgroundColor: WX.white }}>
          {rows.map((row, index) => (
            <Press key={row.key} onPress={row.go}>
              <View style={styles.row}>
                <View style={[styles.iconWrap, { backgroundColor: `${row.color}14` }]}>
                  <Ionicons name={row.icon} size={21} color={row.color} />
                </View>
                <View
                  style={[
                    styles.rowBody,
                    index < rows.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
                  ]}
                >
                  <Text style={styles.rowLabel}>{row.label}</Text>
                  {row.sub ? <Text style={styles.rowSub}>{row.sub}</Text> : null}
                  <Ionicons name="chevron-forward" size={17} color="#C7C7CC" />
                </View>
              </View>
            </Press>
          ))}
        </View>

        <View style={styles.gap} />

        <Press onPress={() => navigation.navigate('Settings')}>
          <View style={styles.row}>
            <View style={[styles.iconWrap, { backgroundColor: '#64748B14' }]}>
              <Ionicons name="settings-outline" size={21} color="#64748B" />
            </View>
            <View style={styles.rowBody}>
              <Text style={styles.rowLabel}>设置</Text>
              <Ionicons name="chevron-forward" size={17} color="#C7C7CC" />
            </View>
          </View>
        </Press>

        <View style={styles.gap} />

        <View style={{ backgroundColor: WX.white }}>
          {settingRows.map((row, index) => (
            <Press key={row.key} onPress={row.go}>
              <View style={styles.row}>
                <View style={[styles.iconWrap, { backgroundColor: `${row.color}14` }]}>
                  <Ionicons name={row.icon} size={21} color={row.color} />
                </View>
                <View
                  style={[
                    styles.rowBody,
                    index < settingRows.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
                  ]}
                >
                  <Text style={styles.rowLabel}>{row.label}</Text>
                  <Ionicons name="chevron-forward" size={17} color="#C7C7CC" />
                </View>
              </View>
            </Press>
          ))}
        </View>

        <View style={styles.gap} />

        <View style={{ backgroundColor: WX.white }}>
          <Press onPress={checkUpdate} disabled={checking}>
            <View style={styles.row}>
              <View style={[styles.iconWrap, { backgroundColor: '#07C16014' }]}>
                <Ionicons name="cloud-download-outline" size={21} color="#07C160" />
              </View>
              <View style={styles.rowBody}>
                <Text style={styles.rowLabel}>检查更新</Text>
                <Text style={styles.rowSub}>v{currentVersionName()}</Text>
                <Ionicons name="chevron-forward" size={17} color="#C7C7CC" />
              </View>
            </View>
          </Press>
          {user ? (
            <Press onPress={confirmLogout}>
              <View style={styles.row}>
                <View style={[styles.iconWrap, { backgroundColor: '#FA515114' }]}>
                  <Ionicons name="power-outline" size={21} color="#FA5151" />
                </View>
                <View style={styles.rowBody}>
                  <Text style={[styles.rowLabel, { color: '#FA5151' }]}>退出登录</Text>
                  <Ionicons name="chevron-forward" size={17} color="#C7C7CC" />
                </View>
              </View>
            </Press>
          ) : null}
        </View>

        <Text style={styles.foot}>EchoChat · 简洁的即时聊天</Text>
      </ScrollView>

    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  head: {
    backgroundColor: WX.white,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 26,
  },
  avatarPlaceholder: { width: 64, height: 64, borderRadius: 6, backgroundColor: '#F0F0F0', alignItems: 'center', justifyContent: 'center' },
  nickname: { fontSize: 22, fontWeight: '600', color: WX.text, marginBottom: 6 },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  uid: { fontSize: 14, color: WX.sub },
  bio: { fontSize: 13, color: WX.sub, marginTop: 5 },
  loginTitle: { fontSize: 20, fontWeight: '600', color: WX.text, marginBottom: 6 },
  qrBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: 8 },
  serviceRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, backgroundColor: WX.white, marginTop: 10 },
  serviceBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 12,
    paddingRight: 14,
    height: 54,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: WX.line,
  },
  grid: { flexDirection: 'row', backgroundColor: WX.white, paddingVertical: 14, paddingHorizontal: 6 },
  gridItem: { flex: 1, alignItems: 'center', gap: 6 },
  gridIcon: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  gridLabel: { fontSize: 12.5, color: '#555555' },
  gap: { height: 10, backgroundColor: WX.bg },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, backgroundColor: WX.white },
  iconWrap: { width: 32, height: 32, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', marginLeft: 12, paddingRight: 14, height: 56 },
  rowLabel: { flex: 1, fontSize: 16.5, color: WX.text },
  rowSub: { fontSize: 13, color: WX.sub, marginRight: 6 },
  foot: { textAlign: 'center', fontSize: 11.5, color: '#B2B2B2', marginTop: 22 },
});
