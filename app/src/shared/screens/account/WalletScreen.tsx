import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Backdrop, Press, useToast } from '../../components/ui';
import { RootStackParamList } from '../../navigation';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type IconName = keyof typeof Ionicons.glyphMap;

const WX = { text: '#111111', sub: '#999999', line: '#E5E5E5', bg: '#EDEDED', white: '#FFFFFF' };

/** 服务/钱包（按参考项目 wallet 页面骨架）：余额卡片 + 常用服务 */
export function WalletScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user, applyUser } = useAuth();

  useFocusEffect(
    useCallback(() => {
      if (!user) return undefined;
      let alive = true;
      Api.me().then((d) => { if (alive) applyUser(d.user); }).catch(() => undefined);
      return () => { alive = false; };
    }, [user?.id, applyUser]),
  );

  const grid: { key: string; label: string; icon: IconName; color: string; go: () => void }[] = [
    { key: 'recharge', label: '充值', icon: 'add-circle-outline', color: '#07C160', go: () => navigation.navigate('Recharge') },
    { key: 'pay', label: '收付款', icon: 'qr-code-outline', color: '#2782D7', go: () => toast.show('收付款即将上线') },
    { key: 'bank', label: '银行卡', icon: 'card-outline', color: '#F59E0B', go: () => toast.show('银行卡管理即将上线') },
    { key: 'bill', label: '账单', icon: 'receipt-outline', color: '#7C3AED', go: () => toast.show('账单明细即将上线') },
  ];

  const rows: { key: string; label: string; icon: IconName; color: string; go: () => void }[] = [
    { key: 'paypw', label: '支付设置', icon: 'shield-checkmark-outline', color: '#059669', go: () => (user ? navigation.navigate('Security') : navigation.navigate('Login')) },
    { key: 'gift', label: '礼物记录', icon: 'gift-outline', color: '#EA580C', go: () => toast.show('礼物记录即将上线') },
    { key: 'service', label: '联系客服', icon: 'headset-outline', color: '#2782D7', go: () => navigation.navigate('ServiceSessions') },
  ];

  return (
    <View style={styles.root}>
      <Backdrop />
      <View style={[styles.nav, { paddingTop: insets.top }]}>
        <View style={styles.navRow}>
          <Press onPress={() => navigation.goBack()} hitSlop={10}>
            <Ionicons name="chevron-back" size={24} color={WX.text} />
          </Press>
          <Text style={styles.navTitle}>服务</Text>
          <View style={{ width: 24 }} />
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }} showsVerticalScrollIndicator={false}>
        <View style={styles.balanceCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.balanceLabel}>余额</Text>
            <Text style={styles.balanceValue}>￥{Number(user?.balance ?? 0).toFixed(2)}</Text>
            <Text style={styles.balanceHint}>可用于发红包、送礼物等站内消费</Text>
          </View>
          <Press onPress={() => (user ? navigation.navigate('Recharge') : navigation.navigate('Login'))}>
            <View style={styles.rechargeBtn}>
              <Text style={styles.rechargeText}>充值</Text>
            </View>
          </Press>
        </View>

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
            <Press key={row.key} onPress={() => (user ? row.go() : navigation.navigate('Login'))}>
              <View style={styles.row}>
                <View style={[styles.rowIcon, { backgroundColor: `${row.color}14` }]}>
                  <Ionicons name={row.icon} size={20} color={row.color} />
                </View>
                <View
                  style={[
                    styles.rowBody,
                    index < rows.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
                  ]}
                >
                  <Text style={styles.rowLabel}>{row.label}</Text>
                  <Ionicons name="chevron-forward" size={17} color="#C7C7CC" />
                </View>
              </View>
            </Press>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  nav: { backgroundColor: '#F7F7F7', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
  navRow: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  navTitle: { fontSize: 17, fontWeight: '600', color: WX.text },
  balanceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 12,
    padding: 18,
    borderRadius: 12,
    backgroundColor: WX.white,
  },
  balanceLabel: { fontSize: 13, color: WX.sub },
  balanceValue: { fontSize: 30, fontWeight: '700', color: WX.text, marginTop: 4 },
  balanceHint: { fontSize: 12, color: WX.sub, marginTop: 6 },
  rechargeBtn: { height: 36, paddingHorizontal: 18, borderRadius: 18, backgroundColor: '#07C160', alignItems: 'center', justifyContent: 'center' },
  rechargeText: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '600' },
  grid: { flexDirection: 'row', backgroundColor: WX.white, paddingVertical: 16, paddingHorizontal: 6 },
  gridItem: { flex: 1, alignItems: 'center', gap: 6 },
  gridIcon: { width: 46, height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  gridLabel: { fontSize: 12.5, color: '#555555' },
  gap: { height: 10, backgroundColor: WX.bg },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, backgroundColor: WX.white },
  rowIcon: { width: 32, height: 32, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', marginLeft: 12, paddingRight: 14, height: 56 },
  rowLabel: { flex: 1, fontSize: 16.5, color: WX.text },
});
