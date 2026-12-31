import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError, alignApiScheme } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { Backdrop, Empty, Press, useToast } from '../../components/ui';
import { RootStackParamList } from '../../navigation';
import { initialOf, timeAgo } from '../../lib/utils';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const WX = { text: '#111111', sub: '#999999', line: '#E5E5E5', bg: '#EDEDED', white: '#FFFFFF', header: '#F7F7F7', green: '#07C160', link: '#576B95' };

/** 个人资料（按微信/参考项目骨架重写）：白底导航 + 头像卡 + 平铺表单 + 保存按钮 */
export function EditProfileScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user, applyUser } = useAuth();

  const [nickname, setNickname] = useState(user?.nickname ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [failedAvatar, setFailedAvatar] = useState('');

  const avatarUri = user?.avatar ? alignApiScheme(user.avatar) : '';

  const pickAvatar = async () => {
    if (!user || uploading) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: PlatformAllowsEditing(),
        aspect: [1, 1],
        quality: 0.7,
        exif: false,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > 12 * 1024 * 1024) {
        toast.show('图片太大了，请选择 12MB 以内的图片');
        return;
      }
      const mime = asset.mimeType || 'image/jpeg';
      const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
      const form = new FormData();
      const anyAsset = asset as any;
      // Web 端 expo-image-picker 返回真实 File 对象，需直接传给 FormData；原生端传 {uri,name,type}
      if (anyAsset.file) {
        form.append('avatar', anyAsset.file);
      } else {
        form.append('avatar', {
          uri: asset.uri,
          name: asset.fileName || `avatar-${Date.now()}.${ext}`,
          type: mime,
        } as any);
      }
      setUploading(true);
      const data = await Api.uploadAvatar(form);
      const avatar = alignApiScheme(data.avatar);
      setFailedAvatar('');
      applyUser({ ...user, avatar });
      toast.show('头像已更新');
    } catch (error: any) {
      toast.show(error instanceof ApiError ? error.message : error?.message || '头像上传失败');
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (!user) return;
    if (nickname.trim().length < 2) {
      toast.show('昵称至少 2 个字');
      return;
    }
    setSaving(true);
    try {
      const data = await Api.updateMe({ nickname: nickname.trim(), bio: bio.trim() });
      applyUser(data.user);
      toast.show('资料已更新');
      navigation.goBack();
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '保存失败，请稍后再试');
    } finally {
      setSaving(false);
    }
  };

  if (!user) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <Backdrop />
        <View style={styles.nav}>
          <Press onPress={() => navigation.goBack()} hitSlop={10}>
            <Ionicons name="chevron-back" size={24} color={WX.text} />
          </Press>
          <Text style={styles.navTitle}>个人中心</Text>
          <View style={{ width: 24 }} />
        </View>
        <View style={{ paddingTop: 40 }}>
          <Empty icon="lock-closed-outline" title="登录后编辑资料" actionLabel="去登录" onAction={() => navigation.navigate('Login')} />
        </View>
      </View>
    );
  }

  const metaItems = [
    { label: '账号', value: `@${user.username}` },
    { label: '用户 ID', value: String(user.id) },
    { label: '邮箱', value: user.email || '未绑定' },
    { label: '加入时间', value: user.created_at ? timeAgo(user.created_at) : '刚刚' },
  ];

  return (
    <View style={styles.root}>
      <Backdrop />
      <View style={[styles.navWrap, { paddingTop: insets.top }]}>
        <View style={styles.nav}>
          <Press onPress={() => navigation.goBack()} hitSlop={10}>
            <Ionicons name="chevron-back" size={24} color={WX.text} />
          </Press>
          <Text style={styles.navTitle}>个人中心</Text>
          <View style={{ width: 24 }} />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 90 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* 头像卡片 */}
        <View style={styles.avatarSection}>
          <Press onPress={pickAvatar} disabled={uploading}>
            <View style={styles.avatarWrap}>
              {avatarUri && failedAvatar !== avatarUri ? (
                <Image
                  source={{ uri: avatarUri }}
                  style={styles.avatarImage}
                  contentFit="cover"
                  transition={220}
                  cachePolicy="memory-disk"
                  recyclingKey={avatarUri}
                  onError={() => setFailedAvatar(avatarUri)}
                />
              ) : (
                <View style={styles.avatarFallback}>
                  <Text style={styles.avatarInitial}>{initialOf(user.nickname || user.username || 'EchoChat')}</Text>
                </View>
              )}
              <View style={styles.avatarBadge}>
                {uploading ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="camera" size={14} color="#FFFFFF" />}
              </View>
            </View>
          </Press>
          <Text style={styles.avatarTip}>{uploading ? '上传中...' : '点击头像更换'}</Text>
          <View style={styles.balanceChip}>
            <Ionicons name="wallet-outline" size={13} color="#2563EB" />
            <Text style={styles.balanceChipText}>余额 ￥{Number(user.balance ?? 0).toFixed(2)}</Text>
          </View>
        </View>

        {/* 基本资料 */}
        <View style={styles.gap} />
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>基本资料</Text>
          <View style={styles.fieldBlock}>
            <Text style={styles.fieldLabel}>昵称</Text>
            <TextInput
              value={nickname}
              onChangeText={setNickname}
              placeholder="给自己起个好记的名字"
              placeholderTextColor="#B2B2B2"
              maxLength={20}
              style={styles.fieldInput}
            />
          </View>
          <View style={[styles.fieldBlock, { borderBottomWidth: 0 }]}>
            <Text style={styles.fieldLabel}>个性签名</Text>
            <TextInput
              value={bio}
              onChangeText={setBio}
              placeholder="介绍一下自己吧"
              placeholderTextColor="#B2B2B2"
              multiline
              maxLength={100}
              textAlignVertical="top"
              style={[styles.fieldInput, { minHeight: 76, paddingTop: 4 }]}
            />
            <View style={styles.counterRow}>
              <Text style={styles.counter}>公开可见，随时可修改</Text>
              <Text style={styles.counter}>{bio.length}/100</Text>
            </View>
          </View>
        </View>

        {/* 账号信息 */}
        <View style={styles.gap} />
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>账号信息</Text>
          {metaItems.map((item, index) => (
            <View
              key={item.label}
              style={[styles.metaRow, index < metaItems.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line }]}
            >
              <Text style={styles.metaLabel}>{item.label}</Text>
              <Text style={styles.metaValue} numberOfLines={1}>
                {item.value}
              </Text>
            </View>
          ))}
        </View>

        <View style={{ paddingHorizontal: 16, marginTop: 22 }}>
          <Press onPress={save} disabled={saving}>
            <View style={[styles.saveBtn, saving && { opacity: 0.7 }]}>
              {saving ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.saveText}>保存</Text>}
            </View>
          </Press>
        </View>
      </ScrollView>
    </View>
  );
}

