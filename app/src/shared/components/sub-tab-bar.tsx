import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBadges } from '../lib/badges';
import { Press } from './ui';

export type SubTabKey = 'Messages' | 'Contacts' | 'Discover' | 'Profile';

const TABS: { key: SubTabKey; label: string; icon: keyof typeof Ionicons.glyphMap; active: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'Messages', label: '消息', icon: 'chatbubble-ellipses-outline', active: 'chatbubble-ellipses' },
  { key: 'Contacts', label: '联系人', icon: 'people-outline', active: 'people' },
  { key: 'Discover', label: '发现', icon: 'compass-outline', active: 'compass' },
  { key: 'Profile', label: '我', icon: 'person-outline', active: 'person' },
];

/**
 * 二级/长页面保留的底栏（微信风，和主 TabBar 一致）：
 * 用于朋友圈、礼物商城等从「发现」进入的页面，避免内容变长或进入二级页后底栏消失。
 */
export function SubTabBar({ active }: { active?: SubTabKey }) {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const badges = useBadges();

  const go = (key: SubTabKey) => {
    try {
      navigation.navigate('Tabs', { screen: key });
    } catch {
      // 非导航环境忽略
    }
  };

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {TABS.map((tab) => {
        const focused = active === tab.key;
        const badgeCount = tab.key === 'Messages' ? badges.messages : tab.key === 'Contacts' ? badges.contacts : 0;
        return (
          <Press key={tab.key} onPress={() => go(tab.key)} style={styles.item}>
            <View style={{ position: 'relative' }}>
              <Ionicons name={tab.key === active ? tab.active : tab.icon} size={23} color={focused ? '#07C160' : '#7A7A7A'} />
              {badgeCount > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{badgeCount > 99 ? '99+' : badgeCount}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.label, focused && styles.labelOn]}>{tab.label}</Text>
          </Press>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#F7F7F7',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#D9D9D9',
    paddingTop: 6,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 2, paddingBottom: 2 },
  label: { fontSize: 11, fontWeight: '500', color: '#7A7A7A' },
  labelOn: { fontWeight: '600', color: '#07C160' },
  badge: {
    position: 'absolute',
    top: -5,
    right: -16,
    minWidth: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: '#FA5151',
    borderWidth: 1.5,
    borderColor: '#F7F7F7',
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700', lineHeight: 12 },
});
