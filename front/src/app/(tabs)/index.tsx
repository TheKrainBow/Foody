import { useRouter } from 'expo-router';
import { Image, Pressable, ScrollView, View } from 'react-native';

import { sampleWeek, type Meal } from '@/sample';
import { useColors } from '@/theme';
import { Button, Header, Icon, Txt } from '@/ui';

export default function Week() {
  const router = useRouter();
  const colors = useColors();
  return (
    <View style={{ flex: 1 }}>
      <Header title="Semaine" subtitle={sampleWeek.label} right={<Household onPress={() => router.push('/foyer')} />} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 18 }}>
        {sampleWeek.days.map((day) => (
          <View key={day.name} style={{ gap: 6 }}>
            <Txt variant="section" accessibilityRole="header">
              {day.name}
            </Txt>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <MealCard meal={day.lunch} slot="Midi" />
              <MealCard meal={day.dinner} slot="Soir" />
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={{ padding: 10, paddingHorizontal: 16, backgroundColor: colors.surface }}>
        <Button label="Valider et faire la liste" onPress={() => router.navigate('/courses')} />
      </View>
    </View>
  );
}

function Household({ onPress }: { onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Ouvrir le foyer" onPress={onPress} style={{ flexDirection: 'row', minHeight: 44, alignItems: 'center' }}>
      {sampleWeek.initials.map((initial, index) => (
        <View
          key={initial}
          style={{ width: 36, height: 36, marginLeft: index ? -10 : 0, borderRadius: 18, borderWidth: 2, borderColor: colors.background, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' }}>
          <Txt variant="label" color="action">
            {initial}
          </Txt>
        </View>
      ))}
    </Pressable>
  );
}

function MealCard({ meal, slot }: { meal: Meal; slot: 'Midi' | 'Soir' }) {
  const colors = useColors();
  const lunch = slot === 'Midi';
  return (
    <View style={{ flex: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surface }}>
      <Image source={{ uri: meal.photo }} style={{ width: '100%', height: 104 }} resizeMode="cover" accessibilityIgnoresInvertColors alt="" />
      <View style={{ position: 'absolute', top: 8, left: 8, borderRadius: 8, paddingHorizontal: 11, paddingVertical: 6, backgroundColor: lunch ? colors.lunch : colors.action }}>
        <Txt variant="label" color={lunch ? 'onLunch' : 'onAction'}>
          {slot}
        </Txt>
      </View>
      {/* Opens "Modifier un repas" from step 5 on. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Changer ${meal.name}`}
        accessibilityState={{ disabled: true }}
        disabled
        style={{ position: 'absolute', top: 2, right: 2, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}>
          <Icon name="swap" size={20} color={colors.action} />
        </View>
      </Pressable>
      <View style={{ padding: 12, paddingTop: 8 }}>
        <Txt variant="strong">{meal.name}</Txt>
        <Txt variant="detail" color="secondary">
          {meal.eaters}
        </Txt>
      </View>
    </View>
  );
}
