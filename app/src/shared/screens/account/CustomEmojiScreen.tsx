import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  addCustomEmoji,
  clearCustomEmojis,
  CustomEmoji,
  getCustomEmojis,
  loadCustomEmojis,
  removeCustomEmoji,
  subscribeCustomEmojis,
} from '../../lib/emoji';
import { useAuth } from '../../lib/auth';
import { pickImages, uploadImageAsset } from '../../lib/upload';
import { RootStackParamList } from '../../navigation';
import { Backdrop, Press, TopBar, useToast } from '../../components/ui';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const WX = { text: '#111111', sub: '#999999', line: '#E5E5E5', bg: '#EDEDED', white: '#FFFFFF', green: '#07C160', red: '#FA5151' };

/** 我的表情（微信风格）：网格展示自定义表情，支持从相册添加、整理模式删除、清空 */
export function CustomEmojiScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();
  const [list, setList] = useState<CustomEmoji[]>(getCustomEmojis());
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);

  const refresh = useCallback(() => setList([...getCustomEmojis()]), []);

  useEffect(() => {
    loadCustomEmojis().then(refresh).catch(() => undefined);
    const off = subscribeCustomEmojis(refresh);
    return off;
  }, [refresh]);

  const add = async () => {
    if (!user) {
      navigation.navigate('Login');
      return;
    }
    if (adding) return;
    if (list.length >= 100) return toast.show('自定义表情最多 100 个');
    try {
      const assets = await pickImages(1);
      if (!assets.length) return;
      setAdding(true);
      const uploaded = await uploadImageAsset(assets[0]);
      if (uploaded?.path && uploaded.url) {
        await addCustomEmoji(uploaded.path, uploaded.url);
        toast.show('已添加到我的表情');
      } else {
        toast.show('上传失败，请重试');
      }
    } catch (error: any) {
      toast.show(error?.message || '添加表情失败');
    } finally {
      setAdding(false);
    }
  };

  const removeOne = (item: CustomEmoji) => {
    const doRemove = async () => {
      await removeCustomEmoji(item.id);
      toast.show('已删除该表情');
    };
    if (Platform.OS === 'web') {
      if ((globalThis as any).confirm?.('确定删除这个表情吗？')) doRemove();
      return;
    }
    Alert.alert('删除表情', '确定删除这个表情吗？', [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: doRemove },
    ]);
  };

  const clearAll = () => {
    const run = async () => {
      await clearCustomEmojis();
      setEditing(false);
      toast.show('已清空自定义表情');
    };
    if (Platform.OS === 'web') {
      if ((globalThis as any).confirm?.('确定清空全部自定义表情吗？')) run();
      return;
    }
    Alert.alert('清空表情', '确定清空全部自定义表情吗？', [
      { text: '取消', style: 'cancel' },
      { text: '清空', style: 'destructive', onPress: run },
    ]);
  };

  return (
    <View style={styles.root}>
      <Backdrop />
      <TopBar
        title="我的表情"
        onBack={() => navigation.goBack()}
        right={
          list.length > 0 ? (
            <Press onPress={() => setEditing((v) => !v)} hitSlop={8}>
              <Text style={styles.topAction}>{editing ? '完成' : '整理'}</Text>
            </Press>
          ) : null
        }
      />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} showsVerticalScrollIndicator={false}>
        <View style={styles.gap} />
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>自定义表情</Text>
          <Text style={styles.sectionSub}>从相册添加图片作为表情，在聊天表情面板「我的表情」里使用</Text>

          {list.length > 0 ? (
            <View style={styles.grid}>
              {list.map((item) => (
                <View key={item.id} style={styles.cell}>
                  <Image source={{ uri: item.url }} style={styles.cellImg} contentFit="contain" />
                  {editing ? (
                    <Press onPress={() => removeOne(item)} style={styles.delBadge} hitSlop={8}>
                      <Ionicons name="close" size={14} color="#FFFFFF" />
                    </Press>
                  ) : null}
                </View>
              ))}
              {!editing ? (
                <Press onPress={add} disabled={adding}>
                  <View style={[styles.cell, styles.addCell]}>
                    {adding ? <ActivityIndicator size="small" color="#999" /> : <Ionicons name="add" size={30} color="#B2B2B2" />}
                  </View>
                </Press>
              ) : null}
            </View>
          ) : (
            <View style={styles.emptyBox}>
              <Ionicons name="happy-outline" size={42} color="#C7C7CC" />
              <Text style={styles.emptyTitle}>还没有自定义表情</Text>
              <Text style={styles.emptyDesc}>点击下方按钮，从相册选一张图片添加为表情</Text>
            </View>
          )}

          {!editing ? (
            <Press onPress={add} disabled={adding}>
              <View style={[styles.addBtn, adding && { opacity: 0.7 }]}>
                {adding ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.addBtnText}>＋ 添加表情</Text>}
              </View>
            </Press>
          ) : (
            <Press onPress={clearAll}>
              <View style={styles.clearBtn}>
                <Text style={styles.clearBtnText}>清空全部自定义表情</Text>
              </View>
            </Press>
          )}
        </View>

        <Text style={styles.tip}>整理模式下点击表情右上角 × 可单个删除；自定义表情保存在本机，最多 100 个</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  topAction: { fontSize: 15.5, color: WX.text, paddingHorizontal: 4 },
  gap: { height: 10, backgroundColor: WX.bg },
  section: { backgroundColor: WX.white, paddingHorizontal: 14, paddingVertical: 16 },
  sectionTitle: { fontSize: 15.5, fontWeight: '600', color: WX.text },
  sectionSub: { fontSize: 12.5, color: WX.sub, marginTop: 4, lineHeight: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 14, gap: 8 },
  cell: {
    width: 74,
    height: 74,
    borderRadius: 8,
    backgroundColor: '#F7F7F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellImg: { width: 64, height: 64, borderRadius: 4 },
  delBadge: {
    position: 'absolute',
    right: -4,
    top: -4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: WX.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addCell: { backgroundColor: '#FFFFFF', borderWidth: 1, borderStyle: 'dashed', borderColor: '#D9D9D9' },
  emptyBox: { alignItems: 'center', paddingVertical: 40, gap: 8 },
  emptyTitle: { fontSize: 14.5, color: '#555555' },
  emptyDesc: { fontSize: 12.5, color: WX.sub },
  addBtn: { marginTop: 18, height: 44, borderRadius: 8, backgroundColor: WX.green, alignItems: 'center', justifyContent: 'center' },
  addBtnText: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '600' },
  clearBtn: { marginTop: 18, height: 44, borderRadius: 8, backgroundColor: '#FFF5F5', borderWidth: StyleSheet.hairlineWidth, borderColor: '#FECACA', alignItems: 'center', justifyContent: 'center' },
  clearBtnText: { color: WX.red, fontSize: 15, fontWeight: '600' },
  tip: { fontSize: 12, color: WX.sub, textAlign: 'center', marginTop: 18, paddingHorizontal: 26, lineHeight: 18 },
});
