import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useState } from 'react';
import {
  Dimensions,
  GestureResponderEvent,
  Modal,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * 微信同款消息长按面板（深色圆角气泡 + 图标文字）：
 * - 与 wechat-clone-v2 的 Popover 结构一致：深色圆角、白色图标 + 文字、底部小三角指向消息
 * - 通过 useMessagePopover() 在页面内复用一个浮层；PopoverTrigger 包裹消息气泡即可触发长按
 */

export type PopoverAction = {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
};

export type PopoverAnchor = { x: number; y: number };

const ITEM_H = 44;
const PANEL_W = 148;

function MessagePopover({
  visible,
  anchor,
  actions,
  onClose,
}: {
  visible: boolean;
  anchor: PopoverAnchor | null;
  actions: PopoverAction[];
  onClose: () => void;
}) {
  const { width: winW, height: winH } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  if (!visible || !anchor || actions.length === 0) return null;

  const panelH = actions.length * ITEM_H + 10;
  const topLimit = insets.top + 12;
  const above = anchor.y - panelH - 14 > topLimit;
  const top = above ? anchor.y - panelH - 14 : Math.min(anchor.y + 14, winH - panelH - 16);
  const left = Math.max(8, Math.min(anchor.x - PANEL_W / 2, winW - PANEL_W - 8));
  const arrowLeft = Math.max(18, Math.min(anchor.x - left - 7, PANEL_W - 32));

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.mask}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.panel, { top, left }]}>
          {above ? null : <View style={[styles.arrow, styles.arrowTop, { left: arrowLeft }]} />}
          {actions.map((action, index) => (
            <Pressable
              key={action.key}
              onPress={() => {
                onClose();
                // 等浮层收起后再执行，避免和弹窗动画打架
                setTimeout(() => action.onPress(), 0);
              }}
              style={({ pressed }) => [
                styles.item,
                index > 0 && styles.itemBorder,
                pressed && { backgroundColor: 'rgba(255,255,255,0.10)' },
              ]}
            >
              <Ionicons name={action.icon} size={18} color="#FFFFFF" />
              <Text style={styles.label}>{action.label}</Text>
            </Pressable>
          ))}
          {above ? <View style={[styles.arrow, styles.arrowBottom, { left: arrowLeft }]} /> : null}
        </View>
      </View>
    </Modal>
  );
}

/** 页面级长按浮层控制器：返回 open/close 与需要挂到页面根节点的浮层元素 */
export function useMessagePopover() {
  const [state, setState] = useState<{ anchor: PopoverAnchor; actions: PopoverAction[] } | null>(null);
  const open = useCallback((anchor: PopoverAnchor, actions: PopoverAction[]) => {
    if (!actions.length) return;
    setState({ anchor, actions });
  }, []);
  const close = useCallback(() => setState(null), []);
  const node = (
    <MessagePopover
      visible={!!state}
      anchor={state?.anchor || null}
      actions={state?.actions || []}
      onClose={close}
    />
  );
  return { open, close, node };
}

/** 从长按事件取浮层锚点（触点坐标）；取不到时退回屏幕中央 */
export function anchorFromEvent(event?: GestureResponderEvent): PopoverAnchor {
  const ne: any = event?.nativeEvent || {};
  if (typeof ne.pageX === 'number' && typeof ne.pageY === 'number' && (ne.pageX > 0 || ne.pageY > 0)) {
    return { x: ne.pageX, y: ne.pageY };
  }
  const { width, height } = Dimensions.get('window');
  return { x: Math.round(width / 2), y: Math.round(height / 2) };
}

/** 长按触发器：记录触点坐标后打开浮层（用于纯文字 / 图片等没有内层按钮的气泡） */
export function PopoverTrigger({
  children,
  onOpen,
  style,
  disabled,
  delayLongPress = 300,
}: {
  children: React.ReactNode;
  onOpen: (anchor: PopoverAnchor) => void;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  delayLongPress?: number;
}) {
  return (
    <Pressable
      disabled={disabled}
      delayLongPress={delayLongPress}
      onLongPress={(event: GestureResponderEvent) => onOpen(anchorFromEvent(event))}
      style={style}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  mask: { flex: 1 },
  panel: {
    position: 'absolute',
    width: PANEL_W,
    backgroundColor: '#4C4C4C',
    borderRadius: 10,
    paddingVertical: 5,
    shadowColor: '#000000',
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 10,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ITEM_H,
    paddingHorizontal: 16,
    gap: 10,
  },
  itemBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.10)' },
  label: { color: '#FFFFFF', fontSize: 15, fontWeight: '500' },
  arrow: {
    position: 'absolute',
    width: 12,
    height: 12,
    backgroundColor: '#4C4C4C',
    transform: [{ rotate: '45deg' }],
  },
  arrowTop: { top: -5 },
  arrowBottom: { bottom: -5 },
});
