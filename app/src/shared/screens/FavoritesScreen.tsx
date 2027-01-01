import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError, FavoriteItem } from '../lib/api';
import {
  FAVORITE_TYPE_META,
  fmtBytes,
  parseFavoriteImages,
  parseFavoriteJson,
} from '../lib/favorites';
import { RootStackParamList } from '../navigation';
import { Empty, Press, TopBar, useToast } from '../components/ui';
import { ImageViewer } from '../components/image-viewer';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const WX = {
  text: '#111111',
  sub: '#999999',
  link: '#576B95',
  bg: '#EDEDED',
  white: '#FFFFFF',
  line: '#E5E5E5',
  green: '#07C160',
  red: '#FA5151',
};

const FILTERS: { key: string; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'text', label: '文字' },
  { key: 'image', label: '图片' },
  { key: 'file', label: '文件' },
  { key: 'voice', label: '语音' },
  { key: 'qr', label: '二维码' },
];

function previewText(item: FavoriteItem): string {
  switch (item.type) {
    case 'image':
      return `${parseFavoriteImages(item.content).length} 张图片`;
    case 'file': {
      const f = parseFavoriteJson<{ name: string; size: number }>(item.content);
      return `${f.name || item.title}${f.size ? ` · ${fmtBytes(f.size)}` : ''}`;
    }
    case 'voice': {
      const v = parseFavoriteJson<{ duration: number }>(item.content);
      return `语音 ${Number(v.duration || 0)}″`;
    }
    case 'qr':
      return item.content || '二维码';
    default:
      return item.content;
  }
}

