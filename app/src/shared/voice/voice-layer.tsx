import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useSyncExternalStore } from 'react';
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

/** 微信风按住说话录音层：半透明遮罩 + 圆形麦克风 + 「松开 发送」，不拦截手指释放/移动 */
function WechatVoiceOverlay({ stage, processingLabel }: { stage: VoiceOverlayStage; processingLabel?: string }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (stage !== 'recording') return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.out(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 700, easing: Easing.in(Easing.ease), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [pulse, stage]);
  return (
    <View style={styles.wxMask} pointerEvents="none">
      <View style={styles.wxCenter}>
        {stage === 'processing' ? (
          <>
            <View style={styles.wxCircle}>
              <ActivityIndicator size="large" color="#FFFFFF" />
            </View>
            <Text style={styles.wxHint}>{processingLabel || '正在发送…'}</Text>
          </>
        ) : (
          <>
            <View style={styles.wxCircleWrap}>
              <Animated.View
                style={[
                  styles.wxRing,
                  {
                    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
                    transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) }],
                  },
                ]}
              />
              <View style={styles.wxCircle}>
                <Ionicons name="mic" size={46} color="#FFFFFF" />
              </View>
            </View>
            <Text style={styles.wxHint}>松开 发送</Text>
            <Text style={styles.wxSubHint}>按住说话，松开发送语音</Text>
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
    return <WechatVoiceOverlay stage={state.stage} processingLabel={state.processingLabel} />;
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
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wxCenter: { alignItems: 'center', justifyContent: 'center' },
  wxCircleWrap: { width: 120, height: 120, alignItems: 'center', justifyContent: 'center' },
  wxRing: { position: 'absolute', width: 110, height: 110, borderRadius: 55, backgroundColor: 'rgba(255,255,255,0.35)' },
  wxCircle: {
    width: 108,
    height: 108,
    borderRadius: 54,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wxHint: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', marginTop: 18 },
  wxSubHint: { color: 'rgba(255,255,255,0.7)', fontSize: 12.5, marginTop: 8 },
});
