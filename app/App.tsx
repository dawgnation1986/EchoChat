import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider } from './src/shared/lib/auth';
import { AppNavigator } from './src/shared/navigation';
import { NotificationWatcher } from './src/shared/lib/notifications';
import { NotificationTapHandler } from './src/shared/components/notification-tap';
import { MessagePopupHost, MessagePopupWatcher } from './src/shared/components/message-popup';
import { AgreementGate } from './src/shared/screens/system/AgreementScreen';
import { SplashOverlay } from './src/shared/components/splash';
import { ThemeProvider } from './src/shared/theme/theme-mode';
import { ToastProvider } from './src/shared/components/ui';
import { CallProvider } from './src/shared/call/call-context';
import { CallHost } from './src/shared/call/call-overlay';
import { FeatureBootstrap } from './src/shared/components/FeatureGate';
import { PayAuthHost } from './src/shared/components/PayAuth';
import { VoiceLayerHost } from './src/shared/voice/voice-layer';
import { UpdateGate } from './src/shared/lib/update';
import { useAuth } from './src/shared/lib/auth';
import { addRealtimeListener, canUseRealtime, connectRealtime, disconnectRealtime } from './src/shared/lib/realtime';
import { cleanupLegacyPrivateApks, runAutoCleanIfNeeded } from './src/shared/lib/storage-usage';
import { loadCustomEmojis } from './src/shared/lib/emoji';

function RealtimeGate() {
  const { user } = useAuth();
  useEffect(() => {
    if (!canUseRealtime()) return undefined;
    if (!user) {
      disconnectRealtime();
      return undefined;
    }
    const noop = addRealtimeListener(() => undefined);
    connectRealtime();
    return () => {
      noop();
    };
  }, [user?.id]);
  return null;
}

export default function App() {
  useEffect(() => {
    loadCustomEmojis().catch(() => undefined);
  }, []);

  useEffect(() => {
    // 启动后延迟跑两件清理：1) 清掉旧版遗留在私有目录的更新安装包（私有目录只放敏感数据）；
    // 2) 开启自动清理且缓存超过阈值时清缓存（不动下载的源码 / 插件 / Agent 文件）
    const timer = setTimeout(() => {
      cleanupLegacyPrivateApks().catch(() => undefined);
      runAutoCleanIfNeeded().catch(() => undefined);
    }, 3500);
    return () => clearTimeout(timer);
  }, []);

  const web = Platform.OS === 'web';
  return (
    <View style={styles.outer}>
      <View style={[styles.frame, web && styles.webFrame]}>
    <SafeAreaProvider>
      <KeyboardProvider>
        <ThemeProvider>
          <AuthProvider>
            <ToastProvider>
              <StatusBar style="dark" />
              <FeatureBootstrap />
              <RealtimeGate />
              <CallProvider>
                <AgreementGate>
                  <AppNavigator />
                  <UpdateGate />
                  <NotificationWatcher />
                  <NotificationTapHandler />
                  <MessagePopupWatcher />
                  <MessagePopupHost />
                </AgreementGate>
                <SplashOverlay />
                <VoiceLayerHost />
                <CallHost />
                <PayAuthHost />
              </CallProvider>
            </ToastProvider>
          </AuthProvider>
        </ThemeProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: '#DDE1E6' },
  frame: { flex: 1, width: '100%' },
  webFrame: { maxWidth: 480, alignSelf: 'center', backgroundColor: '#EDEDED', overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: 8 } },
});
