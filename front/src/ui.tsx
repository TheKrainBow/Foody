import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Image, Pressable, Text, TextInput, View, type TextInputProps, type TextProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { errorMessage } from '@/api';
import type { Person } from '@/session';
import { text, useColors, type Color } from '@/theme';
import { addDays, mondayOf, today, weekLabel } from '@/week';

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
  link: ['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'],
  back: ['m15 18-6-6 6-6'],
  forward: ['m9 18 6-6-6-6'],
  plus: ['M5 12h14', 'M12 5v14'],
  minus: ['M5 12h14'],
  close: ['M18 6 6 18', 'm6 6 12 12'],
  check: ['M20 6 9 17l-5-5'],
  search: ['M3 11a8 8 0 1 0 16 0a8 8 0 1 0-16 0', 'm21 21-4.3-4.3'],
  edit: ['M12 20h9', 'M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z'],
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
  return <RoundButton icon="back" label="Retour" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />;
}

export function RoundButton({
  icon,
  label,
  onPress,
  kind = 'surface',
  disabled = false,
}: {
  icon: keyof typeof icons;
  label: string;
  onPress: () => void;
  kind?: 'surface' | 'soft' | 'action';
  disabled?: boolean;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors[kind], opacity: disabled || pressed ? 0.5 : 1 })}>
      <Icon name={icon} color={kind === 'action' ? colors.onAction : kind === 'soft' ? colors.action : colors.ink} />
    </Pressable>
  );
}

/** Text input in the app's style. The label is read aloud; show it with FieldLabel when the content does not say it. */
export function Input({ label, style, ...props }: TextInputProps & { label: string }) {
  const colors = useColors();
  return (
    <TextInput
      placeholderTextColor={colors.secondary}
      {...props}
      accessibilityLabel={label}
      style={[text.body, { minHeight: 50, minWidth: 0, borderRadius: 14, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, color: colors.ink, backgroundColor: colors.surface }, style]}
    />
  );
}

export function SearchInput({ value, onChangeText }: { value: string; onChangeText: (value: string) => void }) {
  const colors = useColors();
  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
      <Input label="Chercher dans mes recettes" placeholder="Chercher dans mes recettes" value={value} onChangeText={onChangeText} style={{ paddingLeft: 44 }} />
      <View style={{ position: 'absolute', left: 28, top: 14, pointerEvents: 'none' }}>
        <Icon name="search" size={22} color={colors.secondary} />
      </View>
    </View>
  );
}

/** Previous and next week, around the name of the one shown. */
export function WeekPicker({ start, first, onChange }: { start: string; first?: string; onChange: (start: string) => void }) {
  const names: Record<string, string> = { '-7': 'Semaine dernière', '0': 'Cette semaine', '7': 'Semaine prochaine' };
  const name = Object.keys(names).find((offset) => addDays(mondayOf(today()), Number(offset)) === start);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingBottom: 12 }}>
      <RoundButton icon="back" label="Semaine précédente" disabled={!!first && start <= first} onPress={() => onChange(addDays(start, -7))} />
      <Txt variant="strong" style={{ flex: 1, textAlign: 'center' }} accessibilityLiveRegion="polite">
        {name ? names[name] : weekLabel(start)}
      </Txt>
      <RoundButton icon="forward" label="Semaine suivante" onPress={() => onChange(addDays(start, 7))} />
    </View>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Txt variant="label" color="secondary">
        {props.label}
      </Txt>
      <Input {...props} />
    </View>
  );
}

/** "Pour 4 personnes", with - and +. */
export function Servings({ value, onChange, detail }: { value: number; onChange: (value: number) => void; detail?: string }) {
  const colors = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 12, paddingLeft: 14, backgroundColor: colors.surface }}>
      <View style={{ flex: 1 }}>
        <Txt variant="strong" accessibilityLiveRegion="polite">
          Pour {value} {value > 1 ? 'personnes' : 'personne'}
        </Txt>
        {detail && (
          <Txt variant="detail" color="secondary">
            {detail}
          </Txt>
        )}
      </View>
      <RoundButton icon="minus" kind="soft" label="Une personne de moins" disabled={value <= 1} onPress={() => onChange(value - 1)} />
      <RoundButton icon="plus" kind="soft" label="Une personne de plus" disabled={value >= 50} onPress={() => onChange(value + 1)} />
    </View>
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

/** Planit profile photo, or the initial without one (or if it does not load). */
export function Avatar({ person }: { person: Person }) {
  const colors = useColors();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = person.avatarUrl !== failedUrl ? person.avatarUrl : null;
  return (
    <View aria-hidden style={{ width: 36, height: 36, borderRadius: 18, overflow: 'hidden', borderWidth: 2, borderColor: colors.background, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' }}>
      {url ? (
        <Image source={{ uri: url }} onError={() => setFailedUrl(url)} style={{ width: 32, height: 32 }} alt="" />
      ) : (
        <Txt variant="label" color="action">
          {[...person.displayName][0]?.toUpperCase()}
        </Txt>
      )}
    </View>
  );
}

export function PersonRow({ person, name = person.displayName, detail, right }: { person: Person; name?: string; detail?: string; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
      <Avatar person={person} />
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

/** Short choices, as buttons side by side. */
export function Choices<T>({ items, onChoose }: { items: { label: string; value: T }[]; onChoose: (value: T) => void }) {
  const colors = useColors();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {items.map(({ label, value }) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          onPress={() => onChoose(value)}
          style={{ minHeight: 44, minWidth: 44, borderRadius: 14, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft }}>
          <Txt variant="strong">{label}</Txt>
        </Pressable>
      ))}
    </View>
  );
}
