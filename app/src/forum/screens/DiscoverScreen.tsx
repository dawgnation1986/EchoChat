import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Backdrop, Press } from '../../shared/components/ui';
import { RootStackParamList } from '../../shared/navigation';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type IconName = keyof typeof Ionicons.glyphMap;
type Row = { key: string; label: string; icon: IconName; color: string; sub?: string; go: () => void };

const WX = { text: '#111111', sub: '#999999', line: '#E5E5E5', bg: '#EDEDED', white: '#FFFFFF', header: '#F7F7F7' };

/** 发现页（按 zero19124/wechat-clone-v2 的发现页骨架全部保留：朋友圈/视频号/直播/扫一扫/摇一摇/看一看/搜一搜/附近/礼物商城/游戏/小程序） */
export function DiscoverScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const coming = (title: string, icon: IconName, desc?: string) => navigation.navigate('Coming', { title, icon, desc });

  const groups: { key: string; rows: Row[] }[] = [
    {
      key: 'g1',
      rows: [
        { key: 'moments', label: '朋友圈', icon: 'images', color: '#F59E0B', go: () => navigation.navigate('Moments', { from: 'Discover' }) },
      ],
    },
    {
      key: 'g2',
      rows: [
        { key: 'channels', label: '视频号', icon: 'play-circle', color: '#F97316', sub: '即将上线', go: () => coming('视频号', 'play-circle') },
        { key: 'live', label: '直播', icon: 'videocam', color: '#EF4444', sub: '即将上线', go: () => coming('直播', 'videocam') },
      ],
    },
    {
      key: 'g3',
      rows: [
        { key: 'scan', label: '扫一扫', icon: 'scan', color: '#2782D7', sub: '扫身份码 / 群二维码', go: () => navigation.navigate('QrScan') },
        { key: 'shake', label: '摇一摇', icon: 'phone-portrait', color: '#2782D7', sub: '即将上线', go: () => coming('摇一摇', 'phone-portrait') },
        { key: 'stories', label: '看一看', icon: 'newspaper', color: '#EF4444', sub: '即将上线', go: () => coming('看一看', 'newspaper') },
        { key: 'search', label: '搜一搜', icon: 'search', color: '#F59E0B', sub: '即将上线', go: () => coming('搜一搜', 'search') },
      ],
    },
    {
      key: 'g4',
      rows: [
        { key: 'nearby', label: '附近', icon: 'location', color: '#2782D7', sub: '即将上线', go: () => coming('附近', 'location') },
        { key: 'giftmall', label: '礼物商城', icon: 'gift', color: '#FA5151', sub: '红包礼物 · 好友互送', go: () => navigation.navigate('GiftMall') },
        { key: 'games', label: '游戏', icon: 'game-controller', color: '#7C3AED', sub: '即将上线', go: () => coming('游戏', 'game-controller') },
        { key: 'miniprogram', label: '小程序', icon: 'apps', color: '#07C160', sub: '即将上线', go: () => coming('小程序', 'apps') },
      ],
    },
    {
      key: 'g5',
      rows: [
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
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 84, paddingTop: 8 }} showsVerticalScrollIndicator={false}>
        {groups.map((group) => (
          <View key={group.key} style={{ marginBottom: 8 }}>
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
