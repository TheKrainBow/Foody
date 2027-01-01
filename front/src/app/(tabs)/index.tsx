import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { MealSheet } from '@/MealSheet';
import { RecipePhoto } from '@/RecipeCard';
import { useHome } from '@/session';
import { useColors } from '@/theme';
import { useLoad } from '@/useLoad';
import { addDays, dayLabel, describeEaters, mondayOf, today, weekLabel, type Meal, type Week } from '@/week';
import { Avatar, BottomBar, Button, ErrorText, Header, Icon, Txt, WeekPicker } from '@/ui';

export default function WeekScreen() {
  const params = useLocalSearchParams<{ week?: string }>();
  const router = useRouter();
  const colors = useColors();
  const start = params.week ?? mondayOf(today());
  const { data: week, error, reload, setData } = useLoad<Week>(`/weeks/${start}`);
  const [open, setOpen] = useState<Pick<Meal, 'day' | 'slot'> | null>(null);

  const over = addDays(start, 6) < today();
  const planned = !!week?.meals.some(({ dishes }) => dishes.length);
  const choose = () => router.push({ pathname: '/choisir', params: { week: start } });
  const openMeal = open && week?.meals.find(({ day, slot }) => day === open.day && slot === open.slot);
  // Days gone with nothing on them (week planned halfway) are left out.
  const shown = [0, 2, 4, 6, 8, 10, 12]
    .map((index) => week?.meals.slice(index, index + 2) ?? [])
    .filter((meals) => meals.length && (meals[0].day >= today() || meals.some(({ dishes }) => dishes.length)));

  return (
    <View style={{ flex: 1 }}>
      <Header title="Semaine" subtitle={`Du ${weekLabel(start)}`} right={<Household onPress={() => router.push('/foyer')} />} />
      <WeekPicker start={start} onChange={(value) => router.setParams({ week: value })} />
      {error ? (
        <View style={{ padding: 16, gap: 12 }}>
          <ErrorText error={error} />
          <Button label="Réessayer" onPress={reload} />
        </View>
      ) : !week ? (
        <ActivityIndicator style={{ flex: 1 }} color={colors.action} accessibilityLabel="Chargement" />
      ) : !planned ? (
        <View style={{ flex: 1, justifyContent: 'center', padding: 16, gap: 16 }}>
          <Txt color="secondary" style={{ textAlign: 'center' }}>
            {over ? "Rien n'était prévu cette semaine-là." : 'Rien de prévu pour cette semaine. Choisis des recettes, Foody les répartit sur les repas.'}
          </Txt>
          {!over && <Button label="Choisir les recettes" onPress={choose} />}
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 18 }}>
            {shown.map((meals) => (
              <View key={meals[0].day} style={{ gap: 6 }}>
                <Txt variant="section" accessibilityRole="header">
                  {dayLabel(meals[0].day)}
                </Txt>
                <View style={{ flexDirection: 'row', gap: 12 }}>
                  {meals.map((meal) => (
                    <MealCard key={meal.slot} meal={meal} onPress={() => setOpen(meal)} />
                  ))}
                </View>
              </View>
            ))}
            {!over && <Button kind="plain" label="Changer les recettes de la semaine" onPress={choose} />}
          </ScrollView>
          {!over && (
            <BottomBar inTabs>
              <Button label="Valider et faire la liste" onPress={() => router.navigate({ pathname: '/courses', params: { week: start } })} />
            </BottomBar>
          )}
        </>
      )}
      {week && openMeal && <MealSheet week={week} meal={openMeal} onChange={setData} onClose={() => setOpen(null)} />}
    </View>
  );
}

function Household({ onPress }: { onPress: () => void }) {
  const { home } = useHome();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Ouvrir le foyer" onPress={onPress} style={{ flexDirection: 'row', minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'flex-end' }}>
      {home.members.slice(0, 5).map((member, index) => (
        <View key={member.id} style={{ marginLeft: index ? -10 : 0 }}>
          <Avatar person={member} />
        </View>
      ))}
    </Pressable>
  );
}

function MealCard({ meal, onPress }: { meal: Meal; onPress: () => void }) {
  const colors = useColors();
  const { home } = useHome();
  const lunch = meal.slot === 'midi';
  const dish = meal.dishes[0];
  const eaters = describeEaters(meal, home.members);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${dayLabel(meal.day)} ${meal.slot} : ${dish?.name ?? 'rien de prévu'}. Changer`}
      onPress={onPress}
      style={{ flex: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surface }}>
      <View style={{ height: 104 }}>{dish ? <RecipePhoto url={dish.photoUrl} /> : <View style={{ flex: 1, backgroundColor: colors.line }} />}</View>
      <View style={{ position: 'absolute', top: 8, left: 8, borderRadius: 8, paddingHorizontal: 11, paddingVertical: 6, backgroundColor: lunch ? colors.lunch : colors.action }}>
        <Txt variant="label" color={lunch ? 'onLunch' : 'onAction'}>
          {lunch ? 'Midi' : 'Soir'}
        </Txt>
      </View>
      <View style={{ position: 'absolute', top: 6, right: 6, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}>
        <Icon name="swap" size={20} color={colors.action} />
      </View>
      <View style={{ padding: 12, paddingTop: 8 }}>
        <Txt variant="strong" color={dish ? 'ink' : 'secondary'}>
          {dish?.name ?? 'Rien de prévu'}
        </Txt>
        {!!eaters && (
          <Txt variant="detail" color="secondary">
            {eaters}
          </Txt>
        )}
      </View>
    </Pressable>
  );
}
