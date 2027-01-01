import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';

import { getEmoji, parseEmojiToken } from '../lib/emoji';
import { useWindowDimensions } from 'react-native';
import { pickImages, uploadImageAsset, UploadedImage } from '../lib/upload';
import { uploadVoice } from '../lib/voice';
import { useTheme } from '../theme/theme-mode';
import { useHoldRecorder } from '../voice/recorder';
import { hideVoiceLayer, showVoiceLayer } from '../voice/voice-layer';
import { EmojiPanel } from './emoji-panel';
import { RedPacketIcon } from './red-packet';
import { Press, useToast } from './ui';
import { VoiceHoldBar } from './voice-input';

type Variant = 'simple' | 'wechat';

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  /** 发送：返回成功（resolve）后组件会清空输入与待发图片；抛错/失败会保留输入 */
  onSend: (content: string, images: string[]) => Promise<void> | void;
  placeholder?: string;
  maxLength?: number;
  maxImages?: number;
  bottomInset?: number;
  replyTo?: { nickname: string; onCancel: () => void } | null;
  style?: StyleProp<ViewStyle>;
  autoFocus?: boolean;
  /** 群聊/私信：点 ＋ 面板里的「红包」入口（不传则不显示红包格子） */
  onRedPacket?: () => void;
  /** 私信：点 ＋ 面板里的「礼物」入口（不传则不显示礼物格子） */
  onGift?: () => void;
  /** 群聊：点 ＋ 面板里的「文件」入口（上传群附件，不传则不显示文件格子） */
  onPickFile?: () => void;
  /** 额外 ＋ 面板格子（群聊的群公告/群成员/群信息等） */
  extraActions?: { key: string; label: string; icon: keyof typeof Ionicons.glyphMap; color?: string; onPress: () => void }[];
  /** wechat：语音录完并上传成功后的回调；不传则麦克风保持旧提示 */
  onSendVoice?: (voice: { path: string; url: string; duration: number }) => Promise<void> | void;
  /** wechat 乐观发送：选完图片直接拿到原图 assets（由页面先显示本地图片再上传） */
  onSendAssets?: (assets: ImagePicker.ImagePickerAsset[]) => Promise<void> | void;
  /** wechat 乐观发送：录音结束直接拿到本地文件 uri（由页面先显示语音气泡再上传） */
  onSendVoiceLocal?: (voice: { uri: string; duration: number }) => Promise<void> | void;
  /**
   * simple：论坛回复 / 源码评论 —— [输入框][表情][＋][发送圆钮]（表情以 token 插入文本，图片先待发再一起发送）
   * wechat：群聊 / 私信 / 客服 —— 1:1 微信输入栏 [语音][输入框][表情][＋/发送]（表情在输入框内预览，选图直接发送）
   */
  variant?: Variant;
};

type StickerPreview = { token: string; source: number | { uri: string } };

/**
 * 消息输入控件：
 * - wechat 变体按微信做：空内容时最右是 ⊕，输入框里有文字/表情预览时变成圆形发送钮；
 *   从面板选的表情会以小图预览在输入框内，点发送才发出；从相册选图上传完成后直接发送。
 * - simple 变体用于论坛回复与源码评论：表情 token 直接插入文本，图片先挂待发栏再点发送。
 */
