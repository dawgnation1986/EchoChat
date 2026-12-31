import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop, Press, useToast } from '../../shared/components/ui';
import { RootStackParamList } from '../../shared/navigation';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type IconName = keyof typeof Ionicons.glyphMap;

const WX = {
  text: '#111111',
  sub: '#999999',
  line: '#E5E5E5',
  bg: '#EDEDED',
  white: '#FFFFFF',
  header: '#F7F7F7',
};

/** 发现页（按 wechat-clone-v2 的微信布局）：白色分组列表 + 灰色间隔 */
export function DiscoverScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();

  const groups: { key: string; rows: { key: string; label: string; icon: IconName; color: string; sub?: string; go: () => void }[] }[] = [
    {
      key: 'moments',
      rows: [
        {
          key: 'moments',
          label: '朋友圈',
          icon: 'images',
          color: '#F59E0B',
          sub: '即将上线',
          go: () => toast.show('朋友圈即将上线，敬请期待'),
        },
      ],
    },
    {
      key: 'scan',
      rows: [
        { key: 'scan', label: '扫一扫', icon: 'scan', color: '#2782D7', sub: '扫身份码 / 群二维码', go: () => navigation.navigate('QrScan') },
        { key: 'groups', label: '群聊', icon: 'chatbubbles', color: '#07C160', sub: '我的群聊与加入群聊', go: () => navigation.navigate('ChatGroups') },
        { key: 'add', label: '添加朋友', icon: 'person-add', color: '#FA9D3B', sub: '搜索账号 / 扫一扫', go: () => navigation.navigate('AddFriend') },
      ],
    },
  ];

  return (
    <View style={[styles.root, { backgroundColor: WX.bg }]}>
      <Backdrop />
      <View style={[styles.header, { paddingTop: insets.top }]}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }} />
          <Text style={styles.headerTitle}>发现</Text>
          <View style={{ flex: 1 }} />
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 84 }} showsVerticalScrollIndicator={false}>
        {groups.map((group) => (
          <View key={group.key} style={{ marginTop: group.key === 'moments' ? 8 : 8 }}>
            <View style={{ backgroundColor: WX.white }}>
              {group.rows.map((row, index) => (
                <Press key={row.key} onPress={row.go}>
                  <View style={styles.row}>
                    <View style={[styles.iconWrap, { backgroundColor: `${row.color}18` }]}>
                      <Ionicons name={row.icon} size={21} color={row.color} />
                    </View>
                    <View
                      style={[
                        styles.rowBody,
                        index < group.rows.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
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
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { backgroundColor: WX.header, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
  headerRow: { height: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 },
  headerTitle: { fontSize: 17, fontWeight: '600', color: '#111111' },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, backgroundColor: WX.white },
  iconWrap: { width: 32, height: 32, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  rowBody: { flex: 1, flexDirection: 'row', alignItems: 'center', marginLeft: 12, paddingRight: 14, height: 56 },
  rowLabel: { fontSize: 16.5, color: WX.text, flex: 1 },
  rowSub: { fontSize: 12.5, color: WX.sub, marginRight: 8 },
});
