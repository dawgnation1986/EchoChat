import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '../lib/auth';
import { userQr } from '../lib/qr';
import { RootStackParamList } from '../navigation';
import { Avatar, Press, TopBar, useToast } from '../components/ui';
import { QrCode } from '../components/qr-code';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const WX = { text: '#111111', sub: '#999999', bg: '#EDEDED', white: '#FFFFFF', line: '#E5E5E5', link: '#576B95' };

/** 我的二维码（微信同款布局）：添加我为朋友卡片 + 二维码 + 扫一扫/换个样式/保存图片 + 面对面收照片文件 / 收红包卡片 */
export function QrCardScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();

  if (!user) {
    return (
      <View style={styles.root}>
        <TopBar title="我的二维码" onBack={() => navigation.goBack()} />
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Ionicons name="qr-code-outline" size={40} color="#07C160" />
          </View>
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
      <TopBar title="我的二维码" onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 10, paddingTop: 10, paddingBottom: insets.bottom + 28 }}
        showsVerticalScrollIndicator={false}
      >
        {/* 主卡片：添加我为朋友 + 个人资料 + 二维码 + 底部操作 */}
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <View style={styles.headLeft}>
              <Ionicons name="person-add" size={18} color="#F59E0B" />
              <Text style={styles.headTitle}>添加我为朋友</Text>
            </View>
            <View style={styles.headRight}>
              <Ionicons name="ellipsis-horizontal" size={19} color="#888888" />
              <Ionicons name="chevron-up" size={18} color="#B2B2B2" />
            </View>
          </View>
          <View style={styles.hairline} />

          <View style={styles.profileRow}>
            <Avatar uri={user.avatar} name={user.nickname || user.username} size={44} />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.nickname} numberOfLines={1}>
                {user.nickname || user.username}
              </Text>
              <Text style={styles.signature} numberOfLines={1}>
                {user.bio || '这个人很懒，还没有留下简介'}
              </Text>
            </View>
          </View>

          <View style={styles.qrWrap}>
            <QrCode value={userQr(user.id)} size={210} color="#000000" background="#FFFFFF" level="H" />
            <View style={styles.qrLogo}>
              <Image source={require('../../../assets/logo-mark.png')} style={styles.qrLogoImg} contentFit="contain" />
            </View>
          </View>

          <Text style={styles.qrTip}>扫二维码，添加我为朋友。</Text>

          <View style={styles.actions}>
            <Press onPress={() => navigation.navigate('QrScan')} hitSlop={8}>
              <Text style={styles.actionText}>扫一扫</Text>
            </Press>
            <View style={styles.actionDivider} />
            <Press onPress={() => toast.show('更多二维码样式即将上线')} hitSlop={8}>
              <Text style={styles.actionText}>换个样式</Text>
            </Press>
            <View style={styles.actionDivider} />
            <Press onPress={() => toast.show('保存图片功能即将上线')} hitSlop={8}>
              <Text style={styles.actionText}>保存图片</Text>
            </Press>
          </View>
        </View>

        {/* 面对面收照片和文件 */}
        <Press onPress={() => toast.show('面对面收照片和文件即将上线')}>
          <View style={styles.rowCard}>
            <View style={[styles.rowIcon, { backgroundColor: '#EEF3FF' }]}>
              <Ionicons name="id-card-outline" size={23} color="#2782D7" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.rowTitle}>面对面收照片和文件</Text>
              <Text style={styles.rowSub}>扫二维码，给我发照片、视频和文件。</Text>
            </View>
            <Ionicons name="chevron-down" size={19} color="#B2B2B2" />
          </View>
        </Press>

        {/* 面对面收红包 */}
        <Press onPress={() => toast.show('面对面收红包即将上线')}>
          <View style={styles.rowCard}>
            <View style={[styles.rowIcon, { backgroundColor: '#FFF1F1' }]}>
              <Ionicons name="gift-outline" size={23} color="#FA5151" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.rowTitle}>面对面收红包</Text>
              <Text style={styles.rowSub}>扫二维码，给我发红包。</Text>
            </View>
            <Ionicons name="ellipsis-horizontal" size={19} color="#888888" style={{ marginRight: 6 }} />
            <Ionicons name="chevron-down" size={19} color="#B2B2B2" />
          </View>
        </Press>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  card: { backgroundColor: WX.white, borderRadius: 10, overflow: 'hidden' },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, height: 52 },
  headLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headTitle: { fontSize: 15.5, color: WX.text },
  headRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hairline: { height: StyleSheet.hairlineWidth, backgroundColor: '#EEEEEE' },
  profileRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 36, paddingTop: 18 },
  nickname: { fontSize: 16.5, fontWeight: '500', color: WX.text },
  signature: { fontSize: 12.5, color: WX.sub, marginTop: 4 },
  qrWrap: { alignSelf: 'center', marginTop: 26, width: 210, height: 210, alignItems: 'center', justifyContent: 'center' },
  qrLogo: {
    position: 'absolute',
    width: 46,
    height: 46,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrLogoImg: { width: 36, height: 36, borderRadius: 6 },
  qrTip: { textAlign: 'center', fontSize: 13, color: WX.sub, marginTop: 26 },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 20, marginTop: 8 },
  actionText: { fontSize: 14.5, color: WX.link },
  actionDivider: { width: StyleSheet.hairlineWidth, height: 13, backgroundColor: '#D0D0D0', marginHorizontal: 16 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: WX.white,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
    marginTop: 10,
  },
  rowIcon: { width: 40, height: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 15.5, color: WX.text, fontWeight: '500' },
  rowSub: { fontSize: 12.5, color: WX.sub, marginTop: 4 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingBottom: 60 },
  emptyIcon: { width: 84, height: 84, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 14, color: WX.sub },
  loginBtn: { paddingHorizontal: 28, height: 40, borderRadius: 8, backgroundColor: '#07C160', alignItems: 'center', justifyContent: 'center' },
  loginBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
