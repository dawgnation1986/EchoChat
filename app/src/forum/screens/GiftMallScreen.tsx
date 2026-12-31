import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import React, { useCallback, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, goodsPriceText, Goods } from '../../shared/lib/api';
import { Backdrop, Empty, Loader, Press, useToast } from '../../shared/components/ui';
import { RootStackParamList } from '../../shared/navigation';
import { SubTabBar } from '../../shared/components/sub-tab-bar';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const WX = {
  text: '#111111',
  sub: '#999999',
  line: '#E5E5E5',
  bg: '#EDEDED',
  white: '#FFFFFF',
  green: '#07C160',
  price: '#FA5151',
};

/** 礼物商城（发现 → 礼物商城）：商品由管理后台 Filament「礼物商品」上架，价格统一余额 ￥ */
export function GiftMallScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [goods, setGoods] = useState<Goods[]>([]);
  const [cats, setCats] = useState<string[]>([]);
  const [cat, setCat] = useState('全部');
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<Goods | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await Api.goods('');
      setGoods(d.list || []);
      setCats(d.categories || []);
    } catch {
      toast.show('礼物商城加载失败');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const list = useMemo(() => {
    if (cat === '全部') return goods;
    return goods.filter((g) => g.category === cat);
  }, [goods, cat]);

  return (
    <View style={styles.root}>
      <Backdrop />
      <View style={[styles.nav, { paddingTop: insets.top }]}>
        <View style={styles.navRow}>
          <Press onPress={() => navigation.goBack()} hitSlop={10}>
            <Ionicons name="chevron-back" size={24} color={WX.text} />
          </Press>
          <Text style={styles.navTitle}>礼物商城</Text>
          <View style={{ width: 24 }} />
        </View>
      </View>

      {cats.length > 0 ? (
        <View style={{ backgroundColor: WX.white, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
            {['全部', ...cats].map((c) => {
              const on = cat === c;
              return (
                <Press key={c} onPress={() => setCat(c)}>
                  <View style={[styles.catChip, on && { backgroundColor: '#E8F8EF' }]}>
                    <Text style={[styles.catText, on && { color: WX.green, fontWeight: '600' }]}>{c}</Text>
                  </View>
                </Press>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {loading ? (
        <Loader text="加载礼物" />
      ) : list.length === 0 ? (
        <View style={{ paddingTop: 50 }}>
          <Empty icon="gift-outline" title="礼物商城还没有上架礼物" desc="管理员可在后台「礼物商品」中上架" />
        </View>
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 10, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
          <View style={styles.grid}>
            {list.map((g) => (
              <Press key={g.id} onPress={() => setDetail(g)} style={styles.cardWrap}>
                <View style={styles.card}>
                  {g.cover ? (
                    <Image source={{ uri: g.cover }} style={styles.cover} contentFit="cover" />
                  ) : (
                    <View style={[styles.cover, styles.coverFallback]}>
                      <Ionicons name="gift" size={40} color="#F59E0B" />
                    </View>
                  )}
                  <View style={{ padding: 10 }}>
                    <Text style={styles.name} numberOfLines={1}>
                      {g.name}
                    </Text>
                    <Text style={styles.desc} numberOfLines={1}>
                      {g.description || g.category}
                    </Text>
                    <View style={styles.priceRow}>
                      <Text style={styles.price}>{goodsPriceText(g)}</Text>
                      <Text style={styles.stock}>库存 {g.stock}</Text>
                    </View>
                  </View>
                </View>
              </Press>
            ))}
          </View>
        </ScrollView>
      )}

      <Modal visible={!!detail} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setDetail(null)}>
        <View style={styles.mask}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setDetail(null)} />
          {detail ? (
            <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
              {detail.cover ? (
                <Image source={{ uri: detail.cover }} style={styles.detailCover} contentFit="cover" />
              ) : (
                <View style={[styles.detailCover, styles.coverFallback]}>
                  <Ionicons name="gift" size={56} color="#F59E0B" />
                </View>
              )}
              <View style={{ padding: 18 }}>
                <Text style={styles.detailName}>{detail.name}</Text>
                <Text style={styles.detailDesc}>{detail.description || '送一份心意给好友'}</Text>
                <View style={styles.priceRow}>
                  <Text style={[styles.price, { fontSize: 20 }]}>{goodsPriceText(detail)}</Text>
                  <Text style={styles.stock}>库存 {detail.stock} · {detail.category}</Text>
                </View>
                <Press
                  onPress={() => {
                    setDetail(null);
                    toast.show('去联系人或聊天里选择好友赠送吧');
                    (navigation as any).navigate('Tabs', { screen: 'Contacts' });
                  }}
                >
                  <View style={styles.sendBtn}>
                    <Text style={styles.sendBtnText}>送给好友</Text>
                  </View>
                </Press>
              </View>
            </View>
          ) : null}
        </View>
      </Modal>
      <SubTabBar active="Discover" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  nav: { backgroundColor: '#F7F7F7', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
  navRow: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  navTitle: { fontSize: 17, fontWeight: '600', color: WX.text },
  catRow: { paddingHorizontal: 10, paddingVertical: 9, gap: 8 },
  catChip: { paddingHorizontal: 14, height: 30, borderRadius: 15, backgroundColor: '#F2F2F2', alignItems: 'center', justifyContent: 'center' },
  catText: { fontSize: 13.5, color: '#555555' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  cardWrap: { width: '48.5%', marginBottom: 10 },
  card: { backgroundColor: WX.white, borderRadius: 8, overflow: 'hidden' },
  cover: { width: '100%', height: 128 },
  coverFallback: { backgroundColor: '#FFF7E6', alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15, color: WX.text, fontWeight: '500' },
  desc: { fontSize: 12, color: WX.sub, marginTop: 3 },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  price: { fontSize: 16, fontWeight: '700', color: WX.price },
  stock: { fontSize: 11.5, color: WX.sub },
  mask: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: WX.white, borderTopLeftRadius: 14, borderTopRightRadius: 14, overflow: 'hidden' },
  detailCover: { width: '100%', height: 190 },
  detailName: { fontSize: 18, fontWeight: '600', color: WX.text },
  detailDesc: { fontSize: 13.5, color: WX.sub, marginTop: 6, lineHeight: 19 },
  sendBtn: { marginTop: 16, height: 44, borderRadius: 8, backgroundColor: WX.green, alignItems: 'center', justifyContent: 'center' },
  sendBtnText: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '600' },
});
