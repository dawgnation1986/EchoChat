import { Ionicons } from '@expo/vector-icons';
import { BottomTabBarProps, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNavigationContainerRef, DefaultTheme, NavigationContainer, NavigatorScreenParams } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Goods, NoticeItem } from './lib/api';
import { AddressEditScreen } from './screens/account/AddressEditScreen';
import { AddressesScreen } from './screens/account/AddressesScreen';
import { ChatScreen } from '../forum/screens/ChatScreen';
import { CustomerServiceScreen } from './screens/support/CustomerServiceScreen';
import { ServiceSessionsScreen } from './screens/support/ServiceSessionsScreen';
import { DebugScreen } from './screens/system/DebugScreen';
import { DMScreen } from '../forum/screens/DMScreen';
import { GiftPickerScreen } from '../forum/screens/GiftPickerScreen';
import { GiftScreen } from '../forum/screens/GiftScreen';
import { EditProfileScreen } from './screens/account/EditProfileScreen';
import { FeedbackScreen } from './screens/support/FeedbackScreen';
import { FollowsScreen } from '../forum/screens/FollowsScreen';
import { LegalScreen } from './screens/system/LegalScreen';
import { LoginScreen, RegisterScreen } from './screens/account/AuthScreens';
import { NoticeDetailScreen } from './screens/notices/NoticeDetailScreen';
import { NotificationsScreen } from './screens/notices/NotificationsScreen';
import { ProfileScreen } from './screens/account/ProfileScreen';
import { RechargeScreen } from './screens/wallet/RechargeScreen';
import { PayCheckoutScreen } from './screens/wallet/PayCheckoutScreen';
import { SecurityScreen } from './screens/account/SecurityScreen';
import { StorageScreen } from './screens/account/StorageScreen';
import { StorageAppDataScreen } from './screens/account/StorageAppDataScreen';
import { QrScanScreen } from './screens/QrScanScreen';
import { QrCardScreen } from './screens/QrCardScreen';
import { WalletScreen } from './screens/account/WalletScreen';
import { BindEmailScreen } from './screens/account/BindEmailScreen';
import { ForgotPasswordScreen } from './screens/account/ForgotPasswordScreen';
import { CustomEmojiScreen } from './screens/account/CustomEmojiScreen';
import { FavoritesScreen } from './screens/FavoritesScreen';
import { GiftMallScreen } from '../forum/screens/GiftMallScreen';
import { MomentsScreen } from '../forum/screens/MomentsScreen';
import { FileHelperScreen } from '../forum/screens/FileHelperScreen';
import { ComingScreen } from './screens/ComingScreen';
import { GroupListScreen } from '../forum/screens/groups/GroupListScreen';
import { CreateGroupScreen } from '../forum/screens/groups/CreateGroupScreen';
import { GroupChatScreen } from '../forum/screens/groups/GroupChatScreen';
import { GroupInfoScreen } from '../forum/screens/groups/GroupInfoScreen';
import { GroupJoinScreen } from '../forum/screens/groups/GroupJoinScreen';
import { MessagesScreen } from '../forum/screens/MessagesScreen';
import { AddFriendScreen } from '../forum/screens/groups/AddFriendScreen';
import { NewFriendsScreen } from '../forum/screens/groups/NewFriendsScreen';
import { GroupEditScreen } from '../forum/screens/groups/GroupEditScreen';
import { GroupNoticeScreen } from '../forum/screens/groups/GroupNoticeScreen';
import { GroupMembersScreen } from '../forum/screens/groups/GroupMembersScreen';
import { GroupAddMembersScreen } from '../forum/screens/groups/GroupAddMembersScreen';
import { ContactsScreen } from '../forum/screens/ContactsScreen';
import { DiscoverScreen } from '../forum/screens/DiscoverScreen';
import { PayPasswordScreen } from './screens/account/PayPasswordScreen';
import { SettingsScreen } from './screens/account/SettingsScreen';
import { UserProfileScreen } from '../forum/screens/UserProfileScreen';
import { colors, shadow } from './theme/theme';
import { useTheme } from './theme/theme-mode';
import { Press } from './components/ui';
import { withFeature } from './components/FeatureGate';
import { useBadges } from './lib/badges';