function PlatformAllowsEditing() {
  return require('react-native').Platform.OS !== 'web';
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  navWrap: { backgroundColor: WX.header, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
  nav: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  navTitle: { fontSize: 17, fontWeight: '600', color: WX.text },
  avatarSection: { backgroundColor: WX.white, alignItems: 'center', paddingTop: 26, paddingBottom: 20 },
  avatarWrap: { width: 96, height: 96 },
  avatarImage: { width: 96, height: 96, borderRadius: 8, backgroundColor: '#EEF2FF' },
  avatarFallback: { width: 96, height: 96, borderRadius: 8, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center' },
  avatarInitial: { fontSize: 36, fontWeight: '700', color: '#2563EB' },
  avatarBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#2563EB',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTip: { fontSize: 12.5, color: WX.sub, marginTop: 12 },
  balanceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 12,
    paddingHorizontal: 10,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#EEF3FF',
  },
  balanceChipText: { fontSize: 12, fontWeight: '600', color: '#2563EB' },
  gap: { height: 10, backgroundColor: WX.bg },
  section: { backgroundColor: WX.white, paddingHorizontal: 16 },
  sectionTitle: { fontSize: 13, fontWeight: '600', color: WX.text, paddingTop: 16, paddingBottom: 4 },
  fieldBlock: { paddingTop: 10, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
  fieldLabel: { fontSize: 12.5, color: WX.sub, marginBottom: 6 },
  fieldInput: { fontSize: 16, color: WX.text, paddingVertical: 4 },
  counterRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  counter: { fontSize: 11.5, color: WX.sub },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 50, paddingVertical: 10 },
  metaLabel: { fontSize: 15.5, color: WX.text },
  metaValue: { fontSize: 14.5, color: WX.sub, maxWidth: 220 },
  saveBtn: { height: 46, borderRadius: 8, backgroundColor: WX.green, alignItems: 'center', justifyContent: 'center' },
  saveText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
});
