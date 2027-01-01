import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError, User } from '../lib/api';
import { useAuth } from '../lib/auth';
import { loadContacts } from '../lib/contacts';
import { Avatar, Press, useToast } from './ui';

export type ForwardPayload = {
  /** 文字内容（图片转发时可为空） */
  content?: string;
  /** 图片地址列表 */
  images?: string[];
};

/**
 * 微信式「转发给」面板：文件传输助手 + 通讯录好友。
 * 用于长按消息的「转发」以及二维码等内容的转发。
 */
export function ForwardModal({
  visible,
  payload,
  onClose,
  onSent,
}: {
  visible: boolean;
  payload: ForwardPayload | null;
  onClose: () => void;
  onSent?: (targetName: string) => void;
}) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();
  const [contacts, setContacts] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [sendingTo, setSendingTo] = useState(0);

  const load = useCallback(async () => {
    if (!user) {
      setContacts([]);
      return;
    }
    setLoading(true);
    try {
      const list = await loadContacts(user.id);
      setContacts(list);
    } catch {
      setContacts([]);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (visible) load();
  }, [load, visible]);

  const sendTo = async (target: { id: number; name: string; helper?: boolean }) => {
    if (!payload || sendingTo) return;
    const content = payload.content || '';
    const images = payload.images || [];
    if (!content.trim() && images.length === 0) return;
    setSendingTo(target.id || -1);
    try {
      if (target.helper) {
        await Api.sendFileHelper({ content: content.trim(), images });
      } else {
        await Api.dmSend(target.id, content.trim(), images);
      }
      onClose();
      toast.show(`已转发给 ${target.name}`);
      onSent?.(target.name);
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '转发失败，请稍后再试');
    } finally {
      setSendingTo(0);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.mask}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <Text style={styles.title}>转发给</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            <Press onPress={() => sendTo({ id: 0, name: '文件传输助手', helper: true })} disabled={!!sendingTo}>
              <View style={styles.item}>
                <View style={styles.helperIcon}>
                  <Ionicons name="swap-horizontal" size={28} color="#FFFFFF" />
                </View>
                <Text style={styles.name} numberOfLines={1}>
                  文件传输助手
                </Text>
              </View>
            </Press>
            {contacts.map((c) => (
              <Press key={c.id} onPress={() => sendTo({ id: c.id, name: c.nickname || c.username })} disabled={!!sendingTo}>
                <View style={styles.item}>
                  <View style={{ opacity: sendingTo === c.id ? 0.5 : 1 }}>
                    <Avatar uri={c.avatar} name={c.nickname || c.username} size={54} />
                  </View>
                  <Text style={styles.name} numberOfLines={1}>
                    {sendingTo === c.id ? '发送中…' : c.nickname || c.username}
                  </Text>
                </View>
              </Press>
            ))}
            {loading && contacts.length === 0 ? (
              <View style={styles.item}>
                <View style={[styles.helperIcon, { backgroundColor: '#E5E5E5' }]}>
                  <ActivityIndicator size="small" color="#999" />
                </View>
              </View>
            ) : null}
          </ScrollView>
          <Press onPress={onClose}>
            <View style={styles.cancel}>
              <Text style={styles.cancelText}>取消</Text>
            </View>
          </Press>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  mask: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 480, backgroundColor: '#F7F7F7', borderTopLeftRadius: 14, borderTopRightRadius: 14, overflow: 'hidden' },
  title: { fontSize: 13.5, color: '#111111', fontWeight: '500', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 10 },
  row: { paddingHorizontal: 12, paddingBottom: 14, gap: 6 },
  item: { width: 66, alignItems: 'center' },
  helperIcon: { width: 54, height: 54, borderRadius: 8, backgroundColor: '#07C160', alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 11, color: '#666666', marginTop: 6, textAlign: 'center', width: 62 },
  cancel: { height: 54, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderTopWidth: 8, borderTopColor: '#EDEDED' },
  cancelText: { fontSize: 16, color: '#576B95', fontWeight: '500' },
});
