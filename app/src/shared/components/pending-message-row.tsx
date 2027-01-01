import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import type { PendingItem } from '../lib/optimistic';
import { Avatar, Press } from './ui';
import { RichText } from './rich-text';
import { MessageImages } from './message-images';
import { VoiceBubble } from './voice-bubble';

function fmtSize(n: number): string {
  const v = Number(n || 0);
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
  return `${(v / 1024 / 1024).toFixed(1)} MB`;
}

/** 乐观发送中的消息气泡（右侧自己）：转圈发送中 / 红色感叹号点击重试 */
export function PendingMessageRow({
  items,
  avatarUri,
  avatarName,
}: {
  items: PendingItem[];
  avatarUri?: string;
  avatarName?: string;
}) {
  const { width: winW } = useWindowDimensions();
  const S = (px: number) => Math.round((px * Math.min(winW || 375, 480)) / 375);
  if (!items.length) return null;
  return (
    <>
      {items.map((p) => (
        <View key={p.key} style={[styles.row, { marginBottom: 16 }]}>
          <View style={{ maxWidth: S(250), alignItems: 'flex-end' }}>
            <View style={styles.line}>
              {p.status === 'failed' ? (
                <Press onPress={p.retry} hitSlop={10} accessibilityLabel="点击重试发送">
                  <Ionicons name="alert-circle" size={23} color="#FA5151" />
                </Press>
              ) : (
                <ActivityIndicator size="small" color="#999999" />
              )}
              <View style={{ opacity: p.status === 'sending' ? 0.88 : 1 }}>
                {p.file ? (
                  <View style={styles.fileCard}>
                    <View style={styles.fileIcon}>
                      <Ionicons name="document-text" size={24} color="#FFFFFF" />
                    </View>
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={styles.fileName} numberOfLines={2}>
                        {p.file.name || '文件'}
                      </Text>
                      <Text style={styles.fileSize}>{fmtSize(p.file.size)}</Text>
                    </View>
                  </View>
                ) : p.images && p.images.length ? (
                  <View style={p.content ? styles.mediaBubble : null}>
                    {p.content ? (
                      <RichText text={p.content} style={styles.bubbleText} emojiSize={24} bigEmojiSize={56} linkColor="#576B95" />
                    ) : null}
                    <MessageImages images={p.images} size={120} />
                  </View>
                ) : p.voice ? (
                  <VoiceBubble voice={{ url: p.voice.url, duration: p.voice.duration, path: p.voice.path }} mine accentColor="#07C160" />
                ) : (
                  <View style={styles.bubble}>
                    <RichText text={p.content || ''} style={styles.bubbleText} emojiSize={24} bigEmojiSize={56} linkColor="#576B95" />
                  </View>
                )}
              </View>
            </View>
            {p.status === 'failed' ? <Text style={styles.failText}>发送失败，点击红色感叹号重试</Text> : null}
          </View>
          <View style={{ marginLeft: 8 }}>
            <Avatar uri={avatarUri} name={avatarName} size={S(45)} />
          </View>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'flex-end' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bubble: { backgroundColor: '#95EC69', borderRadius: 6, paddingHorizontal: 12, paddingVertical: 9, borderTopRightRadius: 3 },
  mediaBubble: { backgroundColor: '#95EC69', borderRadius: 6, padding: 8 },
  bubbleText: { fontSize: 15.5, lineHeight: 22, color: '#111111' },
  failText: { fontSize: 11, color: '#FA5151', marginTop: 4, marginRight: 2 },
  fileCard: {
    width: 230,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 6,
    padding: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#D9D9D9',
  },
  fileIcon: { width: 42, height: 42, borderRadius: 6, backgroundColor: '#07C160', alignItems: 'center', justifyContent: 'center' },
  fileName: { fontSize: 14.5, color: '#111111', fontWeight: '500' },
  fileSize: { fontSize: 12, color: '#999999', marginTop: 3 },
});
