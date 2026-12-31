import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Press } from '../components/ui';
import { RootStackParamList } from '../navigation';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type R = RouteProp<RootStackParamList, 'Coming'>;

/** 参考项目里有、后端暂未接入的页面统一占位（视频号/直播/摇一摇/看一看/搜一搜/附近/游戏/小程序/收藏/表情等） */
export function ComingScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<R>();
  const insets = useSafeAreaInsets();
  const title = route.params?.title || '即将上线';
  const icon = (route.params?.icon || 'sparkles-outline') as keyof typeof Ionicons.glyphMap;
  const desc = route.params?.desc || '该功能正在接入中，敬请期待';

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.nav}>
        <Press onPress={() => navigation.goBack()} hitSlop={10}>
          <Ionicons name="chevron-back" size={24} color="#111111" />
        </Press>
        <Text style={styles.navTitle}>{title}</Text>
        <View style={{ width: 24 }} />
      </View>
      <View style={styles.body}>
        <View style={styles.iconWrap}>
          <Ionicons name={icon} size={40} color="#07C160" />
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.desc}>{desc}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#EDEDED' },
  nav: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, backgroundColor: '#F7F7F7', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E5E5E5' },
  navTitle: { fontSize: 17, fontWeight: '600', color: '#111111' },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 80 },
  iconWrap: { width: 84, height: 84, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 17, fontWeight: '600', color: '#111111', marginTop: 16 },
  desc: { fontSize: 13.5, color: '#999999', marginTop: 8 },
});
