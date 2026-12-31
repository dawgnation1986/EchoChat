import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBalancePrivacy } from '../../lib/balance-privacy';
import { useAuth } from '../../lib/auth';
import { RootStackParamList } from '../../navigation';
import { Backdrop, Press, TopBar } from '../../components/ui';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type IconName = keyof typeof Ionicons.glyphMap;

const WX = { text: '#111111', sub: '#999999', line: '#E5E5E5', bg: '#EDEDED', white: '#FFFFFF', green: '#07C160' };

const protections: { icon: IconName; color: string; title: string; desc: string }[] = [
  { icon: 'shield-checkmark-outline', color: '#059669', title: '支付环境安全检测', desc: '充值前自动检查连接是否加密，并提示只在官方收银台付款' },
  { icon: 'lock-closed-outline', color: '#2782D7', title: '敏感信息保护', desc: '平台不会索要支付密码或短信验证码，余额与流水仅本人可见' },
  { icon: 'document-text-outline', color: '#F59E0B', title: '协议与隐私确认', desc: '充值前需确认《用户协议》和《隐私政策》，云端下发新协议会弹窗提示' },
];

/** 安全中心（微信风平铺分组） */
export function SecurityScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { hideByDefault, setHideByDefault } = useBalancePrivacy();
  const { user } = useAuth();

  return (
    <View style={styles.root}>
      <Backdrop />
      <TopBar title="安全中心" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
        <View style={styles.gap} />
        <View style={styles.section}>
          <View style={styles.row}>
            <View style={[styles.iconWrap, { backgroundColor: '#64748B14' }]}>
              <Ionicons name="eye-off-outline" size={20} color="#64748B" />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.rowLabel}>默认隐藏现金余额</Text>
              <Text style={styles.rowDesc}>开启后余额会先隐藏，需要点眼睛图标才显示</Text>
            </View>
            <Switch
              value={hideByDefault}
              onValueChange={setHideByDefault}
              trackColor={{ false: '#D9D9D9', true: WX.green }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        <View style={styles.gap} />
        <View style={styles.section}>
          <Press onPress={() => navigation.navigate('PayPassword')}>
            <View style={styles.row}>
              <View style={[styles.iconWrap, { backgroundColor: '#2782D714' }]}>
                <Ionicons name="keypad-outline" size={20} color="#2782D7" />
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.rowLabel}>支付密码</Text>
                <Text style={styles.rowDesc}>可设置 6 位数字支付密码，支付前多一道验证</Text>
              </View>
              <Text style={styles.rowValue}>{user?.has_pay_password ? '已设置' : '去设置'}</Text>
              <Ionicons name="chevron-forward" size={17} color="#C7C7CC" />
            </View>
          </Press>
        </View>

        <View style={styles.gap} />
        <View style={styles.section}>
          <Text style={styles.groupLabel}>支付保护</Text>
          {protections.map((item, index) => (
            <View key={item.title}>
              <View style={styles.row}>
                <View style={[styles.iconWrap, { backgroundColor: `${item.color}14` }]}>
                  <Ionicons name={item.icon} size={20} color={item.color} />
                </View>
                <View style={{ flex: 1, marginLeft: 12, paddingVertical: 12 }}>
                  <Text style={styles.rowLabel}>{item.title}</Text>
                  <Text style={styles.rowDesc}>{item.desc}</Text>
                </View>
              </View>
              {index < protections.length - 1 ? <View style={[styles.divider, { marginLeft: 60 }]} /> : null}
            </View>
          ))}
        </View>

        <View style={styles.gap} />
        <View style={styles.section}>
          <Press onPress={() => navigation.navigate('Legal', { doc: 'terms' })}>
            <View style={styles.row}>
              <View style={[styles.iconWrap, { backgroundColor: '#64748B14' }]}>
                <Ionicons name="document-text-outline" size={20} color="#64748B" />
              </View>
              <View style={[styles.rowBody, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line }]}>
                <Text style={styles.rowLabel}>用户协议</Text>
                <Ionicons name="chevron-forward" size={17} color="#C7C7CC" />
              </View>
            </View>
          </Press>
          <Press onPress={() => navigation.navigate('Legal', { doc: 'privacy' })}>
            <View style={styles.row}>
              <View style={[styles.iconWrap, { backgroundColor: '#64748B14' }]}>
                <Ionicons name="shield-checkmark-outline" size={20} color="#64748B" />
              </View>
              <View style={styles.rowBody}>
                <Text style={styles.rowLabel}>隐私政策</Text>
                <Ionicons name="chevron-forward" size={17} color="#C7C7CC" />
              </View>
            </View>
          </Press>
        </View>

        <Text style={styles.tip}>管好余额和密码是账号安全的第一步；发现异常请及时修改密码并联系客服。</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  gap: { height: 10, backgroundColor: WX.bg },
  section: { backgroundColor: WX.white, paddingLeft: 16 },
  groupLabel: { fontSize: 12.5, color: WX.sub, paddingVertical: 10 },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: 14, backgroundColor: WX.white },
  iconWrap: { width: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', marginLeft: 12, minHeight: 54 },
  rowLabel: { fontSize: 16, color: WX.text, flex: 1 },
  rowDesc: { fontSize: 12, color: WX.sub, marginTop: 3, lineHeight: 16 },
  rowValue: { fontSize: 13, color: WX.sub, marginRight: 6 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: WX.line },
  tip: { fontSize: 12, color: WX.sub, textAlign: 'center', paddingHorizontal: 30, marginTop: 22, lineHeight: 18 },
});
