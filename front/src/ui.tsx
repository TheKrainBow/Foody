import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View, type TextProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { errorMessage } from '@/api';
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
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  /** plain: text only, for secondary actions */
  kind?: 'action' | 'soft' | 'plain';
  busy?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  accessibilityLabel?: string;
}) {
  const colors = useColors();
  const foreground = kind === 'action' ? 'onAction' : kind === 'soft' ? 'ink' : 'action';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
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
        backgroundColor: kind === 'plain' ? undefined : colors[kind],
        opacity: (disabled && !busy) || pressed ? 0.6 : 1,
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

export function BackButton() {
  const router = useRouter();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Retour"
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}>
      <Icon name="back" color={colors.ink} />
    </Pressable>
  );
}

/** Bar holding the screen's main action. */
export function BottomBar({ children, inTabs = false }: { children: ReactNode; inTabs?: boolean }) {
  const colors = useColors();
  const { bottom } = useSafeAreaInsets();
  return <View style={{ padding: 10, paddingHorizontal: 16, paddingBottom: 10 + (inTabs ? 0 : bottom), backgroundColor: colors.surface }}>{children}</View>;
}

export function Card({ children }: { children: ReactNode }) {
  const colors = useColors();
  return <View style={{ borderRadius: 16, padding: 12, gap: 12, backgroundColor: colors.surface }}>{children}</View>;
}

export function Avatar({ name }: { name: string }) {
  const colors = useColors();
  return (
    <View style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: colors.background, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' }}>
      <Txt variant="label" color="action">
        {[...name][0]?.toUpperCase()}
      </Txt>
    </View>
  );
}

export function PersonRow({ name, detail, right }: { name: string; detail?: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
      <Avatar name={name} />
      <View style={{ flex: 1 }}>
        <Txt variant="strong">{name}</Txt>
        {detail && (
          <Txt variant="detail" color="secondary">
            {detail}
          </Txt>
        )}
      </View>
      {right}
    </View>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  return error ? (
    <Txt variant="strong" accessibilityRole="alert">
      {errorMessage(error)}
    </Txt>
  ) : null;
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
