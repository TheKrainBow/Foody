import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View, type TextProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { text, useColors, type Color } from '@/theme';

export function Txt({
  variant = 'body',
  color = 'ink',
  style,
  ...props
}: TextProps & { variant?: keyof typeof text; color?: Color }) {
  const colors = useColors();
  return <Text {...props} style={[text[variant], { color: colors[color] }, style]} />;
}

// Lucide icons (ISC licence), 24 x 24.
const icons = {
  week: ['M8 2v4', 'M16 2v4', 'M3 10h18', 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z'],
  shopping: [
    'M7 21a1 1 0 1 0 2 0a1 1 0 1 0-2 0',
    'M18 21a1 1 0 1 0 2 0a1 1 0 1 0-2 0',
    'M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12',
  ],
  recipes: ['M12 7v14', 'M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z'],
  swap: ['m16 3 4 4-4 4', 'M20 7H4', 'm8 21-4-4 4-4', 'M4 17h16'],
  back: ['m15 18-6-6 6-6'],
};

export function Icon({ name, color, size = 24 }: { name: keyof typeof icons; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {icons[name].map((d) => (
        <Path key={d} d={d} />
      ))}
    </Svg>
  );
}

export function Button({
  label,
  onPress,
  kind = 'action',
  busy = false,
  disabled = false,
  icon,
}: {
  label: string;
  onPress: () => void;
  kind?: 'action' | 'soft';
  busy?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
}) {
  const colors = useColors();
  const foreground = kind === 'action' ? 'onAction' : 'ink';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 50,
        borderRadius: 14,
        paddingHorizontal: 16,
        flexDirection: 'row',
        gap: 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors[kind],
        opacity: disabled || pressed ? 0.6 : 1,
      })}>
      {busy ? <ActivityIndicator color={colors[foreground]} /> : icon}
      <Txt variant="strong" color={foreground}>
        {label}
      </Txt>
    </Pressable>
  );
}

/** Screen title with its subtitle, and an optional element on each side. */
export function Header({ title, subtitle, left, right }: { title: string; subtitle?: string; left?: ReactNode; right?: ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: top + 16, paddingBottom: 12, paddingHorizontal: 16 }}>
      {left}
      <View style={{ flex: 1 }}>
        <Txt variant="title" accessibilityRole="header">
          {title}
        </Txt>
        {subtitle && <Txt color="secondary">{subtitle}</Txt>}
      </View>
      {right}
    </View>
  );
}

/** Tab whose content comes in a later step. */
export function ComingSoon({ title, message }: { title: string; message: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Header title={title} />
      <Txt color="secondary" style={{ paddingHorizontal: 16 }}>
        {message}
      </Txt>
    </View>
  );
}
