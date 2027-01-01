import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Animated, Easing, StyleSheet, Text, View } from 'react-native';
import type { MutableRefObject } from 'react';

import { VoiceOverlay, type VoiceOverlayStage } from '../components/voice-input';

/**
 * 全屏语音层挂载点：
 * 聊天输入框在页面底部，自身高度只有一条输入栏；如果语音层渲染在输入框内部，
 * `absoluteFill` 只会盖住输入栏那一小块。所以这里在 App 根部挂一个宿主，
 * 输入框通过 showVoiceLayer/hideVoiceLayer 把语音层“投”到最上层，
 * 与 Agent 页面同款的整屏语音界面完全一致，且不会像 Modal 那样新开窗口打断按住手势。
 */

type LayerState = {
  stage: VoiceOverlayStage;
  volumeRef: MutableRefObject<number>;
  processingLabel?: string;
  wechat?: boolean;
  /** 按住说话上滑进入取消区（浮层变红提示「松开 取消」） */
  cancelling?: boolean;
  onCancel: () => void;
  onExit: () => void;
};

let current: LayerState | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // 忽略
    }
  });
}

export function showVoiceLayer(state: LayerState) {
  current = state;
  emit();
}

export function hideVoiceLayer() {
  if (!current) return;
  current = null;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return current;
}

/** 微信风按住说话录音层：居中深色圆角浮层（麦克风 + 计时 + 松开发送 / 上滑取消变红） */
function WechatVoiceOverlay({
  stage,
  processingLabel,
  cancelling,
}: {
  stage: VoiceOverlayStage;
  processingLabel?: string;
  cancelling?: boolean;
}) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (stage !== 'recording') return undefined;
    const started = Date.now();
    setSeconds(0);
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 250);
    return () => clearInterval(timer);
  }, [stage]);
  const mm = Math.floor(seconds / 60);
  const ss = String(seconds % 60).padStart(2, '0');
  const cancel = !!cancelling && stage === 'recording';
  return (
    <View style={styles.wxMask} pointerEvents="none">
      <View style={[styles.wxBox, cancel && styles.wxBoxCancel]}>
        {stage === 'processing' ? (
          <>
            <ActivityIndicator size="large" color="#FFFFFF" />
            <Text style={styles.wxHint}>{processingLabel || '正在发送…'}</Text>
          </>
        ) : (
          <>
            <View style={[styles.wxIconCircle, cancel && styles.wxIconCircleCancel]}>
              <Ionicons name={cancel ? 'chevron-up' : 'mic'} size={cancel ? 36 : 34} color="#FFFFFF" />
            </View>
            <Text style={styles.wxTime}>
              {mm}:{ss}
            </Text>
            <View style={styles.wxDivider} />
            <Text style={styles.wxHint}>{cancel ? '松开 取消' : '松开 发送'}</Text>
            <Text style={styles.wxSubHint}>{cancel ? '松手取消发送' : '手指上滑，取消发送'}</Text>
          </>
        )}
      </View>
    </View>
  );
}

export function VoiceLayerHost() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  if (!state) return null;
  if (state.wechat) {
    return (
      <WechatVoiceOverlay
        stage={state.stage}
        processingLabel={state.processingLabel}
        cancelling={state.cancelling}
      />
    );
  }
  return (
    <VoiceOverlay
      stage={state.stage}
      volumeRef={state.volumeRef}
      processingLabel={state.processingLabel}
      onCancel={state.onCancel}
      onExit={state.onExit}
    />
  );
}



const styles = StyleSheet.create({
  wxMask: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 90,
    elevation: 90,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wxBox: {
    width: 168,
    minHeight: 168,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 18,
    paddingHorizontal: 14,
  },
  wxBoxCancel: { backgroundColor: '#FA5151' },
  wxIconCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wxIconCircleCancel: { backgroundColor: 'rgba(255,255,255,0.24)' },
  wxTime: { color: '#FFFFFF', fontSize: 15, fontWeight: '600', marginTop: 10, fontVariant: ['tabular-nums'] },
  wxDivider: { width: 120, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.28)', marginVertical: 10 },
  wxHint: { color: '#FFFFFF', fontSize: 15, fontWeight: '600', marginTop: 8 },
  wxSubHint: { color: 'rgba(255,255,255,0.78)', fontSize: 11.5, marginTop: 6 },
});
