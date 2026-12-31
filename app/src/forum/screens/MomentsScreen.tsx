import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api, ApiError, MomentItem } from '../../shared/lib/api';
import { useAuth } from '../../shared/lib/auth';
import { pickImages, uploadImageAsset, UploadedImage } from '../../shared/lib/upload';
import { timeAgo } from '../../shared/lib/utils';
import { Avatar, Backdrop, Press, useToast } from '../../shared/components/ui';
import { RootStackParamList } from '../../shared/navigation';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const WX = {
  text: '#111111',
  sub: '#999999',
  line: '#E5E5E5',
  bg: '#EDEDED',
  white: '#FFFFFF',
  link: '#576B95',
  green: '#07C160',
};

/** 朋友圈（按 wechat-clone-v2 的 moments 骨架）：封面/头像/动态流 + 发布（文字/图片/位置）+ 点赞/评论/删除 */
export function MomentsScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();
  const { width } = useWindowDimensions();

  const [list, setList] = useState<MomentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // 发布
  const [composeOpen, setComposeOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftImages, setDraftImages] = useState<UploadedImage[]>([]);
  const [draftLocation, setDraftLocation] = useState('');
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // 评论
  const [commentFor, setCommentFor] = useState<number | null>(null);
  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const d = await Api.moments();
      setList(d.list || []);
    } catch (error) {
      if (!silent) toast.show(error instanceof ApiError ? error.message : '朋友圈加载失败');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load(true);
    setRefreshing(false);
  };

  const openCompose = () => {
    if (!user) {
      navigation.navigate('Login');
      return;
    }
    setDraft('');
    setDraftImages([]);
    setDraftLocation('');
    setComposeOpen(true);
  };

  const addImages = async () => {
    if (uploading) return;
    const remain = 9 - draftImages.length;
    if (remain <= 0) return toast.show('最多选择 9 张图片');
    try {
      const assets = await pickImages(remain);
      if (!assets.length) return;
      setUploading(true);
      const uploaded: UploadedImage[] = [];
      for (const asset of assets) {
        const res = await uploadImageAsset(asset);
        if (res?.path) uploaded.push(res);
      }
      setDraftImages((prev) => [...prev, ...uploaded].slice(0, 9));
    } catch (error: any) {
      toast.show(error?.message || '图片上传失败');
    } finally {
      setUploading(false);
    }
  };

  const publish = async () => {
    if (publishing) return;
    if (!draft.trim() && draftImages.length === 0) return toast.show('写点什么或者选一张图片吧');
    setPublishing(true);
    try {
      await Api.createMoment({ content: draft.trim(), images: draftImages.map((i) => i.path), location: draftLocation.trim() });
      setComposeOpen(false);
      toast.show('已发布');
      await load(true);
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '发布失败');
    } finally {
      setPublishing(false);
    }
  };

  const toggleLike = async (item: MomentItem) => {
    if (!user) return navigation.navigate('Login');
    // 先本地更新，失败回滚
    setList((prev) =>
      prev.map((m) =>
        m.id === item.id
          ? { ...m, liked: !m.liked, likes_count: Math.max(0, m.likes_count + (m.liked ? -1 : 1)) }
          : m,
      ),
    );
    try {
      const res = await Api.likeMoment(item.id);
      setList((prev) => prev.map((m) => (m.id === item.id ? { ...m, liked: res.liked, likes_count: res.likes_count } : m)));
    } catch (error) {
      setList((prev) => prev.map((m) => (m.id === item.id ? item : m)));
      toast.show(error instanceof ApiError ? error.message : '操作失败');
    }
  };

  const sendComment = async (item: MomentItem) => {
    if (!user) return navigation.navigate('Login');
    const text = commentText.trim();
    if (!text || sendingComment) return;
    setSendingComment(true);
    try {
      const res = await Api.commentMoment(item.id, text);
      setList((prev) => prev.map((m) => (m.id === item.id ? { ...m, comments: [...m.comments, res.comment] } : m)));
      setCommentText('');
      setCommentFor(null);
    } catch (error) {
      toast.show(error instanceof ApiError ? error.message : '评论失败');
    } finally {
      setSendingComment(false);
    }
  };

  const removeMoment = (item: MomentItem) => {
    Alert.alert('删除动态', '删除后无法恢复，确定删除吗？', [
      { text: '取消', style: 'cancel' },
      {
        text: '删除',
        style: 'destructive',
        onPress: async () => {
          try {
            await Api.deleteMoment(item.id);
            setList((prev) => prev.filter((m) => m.id !== item.id));
            toast.show('已删除');
          } catch (error) {
            toast.show(error instanceof ApiError ? error.message : '删除失败');
          }
        },
      },
    ]);
  };

  // 图片网格尺寸：内容区宽 = 屏宽 - 左右边距 16*2 - 头像 44 - 间距 10
  const contentW = Math.min(width, 480) - 16 * 2 - 44 - 10;
  const imgSize = Math.floor((contentW - 8) / 3);

  return (
    <View style={styles.root}>
      <Backdrop />
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#999" />}
        keyboardShouldPersistTaps="handled"
      >
        {/* 封面 + 顶部导航 */}
        <View style={styles.cover}>
          <View style={styles.coverCircle} />
          <View style={[styles.navRow, { paddingTop: insets.top + 6 }]}>
            <Press onPress={() => navigation.goBack()} hitSlop={10}>
              <Ionicons name="chevron-back" size={25} color="#FFFFFF" />
            </Press>
            <Text style={styles.navTitle}>朋友圈</Text>
            <Press onPress={openCompose} hitSlop={10} accessibilityLabel="发表朋友圈">
              <Ionicons name="camera-outline" size={24} color="#FFFFFF" />
            </Press>
          </View>
        </View>

        {/* 我的信息 */}
        <View style={styles.meRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.meName} numberOfLines={1}>
              {user?.nickname || '未登录'}
            </Text>
            <Text style={styles.meSign} numberOfLines={1}>
              {user?.bio || '这个人很懒，什么也没留下'}
            </Text>
          </View>
          <Press onPress={() => (user ? navigation.navigate('QrCard') : navigation.navigate('Login'))}>
            <View style={styles.meAvatar}>
              <Avatar uri={user?.avatar} name={user?.nickname || '我'} size={64} />
            </View>
          </Press>
        </View>

        {loading && list.length === 0 ? (
          <View style={{ paddingVertical: 46, alignItems: 'center' }}>
            <ActivityIndicator color="#999" />
            <Text style={{ color: WX.sub, marginTop: 8, fontSize: 13 }}>加载朋友圈</Text>
          </View>
        ) : list.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="images-outline" size={46} color="#C7C7CC" />
            <Text style={styles.emptyTitle}>还没有动态</Text>
            <Text style={styles.emptyDesc}>点击右上角相机，发布第一条朋友圈吧</Text>
            <Press onPress={openCompose}>
              <View style={styles.emptyBtn}>
                <Ionicons name="camera" size={15} color="#FFFFFF" />
                <Text style={styles.emptyBtnText}>发朋友圈</Text>
              </View>
            </Press>
          </View>
        ) : (
          list.map((item) => (
            <View key={item.id} style={styles.post}>
              <Press onPress={() => item.user.id > 0 && navigation.navigate('UserProfile', { id: item.user.id })}>
                <Avatar uri={item.user.avatar} name={item.user.nickname} size={42} />
              </Press>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <View style={styles.postHead}>
                  <Text style={styles.postName} numberOfLines={1}>
                    {item.user.nickname || item.user.username}
                  </Text>
                  {item.is_mine ? (
                    <Press onPress={() => removeMoment(item)} hitSlop={8}>
                      <Text style={styles.deleteText}>删除</Text>
                    </Press>
                  ) : null}
                </View>
                {item.content ? <Text style={styles.postContent}>{item.content}</Text> : null}

                {item.images.length > 0 ? (
                  <View style={styles.imgGrid}>
                    {item.images.map((uri) => (
                      <Image key={uri} source={{ uri }} style={{ width: imgSize, height: imgSize, borderRadius: 4, marginBottom: 5 }} contentFit="cover" />
                    ))}
                  </View>
                ) : null}

                {item.location ? (
                  <View style={styles.locRow}>
                    <Ionicons name="location-outline" size={13} color={WX.link} />
                    <Text style={styles.locText} numberOfLines={1}>
                      {item.location}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.postMetaRow}>
                  <Text style={styles.timeText}>{item.created_at ? timeAgo(item.created_at) : ''}</Text>
                  <View style={styles.metaActions}>
                    <Press onPress={() => toggleLike(item)} hitSlop={8}>
                      <View style={styles.metaBtn}>
                        <Ionicons
                          name={item.liked ? 'heart' : 'heart-outline'}
                          size={17}
                          color={item.liked ? '#FA5151' : WX.link}
                        />
                        <Text style={[styles.metaBtnText, item.liked && { color: '#FA5151' }]}>{item.liked ? '已赞' : '赞'}</Text>
                      </View>
                    </Press>
                    <View style={styles.metaDivider} />
                    <Press
                      onPress={() => {
                        if (!user) return navigation.navigate('Login');
                        setCommentFor(commentFor === item.id ? null : item.id);
                        setCommentText('');
                      }}
                      hitSlop={8}
                    >
                      <View style={styles.metaBtn}>
                        <Ionicons name="chatbubble-outline" size={15} color={WX.link} />
                        <Text style={styles.metaBtnText}>评论</Text>
                      </View>
                    </Press>
                  </View>
                </View>

                {(item.likes_count > 0 || item.comments.length > 0) ? (
                  <View style={styles.interactBox}>
                    {item.likes_count > 0 ? (
                      <View style={styles.likeLine}>
                        <Ionicons name="heart" size={13} color={WX.link} />
                        <Text style={styles.likeText}>{item.likes_count} 人觉得很赞</Text>
                      </View>
                    ) : null}
                    {item.comments.map((c) => (
                      <View key={c.id} style={styles.commentLine}>
                        <Text style={styles.commentAuthor}>{c.user.nickname || c.user.username}</Text>
                        <Text style={styles.commentBody}>：{c.content}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                {commentFor === item.id ? (
                  <View style={styles.commentInputRow}>
                    <TextInput
                      value={commentText}
                      onChangeText={setCommentText}
                      placeholder="评论"
                      placeholderTextColor="#B2B2B2"
                      style={styles.commentInput}
                      autoFocus
                      maxLength={300}
                      onSubmitEditing={() => sendComment(item)}
                    />
                    <Press onPress={() => sendComment(item)} disabled={sendingComment || !commentText.trim()}>
                      <View style={[styles.commentSendBtn, (!commentText.trim() || sendingComment) && { opacity: 0.5 }]}>
                        <Text style={styles.commentSendText}>发送</Text>
                      </View>
                    </Press>
                  </View>
                ) : null}
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* 发布朋友圈 */}
      <Modal visible={composeOpen} animationType="slide" onRequestClose={() => !publishing && setComposeOpen(false)}>
        <KeyboardAvoidingView style={styles.composeRoot} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.composeNav, { paddingTop: insets.top }]}>
            <View style={styles.composeNavRow}>
              <Press onPress={() => !publishing && setComposeOpen(false)} hitSlop={10}>
                <Text style={styles.composeCancel}>取消</Text>
              </Press>
              <Text style={styles.composeTitle}>发表朋友圈</Text>
              <Press onPress={publish} disabled={publishing} hitSlop={10}>
                <View style={[styles.publishBtn, publishing && { opacity: 0.6 }]}>
                  {publishing ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.publishText}>发表</Text>}
                </View>
              </Press>
            </View>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="这一刻的想法..."
              placeholderTextColor="#B2B2B2"
              style={styles.composeInput}
              multiline
              maxLength={1000}
              autoFocus
              textAlignVertical="top"
            />
            <View style={styles.composeGrid}>
              {draftImages.map((img) => (
                <View key={img.path} style={{ marginRight: 8, marginBottom: 8 }}>
                  <Image source={{ uri: img.url }} style={{ width: imgSize, height: imgSize, borderRadius: 4 }} contentFit="cover" />
                  <Press
                    onPress={() => setDraftImages((prev) => prev.filter((p) => p.path !== img.path))}
                    style={styles.removeImg}
                    hitSlop={8}
                  >
                    <Ionicons name="close" size={14} color="#FFFFFF" />
                  </Press>
                </View>
              ))}
              {draftImages.length < 9 ? (
                <Press onPress={addImages} disabled={uploading}>
                  <View style={[styles.addImgBox, { width: imgSize, height: imgSize }]}>
                    {uploading ? <ActivityIndicator color="#999" /> : <Ionicons name="camera-outline" size={30} color="#B2B2B2" />}
                  </View>
                </Press>
              ) : null}
            </View>
            <View style={styles.locInputRow}>
              <Ionicons name="location-outline" size={18} color={WX.link} />
              <TextInput
                value={draftLocation}
                onChangeText={setDraftLocation}
                placeholder="所在位置（选填）"
                placeholderTextColor="#B2B2B2"
                style={styles.locInput}
                maxLength={60}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.white },
  cover: { height: 230, backgroundColor: '#4B5563', overflow: 'hidden' },
  coverCircle: { position: 'absolute', right: -70, top: -90, width: 240, height: 240, borderRadius: 120, backgroundColor: 'rgba(255,255,255,0.10)' },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    height: 48,
  },
  navTitle: { fontSize: 17, fontWeight: '600', color: '#FFFFFF' },
  meRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: -30, paddingHorizontal: 16, paddingBottom: 14, backgroundColor: WX.white },
  meName: { fontSize: 18, fontWeight: '600', color: WX.text },
  meSign: { fontSize: 13, color: WX.sub, marginTop: 4 },
  meAvatar: { borderWidth: 3, borderColor: WX.white, borderRadius: 8, marginLeft: 12 },
  emptyBox: { marginTop: 10, paddingVertical: 54, alignItems: 'center', gap: 8, backgroundColor: WX.white },
  emptyTitle: { fontSize: 15, color: '#555555', marginTop: 4 },
  emptyDesc: { fontSize: 12.5, color: WX.sub },
  emptyBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10, paddingHorizontal: 16, height: 34, borderRadius: 17, backgroundColor: WX.green },
  emptyBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '600' },
  post: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
  postHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 22 },
  postName: { fontSize: 15.5, fontWeight: '600', color: WX.link, flex: 1 },
  deleteText: { fontSize: 12.5, color: WX.sub, marginLeft: 8 },
  postContent: { fontSize: 15.5, color: WX.text, lineHeight: 22, marginTop: 4 },
  imgGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 8 },
  locText: { fontSize: 12.5, color: WX.link },
  postMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 },
  timeText: { fontSize: 12.5, color: WX.sub },
  metaActions: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F7F7F7', borderRadius: 4, paddingHorizontal: 8, height: 28 },
  metaBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4 },
  metaBtnText: { fontSize: 12.5, color: WX.link, fontWeight: '500' },
  metaDivider: { width: StyleSheet.hairlineWidth, height: 14, backgroundColor: '#D9D9D9', marginHorizontal: 4 },
  interactBox: { backgroundColor: '#F7F7F7', borderRadius: 4, padding: 8, marginTop: 8, gap: 4 },
  likeLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  likeText: { fontSize: 13, color: WX.link, fontWeight: '500' },
  commentLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start' },
  commentAuthor: { fontSize: 13, color: WX.link, fontWeight: '500' },
  commentBody: { fontSize: 13, color: WX.text, flexShrink: 1 },
  commentInputRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 8 },
  commentInput: {
    flex: 1,
    height: 36,
    borderRadius: 4,
    backgroundColor: '#F2F2F2',
    paddingHorizontal: 10,
    fontSize: 14,
    color: WX.text,
  },
  commentSendBtn: { height: 36, paddingHorizontal: 14, borderRadius: 4, backgroundColor: WX.green, alignItems: 'center', justifyContent: 'center' },
  commentSendText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '600' },
  composeRoot: { flex: 1, backgroundColor: WX.white },
  composeNav: { backgroundColor: '#F7F7F7', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: WX.line },
  composeNavRow: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  composeCancel: { fontSize: 15.5, color: '#333333' },
  composeTitle: { fontSize: 17, fontWeight: '600', color: WX.text },
  publishBtn: { height: 30, paddingHorizontal: 14, borderRadius: 6, backgroundColor: WX.green, alignItems: 'center', justifyContent: 'center' },
  publishText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  composeInput: { minHeight: 120, fontSize: 16, color: WX.text, lineHeight: 23, padding: 0 },
  composeGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12 },
  addImgBox: { backgroundColor: '#F2F2F2', borderRadius: 4, alignItems: 'center', justifyContent: 'center', marginRight: 8, marginBottom: 8 },
  removeImg: { position: 'absolute', right: 4, top: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  locInputRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: WX.line },
  locInput: { flex: 1, fontSize: 15, color: WX.text, paddingVertical: 0 },
});
