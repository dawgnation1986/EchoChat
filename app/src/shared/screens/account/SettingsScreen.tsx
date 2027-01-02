import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError, getToken } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Backdrop, Btn, Field, Press, useToast } from '../../components/ui';
import { RootStackParamList } from '../../navigation';
import { UpdatePanel, currentVersionName } from '../../lib/update';
import {
  ensureNotificationPermission,
  getNotificationPermission,
  openAutoStartSettings,
  openFullScreenIntentSettings,
  openNotificationSettings,
  registerPushDevice,
  requestIgnoreBatteryOptimizations,
} from '../../lib/notifications';
import { getKeepAliveServiceStatus, isIgnoringBatteryOptimizations } from '../../lib/native';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type IconName = keyof typeof Ionicons.glyphMap;

const WX = { text: '#111111', sub: '#999999', line: '#E5E5E5', bg: '#EDEDED', white: '#FFFFFF', header: '#F7F7F7', link: '#576B95', red: '#FA5151', green: '#07C160' };

type RowProps = {
  icon?: IconName;
  color?: string;
  label: string;
  sub?: string;
  value?: string;
  onPress?: () => void;
  last?: boolean;
  danger?: boolean;
};

function Row({ icon, color = '#2782D7', label, sub, value, onPress, last, danger }: RowProps) {
  const body = (
    <View style={styles.row}>
      {icon ? (
        <View style={[styles.iconWrap, { backgroundColor: `${color}14` }]}>
          <Ionicons name={icon} size={20} color={danger ? WX.red : color} />
        </View>
      ) : null}
      <View
        style={[
          styles.rowBody,
          icon ? { marginLeft: 12 } : { marginLeft: 16 },
          !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.rowLabel, danger && { color: WX.red }]}>{label}</Text>
          {sub ? <Text style={styles.rowSub}>{sub}</Text> : null}
        </View>
        {value ? <Text style={styles.rowValue} numberOfLines={1}>{value}</Text> : null}
        {onPress ? <Ionicons name="chevron-forward" size={17} color="#C7C7CC" /> : null}
      </View>
    </View>
  );
  if (!onPress) return body;
  return (
    <Press onPress={onPress} hitSlop={2}>
      {body}
    </Press>
  );
}

