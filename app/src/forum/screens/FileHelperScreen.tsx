import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as DocumentPicker from 'expo-document-picker';
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError, FileHelperMessage } from '../../shared/lib/api';
import { useAuth } from '../../shared/lib/auth';
import { useKeyboardHeight } from '../../shared/lib/keyboard';
import { useOptimistic } from '../../shared/lib/optimistic';
import { PendingMessageRow } from '../../shared/components/pending-message-row';
import { uploadImageAsset } from '../../shared/lib/upload';
import { uploadVoice } from '../../shared/lib/voice';
import { saveRemoteFile } from '../../shared/lib/file-download';
import { timeAgo } from '../../shared/lib/utils';
import { Avatar, Backdrop, Empty, Loader, Press, TopBar, useToast } from '../../shared/components/ui';
import { RichText } from '../../shared/components/rich-text';
import { MessageImages } from '../../shared/components/message-images';
import { MessageComposer } from '../../shared/components/message-composer';
import { VoiceBubble } from '../../shared/components/voice-bubble';
import {
  PopoverAction,
  PopoverAnchor,
  PopoverTrigger,
  anchorFromEvent,
  useMessagePopover,
} from '../../shared/components/message-popover';
import { ForwardModal, ForwardPayload } from '../../shared/components/forward-modal';
import {
  addFavorite,
  favoriteFileDraft,
  favoriteImageDraft,
  favoriteTextDraft,
  favoriteVoiceDraft,
} from '../../shared/lib/favorites';
import { RootStackParamList } from '../../shared/navigation';
import { useTheme } from '../../shared/theme/theme-mode';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const WX = { text: '#111111', sub: '#999999', bg: '#EDEDED', green: '#07C160' };

function fmtSize(n: number): string {
  const v = Number(n || 0);
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
  return `${(v / 1024 / 1024).toFixed(1)} MB`;
}