export type RootStackParamList = {
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  Login: undefined;
  Register: undefined;
  CustomerService: { orderId?: number; sessionId?: number } | undefined;
  ServiceSessions: undefined;
  Recharge: undefined;
  PayCheckout: { url: string; orderNo?: string; subject?: string };
  Addresses: undefined;
  AddressEdit: { id?: number } | undefined;
  Feedback: undefined;
  Chat: undefined;
  DM: { id: number; nickname?: string };
  Gift: { id: number };
  GiftPicker: { toId: number; toName: string };
  Follows: { id?: number; type?: 'following' | 'fans' | 'friends'; scene?: 'source' | 'forum' } | undefined;
  Settings: undefined;
  Security: undefined;
  Storage: undefined;
  StorageAppData: undefined;
  PayPassword: undefined;
  Notifications: undefined;
  NoticeDetail: { id: number; item?: NoticeItem };
  EditProfile: undefined;
  UserProfile: { id: number; scene?: 'source' | 'forum' };
  Legal: { doc?: 'about' | 'terms' | 'privacy' } | undefined;
  Debug: undefined;
  QrScan: undefined;
  QrCard: undefined;
  Wallet: undefined;
  BindEmail: undefined;
  ForgotPassword: undefined;
  CustomEmoji: undefined;
  GiftMall: undefined;
  Moments: { from?: keyof TabParamList; userId?: number; prefill?: string } | undefined;
  FileHelper: undefined;
  Favorites: undefined;
  Coming: { title: string; icon?: string; desc?: string };
  ChatGroups: undefined;
  CreateGroup: undefined;
  GroupChat: { id: number };
  GroupInfo: { id: number };
  GroupJoin: { id?: number; code?: string };
  AddFriend: undefined;
  NewFriends: undefined;
  GroupEdit: { id: number; field: 'name' | 'notice' | 'nickname' | 'mute'; uid?: number; title: string; value?: string; hint?: string; multiline?: boolean };
  GroupNotice: { id: number };
  GroupMembers: { id: number };
  GroupAddMembers: { id: number };
};

export type TabParamList = {
  Messages: undefined;
  Contacts: undefined;
  Discover: undefined;
  Profile: undefined;
};

export const navigationRef = createNavigationContainerRef<any>();

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

const tabMeta: Record<keyof TabParamList, { label: string; icon: keyof typeof Ionicons.glyphMap; active: keyof typeof Ionicons.glyphMap }> = {
  Messages: { label: '消息', icon: 'chatbubble-ellipses-outline', active: 'chatbubble-ellipses' },
  Contacts: { label: '联系人', icon: 'people-outline', active: 'people' },
  Discover: { label: '发现', icon: 'compass-outline', active: 'compass' },
  Profile: { label: '我', icon: 'person-outline', active: 'person' },
};

function TabIcon({
  name,
  color,
  focused,
}: {
  name: keyof typeof Ionicons.glyphMap;
  color: string;
  focused: boolean;
}) {
  const scale = useRef(new Animated.Value(focused ? 1.08 : 1)).current;

  useEffect(() => {
    Animated.spring(scale, {
      toValue: focused ? 1.12 : 1,
      friction: 5.5,
      tension: 140,
      useNativeDriver: true,
    }).start();
  }, [focused, scale]);

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Ionicons name={name} size={23} color={color} />
    </Animated.View>
  );
}

/** 微信式底栏：消息 / 联系人 / 发现 / 我 */
function TabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { t } = useTheme();
  const badges = useBadges();
  const order: (keyof TabParamList)[] = ['Messages', 'Contacts', 'Discover', 'Profile'];

  const go = (name: keyof TabParamList, routeIndex: number, focused: boolean) => {
    const event = navigation.emit({ type: 'tabPress', target: state.routes[routeIndex]?.key, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) {
      navigation.navigate(name);
    }
  };

  return (
    <View
      style={[
        styles.tabBar,
        {
          paddingBottom: Math.max(insets.bottom, 8),
          backgroundColor: t.mode === 'soft' ? t.card : colors.white,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: t.line,
        },
      ]}
    >
      {order.map((name) => {
        const routeIndex = state.routes.findIndex((route) => route.name === name);
        const focused = state.index === routeIndex;
        const meta = tabMeta[name];
        const badgeCount = name === 'Messages' ? badges.messages : name === 'Contacts' ? badges.contacts : 0;
        return (
          <Press key={name} onPress={() => go(name, routeIndex, focused)} style={styles.tabItem}>
            <View style={{ position: 'relative' }}>
              <TabIcon name={focused ? meta.active : meta.icon} color={focused ? '#07C160' : '#7A7A7A'} focused={focused} />
              {badgeCount > 0 ? (
                <View style={styles.tabBadge}>
                  <Text style={styles.tabBadgeText}>{badgeCount > 99 ? '99+' : badgeCount}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.tabLabel, { color: focused ? '#07C160' : '#7A7A7A' }, focused && styles.tabLabelActive]}>
              {meta.label}
            </Text>
          </Press>
        );
      })}
    </View>
  );
}

