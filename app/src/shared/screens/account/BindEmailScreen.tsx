import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError, AuthConfig } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { RootStackParamList } from '../../navigation';
import { Backdrop, Empty, Press, TopBar, useToast } from '../../components/ui';

type Nav = NativeStackNavigationProp<RootStackParamList>;
const WX = { text: '#111111', sub: '#999999', line: '#E5E5E5', bg: '#EDEDED', white: '#FFFFFF', green: '#07C160', link: '#576B95' };

/** 绑定 / 更换邮箱（设置 → 绑定邮箱）：输入邮箱 → 一键获取邮箱验证码 → 确认绑定 */
export function BindEmailScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user, applyUser } = useAuth();
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [email, setEmail] = useState(user?.email || '');
  const [code, setCode] = useState('');
  const [sending, setSending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    Api.authConfig().then(setConfig).catch(() => setConfig(null));
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  useEffect(() => {
    setEmail(user?.email || '');
  }, [user?.email]);

  const startCountdown = (seconds: number) => {
    if (timerRef.current) clearInterval(timerRef.current);
    setCountdown(Math.max(0, Math.round(seconds)));
    timerRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const getCode = async () => {
    if (!user) return navigation.navigate('Login');
    if (config && !config.email_verify_enabled) return toast.show('管理员暂未开启邮箱验证功能');
    if (!validEmail) return toast.show('请输入正确的邮箱地址');
    if (sending || countdown > 0) return;
    setSending(true);
    try {
      const res = await Api.sendEmailCode(email.trim().toLowerCase(), 'bind');
      startCountdown(res.interval || 60);
      toast.show('验证码已发送，请查收邮箱');
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '验证码发送失败');
    } finally {
      setSending(false);
    }
  };

  const submit = async () => {
    if (!user) return navigation.navigate('Login');
    if (!validEmail) return toast.show('请输入正确的邮箱地址');
    if (!code.trim()) return toast.show('请输入邮箱验证码');
    if (saving) return;
    setSaving(true);
    try {
      const res = await Api.bindEmail(email.trim().toLowerCase(), code.trim());
      applyUser(res.user);
      toast.show(user.email ? '邮箱已更换' : '邮箱绑定成功');
      navigation.goBack();
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '绑定失败，请稍后再试');
    } finally {
      setSaving(false);
    }
  };

  if (!user) {
    return (
      <View style={styles.root}>
        <Backdrop />
        <TopBar title="绑定邮箱" onBack={() => navigation.goBack()} />
        <Empty icon="lock-closed-outline" title="登录后绑定邮箱" actionLabel="去登录" onAction={() => navigation.navigate('Login')} />
      </View>
    );
  }

  const disabled = config ? !config.email_verify_enabled : false;

  return (
    <View style={styles.root}>
      <Backdrop />
      <TopBar title="绑定邮箱" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.gap} />
        <View style={styles.currentBox}>
          <View style={styles.currentIcon}>
            <Ionicons name="mail" size={22} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.currentLabel}>当前绑定邮箱</Text>
            <Text style={styles.currentValue} numberOfLines={1}>
              {user.email || '未绑定'}
            </Text>
          </View>
        </View>

        {disabled ? (
          <View style={styles.warnBox}>
            <Ionicons name="information-circle-outline" size={16} color="#B45309" />
            <Text style={styles.warnText}>管理员暂未开启邮箱验证功能，开启后才能绑定邮箱</Text>
          </View>
        ) : null}

        <View style={styles.gap} />
        <View style={styles.section}>
          <Text style={styles.label}>邮箱地址</Text>
          <View style={styles.inputBox}>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="name@example.com"
              placeholderTextColor="#B2B2B2"
              style={styles.input}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              maxLength={120}
            />
          </View>

          <Text style={[styles.label, { marginTop: 16 }]}>邮箱验证码</Text>
          <View style={styles.codeRow}>
            <View style={[styles.inputBox, { flex: 1 }]}>
              <TextInput
                value={code}
                onChangeText={(v) => setCode(v.replace(/[^0-9]/g, '').slice(0, 6))}
                placeholder="6 位数字验证码"
                placeholderTextColor="#B2B2B2"
                style={styles.input}
                keyboardType="number-pad"
                maxLength={6}
              />
            </View>
            <Press onPress={getCode} disabled={sending || countdown > 0 || disabled}>
              <View style={[styles.codeBtn, (sending || countdown > 0 || disabled) && { opacity: 0.55 }]}>
                {sending ? (
                  <ActivityIndicator size="small" color={WX.green} />
                ) : (
                  <Text style={styles.codeBtnText}>{countdown > 0 ? `${countdown}s 后重发` : '一键获取'}</Text>
                )}
              </View>
            </Press>
          </View>

          <Text style={styles.tip}>
            {user.email ? '更换邮箱需要验证新邮箱；验证码会发送到上方填写的邮箱。' : '绑定邮箱后可以使用邮箱验证码登录和找回账号。'}
          </Text>

          <Press onPress={submit} disabled={saving || disabled}>
            <View style={[styles.submitBtn, (saving || disabled) && { opacity: 0.6 }]}>
              {saving ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.submitText}>{user.email ? '确认更换' : '确认绑定'}</Text>}
            </View>
          </Press>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  gap: { height: 10, backgroundColor: WX.bg },
  currentBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: WX.white, paddingHorizontal: 16, paddingVertical: 16, marginTop: 10 },
  currentIcon: { width: 42, height: 42, borderRadius: 8, backgroundColor: WX.green, alignItems: 'center', justifyContent: 'center' },
  currentLabel: { fontSize: 12.5, color: WX.sub },
  currentValue: { fontSize: 16, color: WX.text, fontWeight: '500', marginTop: 4 },
  warnBox: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 12, marginTop: 10, padding: 10, borderRadius: 8, backgroundColor: '#FEF3C7' },
  warnText: { flex: 1, fontSize: 12.5, color: '#B45309' },
  section: { backgroundColor: WX.white, paddingHorizontal: 16, paddingVertical: 16 },
  label: { fontSize: 13.5, color: '#555555', marginBottom: 8 },
  inputBox: { height: 46, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: '#D9D9D9', paddingHorizontal: 12, justifyContent: 'center' },
  input: { fontSize: 15.5, color: WX.text, paddingVertical: 0 },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  codeBtn: { height: 46, minWidth: 104, paddingHorizontal: 12, borderRadius: 6, backgroundColor: '#E8F8EF', alignItems: 'center', justifyContent: 'center' },
  codeBtnText: { fontSize: 14, color: WX.green, fontWeight: '600' },
  tip: { fontSize: 12.5, color: WX.sub, lineHeight: 18, marginTop: 14 },
  submitBtn: { marginTop: 22, height: 46, borderRadius: 8, backgroundColor: WX.green, alignItems: 'center', justifyContent: 'center' },
  submitText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
