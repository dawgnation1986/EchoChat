import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, Backdrop, Press, useToast } from '../../shared/components/ui';
import { useAuth } from '../../shared/lib/auth';
import { RootStackParamList } from '../../shared/navigation';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const WX = { text: '#111111', sub: '#999999', line: '#E5E5E5', bg: '#EDEDED', white: '#FFFFFF' };

/** 朋友圈（按参考项目 moments 页面骨架）：封面 + 头像昵称 + 动态列表（后端动态功能待接） */
export function MomentsScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();

  return (
    <View style={styles.root}>
      <Backdrop />
      <View style={[styles.nav, { paddingTop: insets.top, backgroundColor: '#4B5563' }]}>
        <View style={styles.navRow}>
          <Press onPress={() => navigation.goBack()} hitSlop={10}>
            <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
          </Press>
          <Text style={[styles.navTitle, { color: '#FFFFFF' }]}>朋友圈</Text>
          <Press onPress={() => toast.show('发朋友圈即将上线')} hitSlop={10}>
            <Ionicons name="camera-outline" size={23} color="#FFFFFF" />
          </Press>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }} showsVerticalScrollIndicator={false}>
        <View style={styles.cover}>
          <View style={styles.coverGlow} />
        </View>
        <View style={styles.meRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.meName}>{user?.nickname || '未登录'}</Text>
            <Text style={styles.meSign}>{user?.bio || '这个人很懒，什么也没留下'}</Text>
          </View>
          <View style={styles.avatarWrap}>
            <Avatar uri={user?.avatar} name={user?.nickname || '我'} size={64} />
          </View>
        </View>

        <View style={[styles.emptyBox, { backgroundColor: WX.white }]}>
          <Ionicons name="images-outline" size={44} color="#C7C7CC" />
          <Text style={styles.emptyTitle}>朋友圈还没有动态</Text>
          <Text style={styles.emptyDesc}>后端动态功能接入后，好友动态会展示在这里</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  nav: {},
  navRow: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  navTitle: { fontSize: 17, fontWeight: '600' },
  cover: { height: 190, backgroundColor: '#6B7280', overflow: 'hidden' },
  coverGlow: { position: 'absolute', right: -60, top: -80, width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(255,255,255,0.12)' },
  meRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: -32, paddingHorizontal: 16, paddingBottom: 14, backgroundColor: WX.white },
  meName: { fontSize: 18, fontWeight: '600', color: WX.text },
  meSign: { fontSize: 13, color: WX.sub, marginTop: 4 },
  avatarWrap: { borderWidth: 3, borderColor: WX.white, borderRadius: 8, marginLeft: 12 },
  emptyBox: { marginTop: 10, paddingVertical: 54, alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: 15, color: '#555555', marginTop: 4 },
  emptyDesc: { fontSize: 12.5, color: WX.sub },
});
