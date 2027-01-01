import { Ionicons } from '@expo/vector-icons';
import { RouteProp, useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

import { Api, ApiError, MomentItem } from '../../shared/lib/api';
import { useAuth } from '../../shared/lib/auth';
import { pickImages, uploadImageAsset, UploadedImage } from '../../shared/lib/upload';
import { timeAgo } from '../../shared/lib/utils';
import { Avatar, Backdrop, Press, useToast } from '../../shared/components/ui';
import { RootStackParamList } from '../../shared/navigation';
import { SubTabBar, SubTabKey } from '../../shared/components/sub-tab-bar';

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
const COVER_BASE = 230;
const COVER_MAX_PULL = 140;

async function uploadMomentVideo(asset: ImagePicker.ImagePickerAsset): Promise<{ path: string; url: string }> {
  const form = new FormData();
  const anyAsset = asset as any;
  if (anyAsset.file) {
    form.append('video', anyAsset.file);
  } else {
    form.append('video', {
      uri: asset.uri,
      name: anyAsset.fileName || `moment-${Date.now()}.mp4`,
      type: anyAsset.mimeType || 'video/mp4',
    } as any);
  }
  return Api.uploadVideo(form);
}

/** 朋友圈（按 wechat-clone-v2 骨架）：下拉放大封面/点封面全屏/可换封面/单击发布图文视频/长按只发文字/点赞评论删除 */
export function MomentsScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootStackParamList, 'Moments'>>();
  const activeTab = ((route.params?.from as SubTabKey) || 'Discover') as SubTabKey;
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const ownerId = Number(route.params?.userId || 0);
  const viewingOther = ownerId > 0 && (!user || ownerId !== user.id);

  const [ownerProfile, setOwnerProfile] = useState<{ id: number; nickname: string; username: string; avatar: string; bio: string } | null>(null);
  const [list, setList] = useState<MomentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cover, setCover] = useState('');
  const [pull, setPull] = useState(0);
  const [viewer, setViewer] = useState('');
  const [videoPreview, setVideoPreview] = useState('');
  const [changingCover, setChangingCover] = useState(false);

  // 发布
  const [composeOpen, setComposeOpen] = useState(false);
  const [textOnly, setTextOnly] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftImages, setDraftImages] = useState<UploadedImage[]>([]);
  const [draftVideo, setDraftVideo] = useState<{ path: string; url: string } | null>(null);
  const [draftLocation, setDraftLocation] = useState('');
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [mediaChoice, setMediaChoice] = useState(false);

  // 评论
  const [commentFor, setCommentFor] = useState<number | null>(null);
  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  const pullRef = useRef(0);
  const scrollYRef = useRef(0);
  const scrollPan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => {
        // 只有从封面区域开始、位于顶部且向下拖时才接管手势（封面下拉放大），其余交给 ScrollView / 下拉刷新
        if (scrollYRef.current > 2) return false;
        if (g.y0 > COVER_BASE + insets.top + 24) return false;
        return g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2;
      },
      onPanResponderMove: (_, g) => {
        const next = Math.min(COVER_MAX_PULL, Math.max(0, g.dy));
        if (Math.abs(next - pullRef.current) > 1) {
          pullRef.current = next;
          setPull(next);
        }
      },
      onPanResponderRelease: () => {
        pullRef.current = 0;
        setPull(0);
      },
      onPanResponderTerminate: () => {
        pullRef.current = 0;
        setPull(0);
      },
    }),
  ).current;

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      if (viewingOther) {
        const [detail, d, c] = await Promise.all([
          Api.userDetail(ownerId).catch(() => ({ user: null as any })),
          Api.moments(ownerId),
          Api.momentCover(ownerId).catch(() => ({ cover: '' })),
        ]);
        if (detail?.user) {
          setOwnerProfile({
            id: detail.user.id,
            nickname: detail.user.nickname || detail.user.username,
            username: detail.user.username,
            avatar: detail.user.avatar || '',
            bio: detail.user.bio || '',
          });
        }
        setList((d.list || []).filter((m) => Number(m.user_id) === Number(ownerId)));
        setCover(c.cover || '');
      } else {
        const [d, c] = await Promise.all([
          Api.moments(),
          Api.momentCover().catch(() => ({ cover: '' })),
        ]);
        setList(d.list || []);
        setCover(c.cover || '');
        setOwnerProfile(null);
      }
    } catch (error) {
      if (!silent) toast.show(error instanceof ApiError ? error.message : '朋友圈加载失败');
    } finally {
      setLoading(false);
    }
  }, [ownerId, toast, viewingOther]);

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

  // 从二维码分享面板「分享到朋友圈」跳转过来时，带上预填文案并直接打开发表页
  useEffect(() => {
    const prefill = route.params?.prefill;
    if (!prefill || !user) return;
    setTextOnly(false);
    setDraft(prefill);
    setDraftImages([]);
    setDraftVideo(null);
    setDraftLocation('');
    setComposeOpen(true);
    navigation.setParams({ prefill: undefined } as any);
  }, [navigation, route.params?.prefill, user]);

  const openCompose = (onlyText: boolean) => {
    if (!user) {
      navigation.navigate('Login');
      return;
    }
    setTextOnly(onlyText);
    setDraft('');
    setDraftImages([]);
    setDraftVideo(null);
    setDraftLocation('');
    setComposeOpen(true);
  };

  const changeCover = async () => {
    if (!user) {
      navigation.navigate('Login');
      return;
    }
    if (changingCover) return;
    try {
      const assets = await pickImages(1);
      if (!assets.length) return;
      setChangingCover(true);
      const uploaded = await uploadImageAsset(assets[0]);
      const res = await Api.setMomentCover(uploaded.path);
      setCover(res.cover);
      toast.show('封面已更新');
    } catch (error: any) {
      toast.show(error?.message || '封面设置失败');
    } finally {
      setChangingCover(false);
    }
  };

  const pickDraftImages = async () => {
    setMediaChoice(false);
    if (uploading) return;
    if (draftVideo) return toast.show('一条朋友圈只能发一个视频');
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

  const pickDraftVideo = async () => {
    setMediaChoice(false);
    if (uploading) return;
    if (draftImages.length > 0) return toast.show('视频和图片不能同时发，请先移除图片');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['videos'],
        quality: 1,
        videoMaxDuration: 60,
      } as any);
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      setUploading(true);
      const uploaded = await uploadMomentVideo(asset);
      setDraftVideo({ path: uploaded.path, url: uploaded.url });
    } catch (error: any) {
      toast.show(error?.message || '视频上传失败');
    } finally {
      setUploading(false);
    }
  };

  const publish = async () => {
    if (publishing) return;
    if (!draft.trim() && draftImages.length === 0 && !draftVideo) {
      return toast.show(textOnly ? '写点文字再发表吧' : '写点什么或者选张图片/视频吧');
    }
    setPublishing(true);
    try {
      await Api.createMoment({
        content: draft.trim(),
        images: draftImages.map((i) => i.path),
        video: draftVideo?.path || '',
        location: textOnly ? '' : draftLocation.trim(),
      });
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
    setList((prev) =>
      prev.map((m) =>
        m.id === item.id ? { ...m, liked: !m.liked, likes_count: Math.max(0, m.likes_count + (m.liked ? -1 : 1)) } : m,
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

  const contentW = Math.min(width, 480) - 16 * 2 - 44 - 10;
  const imgSize = Math.floor((contentW - 8) / 3);
  const coverHeight = COVER_BASE + insets.top + pull;

  return (
    <View style={styles.root}>
      <Backdrop />
      <View style={{ flex: 1 }} {...scrollPan.panHandlers}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#999" />}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onScroll={(e) => {
            scrollYRef.current = e.nativeEvent.contentOffset.y;
          }}
        >
          {/* 封面：手机上从封面开始向下拉放大（临界 140 停止，松手回弹）；点击全屏；自己的封面右下角可换 */}
          <View style={{ height: coverHeight, backgroundColor: '#4B5563', overflow: 'hidden' }}>
            {cover ? (
              <Image source={{ uri: cover }} style={StyleSheet.absoluteFill as any} contentFit="cover" />
            ) : (
              <View style={styles.coverCircle} />
            )}
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => {
                if (cover) setViewer(cover);
                else if (!viewingOther) changeCover();
              }}
            />
            <View style={[styles.navRow, { paddingTop: insets.top + 6 }]} pointerEvents="box-none">
              <Press onPress={() => navigation.goBack()} hitSlop={10}>
                <View style={styles.navBtn}>
                  <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
                </View>
              </Press>
              <Text style={styles.navTitle}>朋友圈</Text>
              {!viewingOther ? (
                <Press
                  onPress={() => openCompose(false)}
                  onLongPress={() => openCompose(true)}
                  delayLongPress={320}
                  hitSlop={10}
                  accessibilityLabel="发表朋友圈（单击图片视频/长按纯文字）"
                >
                  <View style={styles.navBtn}>
                    <Ionicons name="camera-outline" size={23} color="#FFFFFF" />
                  </View>
                </Press>
              ) : (
                <View style={{ width: 36 }} />
              )}
            </View>
            {!viewingOther ? (
              <Press onPress={changeCover} style={styles.coverBtn} hitSlop={6} disabled={changingCover}>
                <View style={styles.coverBtnInner}>
                  {changingCover ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Ionicons name="image-outline" size={13} color="#FFFFFF" />
                  )}
                  <Text style={styles.coverBtnText}>换封面</Text>
                </View>
              </Press>
            ) : null}
          </View>

          {/* 信息行：自己显示我，看别人显示对方资料 */}
          <View style={styles.meRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.meName} numberOfLines={1}>
                {viewingOther ? ownerProfile?.nickname || '朋友圈' : user?.nickname || '未登录'}
              </Text>
              <Text style={styles.meSign} numberOfLines={1}>
                {(viewingOther ? ownerProfile?.bio : user?.bio) || '这个人很懒，什么也没留下'}
              </Text>
            </View>
            {viewingOther ? (
              <View style={styles.meAvatar}>
                <Avatar uri={ownerProfile?.avatar} name={ownerProfile?.nickname || '他'} size={64} />
              </View>
            ) : (
              <Press onPress={() => (user ? navigation.navigate('QrCard') : navigation.navigate('Login'))}>
                <View style={styles.meAvatar}>
                  <Avatar uri={user?.avatar} name={user?.nickname || '我'} size={64} />
                </View>
              </Press>
            )}
          </View>

        {loading && list.length === 0 ? (
          <View style={{ paddingVertical: 46, alignItems: 'center' }}>
            <ActivityIndicator color="#999" />
            <Text style={{ color: WX.sub, marginTop: 8, fontSize: 13 }}>加载朋友圈</Text>
          </View>
        ) : list.length === 0 ? (
          <View style={styles.emptyBox}>
            <Ionicons name="images-outline" size={46} color="#C7C7CC" />
            <Text style={styles.emptyTitle}>{viewingOther ? 'TA 还没有发表过朋友圈动态' : '还没有动态'}</Text>
            {!viewingOther ? (
              <>
                <Text style={styles.emptyDesc}>单击右上角相机发图文/视频，长按只发文字</Text>
                <Press onPress={() => openCompose(false)}>
                  <View style={styles.emptyBtn}>
                    <Ionicons name="camera" size={15} color="#FFFFFF" />
                    <Text style={styles.emptyBtnText}>发朋友圈</Text>
                  </View>
                </Press>
              </>
            ) : null}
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

                {item.video ? (
                  <Press onPress={() => setVideoPreview(item.video || '')}>
                    <View style={[styles.videoCard, { width: Math.min(contentW, imgSize * 2 + 8) }]}>
                      <Ionicons name="play-circle" size={46} color="#FFFFFF" />
                      <Text style={styles.videoLabel}>视频</Text>
                    </View>
                  </Press>
                ) : null}

                {item.images.length > 0 ? (
                  <View style={styles.imgGrid}>
                    {item.images.map((uri) => (
                      <Press key={uri} onPress={() => setViewer(uri)}>
                        <Image
                          source={{ uri }}
                          style={{ width: imgSize, height: imgSize, borderRadius: 4, marginBottom: 5 }}
                          contentFit="cover"
                        />
                      </Press>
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

                {item.likes_count > 0 || item.comments.length > 0 ? (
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
      </View>

      {/* 发布朋友圈：单击（图文/视频）或长按（纯文字） */}
      <Modal visible={composeOpen} animationType="slide" onRequestClose={() => !publishing && setComposeOpen(false)}>
        <KeyboardAvoidingView style={styles.composeRoot} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[styles.composeNav, { paddingTop: insets.top }]}>
            <View style={styles.composeNavRow}>
              <Press onPress={() => !publishing && setComposeOpen(false)} hitSlop={10}>
                <Text style={styles.composeCancel}>取消</Text>
              </Press>
              <Text style={styles.composeTitle}>{textOnly ? '发表文字' : '发表朋友圈'}</Text>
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
              placeholder={textOnly ? '这一刻的想法...' : '这一刻的想法...'}
              placeholderTextColor="#B2B2B2"
              style={styles.composeInput}
              multiline
              maxLength={1000}
              autoFocus
              textAlignVertical="top"
            />
            {!textOnly ? (
              <>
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
                  {draftVideo ? (
                    <View style={styles.draftVideoBox}>
                      <Ionicons name="videocam" size={22} color="#FFFFFF" />
                      <Text style={styles.draftVideoText} numberOfLines={1}>
                        已选视频
                      </Text>
                      <Press onPress={() => setDraftVideo(null)} style={styles.removeImg} hitSlop={8}>
                        <Ionicons name="close" size={14} color="#FFFFFF" />
                      </Press>
                    </View>
                  ) : null}
                  {!draftVideo && draftImages.length < 9 ? (
                    <Press onPress={() => setMediaChoice(true)} disabled={uploading}>
                      <View style={[styles.addImgBox, { width: imgSize, height: imgSize }]}>
                        {uploading ? (
                          <ActivityIndicator color="#999" />
                        ) : (
                          <>
                            <Ionicons name="camera-outline" size={28} color="#B2B2B2" />
                            <Text style={{ fontSize: 11, color: '#B2B2B2', marginTop: 4 }}>图片/视频</Text>
                          </>
                        )}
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
              </>
            ) : (
              <Text style={styles.textOnlyTip}>长按相机进入纯文字模式，仅发布文字内容</Text>
            )}
          </ScrollView>

          {/* 选择 图片 / 视频 */}
          <Modal visible={mediaChoice} transparent animationType="fade" onRequestClose={() => setMediaChoice(false)}>
            <View style={styles.choiceMask}>
              <Pressable style={StyleSheet.absoluteFill} onPress={() => setMediaChoice(false)} />
              <View style={[styles.choiceSheet, { paddingBottom: insets.bottom + 10 }]}>
                <Press onPress={pickDraftImages}>
                  <View style={styles.choiceItem}>
                    <Ionicons name="images-outline" size={21} color={WX.link} />
                    <Text style={styles.choiceText}>图片（最多 9 张）</Text>
                  </View>
                </Press>
                <Press onPress={pickDraftVideo}>
                  <View style={styles.choiceItem}>
                    <Ionicons name="videocam-outline" size={21} color={WX.link} />
                    <Text style={styles.choiceText}>视频（单个，60 秒内）</Text>
                  </View>
                </Press>
                <View style={{ height: 8, backgroundColor: '#F7F7F7' }} />
                <Press onPress={() => setMediaChoice(false)}>
                  <View style={styles.choiceItem}>
                    <Text style={[styles.choiceText, { textAlign: 'center' }]}>取消</Text>
                  </View>
                </Press>
              </View>
            </View>
          </Modal>
        </KeyboardAvoidingView>
      </Modal>

      {/* 图片/封面全屏预览 */}
      <Modal visible={!!viewer} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setViewer('')}>
        <View style={styles.fullRoot}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setViewer('')} />
          {viewer ? <Image source={{ uri: viewer }} style={{ width: '100%', height: '100%' }} contentFit="contain" /> : null}
          <Press onPress={() => setViewer('')} style={[styles.fullClose, { top: insets.top + 12 }]} hitSlop={10}>
            <Ionicons name="close" size={26} color="#FFFFFF" />
          </Press>
        </View>
      </Modal>

      {/* 视频全屏播放 */}
      <Modal visible={!!videoPreview} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setVideoPreview('')}>
        <View style={styles.fullRoot}>
          {Platform.OS === 'web' ? (
            <View style={{ width: '100%', alignItems: 'center' }}>
              {React.createElement('video' as any, {
                src: videoPreview,
                controls: true,
                autoPlay: true,
                style: { width: '100%', maxWidth: 480, height: 300, backgroundColor: '#000' },
              })}
            </View>
          ) : (
            <WebView
              originWhitelist={['*']}
              source={{ html: `<html><body style="margin:0;background:#000;display:flex;align-items:center;justify-content:center;height:100vh"><video src="${videoPreview}" controls autoplay playsinline style="width:100%;max-height:100vh"></video></body></html>` }}
              style={{ width: '100%', height: '100%', backgroundColor: '#000' }}
            />
          )}
          <Press onPress={() => setVideoPreview('')} style={[styles.fullClose, { top: insets.top + 12 }]} hitSlop={10}>
            <Ionicons name="close" size={26} color="#FFFFFF" />
          </Press>
        </View>
      </Modal>
      <SubTabBar active={activeTab} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WX.white },
  coverCircle: { position: 'absolute', right: -70, top: -90, width: 240, height: 240, borderRadius: 120, backgroundColor: 'rgba(255,255,255,0.10)' },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, paddingBottom: 8, minHeight: 48 },
  navBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.28)', alignItems: 'center', justifyContent: 'center' },
  navTitle: { fontSize: 17, fontWeight: '600', color: '#FFFFFF' },
  coverBtn: { position: 'absolute', right: 12, bottom: 44, zIndex: 5, elevation: 5 },
  coverBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.42)',
    paddingHorizontal: 9,
    height: 26,
    borderRadius: 13,
  },
  coverBtnText: { color: '#FFFFFF', fontSize: 11.5 },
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
  videoCard: {
    height: 160,
    marginTop: 8,
    borderRadius: 5,
    backgroundColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  videoLabel: { color: '#FFFFFF', fontSize: 12.5 },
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
  commentInput: { flex: 1, height: 36, borderRadius: 4, backgroundColor: '#F2F2F2', paddingHorizontal: 10, fontSize: 14, color: WX.text },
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
  draftVideoBox: {
    width: 130,
    height: 100,
    borderRadius: 4,
    backgroundColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginRight: 8,
    marginBottom: 8,
  },
  draftVideoText: { color: '#FFFFFF', fontSize: 12 },
  locInputRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: WX.line },
  locInput: { flex: 1, fontSize: 15, color: WX.text, paddingVertical: 0 },
  textOnlyTip: { fontSize: 12, color: WX.sub, marginTop: 14 },
  choiceMask: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  choiceSheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 12, borderTopRightRadius: 12, overflow: 'hidden' },
  choiceItem: { height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#FFFFFF' },
  choiceText: { fontSize: 16, color: WX.link },
  fullRoot: { flex: 1, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'center' },
  fullClose: { position: 'absolute', right: 16, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' },
});
