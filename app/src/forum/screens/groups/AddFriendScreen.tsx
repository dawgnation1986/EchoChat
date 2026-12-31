import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError, User } from '../../../shared/lib/api';
import { useAuth } from '../../../shared/lib/auth';
import { userQr } from '../../../shared/lib/qr';
import { Avatar, Backdrop, Press, TopBar, useToast } from '../../../shared/components/ui';
import { ShareQrModal } from '../../../shared/components/share-qr';
import { RootStackParamList } from '../../../shared/navigation';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const WX = { text: '#111111', sub: '#999999', line: '#E5E5E5', bg: '#EDEDED', white: '#FFFFFF', green: '#07C160', link: '#576B95' };

/** 添加朋友（微信风）：搜索账号/昵称/EchoChat ID → 发送好友申请；展示我的 EchoChat ID 可复制 */
export function AddFriendScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();
  const [keyword, setKeyword] = useState('');
  const [results, setResults] = useState<User[]>([]);
  const [searching, setSearching] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [target, setTarget] = useState<User | null>(null);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const kw = keyword.trim();
    if (!kw) {
      setResults([]);
      setSearching(false);
      return undefined;
    }
    setSearching(true);
    timerRef.current = setTimeout(async () => {
      try {
        const data = await Api.searchUsers(kw);
        setResults((data.list || []).filter((u) => u.id !== user?.id));
      } catch (error) {
        setResults([]);
        if (error instanceof ApiError) toast.show(error.message);
      } finally {
        setSearching(false);
      }
    }, 380);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [keyword, toast, user?.id]);

  const copyId = async () => {
    if (!user) return;
    try {
      await Clipboard.setStringAsync(user.username);
      toast.show('EchoChat ID 已复制');
    } catch {
      toast.show('复制失败，请手动选择复制');
    }
  };

  const openRequest = (u: User) => {
    if (!user) {
      navigation.navigate('Login');
      return;
    }
    setTarget(u);
    setMessage(`我是${user.nickname || user.username}`);
  };

  const sendRequest = async () => {
    if (!target || sending) return;
    setSending(true);
    try {
      const res = await Api.sendFriendRequest(target.id, message.trim());
      setTarget(null);
      toast.show(res.status === 1 ? '对方也向你发送了申请，已直接成为好友' : '好友申请已发送，等待对方确认');
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '发送申请失败');
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={styles.root}>
      <Backdrop />
      <TopBar
        title="添加朋友"
        onBack={() => navigation.goBack()}
        right={
          <Press onPress={() => navigation.navigate('NewFriends')} hitSlop={8}>
            <Text style={styles.topAction}>新的朋友</Text>
          </Press>
        }
      />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.gap} />
        <View style={{ backgroundColor: WX.white, paddingHorizontal: 12, paddingVertical: 12 }}>
          <View style={styles.searchRow}>
            <Ionicons name="search-outline" size={16} color="#B2B2B2" />
            <TextInput
              value={keyword}
              onChangeText={setKeyword}
              placeholder="搜索账号 / 昵称 / EchoChat ID"
              placeholderTextColor="#B2B2B2"
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.searchInput}
            />
            {keyword ? (
              <Press onPress={() => setKeyword('')} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color="#B2B2B2" />
              </Press>
            ) : null}
          </View>
        </View>

        {/* 我的 EchoChat ID */}
        {user ? (
          <>
            <View style={styles.gap} />
            <View style={styles.myIdRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.myIdLabel}>我的 EchoChat ID</Text>
                <Text style={styles.myIdValue} numberOfLines={1}>
                  {user.username}
                </Text>
              </View>
              <Press onPress={copyId} hitSlop={8}>
                <View style={styles.copyBtn}>
                  <Text style={styles.copyText}>复制</Text>
                </View>
              </Press>
            </View>
          </>
        ) : null}

        {keyword.trim() ? (
          <>
            <Text style={styles.sectionLabel}>搜索结果</Text>
            {searching ? (
              <View style={styles.centerBox}>
                <ActivityIndicator color="#999" />
                <Text style={styles.centerText}>搜索中...</Text>
              </View>
            ) : results.length === 0 ? (
              <View style={styles.centerBox}>
                <Ionicons name="person-remove-outline" size={34} color="#C7C7CC" />
                <Text style={styles.centerText}>没有找到相关用户</Text>
                <Text style={styles.centerSub}>提示：可在「我」页复制自己的 EchoChat ID 发给好友</Text>
              </View>
            ) : (
              <View style={{ backgroundColor: WX.white }}>
                {results.map((u, index) => (
                  <View
                    key={u.id}
                    style={[styles.resultRow, index < results.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line }]}
                  >
                    <Press onPress={() => navigation.navigate('UserProfile', { id: u.id })} style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                      <Avatar uri={u.avatar} name={u.nickname} size={44} />
                      <View style={{ marginLeft: 12, flex: 1 }}>
                        <Text style={styles.resultName} numberOfLines={1}>
                          {u.nickname || u.username}
                        </Text>
                        <Text style={styles.resultId} numberOfLines={1}>
                          EchoChat ID: {u.username}
                        </Text>
                      </View>
                    </Press>
                    {u.is_friend ? (
                      <Text style={styles.isFriendText}>已是好友</Text>
                    ) : (
                      <Press onPress={() => openRequest(u)} hitSlop={6}>
                        <View style={styles.addBtn}>
                          <Ionicons name="add" size={14} color="#FFFFFF" />
                          <Text style={styles.addBtnText}>添加</Text>
                        </View>
                      </Press>
                    )}
                  </View>
                ))}
              </View>
            )}
          </>
        ) : (
          <>
            <View style={styles.gap} />
            <View style={{ backgroundColor: WX.white }}>
              <Press onPress={() => navigation.navigate('NewFriends')}>
                <View style={styles.entryRow}>
                  <View style={[styles.entryIcon, { backgroundColor: '#FA9D3B' }]}>
                    <Ionicons name="person-add" size={20} color="#FFFFFF" />
                  </View>
                  <View style={[styles.entryBody, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line }]}>
                    <Text style={styles.entryLabel}>新的朋友</Text>
                    <Ionicons name="chevron-forward" size={17} color="#C7C7CC" />
                  </View>
                </View>
              </Press>
              <Press onPress={() => navigation.navigate('QrScan')}>
                <View style={styles.entryRow}>
                  <View style={[styles.entryIcon, { backgroundColor: '#2782D7' }]}>
                    <Ionicons name="scan" size={20} color="#FFFFFF" />
                  </View>
                  <View style={[styles.entryBody, { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line }]}>
                    <Text style={styles.entryLabel}>扫一扫</Text>
                    <Ionicons name="chevron-forward" size={17} color="#C7C7CC" />
                  </View>
                </View>
              </Press>
              <Press onPress={() => (user ? setQrOpen(true) : navigation.navigate('Login'))}>
                <View style={styles.entryRow}>
                  <View style={[styles.entryIcon, { backgroundColor: '#07C160' }]}>
                    <Ionicons name="qr-code" size={20} color="#FFFFFF" />
                  </View>
                  <View style={styles.entryBody}>
                    <Text style={styles.entryLabel}>我的二维码</Text>
                    <Ionicons name="chevron-forward" size={17} color="#C7C7CC" />
                  </View>
                </View>
              </Press>
            </View>
            <Text style={styles.tip}>通过 EchoChat ID、昵称搜索好友，发送申请后对方在「新的朋友」里确认即可互为好友</Text>
          </>
        )}
      </ScrollView>

      {/* 发送好友申请弹窗 */}
      <Modal visible={!!target} transparent animationType="fade" statusBarTranslucent onRequestClose={() => !sending && setTarget(null)}>
        <View style={styles.mask}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => !sending && setTarget(null)} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
            <Text style={styles.sheetTitle}>申请添加朋友</Text>
            {target ? (
              <View style={styles.sheetUser}>
                <Avatar uri={target.avatar} name={target.nickname} size={46} />
                <View style={{ marginLeft: 12, flex: 1 }}>
                  <Text style={styles.sheetName} numberOfLines={1}>
                    {target.nickname || target.username}
                  </Text>
                  <Text style={styles.sheetId} numberOfLines={1}>
                    EchoChat ID: {target.username}
                  </Text>
                </View>
              </View>
            ) : null}
            <Text style={styles.sheetLabel}>验证消息</Text>
            <TextInput
              value={message}
              onChangeText={setMessage}
              placeholder="向对方介绍一下自己"
              placeholderTextColor="#B2B2B2"
              style={styles.msgInput}
              maxLength={120}
              multiline
            />
            <View style={styles.sheetBtns}>
              <Press onPress={() => !sending && setTarget(null)}>
                <View style={styles.cancelBtn}>
                  <Text style={styles.cancelText}>取消</Text>
                </View>
              </Press>
              <Press onPress={sendRequest} disabled={sending}>
                <View style={[styles.sendBtn, sending && { opacity: 0.7 }]}>
                  {sending ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.sendText}>发送申请</Text>}
                </View>
              </Press>
            </View>
          </View>
        </View>
      </Modal>

      {user ? (
        <ShareQrModal
          visible={qrOpen}
          onClose={() => setQrOpen(false)}
          qrValue={userQr(user.id)}
          name={user.nickname || user.username}
          sub={`EchoChat ID: ${user.username}`}
          avatar={user.avatar}
          tip="扫一扫上面的二维码，添加我为好友"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  topAction: { fontSize: 15, color: WX.link, paddingHorizontal: 4 },
  gap: { height: 10, backgroundColor: WX.bg },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#F2F2F2', borderRadius: 8, paddingHorizontal: 10, height: 38 },
  searchInput: { flex: 1, fontSize: 15, color: WX.text, paddingVertical: 0 },
  myIdRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: WX.white, paddingHorizontal: 16, paddingVertical: 14 },
  myIdLabel: { fontSize: 12.5, color: WX.sub },
  myIdValue: { fontSize: 17, color: WX.text, fontWeight: '600', marginTop: 4 },
  copyBtn: { paddingHorizontal: 14, height: 32, borderRadius: 6, backgroundColor: '#E8F8EF', alignItems: 'center', justifyContent: 'center' },
  copyText: { fontSize: 13.5, color: WX.green, fontWeight: '600' },
  sectionLabel: { fontSize: 12.5, color: WX.sub, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 },
  centerBox: { alignItems: 'center', paddingVertical: 36, gap: 8, backgroundColor: WX.white },
  centerText: { fontSize: 14, color: '#555555' },
  centerSub: { fontSize: 12, color: WX.sub, paddingHorizontal: 30, textAlign: 'center' },
  resultRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 11 },
  resultName: { fontSize: 16, color: WX.text, fontWeight: '500' },
  resultId: { fontSize: 12.5, color: WX.sub, marginTop: 3 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 30, paddingHorizontal: 10, borderRadius: 6, backgroundColor: WX.green },
  addBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  isFriendText: { fontSize: 13, color: WX.sub },
  entryRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, backgroundColor: WX.white },
  entryIcon: { width: 36, height: 36, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  entryBody: { flex: 1, flexDirection: 'row', alignItems: 'center', marginLeft: 12, paddingRight: 14, height: 54 },
  entryLabel: { flex: 1, fontSize: 16, color: WX.text },
  tip: { fontSize: 12, color: WX.sub, textAlign: 'center', marginTop: 18, paddingHorizontal: 28, lineHeight: 18 },
  mask: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { backgroundColor: WX.white, borderTopLeftRadius: 14, borderTopRightRadius: 14, padding: 18, width: '100%', maxWidth: 480 },
  sheetTitle: { fontSize: 16.5, fontWeight: '600', color: WX.text, textAlign: 'center', marginBottom: 14 },
  sheetUser: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  sheetName: { fontSize: 16, fontWeight: '500', color: WX.text },
  sheetId: { fontSize: 12.5, color: WX.sub, marginTop: 3 },
  sheetLabel: { fontSize: 13, color: '#555555', marginBottom: 8 },
  msgInput: {
    minHeight: 76,
    borderRadius: 6,
    backgroundColor: '#F7F7F7',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14.5,
    color: WX.text,
    textAlignVertical: 'top',
  },
  sheetBtns: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 16 },
  cancelBtn: { height: 40, paddingHorizontal: 18, borderRadius: 6, backgroundColor: '#F2F2F2', alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontSize: 14.5, color: '#555555' },
  sendBtn: { height: 40, minWidth: 104, paddingHorizontal: 18, borderRadius: 6, backgroundColor: WX.green, alignItems: 'center', justifyContent: 'center' },
  sendText: { fontSize: 14.5, color: '#FFFFFF', fontWeight: '600' },
});