/** 设置（按 wechat-clone-v2 / 微信设置骨架重写）：灰底 + 白色分组平铺列表 */
export function SettingsScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user, logout } = useAuth();

  const [notifyOn, setNotifyOn] = useState(false);
  const [keepAlive, setKeepAlive] = useState({ running: false, ws: false, batteryOk: true });
  const [showPassword, setShowPassword] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changing, setChanging] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getNotificationPermission()
        .then((ok) => setNotifyOn(ok))
        .catch(() => undefined);
      const st = getKeepAliveServiceStatus();
      setKeepAlive({ running: st.running, ws: st.ws, batteryOk: isIgnoringBatteryOptimizations() });
    }, []),
  );

  const onKeepAlivePress = () => {
    if (Platform.OS === 'web') {
      toast.show('网页端无需后台保活');
      return;
    }
    Alert.alert(
      '后台保活设置',
      '允许 EchoChat 忽略电池优化，并在自启动管理里放行，可避免国产系统在后台冻结消息连接。',
      [
        { text: '忽略电池优化', onPress: () => void requestIgnoreBatteryOptimizations() },
        { text: '自启动设置', onPress: () => void openAutoStartSettings() },
        { text: '取消', style: 'cancel' },
      ],
    );
  };

  const onNotificationPress = async () => {
    if (Platform.OS === 'web') {
      toast.show('网页端请在浏览器地址栏的网站设置里允许通知');
      return;
    }
    if (notifyOn) {
      openNotificationSettings();
      return;
    }
    const ok = await ensureNotificationPermission(true);
    setNotifyOn(ok);
    if (ok) {
      registerPushDevice().catch(() => undefined);
      toast.show('已开启消息通知');
    } else {
      toast.show('未获得通知权限，请在系统设置中开启');
      openNotificationSettings();
    }
  };

  const changePassword = async () => {
    if (!oldPassword || !newPassword) return toast.show('请填写原密码与新密码');
    if (newPassword.length < 6) return toast.show('新密码至少 6 位');
    setChanging(true);
    try {
      await Api.changePassword(oldPassword, newPassword);
      setOldPassword('');
      setNewPassword('');
      setShowPassword(false);
      toast.show('密码已更新');
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '修改失败');
    } finally {
      setChanging(false);
    }
  };

  const confirmLogout = () => {
    const doLogout = async () => {
      await logout();
      toast.show('已退出登录');
      navigation.goBack();
    };
    if (Platform.OS === 'web') {
      if ((globalThis as any).confirm?.('确定要退出当前账号吗？')) doLogout();
      return;
    }
    Alert.alert('退出登录', '确定要退出当前账号吗？', [
      { text: '取消', style: 'cancel' },
      { text: '退出', style: 'destructive', onPress: doLogout },
    ]);
  };

  return (
    <View style={styles.root}>
      <Backdrop />
      <View style={[styles.nav, { paddingTop: insets.top }]}>
        <View style={styles.navRow}>
          <Press onPress={() => navigation.goBack()} hitSlop={10}>
            <Ionicons name="chevron-back" size={24} color={WX.text} />
          </Press>
          <Text style={styles.navTitle}>设置</Text>
          <View style={{ width: 24 }} />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* 账号与安全 */}
        <View style={styles.section}>
          {user ? (
            <>
              <Row
                icon="person-outline"
                color="#2782D7"
                label="个人资料"
                sub={`${user.nickname || user.username} · @${user.username}`}
                onPress={() => navigation.navigate('EditProfile')}
              />
              <Row
                icon="mail-outline"
                color="#2782D7"
                label="绑定邮箱"
                sub={user.email ? user.email : '未绑定，可用于验证码登录'}
                onPress={() => navigation.navigate('BindEmail')}
              />
              <Row
                icon="key-outline"
                color="#F59E0B"
                label="修改登录密码"
                sub={getToken() ? '修改后其它设备需要重新登录' : '登录后才能修改'}
                onPress={() => {
                  if (!getToken()) {
                    navigation.navigate('Login');
                    return;
                  }
                  setShowPassword((v) => !v);
                }}
                last={!showPassword}
              />
              {showPassword ? (
                <View style={styles.passwordBox}>
                  <Field label="原密码" value={oldPassword} onChangeText={setOldPassword} placeholder="当前使用的密码" secure />
                  <Field label="新密码" value={newPassword} onChangeText={setNewPassword} placeholder="至少 6 位" secure />
                  <Btn label="保存新密码" variant="soft" onPress={changePassword} loading={changing} />
                </View>
              ) : null}
            </>
          ) : (
            <Row
              icon="log-in-outline"
              color={WX.green}
              label="登录 / 注册"
              sub="登录后同步消息、联系人与余额"
              onPress={() => navigation.navigate('Login')}
            />
          )}
        </View>

        <View style={styles.gap} />

        {/* 通用 */}
        <View style={styles.section}>
          <Row
            icon="notifications-outline"
            color="#07C160"
            label="新消息通知"
            sub="私信、群聊消息在后台时通过系统通知提醒"
            value={Platform.OS === 'web' ? '浏览器通知' : notifyOn ? '已开启' : '未开启'}
            onPress={onNotificationPress}
          />
          <Row
            icon="battery-charging-outline"
            color="#0891B2"
            label="后台保持连接"
            sub="原生前台服务维持消息实时连接；国产系统建议设置电池白名单/自启动"
            value={
              Platform.OS === 'web'
                ? '网页端无需'
                : keepAlive.running
                  ? keepAlive.batteryOk
                    ? keepAlive.ws
                      ? '运行中'
                      : '连接中'
                    : '电池未放行'
                  : '未运行'
            }
            onPress={onKeepAlivePress}
          />
          {Platform.OS === 'android' ? (
            <Row
              icon="call-outline"
              color="#07C160"
              label="来电全屏通知"
              sub="锁屏/后台来电时直接弹出接听界面（Android 14+ 需允许全屏通知）"
              onPress={() => void openFullScreenIntentSettings()}
            />
          ) : null}
          <Row icon="wallet-outline" color="#07C160" label="余额与充值" sub="余额与充值记录" onPress={() => navigation.navigate('Recharge')} />
          <Row icon="location-outline" color="#F97316" label="收货地址" sub="礼物收货地址管理" onPress={() => navigation.navigate('Addresses')} />
          <Row icon="headset-outline" color="#2782D7" label="联系客服" onPress={() => navigation.navigate('ServiceSessions')} />
          <Row icon="file-tray-full-outline" color="#0891B2" label="存储空间" sub="缓存、安装包与自动清理" onPress={() => navigation.navigate('Storage')} last />
        </View>

        <View style={styles.gap} />

        {/* 隐私与安全 */}
        <View style={styles.section}>
          <Row icon="shield-checkmark-outline" color="#059669" label="安全中心" onPress={() => navigation.navigate('Security')} />
          <Row icon="chatbox-ellipses-outline" color="#EA580C" label="意见反馈" onPress={() => navigation.navigate('Feedback')} last />
        </View>

        <View style={styles.gap} />

        {/* 关于 */}
        <View style={styles.section}>
          <Row icon="document-text-outline" color="#64748B" label="用户协议" onPress={() => navigation.navigate('Legal', { doc: 'terms' })} />
          <Row icon="lock-closed-outline" color="#64748B" label="隐私政策" onPress={() => navigation.navigate('Legal', { doc: 'privacy' })} />
          <Row
            icon="information-circle-outline"
            color="#64748B"
            label="关于 EchoChat"
            value={`v${currentVersionName()}`}
            onPress={() => navigation.navigate('Legal', { doc: 'about' })}
            last
          />
        </View>

        <View style={styles.gap} />

        <View style={[styles.section, { padding: 14 }]}>
          <UpdatePanel />
        </View>

        {user ? (
          <>
            <View style={styles.gap} />
            <View style={styles.section}>
              <Row icon="power-outline" color={WX.red} label="退出登录" onPress={confirmLogout} last danger />
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  nav: { backgroundColor: WX.header, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
  navRow: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  navTitle: { fontSize: 17, fontWeight: '600', color: WX.text },
  section: { backgroundColor: WX.white },
  gap: { height: 10, backgroundColor: WX.bg },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, backgroundColor: WX.white },
  iconWrap: { width: 32, height: 32, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingRight: 14, minHeight: 56, paddingVertical: 8 },
  rowLabel: { fontSize: 16.5, color: WX.text },
  rowSub: { fontSize: 12, color: WX.sub, marginTop: 3 },
  rowValue: { fontSize: 13, color: WX.sub, marginRight: 6, maxWidth: 150 },
  passwordBox: { paddingHorizontal: 16, paddingBottom: 12, paddingTop: 4, gap: 8 },
});
