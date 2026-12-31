import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop, Press, useToast } from '../../shared/components/ui';
import { RootStackParamList } from '../../shared/navigation';
import { useTheme } from '../../shared/theme/theme-mode';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type IconName = keyof typeof Ionicons.glyphMap;

/** 发现页（微信风）：朋友圈 / 扫一扫 / 群聊 / 添加朋友 */
export function DiscoverScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const { t } = useTheme();
  const toast = useToast();

  const rows: { key: string; label: string; sub?: string; icon: IconName; bg: string; go: () => void }[] = [
    { key: 'moments', label: '朋友圈', sub: '即将上线', icon: 'images', bg: '#f59e0b', go: () => toast.show('朋友圈即将上线，敬请期待') },
    { key: 'scan', label: '扫一扫', sub: '扫二维码 / 群聊码', icon: 'scan', bg: '#10aeff', go: () => navigation.navigate('QrScan') },
    { key: 'groups', label: '群聊', sub: '我的群聊与加入群聊', icon: 'people', bg: '#07c160', go: () => navigation.navigate('ChatGroups') },
    { key: 'add', label: '添加朋友', sub: '搜索账号 / 扫一扫', icon: 'person-add', bg: '#fa9d3b', go: () => navigation.navigate('AddFriend') },
  ];

  return (
    <View style={[styles.root, { backgroundColor: t.bg }]}>
      <Backdrop />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 90 }} showsVerticalScrollIndicator={false}>
        <View style={{ paddingTop: insets.top + 10 }}>
          <Text style={[styles.pageTitle, { color: t.text }]}>发现</Text>
          <View style={[styles.card, { backgroundColor: t.card, borderColor: t.line }]}>
            {rows.map((row, index) => (
              <Press key={row.key} onPress={row.go}>
                <View
                  style={[
                    styles.row,
                    index < rows.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line },
                  ]}
                >
                  <View style={[styles.icon, { backgroundColor: row.bg }]}>
                    <Ionicons name={row.icon} size={17} color="#fff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.label, { color: t.text }]}>{row.label}</Text>
                    {row.sub ? <Text style={[styles.sub, { color: t.faint }]}>{row.sub}</Text> : null}
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={t.faint} />
                </View>
              </Press>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  pageTitle: { fontSize: 22, fontWeight: '700', paddingHorizontal: 16, height: 44, lineHeight: 40 },
  card: { marginHorizontal: 12, marginTop: 8, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, gap: 12 },
  icon: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 15, fontWeight: '500' },
  sub: { fontSize: 11.5, marginTop: 2 },
});