export function MessageComposer({
  value,
  onChangeText,
  onSend,
  placeholder,
  maxLength = 500,
  maxImages = 6,
  bottomInset = 0,
  replyTo,
  style,
  autoFocus,
  onRedPacket,
  onGift,
  onPickFile,
  extraActions,
  onSendVoice,
  onSendAssets,
  onSendVoiceLocal,
  variant = 'simple',
}: Props) {
  const navigation = useNavigation<any>();
  const { width: winW } = useWindowDimensions();
  const S = (px: number) => Math.round((px * Math.min(winW || 375, 480)) / 375);
  const { t } = useTheme();
  const soft = t.mode === 'soft';
  const toast = useToast();
  const isWechat = variant === 'wechat';
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [uploading, setUploading] = useState(0);
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<'emoji' | 'plus' | null>(null);
  const [sticker, setSticker] = useState<StickerPreview | null>(null);
  const [inputW, setInputW] = useState(0);
  const [inputH, setInputH] = useState(20);
  const inputRef = useRef<any>(null);

  /* —— 语音消息：按住说话（全屏语音层与 Agent 同款，松开上传后回调 onSendVoice） —— */
  const [voiceMode, setVoiceMode] = useState(false);
  const [voiceStage, setVoiceStage] = useState<'ready' | 'recording' | 'processing'>('ready');
  const voiceStageRef = useRef<'ready' | 'recording' | 'processing'>('ready');
  voiceStageRef.current = voiceStage;
  /** 按住说话时手指上滑到取消区 */
  const [voiceCancelling, setVoiceCancelling] = useState(false);
  const voiceCancellingRef = useRef(false);
  voiceCancellingRef.current = voiceCancelling;
  const recorder = useHoldRecorder();
  const recorderRef = useRef(recorder);
  recorderRef.current = recorder;
  const permRef = useRef<boolean | null>(null);
  const pressingRef = useRef(false);
  const recordingRef = useRef(false);
  const preparingRef = useRef(false);
  const cancelledRef = useRef(false);
  const startAtRef = useRef(0);
  const recStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onSendVoiceRef = useRef(onSendVoice);
  onSendVoiceRef.current = onSendVoice;
  const onSendVoiceLocalRef = useRef(onSendVoiceLocal);
  onSendVoiceLocalRef.current = onSendVoiceLocal;
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const clearRecTimer = () => {
    if (recStopRef.current) {
      clearTimeout(recStopRef.current);
      recStopRef.current = null;
    }
  };

  /** 麦克风权限只确认一次并缓存：已授权时按住说话不用再等系统弹窗 */
  const ensureMicPermission = async (): Promise<boolean> => {
    if (Platform.OS === 'web') return true;
    if (permRef.current === true) return true;
    const ok = await recorderRef.current.ensurePermission();
    // 未授权不缓存 false：用户去系统设置里开启后回来还能再试
    permRef.current = ok ? true : null;
    return ok;
  };

  const dropRecording = () => {
    cancelledRef.current = true;
    pressingRef.current = false;
    recordingRef.current = false;
    setVoiceCancelling(false);
    clearRecTimer();
    void recorderRef.current.cancel();
  };

  const finishVoice = async (cancelled: boolean) => {
    pressingRef.current = false;
    clearRecTimer();
    if (!recordingRef.current) return; // 还没真正开录：由 beginHold 收尾
    recordingRef.current = false;
    const elapsed = Date.now() - startAtRef.current;
    if (cancelled || cancelledRef.current) {
      void recorderRef.current.cancel();
      setVoiceStage('ready');
      return;
    }
    if (elapsed < 800) {
      void recorderRef.current.cancel();
      setVoiceStage('ready');
      toastRef.current.show('说话时间太短');
      return;
    }
    setVoiceStage('processing');
    let uri: string | null = null;
    let durationMs = elapsed;
    try {
      const result = await recorderRef.current.stop();
      uri = result?.uri || null;
      if (result?.durationMs) durationMs = result.durationMs;
    } catch {
      uri = null;
    }
    if (!uri) {
      setVoiceStage('ready');
      toastRef.current.show('录音失败，请重试');
      return;
    }
    if (!onSendVoiceRef.current && !onSendVoiceLocalRef.current) {
      setVoiceStage('ready');
      toastRef.current.show('语音消息暂未开放');
      return;
    }
    const duration = Math.max(1, Math.min(60, Math.round(durationMs / 1000)));
    if (onSendVoiceLocalRef.current) {
      setVoiceStage('ready');
      try {
        await Promise.resolve(onSendVoiceLocalRef.current({ uri, duration }));
      } catch {
        // 页面自行处理失败状态
      }
      return;
    }
    setBusy(true);
    try {
      const uploaded = await uploadVoice(uri);
      await Promise.resolve(
        onSendVoiceRef.current!({ path: uploaded.path, url: uploaded.url, duration }),
      );
      setVoiceStage('ready');
    } catch (err: any) {
      setVoiceStage('ready');
      toastRef.current.show(err?.message || '语音发送失败');
    } finally {
      setBusy(false);
    }
  };
  const finishVoiceRef = useRef(finishVoice);
  finishVoiceRef.current = finishVoice;

  const beginHold = async () => {
    if (preparingRef.current || recordingRef.current || busyRef.current) return;
    if (!onSendVoiceRef.current && !onSendVoiceLocalRef.current) {
      pressingRef.current = false;
      toastRef.current.show('语音消息暂未开放');
      return;
    }
    preparingRef.current = true;
    try {
      const allowed = await ensureMicPermission();
      if (!allowed) {
        pressingRef.current = false;
        toastRef.current.show('需要麦克风权限才能发语音，请在系统设置中开启');
        return;
      }
      if (!pressingRef.current) return; // 授权期间已松手
      setPanel(null);
      Keyboard.dismiss();
      setVoiceStage('recording');
      try {
        await recorderRef.current.start();
      } catch (err: any) {
        pressingRef.current = false;
        setVoiceStage('ready');
        toastRef.current.show(err?.message || '录音启动失败，请检查麦克风权限');
        return;
      }
      if (!pressingRef.current) {
        void recorderRef.current.cancel();
        setVoiceStage('ready');
        if (!cancelledRef.current) toastRef.current.show('说话时间太短');
        return;
      }
      recordingRef.current = true;
      startAtRef.current = Date.now();
      // 微信同款 60 秒上限，到点自动结束并发送
      recStopRef.current = setTimeout(() => {
        void finishVoiceRef.current(false);
      }, 60000);
    } finally {
      preparingRef.current = false;
    }
  };
  const beginHoldRef = useRef(beginHold);
  beginHoldRef.current = beginHold;

  const holdStart = () => {
    if (preparingRef.current || recordingRef.current || busyRef.current) {
      pressingRef.current = false;
      return;
    }
    cancelledRef.current = false;
    pressingRef.current = true;
    setVoiceCancelling(false);
    if (panel) setPanel(null);
    Keyboard.dismiss();
    void beginHoldRef.current();
  };

  const holdEnd = (cancelled?: boolean) => {
    setVoiceCancelling(false);
    if (cancelled) cancelledRef.current = true;
    void finishVoiceRef.current(!!cancelled);
  };

  /** 语音层上的取消/收起：立刻放弃这次录音回到「按住 说话」 */
  const cancelVoice = () => {
    dropRecording();
    setVoiceStage('ready');
  };
  const cancelVoiceRef = useRef(cancelVoice);
  cancelVoiceRef.current = cancelVoice;

  // 语音全屏层投到 App 根部渲染（与 Agent 同款整屏界面）；只在录音/发送阶段显示
  useEffect(() => {
    if (!isWechat || !voiceMode || voiceStage === 'ready') {
      hideVoiceLayer();
      return;
    }
    showVoiceLayer({
      stage: voiceStage === 'processing' ? 'processing' : 'recording',
      volumeRef: recorderRef.current.volumeRef,
      processingLabel: '正在发送…',
      wechat: true,
      cancelling: voiceCancelling,
      onCancel: () => cancelVoiceRef.current(),
      onExit: () => cancelVoiceRef.current(),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWechat, voiceMode, voiceStage, voiceCancelling]);

  useEffect(() => {
    return () => {
      clearRecTimer();
      hideVoiceLayer();
      if (recordingRef.current) {
        recordingRef.current = false;
        void recorderRef.current.cancel();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Web 端兜底：全屏语音层盖住后鼠标松开也能结束录音
  useEffect(() => {
    if (Platform.OS !== 'web' || voiceStage !== 'recording') return;
    const finish = () => {
      const cancelled = voiceCancellingRef.current;
      setVoiceCancelling(false);
      if (cancelled) cancelledRef.current = true;
      void finishVoiceRef.current(cancelled);
    };
    const w = globalThis as any;
    w.addEventListener?.('pointerup', finish);
    w.addEventListener?.('mouseup', finish);
    return () => {
      w.removeEventListener?.('pointerup', finish);
      w.removeEventListener?.('mouseup', finish);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceStage]);

  /** 切到/切出语音输入：进入时提前要一次麦克风权限，按住说话时就不用等弹窗 */
  const toggleVoiceMode = () => {
    if (!onSendVoice && !onSendVoiceLocal) {
      toast.show('语音消息暂未开放');
      return;
    }
    Keyboard.dismiss();
    setPanel(null);
    if (voiceMode) {
      dropRecording();
      setVoiceStage('ready');
      setVoiceMode(false);
      return;
    }
    setVoiceMode(true);
    ensureMicPermission()
      .then((granted) => {
        if (!granted) toast.show('需要麦克风权限才能发语音，请在系统设置中开启');
      })
      .catch(() => undefined);
  };

  // Web 端精确量 textarea 的内容高度（1~4 行，20~80px），原生端 multiline 自己长高
  useEffect(() => {
    if (Platform.OS !== 'web' || !isWechat) return;
    const el: any = inputRef.current;
    if (!el || typeof el.scrollHeight !== 'number') return;
    // 临时隐藏滚动条：否则内容溢出时 Windows 经典滚动条会挤掉宽度，多算一行
    const oldH = el.style.height;
    const oldO = el.style.overflow;
    el.style.overflow = 'hidden';
    el.style.height = 'auto';
    const next = Math.max(20, Math.min(80, el.scrollHeight));
    el.style.height = oldH;
    el.style.overflow = oldO;
    setInputH((prev) => (prev === next ? prev : next));
  }, [value, inputW, isWechat, sticker]);

  const trimmed = value.trim();
  const canSend =
    (trimmed.length > 0 || (isWechat && !!sticker) || images.length > 0) && uploading === 0 && !busy;
  const showSend = trimmed.length > 0 || (isWechat && !!sticker) || images.length > 0 || uploading > 0;

  const togglePanel = (next: 'emoji' | 'plus') => {
    Keyboard.dismiss();
    setPanel((prev) => (prev === next ? null : next));
  };

  const insertToken = (token: string) => {
    if (value.length + token.length > maxLength) {
      toast.show(`最多 ${maxLength} 字`);
      return;
    }
    onChangeText(value + token);
  };

  /** simple：把 token 插进文本；wechat：变成输入框内的表情预览 */
  const pickEmoji = (token: string) => {
    if (!isWechat) {
      insertToken(token);
      return;
    }
    const parsed = parseEmojiToken(token);
    const item = parsed ? getEmoji(parsed.pack, parsed.id) : undefined;
    if (!item) return;
    setSticker({ token, source: item.source });
    setPanel(null);
  };

  /** 表情面板删除键：先清掉已选表情预览，否则删掉最后一个文字/表情 token */
  const deleteLast = () => {
    if (isWechat && sticker) {
      setSticker(null);
      return;
    }
    if (!value) return;
    const m = value.match(/\[e:[a-z0-9]+:[0-9a-z]+\]$/i);
    onChangeText(m ? value.slice(0, -m[0].length) : value.slice(0, -1));
  };

  const openEmojiManage = () => {
    setPanel(null);
    try {
      navigation.navigate('CustomEmoji');
    } catch {
      // 非导航环境忽略
    }
  };

  /** wechat：选图 → 上传 → 直接发送（不经过待发栏和发送钮） */
  const chooseImagesDirect = async () => {
    setPanel(null);
    try {
      const assets = await pickImages(maxImages);
      if (!assets.length) return;
      if (onSendAssets) {
        // 乐观发送：先把本地图片气泡显示出来，再在页面里后台上传（失败可重试）
        try {
          await Promise.resolve(onSendAssets(assets));
        } catch {
          // 页面自行处理失败状态
        }
        return;
      }
      setBusy(true);
      const paths: string[] = [];
      for (const asset of assets) {
        if (paths.length >= maxImages) break;
        try {
          const data = await uploadImageAsset(asset);
          paths.push(data.path);
        } catch (err: any) {
          toast.show(err?.message || '图片上传失败');
        }
      }
      if (paths.length) {
        try {
          await Promise.resolve(onSend('', paths));
        } catch (err: any) {
          toast.show(err?.message || '图片发送失败');
        }
      }
    } catch (err: any) {
      toast.show(err?.message || '选择图片失败');
    } finally {
      setBusy(false);
    }
  };

  /** simple：选图后放进待发栏 */
  const chooseImagesPending = async () => {
    const remain = maxImages - images.length - uploading;
    if (remain <= 0) {
      toast.show(`最多发送 ${maxImages} 张图片`);
      return;
    }
    try {
      const assets = await pickImages(remain);
      if (!assets.length) return;
      setUploading((n) => n + assets.length);
      for (const asset of assets) {
        try {
          const data = await uploadImageAsset(asset);
          setImages((prev) => (prev.length >= maxImages ? prev : [...prev, data]));
        } catch (err: any) {
          toast.show(err?.message || '图片上传失败');
        } finally {
          setUploading((n) => Math.max(0, n - 1));
        }
      }
      setPanel(null);
    } catch (err: any) {
      toast.show(err?.message || '选择图片失败');
    }
  };

  const removeImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const send = async () => {
    if (!canSend) return;
    const content = isWechat && sticker ? [sticker.token, trimmed].filter(Boolean).join(' ') : trimmed;
    setBusy(true);
    try {
      await Promise.resolve(onSend(content, images.map((item) => item.path)));
      onChangeText('');
      setImages([]);
      setSticker(null);
      setPanel(null);
    } catch {
      // 发送失败保留内容，错误提示由调用方 toast
    } finally {
      setBusy(false);
    }
  };

  const renderPlusPanel = () => (
    <View
      style={[
        styles.plusPanel,
        { backgroundColor: isWechat ? '#F7F7F7' : t.card },
        isWechat && extraActions?.length ? { minHeight: S(200) } : { minHeight: S(156) },
      ]}
    >
      <Press onPress={isWechat ? chooseImagesDirect : chooseImagesPending} hitSlop={4}>
        <View style={styles.plusTileWrap}>
          <View style={[styles.plusTile, { backgroundColor: soft ? t.sunken : '#ffffff' }]}>
            <Ionicons name="image-outline" size={Math.round(S(60) * 0.53)} color={t.body} />
          </View>
          <Text style={[styles.plusLabel, { color: t.muted }]}>相册</Text>
        </View>
      </Press>
      {isWechat && onPickFile ? (
        <Press
          onPress={() => {
            setPanel(null);
            onPickFile();
          }}
          hitSlop={4}
        >
          <View style={styles.plusTileWrap}>
            <View style={[styles.plusTile, { backgroundColor: soft ? t.sunken : '#ffffff' }]}>
              <Ionicons name="folder-open-outline" size={Math.round(S(60) * 0.53)} color="#2782D7" />
            </View>
            <Text style={[styles.plusLabel, { color: t.muted }]}>文件</Text>
          </View>
        </Press>
      ) : null}
      {isWechat && onRedPacket ? (
        <Press
          onPress={() => {
            setPanel(null);
            onRedPacket();
          }}
          hitSlop={4}
        >
          <View style={styles.plusTileWrap}>
            <View style={[styles.plusTile, { backgroundColor: soft ? t.sunken : '#ffffff' }]}>
              <RedPacketIcon size={27} />
            </View>
            <Text style={[styles.plusLabel, { color: t.muted }]}>红包</Text>
          </View>
        </Press>
      ) : null}
      {isWechat && onGift ? (
        <Press
          onPress={() => {
            setPanel(null);
            onGift();
          }}
          hitSlop={4}
        >
          <View style={styles.plusTileWrap}>
            <View style={[styles.plusTile, { backgroundColor: soft ? t.sunken : '#ffffff' }]}>
              <Ionicons name="gift-outline" size={Math.round(S(60) * 0.53)} color="#F59E0B" />
            </View>
            <Text style={[styles.plusLabel, { color: t.muted }]}>礼物</Text>
          </View>
        </Press>
      ) : null}
      <Press onPress={() => setPanel('emoji')} hitSlop={4}>
        <View style={styles.plusTileWrap}>
          <View style={[styles.plusTile, { backgroundColor: soft ? t.sunken : '#ffffff' }]}>
            <Ionicons name="happy-outline" size={Math.round(S(60) * 0.53)} color={t.body} />
          </View>
          <Text style={[styles.plusLabel, { color: t.muted }]}>表情包</Text>
        </View>
      </Press>
      {isWechat && extraActions?.length
        ? extraActions.map((item) => (
            <Press
              key={item.key}
              hitSlop={4}
              onPress={() => {
                setPanel(null);
                item.onPress();
              }}
            >
              <View style={styles.plusTileWrap}>
                <View style={[styles.plusTile, { backgroundColor: soft ? t.sunken : '#ffffff' }]}>
                  <Ionicons name={item.icon} size={26} color={item.color || '#576B95'} />
                </View>
                <Text style={[styles.plusLabel, { color: t.muted }]}>{item.label}</Text>
              </View>
            </Press>
          ))
        : null}
      <Text style={[styles.plusHint, { color: t.faint }]}>
        {isWechat ? '选图后直接发送，单张 ≤ 6MB' : '支持图片 + 文字一起发，单张 ≤ 6MB'}
      </Text>
    </View>
  );

  /* ------------------------------------------------------------------ 微信风输入栏（群聊 / 私信 / 客服） */
  if (isWechat) {
    return (
      <View
        style={[
          styles.wxRoot,
          { backgroundColor: '#F7F7F7', borderTopColor: '#E5E5E5' },
          style,
        ]}
      >
        <View style={styles.wxBar}>
          {voiceMode ? (
            <VoiceHoldBar
              style={styles.wxHoldWrap}
              pressed={voiceStage !== 'ready'}
              cancelling={voiceCancelling}
              onExit={() => {
                dropRecording();
                setVoiceStage('ready');
                setVoiceMode(false);
              }}
              onEmoji={() => togglePanel('emoji')}
              onPlus={() => togglePanel('plus')}
              onPressIn={holdStart}
              onPressOut={holdEnd}
              onMoveChange={(c) => setVoiceCancelling(c)}
            />
          ) : (
            <>
              <Press onPress={toggleVoiceMode} hitSlop={8} style={[styles.wxIconBtn, { width: S(32), height: S(38) }]} accessibilityLabel="切换语音输入">
                <View style={[styles.wxVoiceCircle, { width: S(28), height: S(28), borderRadius: S(14) }]}>
                  <Ionicons name="volume-medium" size={Math.round(S(28) * 0.56)} color="#111111" />
                </View>
              </Press>

              <View
                style={[styles.wxInputWrap, { minHeight: S(38), maxHeight: S(100), paddingVertical: S(4) }]}
                onLayout={(e) => setInputW(Math.round(e.nativeEvent.layout.width))}
              >
                {sticker ? (
                  <Press onPress={() => setSticker(null)} hitSlop={4}>
                    <View style={styles.wxStickerBox}>
                      <Image source={sticker.source} style={styles.wxStickerImg} contentFit="contain" />
                      <View style={styles.wxStickerX}>
                        <Ionicons name="close" size={9} color="#ffffff" />
                      </View>
                    </View>
                  </Press>
                ) : null}
                <TextInput
                  ref={inputRef}
                  value={value}
                  onChangeText={onChangeText}
                  placeholder={sticker ? '' : placeholder}
                  placeholderTextColor="#B2B2B2"
                  style={[styles.wxInput, { fontSize: S(18), lineHeight: S(24), maxHeight: S(88) }, Platform.OS === 'web' ? { height: inputH } : null]}
                  maxLength={maxLength}
                  multiline
                  numberOfLines={1}
                  textAlignVertical="center"
                  autoFocus={autoFocus}
                  onFocus={() => setPanel(null)}
                  onSubmitEditing={send}
                  blurOnSubmit={false}
                />
              </View>

              <Press onPress={() => togglePanel('emoji')} hitSlop={6} style={[styles.wxIconBtn, { width: S(32), height: S(38) }]}>
                <Ionicons
                  name={panel === 'emoji' ? 'happy' : 'happy-outline'}
                  size={S(30)}
                  color={panel === 'emoji' ? '#07C160' : '#111111'}
                />
              </Press>

              {showSend ? (
                <Press onPress={send} disabled={!canSend} hitSlop={6}>
                  <View style={[styles.wxSendBtn, { height: S(34), minWidth: S(58), backgroundColor: canSend ? '#07C160' : '#C8CED6' }]}>
                    {busy || uploading > 0 ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Text style={[styles.wxSendText, { fontSize: S(16) }]}>发送</Text>
                    )}
                  </View>
                </Press>
              ) : (
                <Press onPress={() => togglePanel('plus')} hitSlop={6} style={[styles.wxIconBtn, { width: S(32), height: S(38) }]}>
                  <Ionicons
                    name="add-circle-outline"
                    size={S(30)}
                    color={panel === 'plus' ? '#07C160' : '#111111'}
                  />
                </Press>
              )}
            </>
          )}
        </View>

        {panel === 'emoji' ? (
          <EmojiPanel onPick={pickEmoji} onDelete={deleteLast} onManage={openEmojiManage} height={260} hint="点表情预览到输入框" />
        ) : null}
        {panel === 'plus' ? renderPlusPanel() : null}

        <View style={{ height: Math.max(bottomInset - 4, 6) }} />
      </View>
    );
  }

  /* ------------------------------------------------------------------ 通用输入栏（论坛回复 / 源码评论） */
  return (
    <View
      style={[
        styles.root,
        { backgroundColor: t.card, borderTopColor: t.line },
        style,
      ]}
    >
      {replyTo ? (
        <View style={[styles.replyBar, { backgroundColor: soft ? t.sunken : '#f6f7f9' }]}>
          <Text style={[styles.replyText, { color: t.muted }]} numberOfLines={1}>
            回复 @{replyTo.nickname}
          </Text>
          <Press onPress={replyTo.onCancel} hitSlop={8}>
            <Ionicons name="close" size={15} color={t.muted} />
          </Press>
        </View>
      ) : null}

      {images.length > 0 || uploading > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pendingRow}
          keyboardShouldPersistTaps="handled"
        >
          {images.map((item, idx) => (
            <View key={`${item.path}-${idx}`} style={styles.pendingTile}>
              <Image source={{ uri: item.url }} style={styles.pendingImg} contentFit="cover" />
              <Press onPress={() => removeImage(idx)} hitSlop={8} style={styles.pendingRemove}>
                <Ionicons name="close" size={12} color="#ffffff" />
              </Press>
            </View>
          ))}
          {Array.from({ length: uploading }).map((_, idx) => (
            <View key={`up-${idx}`} style={[styles.pendingTile, styles.pendingLoading, { backgroundColor: t.sunken }]}>
              <ActivityIndicator size="small" color={t.accent} />
            </View>
          ))}
        </ScrollView>
      ) : null}

      <View style={styles.bar}>
        <View style={[styles.inputWrap, { backgroundColor: soft ? t.sunken : '#f1f2f4', borderRadius: 20 }]}>
          <TextInput
            value={value}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor="#B2B2B2"
            style={[styles.input, { color: t.text }]}
            maxLength={maxLength}
            multiline
            autoFocus={autoFocus}
            onFocus={() => setPanel(null)}
            onSubmitEditing={send}
            blurOnSubmit={false}
          />
        </View>
        <Press onPress={() => togglePanel('emoji')} hitSlop={6}>
          <Ionicons
            name={panel === 'emoji' ? 'happy' : 'happy-outline'}
            size={27}
            color={panel === 'emoji' ? t.accent : t.text}
          />
        </Press>
        <Press onPress={() => togglePanel('plus')} hitSlop={6}>
          <Ionicons
            name={panel === 'plus' ? 'add-circle' : 'add-circle-outline'}
            size={28}
            color={panel === 'plus' ? t.accent : t.text}
          />
        </Press>
        <Press onPress={send} disabled={!canSend} hitSlop={6}>
          <View
            style={[
              styles.sendBtn,
              { backgroundColor: canSend ? t.accent : soft ? t.sunken : '#e9ebef' },
            ]}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <Ionicons name="arrow-up" size={19} color={canSend ? '#ffffff' : t.faint} />
            )}
          </View>
        </Press>
      </View>

      {panel === 'emoji' ? <EmojiPanel onPick={pickEmoji} onDelete={deleteLast} onManage={openEmojiManage} /> : null}

      {panel === 'plus' ? renderPlusPanel() : null}

      <View style={{ height: Math.max(bottomInset, 8) }} />
    </View>
  );
}

const styles = StyleSheet.create({
  /* —— 通用（simple） —— */
  root: { borderTopWidth: StyleSheet.hairlineWidth },
  replyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginHorizontal: 12,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  replyText: { flex: 1, fontSize: 11.5, fontWeight: '600' },
  pendingRow: { gap: 8, paddingHorizontal: 12, paddingTop: 8 },
  pendingTile: { width: 56, height: 56, borderRadius: 9, overflow: 'hidden', backgroundColor: '#e8eefc' },
  pendingImg: { width: '100%', height: '100%' },
  pendingRemove: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,23,42,0.7)',
  },
  pendingLoading: { alignItems: 'center', justifyContent: 'center' },
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 7,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 8,
  },
  inputWrap: {
    flex: 1,
    minHeight: 38,
    maxHeight: 96,
    paddingHorizontal: 13,
    paddingVertical: 7,
    justifyContent: 'center',
  },
  input: { fontSize: 13.5, lineHeight: 19, padding: 0, margin: 0, maxHeight: 82, outlineStyle: 'none' as any },
  sendBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },

  /* —— 微信风（wechat） —— */
  wxRoot: { borderTopWidth: StyleSheet.hairlineWidth },
  wxBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 8,
    backgroundColor: '#F7F7F7',
  },
  wxIconBtn: { width: 34, height: 38, alignItems: 'center', justifyContent: 'center' },
  wxVoiceCircle: {
    width: 27,
    height: 27,
    borderRadius: 13.5,
    borderWidth: 1.6,
    borderColor: '#111111',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wxInputWrap: {
    flex: 1,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  wxInput: { flex: 1, fontSize: 17, lineHeight: 23, color: '#111111', padding: 0, margin: 0, maxHeight: 84, overflow: 'hidden', outlineStyle: 'none' as any, backgroundColor: 'transparent' },
  wxStickerBox: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  wxStickerImg: { width: 28, height: 28 },
  wxStickerX: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 13,
    height: 13,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,23,42,0.72)',
  },
  wxSendBtn: { minWidth: 56, height: 34, paddingHorizontal: 12, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  wxSendText: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '600' },
  wxHoldWrap: { flex: 1 },

  /* —— 面板 —— */
  plusPanel: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    paddingHorizontal: 8,
    paddingTop: 12,
    paddingBottom: 16,
  },
  plusTileWrap: { alignItems: 'center', marginHorizontal: 8, width: 64 },
  plusTile: { width: 60, height: 60, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  plusLabel: { fontSize: 11, fontWeight: '500', marginTop: 8, marginBottom: 6 },
  plusHint: { width: '100%', fontSize: 10, marginTop: 2 },
});
