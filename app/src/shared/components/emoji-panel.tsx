import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import {
  CUSTOM_PACK_KEY,
  CustomEmoji,
  EMOJI_PACKS,
  emojiToken,
  getCustomEmojis,
  loadCustomEmojis,
  subscribeCustomEmojis,
} from '../lib/emoji';
import { Press } from './ui';

const COLS = 8;
const PAD = 10;
const GAP = 4;

/**
 * 微信风格表情面板：
 * - 8 列小格网格（宽度限制在手机画框 480 内，不会在桌面端被放大）
 * - 底部工具栏：阿鲁 / 泡泡 / 我的表情（自定义）切换 + 删除键 + 管理（添加/整理）入口
 * - 自定义表情存放在本地（AsyncStorage），可在「我的表情」页添加/整理/删除
 */
export function EmojiPanel({
  onPick,
  onDelete,
  onManage,
  height = 260,
  hint,
}: {
  onPick: (token: string) => void;
  onDelete?: () => void;
  onManage?: () => void;
  height?: number;
  hint?: string;
}) {
  const { width } = useWindowDimensions();
  const [packKey, setPackKey] = useState<string>(EMOJI_PACKS[0].key);
  const [custom, setCustom] = useState<CustomEmoji[]>(getCustomEmojis());

  useEffect(() => {
    let alive = true;
    const refresh = () => alive && setCustom([...getCustomEmojis()]);
    loadCustomEmojis().then(refresh).catch(() => undefined);
    const off = subscribeCustomEmojis(refresh);
    return () => {
      alive = false;
      off();
    };
  }, []);

  const w = Math.min(width, 480);
  const cell = Math.floor((w - PAD * 2 - GAP * (COLS - 1)) / COLS);
  const pack = EMOJI_PACKS.find((p) => p.key === packKey);
  const isCustom = packKey === CUSTOM_PACK_KEY;

  const tabs: { key: string; label: string }[] = [
    ...EMOJI_PACKS.map((p) => ({ key: p.key, label: p.name })),
    { key: CUSTOM_PACK_KEY, label: '我的表情' },
  ];

  return (
    <View style={[styles.root, { height, backgroundColor: '#F7F7F7' }]}>
      {hint && !isCustom ? (
        <Text style={styles.hint} numberOfLines={1}>
          {hint}
        </Text>
      ) : null}

      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.grid}
        keyboardShouldPersistTaps="handled"
      >
        {isCustom ? (
          custom.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="happy-outline" size={34} color="#C7C7CC" />
              <Text style={styles.emptyText}>还没有自定义表情</Text>
              {onManage ? (
                <Press onPress={onManage} hitSlop={6}>
                  <View style={styles.emptyBtn}>
                    <Text style={styles.emptyBtnText}>去添加表情</Text>
                  </View>
                </Press>
              ) : null}
            </View>
          ) : (
            <>
              {custom.map((item) => (
                <Press key={item.id} onPress={() => onPick(emojiToken(CUSTOM_PACK_KEY, item.id))} hitSlop={2}>
                  <View style={[styles.cell, { width: cell, height: cell }]}>
                    <Image
                      source={{ uri: item.url }}
                      style={{ width: cell - 8, height: cell - 8, borderRadius: 4 }}
                      contentFit="contain"
                    />
                  </View>
                </Press>
              ))}
              {onManage ? (
                <Press onPress={onManage} hitSlop={2}>
                  <View style={[styles.cell, { width: cell, height: cell }]}>
                    <View style={styles.addTile}>
                      <Ionicons name="add" size={26} color="#999999" />
                    </View>
                  </View>
                </Press>
              ) : null}
            </>
          )
        ) : (
          pack?.items.map((item) => (
            <Press key={item.id} onPress={() => onPick(emojiToken(pack.key, item.id))} hitSlop={2}>
              <View style={[styles.cell, { width: cell, height: cell }]}>
                <Image source={item.source} style={{ width: cell - 8, height: cell - 8 }} contentFit="contain" />
              </View>
            </Press>
          ))
        )}
      </ScrollView>

      {/* 底部工具栏：表情包切换 + 删除 + 管理 */}
      <View style={styles.bar}>
        {tabs.map((tab) => {
          const active = tab.key === packKey;
          return (
            <Press key={tab.key} onPress={() => setPackKey(tab.key)} hitSlop={4}>
              <View style={[styles.tabChip, active && styles.tabChipOn]}>
                <Text style={[styles.tabText, active && styles.tabTextOn]} numberOfLines={1}>
                  {tab.label}
                </Text>
              </View>
            </Press>
          );
        })}
        <View style={{ flex: 1 }} />
        {onDelete ? (
          <Press onPress={onDelete} hitSlop={6} accessibilityLabel="删除">
            <View style={styles.toolBtn}>
              <Ionicons name="backspace-outline" size={24} color="#555555" />
            </View>
          </Press>
        ) : null}
        {onManage ? (
          <Press onPress={onManage} hitSlop={6} accessibilityLabel="管理表情">
            <View style={styles.toolBtn}>
              <Ionicons name="settings-outline" size={22} color="#555555" />
            </View>
          </Press>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E5E5E5', paddingBottom: 2 },
  hint: { fontSize: 11, color: '#B2B2B2', paddingHorizontal: 12, paddingTop: 6 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: GAP,
    rowGap: GAP,
    paddingHorizontal: PAD,
    paddingTop: 10,
    paddingBottom: 8,
  },
  cell: { alignItems: 'center', justifyContent: 'center' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    height: 44,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E5E5E5',
    backgroundColor: '#F7F7F7',
  },
  tabChip: { height: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: '#ECECEC', alignItems: 'center', justifyContent: 'center' },
  tabChipOn: { backgroundColor: '#07C160' },
  tabText: { fontSize: 12.5, color: '#666666' },
  tabTextOn: { color: '#FFFFFF', fontWeight: '600' },
  toolBtn: { width: 38, height: 34, alignItems: 'center', justifyContent: 'center' },
  empty: { width: '100%', alignItems: 'center', paddingVertical: 34, gap: 8 },
  emptyText: { fontSize: 13, color: '#999999' },
  emptyBtn: { marginTop: 4, paddingHorizontal: 16, height: 32, borderRadius: 16, backgroundColor: '#07C160', alignItems: 'center', justifyContent: 'center' },
  emptyBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  addTile: {
    width: '78%',
    height: '78%',
    borderRadius: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#C7C7CC',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
