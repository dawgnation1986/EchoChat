import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { RootStackParamList } from '../../navigation';
import { Backdrop, Press, TopBar, useToast } from '../../components/ui';
import { timeAgo } from '../../lib/utils';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type FB = { id: number; type: string; content: string; reply: string; status: number; status_text: string; created_at: string };

const WX = { text: '#111111', sub: '#999999', line: '#E5E5E5', bg: '#EDEDED', white: '#FFFFFF', green: '#07C160', link: '#576B95' };
const types = ['建议', '问题', '其他'];

/** 意见反馈（微信风平铺表单） */
export function FeedbackScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();
  const [type, setType] = useState('建议');
  const [content, setContent] = useState('');
  const [contact, setContact] = useState('');
  const [sending, setSending] = useState(false);
  const [list, setList] = useState<FB[]>([]);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const data = await Api.feedbackList();
      setList(data.list || []);
    } catch {
      // 忽略
    }
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async () => {
    if (!user) {
      navigation.navigate('Login');
      return;
    }
    if (content.trim().length < 5) return toast.show('请至少描述 5 个字');
    setSending(true);
    try {
      await Api.feedback({ type, content: content.trim(), contact: contact.trim() });
      setContent('');
      setContact('');
      toast.show('反馈已提交，感谢你的建议');
      await load();
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '提交失败');
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={styles.root}>
      <Backdrop />
      <TopBar title="意见反馈" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.gap} />
        <View style={styles.section}>
          <Text style={styles.label}>反馈类型</Text>
          <View style={styles.typeRow}>
            {types.map((item) => {
              const on = type === item;
              return (
                <Press key={item} onPress={() => setType(item)}>
                  <View style={[styles.typeChip, on && { backgroundColor: WX.green }]}>
                    <Text style={[styles.typeText, on && { color: '#FFFFFF', fontWeight: '600' }]}>{item}</Text>
                  </View>
                </Press>
              );
            })}
          </View>

          <Text style={[styles.label, { marginTop: 18 }]}>问题或建议</Text>
          <View style={styles.textareaBox}>
            <TextInput
              value={content}
              onChangeText={setContent}
              placeholder="描述你遇到的问题，或希望增加的功能"
              placeholderTextColor="#B2B2B2"
              style={styles.textarea}
              multiline
              maxLength={500}
              textAlignVertical="top"
            />
          </View>
          <Text style={styles.counter}>{content.length}/500</Text>

          <Text style={[styles.label, { marginTop: 14 }]}>联系方式（可选）</Text>
          <View style={styles.inputBox}>
            <TextInput
              value={contact}
              onChangeText={setContact}
              placeholder="邮箱或微信，方便我们回复你"
              placeholderTextColor="#B2B2B2"
              style={styles.input}
              maxLength={80}
            />
          </View>

          <Press onPress={submit} disabled={sending}>
            <View style={[styles.submitBtn, sending && { opacity: 0.7 }]}>
              {sending ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.submitText}>提交反馈</Text>}
            </View>
          </Press>
        </View>

        <Text style={styles.tip}>也可以直接通过「联系客服」找我们，通常当天回复</Text>

        {list.length > 0 ? (
          <>
            <View style={styles.gap} />
            <View style={styles.section}>
              <Text style={styles.label}>我的反馈记录</Text>
              {list.map((item, index) => (
                <View key={item.id} style={[styles.item, index < list.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line }]}>
                  <View style={styles.itemHead}>
                    <Text style={styles.itemType}>{item.type}</Text>
                    <Text style={styles.itemTime}>{item.created_at ? timeAgo(item.created_at) : ''}</Text>
                    <Text style={[styles.itemStatus, { color: item.status === 1 ? WX.green : WX.sub }]}>{item.status_text || (item.status === 1 ? '已处理' : '待处理')}</Text>
                  </View>
                  <Text style={styles.itemContent}>{item.content}</Text>
                  {item.reply ? (
                    <View style={styles.replyBox}>
                      <Ionicons name="chatbubble-ellipses-outline" size={13} color={WX.link} />
                      <Text style={styles.replyText}>官方回复：{item.reply}</Text>
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  gap: { height: 10, backgroundColor: WX.bg },
  section: { backgroundColor: WX.white, paddingHorizontal: 16, paddingVertical: 16 },
  label: { fontSize: 14, color: '#555555', marginBottom: 10 },
  typeRow: { flexDirection: 'row', gap: 10 },
  typeChip: { paddingHorizontal: 18, height: 34, borderRadius: 17, backgroundColor: '#F2F2F2', alignItems: 'center', justifyContent: 'center' },
  typeText: { fontSize: 14, color: '#555555' },
  textareaBox: { borderWidth: StyleSheet.hairlineWidth, borderColor: '#D9D9D9', borderRadius: 6, paddingHorizontal: 12, paddingVertical: 10 },
  textarea: { minHeight: 120, fontSize: 15, color: WX.text, lineHeight: 22, padding: 0 },
  counter: { fontSize: 12, color: WX.sub, textAlign: 'right', marginTop: 6 },
  inputBox: { borderWidth: StyleSheet.hairlineWidth, borderColor: '#D9D9D9', borderRadius: 6, paddingHorizontal: 12, height: 46, justifyContent: 'center' },
  input: { fontSize: 15, color: WX.text, paddingVertical: 0 },
  submitBtn: { marginTop: 22, height: 46, borderRadius: 8, backgroundColor: WX.green, alignItems: 'center', justifyContent: 'center' },
  submitText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  tip: { textAlign: 'center', fontSize: 12.5, color: WX.sub, marginTop: 18, paddingHorizontal: 30 },
  item: { paddingVertical: 12 },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  itemType: { fontSize: 12, color: WX.green, backgroundColor: '#E8F8EF', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: 'hidden' },
  itemTime: { fontSize: 12, color: WX.sub, flex: 1 },
  itemStatus: { fontSize: 12 },
  itemContent: { fontSize: 14.5, color: WX.text, lineHeight: 21 },
  replyBox: { flexDirection: 'row', gap: 5, backgroundColor: '#F7F7F7', padding: 8, borderRadius: 4, marginTop: 8 },
  replyText: { flex: 1, fontSize: 13, color: '#555555', lineHeight: 19 },
});