/** 文件传输助手（微信自带）：给自己发文字 / 图片 / 语音 / 文件，多端可查 */
export function FileHelperScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();
  const { t } = useTheme();
  const keyboardHeight = useKeyboardHeight();
  const scrollRef = useRef<ScrollView>(null);
  const [messages, setMessages] = useState<FileHelperMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const { pending, sendPending } = useOptimistic();
  const [uploading, setUploading] = useState(false);
  const [downloadingId, setDownloadingId] = useState(0);
  const [forward, setForward] = useState<ForwardPayload | null>(null);
  const pop = useMessagePopover();
  const bottomPad = Math.max(insets.bottom, 12);

  const load = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      const data = await Api.fileHelperList();
      setMessages(data.list || []);
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '加载文件传输助手失败');
    } finally {
      setLoading(false);
    }
  }, [toast, user]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  React.useEffect(() => {
    if (keyboardHeight <= 0) return;
    const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(timer);
  }, [keyboardHeight]);

  /** 乐观发送：立即出现在聊天里（发送中转圈），失败红色感叹号点击重试 */
  const send = (content: string, images: string[]) => {
    if (!user) {
      navigation.navigate('Login');
      return;
    }
    if (!content.trim() && images.length === 0) return;
    sendPending({ content: content.trim(), images }, async () => {
      await Api.sendFileHelper({ content: content.trim(), images });
      await load();
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    });
  };

  const sendAssets = (assets: any[]) => {
    if (!user) {
      navigation.navigate('Login');
      return;
    }
    sendPending({ images: assets.map((a) => String(a.uri)) }, async () => {
      const paths: string[] = [];
      for (const asset of assets) {
        const up = await uploadImageAsset(asset);
        if (up?.path) paths.push(up.path);
      }
      if (!paths.length) throw new Error('图片上传失败');
      await Api.sendFileHelper({ content: '', images: paths });
      await load();
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    });
  };

  const sendVoiceLocal = (local: { uri: string; duration: number }) => {
    if (!user) {
      navigation.navigate('Login');
      return;
    }
    sendPending({ voice: { url: local.uri, duration: local.duration } }, async () => {
      const uploaded = await uploadVoice(local.uri);
      await Api.sendFileHelper({ voice: { path: uploaded.path, duration: local.duration } });
      await load();
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
    });
  };

  const pickFile = async () => {
    if (!user) {
      navigation.navigate('Login');
      return;
    }
    if (uploading) return;
    try {
      const picked = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
      if (picked.canceled || !picked.assets?.length) return;
      const asset = picked.assets[0];
      if (asset.size && asset.size > 30 * 1024 * 1024) {
        toast.show('文件不能超过 30MB');
        return;
      }
      const anyAsset = asset as any;
      sendPending(
        { file: { name: asset.name || '文件', size: Number(asset.size || 0), url: asset.uri } },
        async () => {
          const form = new FormData();
          if (anyAsset.file) {
            form.append('file', anyAsset.file);
          } else {
            form.append('file', {
              uri: asset.uri,
              name: asset.name || `file-${Date.now()}`,
              type: asset.mimeType || 'application/octet-stream',
            } as any);
          }
          const uploaded = await Api.uploadFile(form);
          await Api.sendFileHelper({
            file_path: uploaded.path,
            file_name: uploaded.name || asset.name || '文件',
            file_size: uploaded.size || asset.size || 0,
          });
          await load();
          setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
        },
      );
    } catch (error: any) {
      toast.show(error instanceof ApiError ? error.message : error?.message || '选择文件失败');
    }
  };

  /** 点击文件：下载并保存到公共目录（Android：Download/EchoxDownload/文件/…；Web：浏览器下载） */
  const downloadFile = async (item: FileHelperMessage) => {
    if (!item.file || downloadingId) return;
    setDownloadingId(item.id);
    try {
      const res = await saveRemoteFile(item.file.url, item.file.name || '文件', '文件', true);
      toast.show(res.message);
    } finally {
      setDownloadingId(0);
    }
  };

  const deleteMessage = async (item: FileHelperMessage) => {
    try {
      await Api.deleteFileHelperMessage(item.id);
      setMessages((prev) => prev.filter((m) => m.id !== item.id));
      toast.show('已删除');
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '删除失败');
    }
  };

  /** 长按消息面板：复制 / 转发 / 收藏（文字、图片、语音、文件）/ 删除 */
  const openMessageMenu = (anchor: PopoverAnchor, item: FileHelperMessage) => {
    const actions: PopoverAction[] = [];
    const hasText = !!item.content && item.type !== 'voice';
    if (hasText) {
      actions.push({
        key: 'copy',
        label: '复制',
        icon: 'copy-outline',
        onPress: () => {
          Clipboard.setStringAsync(item.content)
            .then(() => toast.show('已复制'))
            .catch(() => undefined);
        },
      });
      actions.push({
        key: 'forward',
        label: '转发',
        icon: 'arrow-redo-outline',
        onPress: () => setForward({ content: item.content }),
      });
    }
    if (item.images && item.images.length) {
      const images = item.images;
      actions.push({
        key: 'forward-img',
        label: '转发',
        icon: 'arrow-redo-outline',
        onPress: () => setForward({ content: hasText ? item.content : '', images }),
      });
      actions.push({
        key: 'fav-img',
        label: '收藏图片',
        icon: 'star-outline',
        onPress: async () => {
          const res = await addFavorite(favoriteImageDraft(images));
          toast.show(res.message);
        },
      });
    }
    if (hasText) {
      actions.push({
        key: 'fav',
        label: '收藏',
        icon: 'star-outline',
        onPress: async () => {
          const res = await addFavorite(favoriteTextDraft(item.content));
          toast.show(res.message);
        },
      });
    }
    if (item.voice) {
      actions.push({
        key: 'fav-voice',
        label: '收藏语音',
        icon: 'star-outline',
        onPress: async () => {
          const res = await addFavorite(favoriteVoiceDraft({ ...item.voice }));
          toast.show(res.message);
        },
      });
    }
    if (item.file) {
      actions.push({
        key: 'save-file',
        label: '保存到本地',
        icon: 'download-outline',
        onPress: () => void downloadFile(item),
      });
      actions.push({
        key: 'fav-file',
        label: '收藏文件',
        icon: 'star-outline',
        onPress: async () => {
          const res = await addFavorite(
            favoriteFileDraft({
              name: item.file?.name || '文件',
              size: Number(item.file?.size || 0),
              path: item.file?.path || '',
              url: item.file?.url || '',
            }),
          );
          toast.show(res.message);
        },
      });
    }
    actions.push({ key: 'delete', label: '删除', icon: 'trash-outline', onPress: () => void deleteMessage(item) });
    pop.open(anchor, actions);
  };

  const clearAll = () => {
    const run = async () => {
      try {
        await Api.clearFileHelper();
        setMessages([]);
        toast.show('已清空文件传输助手');
      } catch (error) {
        toast.show(error instanceof ApiError ? error.message : '清空失败');
      }
    };
    if (Platform.OS === 'web') {
      if ((globalThis as any).confirm?.('确定清空文件传输助手里的全部消息吗？')) run();
      return;
    }
    Alert.alert('清空记录', '确定清空文件传输助手里的全部消息吗？', [
      { text: '取消', style: 'cancel' },
      { text: '清空', style: 'destructive', onPress: run },
    ]);
  };

  return (
    <View style={styles.root}>
      <Backdrop />
      <TopBar
        title="文件传输助手"
        onBack={() => navigation.goBack()}
        right={
          user && messages.length > 0 ? (
            <Press onPress={clearAll} hitSlop={8}>
              <Text style={styles.clearText}>清空</Text>
            </Press>
          ) : undefined
        }
      />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {!user ? (
          <Empty icon="lock-closed-outline" title="登录后使用文件传输助手" actionLabel="去登录" onAction={() => navigation.navigate('Login')} />
        ) : loading ? (
          <Loader text="加载消息" />
        ) : (
          <ScrollView
            ref={scrollRef}
            style={{ flex: 1, backgroundColor: WX.bg }}
            contentContainerStyle={{ padding: 14, paddingBottom: 20, gap: 14 }}
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            {messages.length === 0 ? (
              <Empty
                icon="document-text-outline"
                title="文件和消息的临时中转站"
                desc="发文字、图片、语音或文件给自己，换设备登录也能看到"
              />
            ) : null}
            {messages.map((item) => (
              <View key={item.id} style={styles.row}>
                <View style={{ maxWidth: '76%', alignItems: 'flex-end' }}>
                  <Text style={styles.time}>{item.created_at ? timeAgo(item.created_at) : ''}</Text>
                  {item.file ? (
                    <Press onPress={() => void downloadFile(item)} onLongPress={(e) => openMessageMenu(anchorFromEvent(e), item)}>
                      <View style={styles.fileCard}>
                        <View style={styles.fileIcon}>
                          {downloadingId === item.id ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <Ionicons name="document-text" size={24} color="#FFFFFF" />
                          )}
                        </View>
                        <View style={{ flex: 1, marginLeft: 10 }}>
                          <Text style={styles.fileName} numberOfLines={2}>
                            {item.file.name || '文件'}
                          </Text>
                          <Text style={styles.fileSize}>
                            {downloadingId === item.id ? '正在保存到本地…' : `${fmtSize(item.file.size)} · 点击保存到本地`}
                          </Text>
                        </View>
                      </View>
                    </Press>
                  ) : null}
                  {item.images && item.images.length ? (
                    <PopoverTrigger onOpen={(anchor) => openMessageMenu(anchor, item)}>
                      <View style={[styles.mediaBubble, item.content ? null : { padding: 0 }]}>
                        {item.content ? (
                          <RichText text={item.content} style={styles.bubbleText} emojiSize={24} bigEmojiSize={56} linkColor="#576B95" />
                        ) : null}
                        <MessageImages
                          images={item.images}
                          size={130}
                          onLongPress={(e) => openMessageMenu(anchorFromEvent(e), item)}
                        />
                      </View>
                    </PopoverTrigger>
                  ) : item.voice ? (
                    <VoiceBubble
                      voice={item.voice}
                      mine
                      accentColor={t.accent}
                      onLongPress={(e) => openMessageMenu(anchorFromEvent(e), item)}
                    />
                  ) : item.content ? (
                    <PopoverTrigger onOpen={(anchor) => openMessageMenu(anchor, item)}>
                      <View style={styles.bubble}>
                        <RichText text={item.content} style={styles.bubbleText} emojiSize={24} bigEmojiSize={56} linkColor="#576B95" />
                      </View>
                    </PopoverTrigger>
                  ) : null}
                </View>
                <View style={{ marginLeft: 8 }}>
                  <Avatar uri={user.avatar} name={user.nickname} size={34} />
                </View>
              </View>
            ))}
            <PendingMessageRow items={pending} avatarUri={user?.avatar} avatarName={user?.nickname} />
          </ScrollView>
        )}

        <MessageComposer
          value={text}
          onChangeText={setText}
          onSend={send}
          placeholder="给自己发消息 / 文件"
          maxLength={2000}
          bottomInset={bottomPad}
          variant="wechat"
          onSendAssets={user ? sendAssets : undefined}
          onSendVoiceLocal={user ? sendVoiceLocal : undefined}
          onPickFile={pickFile}
        />
      </KeyboardAvoidingView>
      <ForwardModal visible={!!forward} payload={forward} onClose={() => setForward(null)} />
      {pop.node}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  clearText: { fontSize: 14.5, color: '#576B95', paddingHorizontal: 4 },
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'flex-end' },
  time: { fontSize: 10.5, color: '#B2B2B2', marginBottom: 4, marginRight: 2 },
  bubble: { backgroundColor: '#95EC69', borderRadius: 6, paddingHorizontal: 11, paddingVertical: 8 },
  mediaBubble: { backgroundColor: '#95EC69', borderRadius: 6, padding: 8 },
  bubbleText: { fontSize: 15.5, lineHeight: 22, color: '#111111' },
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
  fileName: { fontSize: 14.5, color: WX.text, fontWeight: '500' },
  fileSize: { fontSize: 12, color: WX.sub, marginTop: 3 },
});
