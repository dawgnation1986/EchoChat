import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError, DMMessage, GiftInfo, RedPacketInfo, User } from '../../shared/lib/api';
import { useAuth } from '../../shared/lib/auth';
import { useKeyboardHeight } from '../../shared/lib/keyboard';
import { useOptimistic } from '../../shared/lib/optimistic';
import { PendingMessageRow } from '../../shared/components/pending-message-row';
import { uploadImageAsset, pickImages } from '../../shared/lib/upload';
import { uploadVoice } from '../../shared/lib/voice';
import { RootStackParamList } from '../../shared/navigation';
import { colors, radius, shadow } from '../../shared/theme/theme';
import { isEmojiOnly } from '../../shared/lib/emoji';
import { UserBadges } from '../../shared/components/user-badge';
import { useTheme } from '../../shared/theme/theme-mode';
import { useCall } from '../../shared/call/call-context';
import { useFeature } from '../../shared/lib/features';
import { Avatar, Backdrop, Empty, Loader, Press, TopBar, useToast } from '../../shared/components/ui';
import { RichText } from '../../shared/components/rich-text';
import { MessageImages } from '../../shared/components/message-images';
import { MessageComposer } from '../../shared/components/message-composer';
import { RedPacketBubble, RedPacketModal, RedPacketSendModal, RedPacketTip } from '../../shared/components/red-packet';
import { askPayAuth } from '../../shared/components/PayAuth';
import { GiftBubble } from '../../shared/components/gift';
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
import { timeAgo } from '../../shared/lib/utils';
import { addRealtimeListener } from '../../shared/lib/realtime';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type DMRoute = RouteProp<RootStackParamList, 'DM'>;

