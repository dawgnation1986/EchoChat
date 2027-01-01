import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError, ChatMessage, ChatStats, RedPacketInfo } from '../../shared/lib/api';
import { useAuth } from '../../shared/lib/auth';
import { useCall } from '../../shared/call/call-context';
import { useFeature } from '../../shared/lib/features';
import { CallMemberSheet } from '../../shared/call/call-member-sheet';
import { useKeyboardHeight } from '../../shared/lib/keyboard';
import { useOptimistic } from '../../shared/lib/optimistic';
import { PendingMessageRow } from '../../shared/components/pending-message-row';
import { uploadImageAsset } from '../../shared/lib/upload';
import { uploadVoice } from '../../shared/lib/voice';
import { RootStackParamList } from '../../shared/navigation';
import { colors, radius, shadow } from '../../shared/theme/theme';
import { isEmojiOnly } from '../../shared/lib/emoji';
import { UserBadges } from '../../shared/components/user-badge';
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
  favoriteImageDraft,
  favoriteTextDraft,
  favoriteVoiceDraft,
} from '../../shared/lib/favorites';
import { RedPacketBubble, RedPacketModal, RedPacketSendModal, RedPacketTip } from '../../shared/components/red-packet';
import { askPayAuth } from '../../shared/components/PayAuth';
import { timeAgo } from '../../shared/lib/utils';
import { addRealtimeListener } from '../../shared/lib/realtime';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export function ChatScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user, refresh } = useAuth();
  const { width: winW } = useWindowDimensions();
  const S = (px: number) => Math.round((px * Math.min(winW || 375, 480)) / 375);
  const call = useCall();
  const voiceCallOn = useFeature('call.voice');
  const videoCallOn = useFeature('call.video');
  const pickerOn = useFeature('call.member_picker');
  const showCall = voiceCallOn || videoCallOn || pickerOn;
  const [callOpen, setCallOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [notice, setNotice] = useState('');
  const [stats, setStats] = useState<ChatStats | null>(null);
  const [text, setText] = useState('');
  const { pending, sendPending } = useOptimistic();
  const [redSendOpen, setRedSendOpen] = useState(false);
  const [packetModal, setPacketModal] = useState<{ packet: RedPacketInfo; fromName: string; fromAvatar?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [forward, setForward] = useState<ForwardPayload | null>(null);
  const pop = useMessagePopover();
  const scrollRef = useRef<ScrollView>(null);
  const keyboardHeight = useKeyboardHeight();
  const bottomPad = Math.max(insets.bottom, 12);

  const load = useCallback(async () => {
    try {
      const data = await Api.messages(0);
      setMessages(data.list);
      setNotice(data.notice || '');
      setStats(data.stats ?? null);
    } catch {
      // 忽略
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // WebSocket 实时：公共群聊有新消息 / 点赞 / 删除时立刻刷新
  useEffect(() => {
    const unsub = addRealtimeListener((ev) => {
      if (ev.type === 'public_update') load();
    });
    return () => unsub();
  }, [load]);

  // 键盘弹出后消息列表少了一块可视区域，重新贴到最后一条
  useEffect(() => {
    if (keyboardHeight <= 0) return;
    const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(timer);
  }, [keyboardHeight]);

  /** 乐观发送：文字 / 表情 / 图片 / 语音立即上屏，失败可点红色感叹号重试 */
  const send = (content: string, images: string[]) => {
    if (!user) return navigation.navigate('Login');
    if (!content.trim() && images.length === 0) return;
    sendPending({ content: content.trim(), images }, async () => {
      await Api.sendMessage(content.trim(), images);
      await load();
    });
  };

  const sendAssets = (assets: any[]) => {
    if (!user) return navigation.navigate('Login');
    sendPending({ images: assets.map((a) => String(a.uri)) }, async () => {
      const paths: string[] = [];
      for (const asset of assets) {
        const up = await uploadImageAsset(asset);
        if (up?.path) paths.push(up.path);
      }
      if (!paths.length) throw new Error('图片上传失败');
      await Api.sendMessage('', paths);
      await load();
    });
  };

  const sendVoiceLocal = (local: { uri: string; duration: number }) => {
    if (!user) return navigation.navigate('Login');
    sendPending({ voice: { url: local.uri, duration: local.duration } }, async () => {
      const uploaded = await uploadVoice(local.uri);
      await Api.sendMessage('', [], { path: uploaded.path, duration: local.duration });
      await load();
    });
  };

  const like = async (item: ChatMessage) => {
    if (!user) return navigation.navigate('Login');
    try {
      const data = await Api.likeMessage(item.id);
      setMessages((prev) => prev.map((m) => (m.id === item.id ? { ...m, likes: data.likes, liked: data.liked } : m)));
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '操作失败');
    }
  };

  const remove = async (item: ChatMessage) => {
    try {
      await Api.deleteMessage(item.id);
      setMessages((prev) => prev.filter((m) => m.id !== item.id));
      setStats((prev) => (prev ? { ...prev, today: Math.max(prev.today - 1, 0) } : prev));
      toast.show('已删除');
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '删除失败');
    }
  };

  /** 长按消息面板：复制 / 转发 / 收藏 / 撤回（他人消息为本地删除） */
  const openMessageMenu = (anchor: PopoverAnchor, item: ChatMessage, mine: boolean) => {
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
    if (mine) {
      actions.push({ key: 'recall', label: '撤回', icon: 'arrow-undo-outline', onPress: () => void remove(item) });
    } else {
      actions.push({
        key: 'delete',
        label: '删除',
        icon: 'trash-outline',
        onPress: () => {
          setMessages((prev) => prev.filter((m) => m.id !== item.id));
          toast.show('已删除');
        },
      });
    }
    pop.open(anchor, actions);
  };

  const subtitle =
    stats && (stats.today > 0 || stats.active > 0)
      ? `今日 ${stats.today} 条 · 最近 ${stats.active} 人发言`
      : messages.length > 0
        ? `最近 ${messages.length} 条消息`
        : '和大家打个招呼';

  return (
    <View style={styles.root}>
      <Backdrop />
      <TopBar
        title="公共聊天室"
        subtitle={subtitle}
        onBack={() => navigation.goBack()}
        right={
          user && call.enabled && showCall ? (
            <Press onPress={() => setCallOpen(true)} hitSlop={8} style={styles.hdrCallBtn} accessibilityLabel="发起通话">
              <Ionicons name="call-outline" size={20} color={colors.ink} />
            </Press>
          ) : undefined
        }
      />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {loading ? (
          <Loader text="进入群聊" />
        ) : (
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={{ padding: 12, paddingBottom: 24, gap: 16 }}
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            {notice ? (
              <View style={styles.announce}>
                <Ionicons name="megaphone" size={14} color={colors.blueDark} />
                <Text style={styles.announceText}>{notice}</Text>
              </View>
            ) : null}
            <View style={styles.notice}>
              <Ionicons name="shield-checkmark-outline" size={14} color={colors.blueDark} />
              <Text style={styles.noticeText}>友善交流，请勿发布广告与违规内容</Text>
            </View>
            {messages.length === 0 ? <Empty icon="chatbubbles-outline" title="还没有人发言" desc="来成为第一个打招呼的人" /> : null}
            {messages.map((item) => {
              // 领取提示：居中小胶囊，不进气泡 / 点赞流程
              if (item.type === 'red_packet_tip') {
                return <RedPacketTip key={item.id} packet={item.red_packet} viewerId={user?.id} />;
              }
              const mine = user?.id === item.user.id;
              const isVoice = item.type === 'voice' && !!item.voice;
              const pure = !isVoice && !!item.content && isEmojiOnly(item.content) && !(item.images && item.images.length);
              return (
                <View key={item.id} style={[styles.row, mine && styles.rowMine]}>
                  {!mine ? (
                    <Press onPress={() => navigation.navigate('UserProfile', { id: item.user.id })} hitSlop={4}>
                      <Avatar uri={item.user.avatar} name={item.user.nickname} size={S(45)} />
                    </Press>
                  ) : null}
                  <View style={{ maxWidth: S(250), alignItems: mine ? 'flex-end' : 'flex-start' }}>
                    <View style={[styles.metaRow, mine && { flexDirection: 'row-reverse' }]}>
                      <Text style={styles.metaName}>{mine ? '我' : item.user.nickname}</Text>
                      <UserBadges user={item.user} />
                      <Text style={styles.metaTime}>{timeAgo(item.created_at)}</Text>
                    </View>
                    {item.red_packet ? (
                      <RedPacketBubble
                        packet={item.red_packet}
                        onPress={() =>
                          setPacketModal({
                            packet: item.red_packet as RedPacketInfo,
                            fromName: mine ? '我' : item.user.nickname,
                            fromAvatar: mine ? user?.avatar : item.user.avatar,
                          })
                        }
                        onLongPress={(e) => openMessageMenu(anchorFromEvent(e), item, mine)}
                      />
                    ) : item.voice ? (
                      <VoiceBubble
                        voice={item.voice}
                        mine={mine}
                        accentColor={colors.blueDark}
                        onLongPress={(e) => openMessageMenu(anchorFromEvent(e), item, mine)}
                      />
                    ) : (
                      <PopoverTrigger
                        onOpen={(anchor) => openMessageMenu(anchor, item, mine)}
                        style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther, pure && styles.bubblePure]}
                      >
                        {item.content ? (
                          <RichText
                            text={item.content}
                            style={[styles.bubbleText, mine && styles.bubbleTextMine]}
                            emojiSize={24}
                            bigEmojiSize={56}
                            linkColor={mine ? '#bfdbfe' : undefined}
                          />
                        ) : null}
                        {item.images && item.images.length ? (
                          <MessageImages
                            images={item.images}
                            size={120}
                            onLongPress={(e) => openMessageMenu(anchorFromEvent(e), item, mine)}
                          />
                        ) : null}
                      </PopoverTrigger>
                    )}
                    <Press onPress={() => like(item)} hitSlop={6}>
                      <View style={styles.likeBtn}>
                        <Ionicons
                          name={item.liked ? 'heart' : 'heart-outline'}
                          size={13}
                          color={item.liked ? colors.danger : colors.faint}
                        />
                        <Text style={[styles.likeCount, item.liked && { color: colors.danger }]}>{item.likes}</Text>
                      </View>
                    </Press>
                  </View>
                  {mine ? (
                    <Press onPress={() => navigation.navigate('UserProfile', { id: user.id })} hitSlop={4}>
                      <Avatar uri={user?.avatar} name={user?.nickname} size={S(45)} />
                    </Press>
                  ) : null}
                </View>
              );
            })}
            <PendingMessageRow items={pending} avatarUri={user?.avatar} avatarName={user?.nickname} />
          </ScrollView>
        )}

        <MessageComposer
          value={text}
          onChangeText={setText}
          onSend={send}
          placeholder={user ? '说点什么…' : '登录后参与群聊'}
          maxLength={300}
          bottomInset={bottomPad}
          variant="wechat"
          onSendAssets={user ? sendAssets : undefined}
          onSendVoiceLocal={user ? sendVoiceLocal : undefined}
          onRedPacket={user ? () => setRedSendOpen(true) : () => navigation.navigate('Login')}
        />
      </KeyboardAvoidingView>

      <ForwardModal visible={!!forward} payload={forward} onClose={() => setForward(null)} />
      {pop.node}

      <RedPacketSendModal
        visible={redSendOpen}
        scene="group"
        balance={user?.cash ?? ''}
        onClose={() => setRedSendOpen(false)}
        onSent={async (amount, greeting, cover) => {
          setRedSendOpen(false);
          const pay = await askPayAuth({ subject: '发红包', amount: `￥${amount}` });
          if (!pay) throw Object.assign(new Error('已取消支付'), { silent: true });
          await Api.sendRedPacket('group', amount, greeting, 0, cover, pay);
          await load();
          refresh();
          setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
        }}
      />

      <RedPacketModal
        visible={!!packetModal}
        packet={packetModal?.packet || null}
        fromName={packetModal?.fromName || '好友'}
        fromAvatar={packetModal?.fromAvatar}
        onClose={() => setPacketModal(null)}
        onClaimed={(rp) => {
          setMessages((prev) =>
            prev.map((m) => (m.red_packet && m.red_packet.id === rp.id ? { ...m, red_packet: rp } : m)),
          );
          refresh();
          // 重新拉列表把刚写入的「你领取了 xx 的红包」提示带出来
          load().then(() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80));
        }}
        onUseSticker={
          user
            ? async (token) => {
                try {
                  await Api.sendMessage(token, []);
                  await load();
                } catch (err: any) {
                  toast.show(err?.message || '发送失败');
                }
              }
            : undefined
        }
      />

      <CallMemberSheet visible={callOpen} onClose={() => setCallOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  hdrCallBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  root: { flex: 1, backgroundColor: colors.bg },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.75)',
    borderRadius: radius.pill,
    paddingVertical: 7,
    paddingHorizontal: 12,
    alignSelf: 'center',
  },
  noticeText: { fontSize: 10.5, color: colors.muted, fontWeight: '600' },
  announce: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: colors.softBlue,
    borderRadius: radius.md,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  announceText: { flex: 1, fontSize: 11.5, color: colors.blueDark, fontWeight: '600', lineHeight: 17 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  rowMine: { justifyContent: 'flex-end' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 5, paddingHorizontal: 2 },
  metaName: { fontSize: 10.5, color: colors.muted, fontWeight: '700' },
  metaTime: { fontSize: 9.5, color: colors.faint },
  bubble: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 4 },
  bubbleOther: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 4 },
  bubbleMine: { backgroundColor: '#95EC69', borderTopRightRadius: 4 },
  bubbleText: { fontSize: 16, color: '#111111', lineHeight: 22 },
  bubbleTextMine: { color: '#111111' },
  bubblePure: {
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    elevation: 0,
    shadowOpacity: 0,
  },
  likeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.72)',
  },
  likeCount: { fontSize: 10, color: colors.faint, fontWeight: '600' },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  input: {
    flex: 1,
    backgroundColor: '#f4f7fc',
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13,
    color: colors.ink,
    maxHeight: 96,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.blueDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