function Tabs() {
  const { t } = useTheme();
  return (
    <Tab.Navigator
      backBehavior="history"
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerShown: false,
        lazy: false,
        animation: 'fade',
        sceneStyle: { backgroundColor: t.bg },
      }}
    >
      <Tab.Screen name="Messages" component={withFeature('msg.dm', MessagesScreen)} />
      <Tab.Screen name="Contacts" component={ContactsScreen} />
      <Tab.Screen name="Discover" component={DiscoverScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

export function AppNavigator() {
  const { t } = useTheme();
  return (
    <NavigationContainer
      ref={navigationRef}
      theme={{
        ...DefaultTheme,
        colors: { ...DefaultTheme.colors, background: t.bg, primary: t.accent },
      }}
    >
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: t.bg },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="Tabs" component={Tabs} />
        <Stack.Screen name="Login" component={LoginScreen} options={{ animation: 'fade_from_bottom' }} />
        <Stack.Screen name="Register" component={withFeature('auth.register', RegisterScreen)} />
        <Stack.Screen name="CustomerService" component={withFeature('support.service', CustomerServiceScreen)} />
        <Stack.Screen name="ServiceSessions" component={withFeature('support.service_sessions', ServiceSessionsScreen)} />
        <Stack.Screen name="Recharge" component={withFeature('wallet.recharge', RechargeScreen)} />
        <Stack.Screen name="PayCheckout" component={withFeature('wallet.recharge', PayCheckoutScreen)} />
        <Stack.Screen name="Addresses" component={AddressesScreen} />
        <Stack.Screen name="AddressEdit" component={AddressEditScreen} />
        <Stack.Screen name="Feedback" component={withFeature('support.feedback', FeedbackScreen)} />
        <Stack.Screen name="Chat" component={withFeature('home.chat', ChatScreen)} />
        <Stack.Screen
          name="DM"
          component={withFeature('msg.dm', DMScreen)}
          options={({ route }) => ({ title: route.params.nickname || '私信' })}
        />
        <Stack.Screen name="Gift" component={withFeature('msg.gift', GiftScreen)} />
        <Stack.Screen name="GiftPicker" component={withFeature('msg.gift', GiftPickerScreen)} />
        <Stack.Screen name="Follows" component={FollowsScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
        <Stack.Screen name="Security" component={withFeature('user.security', SecurityScreen)} />
        <Stack.Screen name="Storage" component={StorageScreen} />
        <Stack.Screen name="StorageAppData" component={StorageAppDataScreen} />
        <Stack.Screen name="PayPassword" component={withFeature('user.security', PayPasswordScreen)} />
        <Stack.Screen name="Notifications" component={withFeature('msg.notifications', NotificationsScreen)} options={{ animation: 'fade_from_bottom' }} />
        <Stack.Screen name="NoticeDetail" component={withFeature('msg.notifications', NoticeDetailScreen)} />
        <Stack.Screen name="EditProfile" component={withFeature('user.edit_profile', EditProfileScreen)} />
        <Stack.Screen name="UserProfile" component={UserProfileScreen} />
        <Stack.Screen name="Legal" component={LegalScreen} />
        <Stack.Screen name="Debug" component={DebugScreen} />
        <Stack.Screen name="QrScan" component={QrScanScreen} options={{ animation: 'fade_from_bottom' }} />
        <Stack.Screen name="QrCard" component={QrCardScreen} />
        <Stack.Screen name="Wallet" component={WalletScreen} />
        <Stack.Screen name="BindEmail" component={BindEmailScreen} />
        <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        <Stack.Screen name="CustomEmoji" component={CustomEmojiScreen} />
        <Stack.Screen name="GiftMall" component={GiftMallScreen} />
        <Stack.Screen name="Moments" component={MomentsScreen} />
        <Stack.Screen name="FileHelper" component={FileHelperScreen} />
        <Stack.Screen name="Favorites" component={FavoritesScreen} />
        <Stack.Screen name="Coming" component={ComingScreen} />
        <Stack.Screen name="ChatGroups" component={GroupListScreen} />
        <Stack.Screen name="CreateGroup" component={CreateGroupScreen} />
        <Stack.Screen name="GroupChat" component={GroupChatScreen} />
        <Stack.Screen name="GroupInfo" component={GroupInfoScreen} />
        <Stack.Screen name="GroupJoin" component={GroupJoinScreen} />
        <Stack.Screen name="AddFriend" component={AddFriendScreen} />
        <Stack.Screen name="NewFriends" component={NewFriendsScreen} />
        <Stack.Screen name="GroupEdit" component={GroupEditScreen} />
        <Stack.Screen name="GroupNotice" component={GroupNoticeScreen} />
        <Stack.Screen name="GroupMembers" component={GroupMembersScreen} />
        <Stack.Screen name="GroupAddMembers" component={GroupAddMembersScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: '#F7F7F7',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#D9D9D9',
    paddingTop: 6,
  },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 2, paddingBottom: 2 },
  tabLabel: { fontSize: 11, fontWeight: '500', color: '#7A7A7A' },
  tabLabelActive: { fontWeight: '600' },
  tabBadge: {
    position: 'absolute',
    top: -5,
    right: -16,
    minWidth: 17,
    height: 17,
    borderRadius: 8.5,
    backgroundColor: '#FA5151',
    borderWidth: 1.5,
    borderColor: '#F7F7F7',
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700', lineHeight: 12 },
});
