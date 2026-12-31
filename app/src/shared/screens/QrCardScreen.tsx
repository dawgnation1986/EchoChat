import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '../lib/auth';
import { userQr } from '../lib/qr';
import { RootStackParamList } from '../navigation';
import { Avatar, Press, useToast } from '../components/ui';
import { QrCode } from '../components/qr-code';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const WX = {
  text: '#111111',
  sub: '#999999',
  line: '#E5E5E5',
  link: '#576B95',
  bg: '#FFFFFF',
};

/** 我的二维码（按 wechat-clone-v2 的 my-qrcode 页面骨架与样式重写）：整页白底名片 + 大头像/昵称/ID + 大二维码 + 底部操作 */
export function QrCardScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();

  if (!user) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.nav}>
          <Press onPress={() => navigation.goBack()} hitSlop={10}>
            <Ionicons name="chevron-back" size={24} color={WX.text} />
          </Press>
          <Text style={styles.navTitle}>我的二维码</Text>
          <View style={{ width: 24 }} />
        </View>
        <View style={styles.empty}>
          <Text style={styles.emptyText}>登录后展示你的二维码名片</Text>
          <Press onPress={() => navigation.navigate('Login')}>
            <View style={styles.loginBtn}>
              <Text style={styles.loginBtnText}>去登录</Text>
            </View>
          </Press>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={[styles.nav, { paddingTop: insets.top }]}>
        <View style={styles.navRow}>
          <Press onPress={() => navigation.goBack()} hitSlop={10}>
            <Ionicons name="chevron-back" size={24} color={WX.text} />
          </Press>
          <Text style={styles.navTitle}>我的二维码</Text>
          <View style={{ width: 24 }} />
        </View>
      </View>

      <ScrollView contentContainerStyle={{ flexGrow: 1 }} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <View style={styles.headRow}>
            <Avatar uri={user.avatar} name={user.nickname || user.username} size={56} />
            <View style={{ flex: 1, marginLeft: 20 }}>
              <Text style={styles.name} numberOfLines={1}>
                {user.nickname || user.username}
              </Text>
              <Text style={styles.idLine} numberOfLines={1}>
                EchoChat ID: {user.username}
              </Text>
              <Text style={styles.region} numberOfLines={1}>
                {user.bio || '这个人很酷，还没有写简介'}
              </Text>
            </View>
          </View>

          <View style={styles.qrWrap}>
            <QrCode value={userQr(user.id)} size={224} color="#111111" background="#FFFFFF" />
          </View>

          <Text style={styles.tip}>扫一扫上面的二维码，加我为好友</Text>
        </View>

        <View style={[styles.actions, { paddingBottom: insets.bottom + 20 }]}>
          <Press onPress={() => navigation.navigate('QrScan')} hitSlop={8}>
            <Text style={styles.actionText}>扫一扫</Text>
          </Press>
          <Press onPress={() => toast.show('保存图片功能即将上线')} hitSlop={8}>
            <Text style={styles.actionText}>保存图片</Text>
          </Press>
          <Press onPress={() => toast.show('更多二维码样式即将上线')} hitSlop={8}>
            <Text style={styles.actionText}>更换样式</Text>
          </Press>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  nav: { backgroundColor: '#FFFFFF' },
  navRow: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  navTitle: { fontSize: 17, fontWeight: '600', color: WX.text },
  card: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 12,
    paddingVertical: 48,
    alignItems: 'center',
  },
  headRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 28, alignSelf: 'stretch' },
  name: { fontSize: 20, fontWeight: '600', color: WX.text },
  idLine: { fontSize: 13.5, color: WX.sub, marginTop: 4 },
  region: { fontSize: 12.5, color: WX.sub, marginTop: 4 },
  qrWrap: { marginTop: 30, padding: 6, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  tip: { marginTop: 18, fontSize: 12.5, color: WX.sub },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 32,
    paddingTop: 24,
    marginTop: 4,
    backgroundColor: '#FFFFFF',
  },
  actionText: { fontSize: 15.5, color: WX.link },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  emptyText: { fontSize: 14, color: WX.sub },
  loginBtn: { paddingHorizontal: 28, height: 40, borderRadius: 8, backgroundColor: '#07C160', alignItems: 'center', justifyContent: 'center' },
  loginBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