/** 我的收藏（微信风）：容量条 + 类型筛选 + 列表 + 详情 / 删除 */
export function FavoritesScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [items, setItems] = useState<FavoriteItem[]>([]);
  const [count, setCount] = useState(0);
  const [usedBytes, setUsedBytes] = useState(0);
  const [maxCount, setMaxCount] = useState(200);
  const [maxMb, setMaxMb] = useState(20);
  const [maxBytes, setMaxBytes] = useState(20 * 1024 * 1024);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [detail, setDetail] = useState<FavoriteItem | null>(null);
  const [viewer, setViewer] = useState('');
  const [deleting, setDeleting] = useState(0);

  const load = useCallback(async () => {
    try {
      const data = await Api.favorites();
      setItems(data.list || []);
      setCount(data.count || 0);
      setUsedBytes(data.used_bytes || 0);
      setMaxCount(data.max_count || 200);
      setMaxMb(data.max_mb || 20);
      setMaxBytes(data.max_bytes || (data.max_mb || 20) * 1024 * 1024);
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '加载收藏失败');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const filtered = useMemo(
    () => (filter === 'all' ? items : items.filter((item) => item.type === filter)),
    [filter, items],
  );

  const ratio = maxBytes > 0 ? Math.min(1, usedBytes / maxBytes) : 0;
  const nearFull = ratio >= 0.9 || count >= maxCount;
  const countRatio = maxCount > 0 ? Math.min(1, count / maxCount) : 0;
  const barPct = Math.round(Math.max(ratio, countRatio) * 100);

  const removeItem = async (item: FavoriteItem) => {
    if (deleting) return;
    setDeleting(item.id);
    try {
      await Api.deleteFavorite(item.id);
      setItems((prev) => prev.filter((v) => v.id !== item.id));
      setCount((prev) => Math.max(0, prev - 1));
      setUsedBytes((prev) => Math.max(0, prev - (item.size_bytes || 0)));
      if (detail?.id === item.id) setDetail(null);
      toast.show('已删除收藏');
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '删除失败');
    } finally {
      setDeleting(0);
    }
  };

  const confirmDelete = (item: FavoriteItem) => {
    if (Platform.OS === 'web') {
      if ((globalThis as any).confirm?.(`删除收藏「${item.title}」？`)) removeItem(item);
      return;
    }
    Alert.alert('删除收藏', `确定删除「${item.title}」吗？`, [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: () => removeItem(item) },
    ]);
  };

  const detailImages = detail && detail.type === 'image' ? parseFavoriteImages(detail.content) : [];
  const detailFile = detail && detail.type === 'file' ? parseFavoriteJson<{ name: string; size: number; url: string }>(detail.content) : {};
  const detailVoice = detail && detail.type === 'voice' ? parseFavoriteJson<{ url: string; path: string; duration: number }>(detail.content) : {};

  return (
    <View style={styles.root}>
      <TopBar title="我的收藏" onBack={() => navigation.goBack()} />
      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={WX.green} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 10, paddingBottom: insets.bottom + 28 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={WX.sub} />}
        >
          {/* 容量卡片 */}
          <View style={styles.capCard}>
            <View style={styles.capHead}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="cloud-outline" size={17} color={WX.green} />
                <Text style={styles.capTitle}>收藏空间</Text>
              </View>
              <Text style={[styles.capCount, nearFull && { color: WX.red }]}>
                {count} / {maxCount} 条
              </Text>
            </View>
            <View style={styles.capTrack}>
              <View
                style={[
                  styles.capFill,
                  { width: `${Math.max(barPct, 2)}%`, backgroundColor: nearFull ? WX.red : WX.green },
                ]}
              />
            </View>
            <View style={styles.capFoot}>
              <Text style={styles.capSub}>
                已用 {fmtBytes(usedBytes)} / {maxMb} MB
              </Text>
              {nearFull ? <Text style={styles.capWarn}>空间或数量即将用尽，请清理不需要的收藏</Text> : null}
            </View>
            <Text style={styles.capHint}>收藏上限由管理员在后台「IM 配置中心 → 收藏」中设置</Text>
          </View>

          {/* 类型筛选 */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {FILTERS.map((f) => {
              const active = filter === f.key;
              const c = f.key === 'all' ? 0 : items.filter((i) => i.type === f.key).length;
              return (
                <Press key={f.key} onPress={() => setFilter(f.key)}>
                  <View style={[styles.chip, active && styles.chipActive]}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {f.label}
                      {c > 0 ? ` ${c}` : ''}
                    </Text>
                  </View>
                </Press>
              );
            })}
          </ScrollView>

          {filtered.length === 0 ? (
            <View style={styles.emptyWrap}>
              <Empty
                icon="star-outline"
                title={filter === 'all' ? '还没有收藏' : '这个分类下还没有收藏'}
                desc="长按聊天消息收藏文字、图片、语音或文件；在我 → 二维码里也可以收藏二维码"
                actionLabel={filter === 'all' ? undefined : '查看全部收藏'}
                onAction={() => setFilter('all')}
              />
            </View>
          ) : (
            filtered.map((item) => {
              const meta = FAVORITE_TYPE_META[item.type] || FAVORITE_TYPE_META.text;
              const images = item.type === 'image' ? parseFavoriteImages(item.content) : [];
              return (
                <Press key={item.id} onPress={() => setDetail(item)} onLongPress={() => confirmDelete(item)}>
                  <View style={styles.card}>
                    {images.length > 0 ? (
                      <View style={styles.thumb}>
                        <Image source={{ uri: images[0] }} style={StyleSheet.absoluteFillObject} contentFit="cover" />
                      </View>
                    ) : (
                      <View style={[styles.iconBox, { backgroundColor: meta.bg }]}>
                        <Ionicons name={meta.icon} size={22} color={meta.color} />
                      </View>
                    )}
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={styles.title} numberOfLines={1}>
                        {item.title || meta.label}
                      </Text>
                      <Text style={styles.preview} numberOfLines={2}>
                        {previewText(item)}
                      </Text>
                      <Text style={styles.meta}>
                        {meta.label}
                        {item.type !== 'file' && item.size_bytes ? ` · ${fmtBytes(item.size_bytes)}` : ''}
                        {item.created_at ? ` · ${String(item.created_at).slice(0, 16)}` : ''}
                      </Text>
                    </View>
                    <Press onPress={() => confirmDelete(item)} hitSlop={10} style={styles.delBtn} accessibilityLabel="删除收藏">
                      <Ionicons name="trash-outline" size={18} color="#B2B2B2" />
                    </Press>
                  </View>
                </Press>
              );
            })
          )}
        </ScrollView>
      )}

      {/* 收藏详情 */}
      <Modal visible={!!detail} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setDetail(null)}>
        <View style={styles.modalMask}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setDetail(null)} />
          <View style={styles.detailCard}>
            {detail ? (
              <>
                <View style={styles.detailHead}>
                  <Text style={styles.detailTitle} numberOfLines={1}>
                    {detail.title}
                  </Text>
                  <Press onPress={() => setDetail(null)} hitSlop={10}>
                    <Ionicons name="close" size={22} color="#888888" />
                  </Press>
                </View>
                <View style={styles.detailBody}>
                  {detail.type === 'image' && detailImages.length > 0 ? (
                    <ScrollView contentContainerStyle={styles.detailImages}>
                      {detailImages.map((uri, idx) => (
                        <Press key={`${uri}-${idx}`} onPress={() => setViewer(uri)}>
                          <View style={styles.detailImageTile}>
                            <Image source={{ uri }} style={StyleSheet.absoluteFillObject} contentFit="cover" />
                          </View>
                        </Press>
                      ))}
                    </ScrollView>
                  ) : detail.type === 'file' ? (
                    <View style={styles.detailFile}>
                      <View style={styles.fileIcon}>
                        <Ionicons name="document-attach-outline" size={24} color="#FFFFFF" />
                      </View>
                      <View style={{ flex: 1, marginLeft: 12 }}>
                        <Text style={styles.fileName} numberOfLines={2}>
                          {detailFile.name || detail.title}
                        </Text>
                        <Text style={styles.fileSize}>{fmtBytes(Number(detailFile.size || 0))}</Text>
                      </View>
                    </View>
                  ) : detail.type === 'voice' ? (
                    <View style={styles.detailVoice}>
                      <Ionicons name="mic" size={20} color={WX.green} />
                      <Text style={styles.detailVoiceText}>语音消息 · {Number(detailVoice.duration || 0)} 秒</Text>
                      {detailVoice.path || detailVoice.url ? (
                        <Text style={styles.detailVoicePath} numberOfLines={1}>
                          {detailVoice.path || detailVoice.url}
                        </Text>
                      ) : null}
                    </View>
                  ) : (
                    <Text style={styles.detailText} selectable>
                      {detail.content}
                    </Text>
                  )}
                </View>
                <View style={styles.detailActions}>
                  {detail.type !== 'image' && detail.type !== 'file' && detail.type !== 'voice' ? (
                    <Press
                      onPress={async () => {
                        await Clipboard.setStringAsync(detail.content).catch(() => undefined);
                        toast.show('已复制');
                      }}
                    >
                      <View style={styles.detailBtn}>
                        <Ionicons name="copy-outline" size={16} color={WX.link} />
                        <Text style={styles.detailBtnText}>复制</Text>
                      </View>
                    </Press>
                  ) : null}
                  {detail.type === 'file' && detailFile.url ? (
                    <Press onPress={() => Linking.openURL(String(detailFile.url)).catch(() => toast.show('无法打开该文件'))}>
                      <View style={styles.detailBtn}>
                        <Ionicons name="open-outline" size={16} color={WX.link} />
                        <Text style={styles.detailBtnText}>打开文件</Text>
                      </View>
                    </Press>
                  ) : null}
                  <Press onPress={() => confirmDelete(detail)}>
                    <View style={[styles.detailBtn, { borderColor: '#FFD9D9' }]}>
                      <Ionicons name="trash-outline" size={16} color={WX.red} />
                      <Text style={[styles.detailBtnText, { color: WX.red }]}>删除</Text>
                    </View>
                  </Press>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>

      <ImageViewer uri={viewer} visible={!!viewer} onClose={() => setViewer('')} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  capCard: { backgroundColor: WX.white, borderRadius: 10, padding: 14, marginBottom: 10 },
  capHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  capTitle: { fontSize: 15, fontWeight: '600', color: WX.text },
  capCount: { fontSize: 13, color: WX.sub, fontWeight: '600' },
  capTrack: { height: 6, borderRadius: 3, backgroundColor: '#F0F0F0', overflow: 'hidden', marginTop: 12 },
  capFill: { height: 6, borderRadius: 3 },
  capFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, gap: 8 },
  capSub: { fontSize: 12, color: WX.sub },
  capWarn: { flex: 1, textAlign: 'right', fontSize: 11.5, color: WX.red },
  capHint: { fontSize: 11, color: '#B2B2B2', marginTop: 8 },
  chips: { gap: 8, paddingBottom: 10, paddingHorizontal: 2 },
  chip: { height: 30, paddingHorizontal: 13, borderRadius: 15, backgroundColor: WX.white, alignItems: 'center', justifyContent: 'center' },
  chipActive: { backgroundColor: WX.green },
  chipText: { fontSize: 12.5, color: '#555555' },
  chipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  emptyWrap: { paddingTop: 40 },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: WX.white, borderRadius: 10, padding: 12, marginBottom: 8 },
  thumb: { width: 52, height: 52, borderRadius: 8, overflow: 'hidden', backgroundColor: '#F2F2F2' },
  iconBox: { width: 44, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '500', color: WX.text },
  preview: { fontSize: 12.5, color: '#777777', marginTop: 4, lineHeight: 17 },
  meta: { fontSize: 11, color: '#B2B2B2', marginTop: 5 },
  delBtn: { padding: 6, marginLeft: 6 },
  modalMask: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  detailCard: { width: '100%', maxWidth: 420, maxHeight: '78%', backgroundColor: WX.white, borderRadius: 12, overflow: 'hidden' },
  detailHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, height: 50, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
  detailTitle: { flex: 1, fontSize: 16, fontWeight: '600', color: WX.text, marginRight: 10 },
  detailBody: { padding: 16, maxHeight: 400 },
  detailText: { fontSize: 15, lineHeight: 23, color: WX.text },
  detailImages: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  detailImageTile: { width: 104, height: 104, borderRadius: 8, overflow: 'hidden', backgroundColor: '#F2F2F2' },
  detailFile: { flexDirection: 'row', alignItems: 'center' },
  fileIcon: { width: 44, height: 44, borderRadius: 8, backgroundColor: WX.green, alignItems: 'center', justifyContent: 'center' },
  fileName: { fontSize: 15, fontWeight: '500', color: WX.text },
  fileSize: { fontSize: 12, color: WX.sub, marginTop: 4 },
  detailVoice: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  detailVoiceText: { fontSize: 15, color: WX.text },
  detailVoicePath: { width: '100%', fontSize: 11.5, color: '#B2B2B2', marginTop: 4 },
  detailActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, paddingHorizontal: 16, paddingBottom: 14 },
  detailBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 34, paddingHorizontal: 14, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: '#D9D9D9' },
  detailBtnText: { fontSize: 13.5, color: WX.link },
});
