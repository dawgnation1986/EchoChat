import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError, AuthConfig } from '../../lib/api';
import { RootStackParamList } from '../../navigation';
import { Backdrop, Press, TopBar, useToast } from '../../components/ui';

type Nav = NativeStackNavigationProp<RootStackParamList>;
const WX = { text: '#111111', sub: '#999999', line: '#E5E5E5', bg: '#EDEDED', white: '#FFFFFF', green: '#07C160', link: '#576B95' };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 忘记密码：邮箱验证码重置登录密码 */
export function ForgotPasswordScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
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

  const disabled = config ? !config.email_verify_enabled : false;
  const validEmail = EMAIL_RE.test(email.trim());

  const getCode = async () => {
    if (disabled) return toast.show('管理员暂未开启邮箱验证功能');
    if (!validEmail) return toast.show('请输入正确的邮箱地址');
    if (sending || countdown > 0) return;
    setSending(true);
    try {
      const res = await Api.sendEmailCode(email.trim().toLowerCase(), 'reset');
      startCountdown(res.interval || 60);
      toast.show('验证码已发送，请查收邮箱');
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '验证码发送失败');
    } finally {
      setSending(false);
    }
  };

  const submit = async () => {
    if (!validEmail) return toast.show('请输入正确的邮箱地址');
    if (!code.trim()) return toast.show('请输入邮箱验证码');
    if (password.length < 6) return toast.show('新密码至少 6 位');
    if (password !== confirm) return toast.show('两次输入的新密码不一致');
    if (saving) return;
    setSaving(true);
    try {
      await Api.resetPassword(email.trim().toLowerCase(), code.trim(), password);
      toast.show('密码已重置，请使用新密码登录');
      navigation.goBack();
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '重置失败，请稍后再试');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <Backdrop />
      <TopBar title="找回密码" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <Ionicons name="key-outline" size={26} color="#07C160" />
          </View>
          <Text style={styles.heroTitle}>通过绑定邮箱重置密码</Text>
          <Text style={styles.heroSub}>输入注册/绑定的邮箱，获取验证码后设置新密码</Text>
        </View>

        {disabled ? (
          <View style={styles.warnBox}>
            <Ionicons name="information-circle-outline" size={16} color="#B45309" />
            <Text style={styles.warnText}>管理员暂未开启邮箱验证功能，无法通过邮箱找回密码</Text>
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.label}>绑定邮箱</Text>
          <View style={styles.inputBox}>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="输入绑定邮箱"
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

          <Text style={[styles.label, { marginTop: 16 }]}>新密码</Text>
          <View style={styles.inputBox}>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="至少 6 位"
              placeholderTextColor="#B2B2B2"
              style={styles.input}
              secureTextEntry
              maxLength={64}
            />
          </View>

          <Text style={[styles.label, { marginTop: 16 }]}>确认新密码</Text>
          <View style={styles.inputBox}>
            <TextInput
              value={confirm}
              onChangeText={setConfirm}
              placeholder="再次输入新密码"
              placeholderTextColor="#B2B2B2"
              style={styles.input}
              secureTextEntry
              maxLength={64}
            />
          </View>

          <Press onPress={submit} disabled={saving || disabled}>
            <View style={[styles.submitBtn, (saving || disabled) && { opacity: 0.6 }]}>
              {saving ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.submitText}>重置密码</Text>}
            </View>
          </Press>
        </View>

        <Text style={styles.tip}>重置成功后旧登录状态会失效，需要使用新密码重新登录。</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  hero: { alignItems: 'center', paddingTop: 26, paddingBottom: 20, paddingHorizontal: 24 },
  heroIcon: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#E8F8EF', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  heroTitle: { fontSize: 18, fontWeight: '600', color: WX.text },
  heroSub: { fontSize: 12.5, color: WX.sub, marginTop: 6, textAlign: 'center' },
  warnBox: { flexDirection: 'row', alignItems: 'center', gap: 6, marginHorizontal: 12, marginBottom: 10, padding: 10, borderRadius: 8, backgroundColor: '#FEF3C7' },
  warnText: { flex: 1, fontSize: 12.5, color: '#B45309' },
  section: { backgroundColor: WX.white, paddingHorizontal: 16, paddingVertical: 16 },
  label: { fontSize: 13.5, color: '#555555', marginBottom: 8 },
  inputBox: { height: 46, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: '#D9D9D9', paddingHorizontal: 12, justifyContent: 'center' },
  input: { fontSize: 15.5, color: WX.text, paddingVertical: 0 },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  codeBtn: { height: 46, minWidth: 104, paddingHorizontal: 12, borderRadius: 6, backgroundColor: '#E8F8EF', alignItems: 'center', justifyContent: 'center' },
  codeBtnText: { fontSize: 14, color: WX.green, fontWeight: '600' },
  submitBtn: { marginTop: 22, height: 46, borderRadius: 8, backgroundColor: WX.green, alignItems: 'center', justifyContent: 'center' },
  submitText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  tip: { fontSize: 12, color: WX.sub, textAlign: 'center', marginTop: 18, paddingHorizontal: 28 },
});
