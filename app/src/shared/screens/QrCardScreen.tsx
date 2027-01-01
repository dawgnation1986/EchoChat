import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError, User } from '../lib/api';
import { useAuth } from '../lib/auth';
import { loadContacts } from '../lib/contacts';
import { userQr } from '../lib/qr';
import { RootStackParamList } from '../navigation';
import { Avatar, Press, TopBar, useToast } from '../components/ui';
import { QrCode } from '../components/qr-code';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const WX = { text: '#111111', sub: '#999999', bg: '#EDEDED', white: '#FFFFFF', line: '#E5E5E5', link: '#576B95' };

/** 可折叠内容：高度 + 透明度过渡动画 */
function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
  const [h, setH] = useState(0);
  const anim = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(anim, {
      toValue: open ? 1 : 0,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [open, anim]);
  return (
    <Animated.View
      style={{
        overflow: 'hidden',
        height: h > 0 ? anim.interpolate({ inputRange: [0, 1], outputRange: [0, h] }) : undefined,
        opacity: h > 0 ? anim.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 0.5, 1] }) : undefined,
      }}
    >
      <View
        onLayout={(e) => {
          const nh = Math.round(e.nativeEvent.layout.height);
          if (nh !== h) setH(nh);
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}

/** 折叠小卡：面对面收照片和文件 / 面对面收红包 */
function FaceRow({
  icon,
  iconColor,
  iconBg,
  title,
  sub,
  onMore,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  iconBg: string;
  title: string;
  sub: string;
  onMore?: () => void;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const anim = useRef(new Animated.Value(0)).current;
  const toggle = () => {
    const next = !open;
    setOpen(next);
    Animated.timing(anim, {
      toValue: next ? 1 : 0,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };
  const rotate = anim.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '0deg'] });
  return (
    <View style={styles.rowCard}>
      <Press onPress={toggle} hitSlop={4}>
        <View style={styles.rowHead}>
          <View style={[styles.rowIcon, { backgroundColor: iconBg }]}>
            <Ionicons name={icon} size={23} color={iconColor} />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.rowTitle}>{title}</Text>
            <Text style={styles.rowSub}>{sub}</Text>
          </View>
          {onMore ? (
            <Press onPress={onMore} hitSlop={10} style={{ marginRight: 12 }}>
              <Ionicons name="ellipsis-horizontal" size={20} color="#888888" />
            </Press>
          ) : null}
          <Animated.View style={{ transform: [{ rotate }] }}>
            <Ionicons name="chevron-up" size={19} color="#B2B2B2" />
          </Animated.View>
        </View>
      </Press>
      <Collapse open={open}>
        <View style={styles.rowExtra}>
          {children || <Text style={styles.rowExtraText}>对方扫描此二维码后，即可与你面对面收发（功能接入中）。</Text>}
        </View>
      </Collapse>
    </View>
  );
}