export function DMScreen() {
  const route = useRoute<DMRoute>();
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user, refresh } = useAuth();
  const { t } = useTheme();
  const { width: winW } = useWindowDimensions();
  const S = (px: number) => Math.round((px * Math.min(winW || 375, 480)) / 375);
  const call = useCall();
  const voiceOn = useFeature('call.voice');
  const videoOn = useFeature('call.video');
  const { id } = route.params;
  const [messages, setMessages] = useState<DMMessage[]>([]);
  const [other, setOther] = useState<User | null>(null);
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

  // 拉取会话消息时后端会把对方发来的消息标记为已读
  const load = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      const data = await Api.dmMessages(id, 0);
      setMessages(data.list);
      setOther(data.user);
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '加载私信失败');
    } finally {
      setLoading(false);
    }
  }, [id, toast, user]);

  // WebSocket 实时：对方 / 自己发来新私信时立刻刷新（轮询兜底不需要）
  useEffect(() => {
    if (!user) return undefined;
    const unsub = addRealtimeListener((ev) => {
      if (ev.type === 'dm_update' && (ev.a === user.id || ev.b === user.id)) load();
    });
    return () => unsub();
  }, [load, user]);

  // 从选礼物页 / 地址页返回时重新拉消息，礼物状态与气泡能及时更新
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // 键盘弹出后消息列表可视区域变小，重新贴到最后一条
  useEffect(() => {
    if (keyboardHeight <= 0) return;
    const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    return () => clearTimeout(timer);
  }, [keyboardHeight]);

  /** 乐观发送：立即上屏，转圈直至接口成功；失败显示红色感叹号，点一下重试 */
  const send = (content: string, images: string[]) => {
    if (!user) {
      navigation.navigate('Login');
      return;
    }
    if (!content.trim() && images.length === 0) return;
    sendPending({ content: content.trim(), images }, async () => {
      await Api.dmSend(id, content.trim(), images);
      await load();
    });
  };

  const sendAssets = (assets: any[]) => {
    if (!user) {
      navigation.navigate('Login');
      return;
    }
    const localUris = assets.map((a) => String(a.uri));
    const run = async () => {
      const paths: string[] = [];
      for (const asset of assets) {
        const up = await uploadImageAsset(asset);
        if (up?.path) paths.push(up.path);
      }
      if (!paths.length) throw new Error('图片上传失败');
      await Api.dmSend(id, '', paths);
      await load();
    };
    sendPending({ images: localUris }, run);
  };

  const sendVoiceLocal = (local: { uri: string; duration: number }) => {
    if (!user) {
      navigation.navigate('Login');
      return;
    }
    sendPending({ voice: { url: local.uri, duration: local.duration } }, async () => {
      const uploaded = await uploadVoice(local.uri);
      await Api.dmSend(id, '', [], { path: uploaded.path, duration: local.duration });
      await load();
    });
  };

  const removeLocal = (messageId: number) => setMessages((prev) => prev.filter((m) => m.id !== messageId));

  const recallMessage = async (item: DMMessage) => {
    try {
      await Api.dmDeleteMessage(item.id);
      removeLocal(item.id);
      toast.show('已撤回');
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '撤回失败，请稍后再试');
    }
  };

  /** 长按消息面板：复制 / 转发 / 收藏（文字、图片、语音）/ 撤回或删除 */
  const openMessageMenu = (anchor: PopoverAnchor, item: DMMessage, mine: boolean) => {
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
      actions.push({ key: 'recall', label: '撤回', icon: 'arrow-undo-outline', onPress: () => void recallMessage(item) });
    } else {
      actions.push({
        key: 'delete',
        label: '删除',
        icon: 'trash-outline',
        onPress: () => {
          removeLocal(item.id);
          toast.show('已删除');
        },
      });
    }
    pop.open(anchor, actions);
  };

  const nickname = other?.nickname || route.params.nickname || '私信';

  return (
    <View style={[styles.root, { backgroundColor: t.bg }]}>
      <Backdrop />
      <TopBar
        title={nickname}
        subtitle="私信"
        onBack={() => navigation.goBack()}
        right={
          user && other && call.enabled && (voiceOn || videoOn) ? (
            <View style={styles.hdrCallRow}>
              {voiceOn ? (
                <Press onPress={() => void call.startCall(other as any, 1)} hitSlop={8} style={styles.hdrCallBtn} accessibilityLabel="语音通话">
                  <Ionicons name="call-outline" size={19} color={t.text} />
                </Press>
              ) : null}
              {videoOn ? (
                <Press onPress={() => void call.startCall(other as any, 2)} hitSlop={8} style={styles.hdrCallBtn} accessibilityLabel="视频通话">
                  <Ionicons name="videocam-outline" size={21} color={t.text} />
                </Press>
              ) : null}
            </View>
          ) : undefined
        }
      />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        {!user ? (
          <Empty
            icon="lock-closed-outline"
            title="登录后查看私信"
            actionLabel="去登录"
            onAction={() => navigation.navigate('Login')}
          />
        ) : loading ? (
          <Loader text="加载私信" />
        ) : (
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={{ padding: 12, paddingBottom: 24, gap: 16 }}
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            {messages.length === 0 ? (
              <Empty icon="chatbubble-ellipses-outline" title="还没有聊天记录" desc={`给 ${nickname} 打个招呼吧`} />
            ) : null}
            {messages.map((item) => {
              // 领取提示：居中小胶囊，不进气泡流程
              if (item.type === 'red_packet_tip') {
                return <RedPacketTip key={item.id} packet={item.red_packet} viewerId={user.id} />;
              }
              const mine = item.from_id === user.id;
              const isVoice = item.type === 'voice' && !!item.voice;
              const pure = !isVoice && !!item.content && isEmojiOnly(item.content) && !(item.images && item.images.length);
              return (
                <View key={item.id} style={[styles.row, mine && styles.rowMine]}>
                  {!mine ? (
                    <Press onPress={() => navigation.navigate('UserProfile', { id })} hitSlop={6} accessibilityLabel="查看主页">
                      <Avatar uri={other?.avatar} name={other?.nickname} size={S(45)} />
                    </Press>
                  ) : null}
                  <View style={{ maxWidth: S(250), alignItems: mine ? 'flex-end' : 'flex-start' }}>
                    <View style={[styles.metaRow, mine && { flexDirection: 'row-reverse' }]}>
                      <Press
                        onPress={() => (mine ? navigation.navigate('UserProfile', { id: user.id }) : navigation.navigate('UserProfile', { id }))}
                        hitSlop={6}
                      >
                        <Text style={[styles.metaName, { color: mine ? t.muted : '#576B95' }]}>
                          {mine ? '我' : nickname}
                        </Text>
                      </Press>
                      <UserBadges user={mine ? user : other} />
                      <Text style={[styles.metaTime, { color: t.faint }]}>{timeAgo(item.created_at)}</Text>
                    </View>
                    {item.red_packet ? (
                      <RedPacketBubble
                        packet={item.red_packet}
                        onPress={() =>
                          setPacketModal({
                            packet: item.red_packet as RedPacketInfo,
                            fromName: mine ? '我' : nickname,
                            fromAvatar: mine ? user.avatar : other?.avatar,
                          })
                        }
                        onLongPress={(e) => openMessageMenu(anchorFromEvent(e), item, mine)}
                      />
                    ) : item.gift ? (
                      <GiftBubble
                        gift={item.gift}
                        onPress={() => navigation.navigate('Gift', { id: (item.gift as GiftInfo).id })}
                        onLongPress={(e) => openMessageMenu(anchorFromEvent(e), item, mine)}
                      />
                    ) : item.voice ? (
                      <VoiceBubble
                        voice={item.voice}
                        mine={mine}
                        accentColor={t.accent}
                        onLongPress={(e) => openMessageMenu(anchorFromEvent(e), item, mine)}
                      />
                    ) : (
                      <PopoverTrigger onOpen={(anchor) => openMessageMenu(anchor, item, mine)}>
                        <View
                          style={[
                            styles.bubble,
                            mine
                              ? { backgroundColor: '#95EC69', borderTopRightRadius: 4 }
                              : { backgroundColor: '#FFFFFF', borderTopLeftRadius: 4 },
                            pure && styles.bubblePure,
                          ]}
                        >
                          {item.content ? (
                            <RichText
                              text={item.content}
                              style={[styles.bubbleText, { color: mine ? '#111111' : t.text }]}
                              emojiSize={24}
                              bigEmojiSize={56}
                              linkColor={mine ? '#576B95' : undefined}
                            />
                          ) : null}
                          {item.images && item.images.length ? (
                            <MessageImages
                              images={item.images}
                              size={120}
                              onLongPress={(e) => openMessageMenu(anchorFromEvent(e), item, mine)}
                            />
                          ) : null}
                        </View>
                      </PopoverTrigger>
                    )}
                  </View>
                  {mine ? (
                    <Press onPress={() => navigation.navigate('UserProfile', { id: user.id })} hitSlop={6}>
                      <Avatar uri={user.avatar} name={user.nickname} size={S(45)} />
                    </Press>
                  ) : null}
                </View>
              );
            })}
            <PendingMessageRow items={pending} avatarUri={user.avatar} avatarName={user.nickname} />
          </ScrollView>
        )}

        <MessageComposer
          value={text}
          onChangeText={setText}
          onSend={send}
          placeholder={user ? `发私信给 ${nickname}` : '登录后发送私信'}
          maxLength={500}
          bottomInset={bottomPad}
          variant="wechat"
          onSendAssets={user ? sendAssets : undefined}
          onSendVoiceLocal={user ? sendVoiceLocal : undefined}
          onRedPacket={user ? () => setRedSendOpen(true) : () => navigation.navigate('Login')}
          onGift={
            user
              ? () => navigation.navigate('GiftPicker', { toId: id, toName: nickname })
              : () => navigation.navigate('Login')
          }
        />
      </KeyboardAvoidingView>

      <RedPacketSendModal
        visible={redSendOpen}
        scene="dm"
        toName={nickname}
        balance={user?.cash ?? ''}
        onClose={() => setRedSendOpen(false)}
        onSent={async (amount, greeting, cover) => {
          setRedSendOpen(false);
          const pay = await askPayAuth({ subject: '发红包', amount: `￥${amount}` });
          if (!pay) throw Object.assign(new Error('已取消支付'), { silent: true });
          await Api.sendRedPacket('dm', amount, greeting, id, cover, pay);
          await load();
          refresh();
        }}
      />

      <ForwardModal visible={!!forward} payload={forward} onClose={() => setForward(null)} />
      {pop.node}

      <RedPacketModal
        visible={!!packetModal}
        packet={packetModal?.packet || null}
        fromName={packetModal?.fromName || nickname}
        fromAvatar={packetModal?.fromAvatar}
        onClose={() => setPacketModal(null)}
        onClaimed={(rp) => {
          setMessages((prev) =>
            prev.map((m) => (m.red_packet && m.red_packet.id === rp.id ? { ...m, red_packet: rp } : m)),
          );
          refresh();
          // 重新拉列表把刚写入的领取提示带出来
          load().then(() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80));
        }}
        onUseSticker={
          user
            ? async (token) => {
                try {
                  await Api.dmSend(id, token, []);
                  await load();
                } catch (err: any) {
                  toast.show(err?.message || '发送失败');
                }
              }
            : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hdrCallRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  hdrCallBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  root: { flex: 1, backgroundColor: colors.bg },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  rowMine: { justifyContent: 'flex-end' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 5, paddingHorizontal: 2 },
  metaName: { fontSize: 10.5, fontWeight: '700', color: colors.muted, maxWidth: 140 },
  metaTime: { fontSize: 9.5, color: colors.faint },
  bubble: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 4 },
  bubbleText: { fontSize: 16, lineHeight: 22 },
  bubblePure: {
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
    paddingVertical: 0,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    elevation: 0,
    shadowOpacity: 0,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 10,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  input: {
    flex: 1,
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
