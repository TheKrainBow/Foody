import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { text, useColors } from '@/theme';
import { Icon } from '@/ui';

export default function TabsLayout() {
  const colors = useColors();
  const { bottom } = useSafeAreaInsets();
  const tab = (title: string, icon: ComponentProps<typeof Icon>['name']) => ({
    title,
    tabBarIcon: ({ focused }: { focused: boolean }) => (
      <View style={{ width: 58, height: 29, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? colors.soft : undefined }}>
        <Icon name={icon} color={focused ? colors.action : colors.secondary} />
      </View>
    ),
  });
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.action,
        tabBarInactiveTintColor: colors.secondary,
        tabBarLabelPosition: 'below-icon',
        tabBarLabelStyle: [text.tab, { marginTop: 4 }],
        tabBarIconStyle: { width: 58, height: 29 },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line, height: 68 + bottom, paddingBottom: bottom },
        tabBarItemStyle: { paddingVertical: 6 },
      }}>
      <Tabs.Screen name="index" options={tab('Semaine', 'week')} />
      <Tabs.Screen name="courses" options={tab('Courses', 'shopping')} />
      <Tabs.Screen name="recettes" options={tab('Recettes', 'recipes')} />
    </Tabs>
  );
}