/** 我的二维码（微信同款）：可折叠主卡片 + 用户头像居中二维码 + 微信式分享面板 */
export function QrCardScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();

  const [topOpen, setTopOpen] = useState(true);
  const topAnim = useRef(new Animated.Value(1)).current;
  const [shareOpen, setShareOpen] = useState(false);
  const [contacts, setContacts] = useState<User[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [sendingTo, setSendingTo] = useState(0);

  const toggleTop = () => {
    const next = !topOpen;
    setTopOpen(next);
    Animated.timing(topAnim, {
      toValue: next ? 1 : 0,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  const loadFriends = useCallback(async () => {
    if (!user) return;
    setLoadingContacts(true);
    try {
      const list = await loadContacts(user.id);
      setContacts(list);
    } catch {
      setContacts([]);
    } finally {
      setLoadingContacts(false);
    }
  }, [user]);

  useEffect(() => {
    loadFriends();
  }, [loadFriends]);

  const openShare = () => {
    loadFriends();
    setShareOpen(true);
  };

  const shareText = () => {
    if (!user) return '';
    return `我是${user.nickname || user.username}，扫一扫下面的二维码加我为好友：${userQr(user.id)}`;
  };

  const shareTo = async (target: { id: number; name: string; helper?: boolean }) => {
    if (!user || sendingTo) return;
    setSendingTo(target.id);
    try {
      if (target.helper) {
        await Api.sendFileHelper({ content: shareText() });
      } else {
        await Api.dmSend(target.id, shareText(), []);
      }
      setShareOpen(false);
      toast.show(`已转发给 ${target.name}`);
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '转发失败，请稍后再试');
    } finally {
      setSendingTo(0);
    }
  };

  const topRotate = topAnim.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '0deg'] });

  if (!user) {
    return (
      <View style={styles.root}>
        <TopBar title="我的二维码" onBack={() => navigation.goBack()} />
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Ionicons name="qr-code-outline" size={40} color="#07C160" />
          </View>
          <Text style={styles.emptyText}>登录后展示你的二维码名片</Text>
          <Press onPress={() => navigation.navigate('Login')}>
            <View style={styles.loginBtn}>
              <Text style={styles.loginBtnText}>去登录</Text>
            </View>
          </Press>
        </View>
      </View>
    );
  }

  const actions: { key: string; label: string; icon: keyof typeof Ionicons.glyphMap; color: string; onPress: () => void }[] = [
    { key: 'send', label: '发送给朋友', icon: 'arrow-redo', color: '#07C160', onPress: () => toast.show('请在上方选择要转发的好友') },
    { key: 'moments', label: '分享到朋友圈', icon: 'aperture', color: '#F59E0B', onPress: () => toast.show('请先保存二维码图片，再到朋友圈发布') },
    { key: 'fav', label: '收藏', icon: 'star', color: '#F59E0B', onPress: () => toast.show('收藏功能即将上线') },
    { key: 'qq', label: '分享到QQ', icon: 'chatbubbles', color: '#12B7F5', onPress: () => toast.show('QQ 分享即将上线') },
    { key: 'qzone', label: '分享到QQ空间', icon: 'planet', color: '#F59E0B', onPress: () => toast.show('QQ 空间分享即将上线') },
    { key: 'save', label: '保存图片', icon: 'download-outline', color: '#111111', onPress: () => toast.show('保存图片功能即将上线') },
    { key: 'edit', label: '编辑图片', icon: 'create-outline', color: '#111111', onPress: () => toast.show('编辑图片即将上线') },
    { key: 'reset', label: '重置二维码', icon: 'refresh-outline', color: '#111111', onPress: () => toast.show('重置二维码即将上线') },
  ];

  return (
    <View style={styles.root}>
      <TopBar title="我的二维码" onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 10, paddingTop: 10, paddingBottom: insets.bottom + 28 }}
        showsVerticalScrollIndicator={false}
      >
        {/* 主卡片：点标题栏可折叠/展开（带过渡动画） */}
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Press onPress={toggleTop} style={{ flex: 1 }} hitSlop={4}>
              <View style={styles.headLeft}>
                <Ionicons name="person-add" size={18} color="#F59E0B" />
                <Text style={styles.headTitle}>添加我为朋友</Text>
              </View>
            </Press>
            <View style={styles.headRight}>
              <Press onPress={openShare} hitSlop={10} accessibilityLabel="更多分享">
                <Ionicons name="ellipsis-horizontal" size={20} color="#888888" />
              </Press>
              <Press onPress={toggleTop} hitSlop={10} accessibilityLabel="折叠或展开">
                <Animated.View style={{ transform: [{ rotate: topRotate }] }}>
                  <Ionicons name="chevron-up" size={19} color="#B2B2B2" />
                </Animated.View>
              </Press>
            </View>
          </View>
          <View style={styles.hairline} />

          <Collapse open={topOpen}>
            <View style={styles.profileRow}>
              <Avatar uri={user.avatar} name={user.nickname || user.username} size={44} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.nickname} numberOfLines={1}>
                  {user.nickname || user.username}
                </Text>
                <Text style={styles.signature} numberOfLines={1}>
                  {user.bio || '这个人很懒，还没有留下简介'}
                </Text>
              </View>
            </View>

            {/* 二维码中间放用户头像 */}
            <View style={styles.qrWrap}>
              <QrCode value={userQr(user.id)} size={210} color="#000000" background="#FFFFFF" level="H" />
              <View style={styles.qrAvatarBox}>
                <Avatar uri={user.avatar} name={user.nickname || user.username} size={38} />
              </View>
            </View>

            <Text style={styles.qrTip}>扫二维码，添加我为朋友。</Text>

            <View style={styles.actions}>
              <Press onPress={() => navigation.navigate('QrScan')} hitSlop={8}>
                <Text style={styles.actionText}>扫一扫</Text>
              </Press>
              <View style={styles.actionDivider} />
              <Press onPress={() => toast.show('更多二维码样式即将上线')} hitSlop={8}>
                <Text style={styles.actionText}>换个样式</Text>
              </Press>
              <View style={styles.actionDivider} />
              <Press onPress={() => toast.show('保存图片功能即将上线')} hitSlop={8}>
                <Text style={styles.actionText}>保存图片</Text>
              </Press>
            </View>
          </Collapse>
        </View>

        {/* 面对面收照片和文件（可展开，带动画） */}
        <FaceRow
          icon="id-card-outline"
          iconColor="#2782D7"
          iconBg="#EEF3FF"
          title="面对面收照片和文件"
          sub="扫二维码，给我发照片、视频和文件。"
        />

        {/* 面对面收红包（可展开，··· 打开分享面板） */}
        <FaceRow
          icon="gift-outline"
          iconColor="#FA5151"
          iconBg="#FFF1F1"
          title="面对面收红包"
          sub="扫二维码，给我发红包。"
          onMore={openShare}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={styles.rowExtraText}>扫描二维码后可以向对方发送红包（功能接入中）。</Text>
            <Press onPress={openShare} hitSlop={8}>
              <Ionicons name="ellipsis-horizontal" size={20} color="#888888" />
            </Press>
          </View>
        </FaceRow>
      </ScrollView>

      {/* 微信式分享面板：转发给 + 分享操作网格 + 取消 */}
      <Modal visible={shareOpen} transparent animationType="slide" statusBarTranslucent onRequestClose={() => setShareOpen(false)}>
        <View style={styles.sheetMask}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setShareOpen(false)} />
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 10) }]}>
            <Text style={styles.sheetTitle}>转发给</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.contactsRow}>
              <Press onPress={() => shareTo({ id: 0, name: '文件传输助手', helper: true })} disabled={!!sendingTo}>
                <View style={styles.contactItem}>
                  <View style={styles.helperIcon}>
                    <Ionicons name="swap-horizontal" size={28} color="#FFFFFF" />
                  </View>
                  <Text style={styles.contactName} numberOfLines={1}>
                    文件传输助手
                  </Text>
                </View>
              </Press>
              {contacts.map((c) => (
                <Press key={c.id} onPress={() => shareTo({ id: c.id, name: c.nickname || c.username })} disabled={!!sendingTo}>
                  <View style={styles.contactItem}>
                    <View style={{ opacity: sendingTo === c.id ? 0.5 : 1 }}>
                      <Avatar uri={c.avatar} name={c.nickname || c.username} size={54} />
                    </View>
                    <Text style={styles.contactName} numberOfLines={1}>
                      {sendingTo === c.id ? '发送中…' : c.nickname || c.username}
                    </Text>
                  </View>
                </Press>
              ))}
              {loadingContacts && contacts.length === 0 ? (
                <View style={styles.contactItem}>
                  <View style={[styles.helperIcon, { backgroundColor: '#E5E5E5' }]}>
                    <ActivityIndicator size="small" color="#999" />
                  </View>
                </View>
              ) : null}
            </ScrollView>

            <View style={styles.sheetDivider} />

            <View style={styles.grid}>
              {actions.map((a) => (
                <Press key={a.key} onPress={a.onPress} style={styles.gridItemWrap}>
                  <View style={styles.gridItem}>
                    <View style={styles.gridIcon}>
                      <Ionicons name={a.icon} size={26} color={a.color} />
                    </View>
                    <Text style={styles.gridLabel} numberOfLines={1}>
                      {a.label}
                    </Text>
                  </View>
                </Press>
              ))}
            </View>

            <Press onPress={() => setShareOpen(false)}>
              <View style={styles.cancelBtn}>
                <Text style={styles.cancelText}>取消</Text>
              </View>
            </Press>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.bg },
  card: { backgroundColor: WX.white, borderRadius: 10, overflow: 'hidden' },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, height: 52 },
  headLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headTitle: { fontSize: 15.5, color: WX.text },
  headRight: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  hairline: { height: StyleSheet.hairlineWidth, backgroundColor: '#EEEEEE' },
  profileRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 36, paddingTop: 18 },
  nickname: { fontSize: 16.5, fontWeight: '500', color: WX.text },
  signature: { fontSize: 12.5, color: WX.sub, marginTop: 4 },
  qrWrap: { alignSelf: 'center', marginTop: 24, width: 210, height: 210, alignItems: 'center', justifyContent: 'center' },
  qrAvatarBox: {
    position: 'absolute',
    width: 46,
    height: 46,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  qrTip: { textAlign: 'center', fontSize: 13, color: WX.sub, marginTop: 24 },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 20, marginTop: 4 },
  actionText: { fontSize: 14.5, color: WX.link },
  actionDivider: { width: StyleSheet.hairlineWidth, height: 13, backgroundColor: '#D0D0D0', marginHorizontal: 16 },
  rowCard: { backgroundColor: WX.white, borderRadius: 10, marginTop: 10, overflow: 'hidden' },
  rowHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 14 },
  rowIcon: { width: 40, height: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 15.5, color: WX.text, fontWeight: '500' },
  rowSub: { fontSize: 12.5, color: WX.sub, marginTop: 4 },
  rowExtra: { paddingHorizontal: 66, paddingBottom: 14 },
  rowExtraText: { flex: 1, fontSize: 12.5, color: WX.sub, lineHeight: 18 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingBottom: 60 },
  emptyIcon: { width: 84, height: 84, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontSize: 14, color: WX.sub },
  loginBtn: { paddingHorizontal: 28, height: 40, borderRadius: 8, backgroundColor: '#07C160', alignItems: 'center', justifyContent: 'center' },
  loginBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },

  sheetMask: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { width: '100%', maxWidth: 480, backgroundColor: '#F7F7F7', borderTopLeftRadius: 14, borderTopRightRadius: 14, overflow: 'hidden' },
  sheetTitle: { fontSize: 13.5, color: '#111111', fontWeight: '500', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 10 },
  contactsRow: { paddingHorizontal: 12, paddingBottom: 14, gap: 6 },
  contactItem: { width: 66, alignItems: 'center' },
  helperIcon: { width: 54, height: 54, borderRadius: 8, backgroundColor: '#07C160', alignItems: 'center', justifyContent: 'center' },
  contactName: { fontSize: 11, color: '#666666', marginTop: 6, textAlign: 'center', width: 62 },
  sheetDivider: { height: 8, backgroundColor: '#EDEDED' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 8, paddingTop: 12, paddingBottom: 4, backgroundColor: '#FFFFFF' },
  gridItemWrap: { width: '20%', marginBottom: 12 },
  gridItem: { alignItems: 'center' },
  gridIcon: { width: 54, height: 54, borderRadius: 12, backgroundColor: '#F7F7F7', alignItems: 'center', justifyContent: 'center' },
  gridLabel: { fontSize: 11, color: '#666666', marginTop: 6 },
  cancelBtn: { height: 54, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderTopWidth: 8, borderTopColor: '#EDEDED' },
  cancelText: { fontSize: 16, color: WX.link, fontWeight: '500' },
});
