import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { RootStackParamList } from '../../navigation';
import { Backdrop, Press, TopBar, useToast } from '../../components/ui';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const WX = { text: '#111111', sub: '#999999', line: '#E5E5E5', bg: '#EDEDED', white: '#FFFFFF', green: '#07C160', link: '#576B95' };

function InputRow(props: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  secure?: boolean;
  maxLength?: number;
  keyboardType?: any;
  last?: boolean;
  right?: React.ReactNode;
}) {
  return (
    <View style={[styles.row, !props.last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line }]}>
      <Text style={styles.rowLabel}>{props.label}</Text>
      <TextInput
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor="#B2B2B2"
        secureTextEntry={props.secure}
        maxLength={props.maxLength}
        keyboardType={props.keyboardType}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.rowInput}
      />
      {props.right}
    </View>
  );
}

export function LoginScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { login } = useAuth();
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [captcha, setCaptcha] = useState<{ key: string; image: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const refreshCaptcha = useCallback(async () => {
    try {
      const data = await Api.captcha();
      setCaptcha(data);
      setCode('');
    } catch {
      toast.show('验证码加载失败，请稍后重试');
    }
  }, [toast]);

  useEffect(() => {
    refreshCaptcha();
  }, [refreshCaptcha]);

  const submit = async () => {
    if (!account.trim() || !password) return toast.show('请输入账号和密码');
    if (!captcha) return toast.show('请先获取验证码');
    if (!code.trim()) return toast.show('请输入图形验证码');
    setLoading(true);
    try {
      await login(account.trim(), password, captcha.key, code.trim());
      toast.show('登录成功');
      navigation.goBack();
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '登录失败');
      refreshCaptcha();
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <Backdrop />
      <TopBar title="登录" onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.hero}>
            <Image source={require('../../../../assets/logo-mark.png')} style={styles.logo} contentFit="contain" />
            <Text style={styles.heroTitle}>欢迎回到 EchoChat</Text>
            <Text style={styles.heroSub}>随时随地，和好友保持联系</Text>
          </View>

          <View style={styles.form}>
            <InputRow label="账号" value={account} onChangeText={setAccount} placeholder="用户名或邮箱" />
            <InputRow label="密码" value={password} onChangeText={setPassword} placeholder="请输入密码" secure />
            <InputRow
              label="验证码"
              value={code}
              onChangeText={setCode}
              placeholder="输入右侧 4 位数字"
              maxLength={4}
              keyboardType="number-pad"
              last
              right={
                <Press onPress={refreshCaptcha} hitSlop={6}>
                  <View style={styles.captcha}>
                    {captcha ? (
                      <Image source={{ uri: captcha.image }} style={styles.captchaImg} contentFit="contain" />
                    ) : (
                      <Text style={styles.captchaLoading}>加载中</Text>
                    )}
                  </View>
                </Press>
              }
            />
          </View>

          <View style={{ paddingHorizontal: 16, marginTop: 24 }}>
            <Press onPress={submit} disabled={loading}>
              <View style={[styles.btn, loading && { opacity: 0.7 }]}>
                {loading ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.btnText}>登录</Text>}
              </View>
            </Press>
          </View>

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>还没有账号？</Text>
            <Press onPress={() => navigation.navigate('Register')} hitSlop={6}>
              <Text style={styles.footerLink}>立即注册</Text>
            </Press>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export function RegisterScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { register } = useAuth();
  const [username, setUsername] = useState('');
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [invite, setInvite] = useState('');
  const [code, setCode] = useState('');
  const [captcha, setCaptcha] = useState<{ key: string; image: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const refreshCaptcha = useCallback(async () => {
    try {
      const data = await Api.captcha();
      setCaptcha(data);
      setCode('');
    } catch {
      toast.show('验证码加载失败，请稍后重试');
    }
  }, [toast]);

  useEffect(() => {
    refreshCaptcha();
  }, [refreshCaptcha]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    try {
      const search = (globalThis as any).location?.search || '';
      const codeParam = new URLSearchParams(search).get('invite');
      if (codeParam) setInvite(codeParam.trim().toUpperCase());
    } catch {
      // ignore
    }
  }, []);

  const submit = async () => {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{2,15}$/.test(username.trim())) {
      return toast.show('用户名需 3-16 位，字母开头');
    }
    if (password.length < 6) return toast.show('密码至少 6 位');
    if (!captcha) return toast.show('请先获取验证码');
    if (!code.trim()) return toast.show('请输入图形验证码');
    setLoading(true);
    try {
      await register({
        username: username.trim(),
        password,
        email: email.trim(),
        nickname: nickname.trim(),
        invite_code: invite.trim().toUpperCase(),
        captcha_key: captcha.key,
        captcha_code: code.trim(),
      });
      toast.show('注册成功，已自动登录');
      navigation.popToTop();
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '注册失败');
      refreshCaptcha();
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.root}>
      <Backdrop />
      <TopBar title="注册账号" onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.form}>
            <InputRow label="用户名" value={username} onChangeText={setUsername} placeholder="字母开头，3-16 位" maxLength={16} />
            <InputRow label="昵称" value={nickname} onChangeText={setNickname} placeholder="展示给好友（可选）" maxLength={20} />
            <InputRow label="邮箱" value={email} onChangeText={setEmail} placeholder="用于找回账号（可选）" keyboardType="email-address" />
            <InputRow label="密码" value={password} onChangeText={setPassword} placeholder="至少 6 位" secure />
            <InputRow label="邀请码" value={invite} onChangeText={setInvite} placeholder="填写好友邀请码（选填）" maxLength={12} />
            <InputRow
              label="验证码"
              value={code}
              onChangeText={setCode}
              placeholder="输入右侧 4 位数字"
              maxLength={4}
              keyboardType="number-pad"
              last
              right={
                <Press onPress={refreshCaptcha} hitSlop={6}>
                  <View style={styles.captcha}>
                    {captcha ? (
                      <Image source={{ uri: captcha.image }} style={styles.captchaImg} contentFit="contain" />
                    ) : (
                      <Text style={styles.captchaLoading}>加载中</Text>
                    )}
                  </View>
                </Press>
              }
            />
          </View>

          <View style={{ paddingHorizontal: 16, marginTop: 24 }}>
            <Press onPress={submit} disabled={loading}>
              <View style={[styles.btn, loading && { opacity: 0.7 }]}>
                {loading ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.btnText}>注册并登录</Text>}
              </View>
            </Press>
          </View>

          <Text style={styles.agree}>注册即表示同意《用户协议》与《隐私政策》</Text>
          <View style={styles.footerRow}>
            <Text style={styles.footerText}>已有账号？</Text>
            <Press onPress={() => navigation.goBack()} hitSlop={6}>
              <Text style={styles.footerLink}>去登录</Text>
            </Press>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  hero: { alignItems: 'center', paddingTop: 44, paddingBottom: 26 },
  logo: { width: 64, height: 64, borderRadius: 14, marginBottom: 14 },
  heroTitle: { fontSize: 22, fontWeight: '700', color: WX.text },
  heroSub: { fontSize: 13.5, color: WX.sub, marginTop: 6 },
  form: { backgroundColor: WX.white, marginTop: 0, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingVertical: 6 },
  rowLabel: { width: 66, fontSize: 15.5, color: WX.text },
  rowInput: { flex: 1, fontSize: 15.5, color: WX.text, paddingVertical: 6 },
  captcha: { width: 92, height: 36, borderRadius: 6, backgroundColor: '#F2F2F2', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  captchaImg: { width: 92, height: 36 },
  captchaLoading: { fontSize: 12, color: WX.sub },
  btn: { height: 46, borderRadius: 8, backgroundColor: WX.green, alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#FFFFFF', fontSize: 16.5, fontWeight: '600' },
  agree: { fontSize: 12, color: WX.sub, textAlign: 'center', marginTop: 14, paddingHorizontal: 30, lineHeight: 18 },
  footerRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 22 },
  footerText: { fontSize: 14, color: WX.sub },
  footerLink: { fontSize: 14, color: WX.link, fontWeight: '500' },
});
