import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { api } from '@/api';
import { type Recipe } from '@/recipes';
import { slots } from '@/schedule';
import { useColors } from '@/theme';
import { useLoad } from '@/useLoad';
import { addDays, dayLabel, mealLabel, mondayOf, today, weekLabel, type Meal, type Week } from '@/week';
import { BackButton, BottomBar, Button, ErrorText, Header, Txt, WeekPicker } from '@/ui';

/** "Ajouter à ma semaine": put one recipe on a meal, for everyone eating at home. */
export default function AddToWeek() {
  const { recipe: recipeId } = useLocalSearchParams<{ recipe: string }>();
  const router = useRouter();
  const colors = useColors();
  const [start, setStart] = useState(mondayOf(today()));
  const recipe = useLoad<Recipe>(`/recipes/${recipeId}`);
  const week = useLoad<Week>(`/weeks/${start}`);
  const [chosen, setChosen] = useState<Meal | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const replaced = chosen?.dishes.map(({ name }) => name).join(' et ');

  const add = async () => {
    if (!chosen) return;
    setBusy(true);
    setError(null);
    try {
      await api('PUT', `/meals/${chosen.day}/${chosen.slot}`, { recipeId });
      router.dismissTo({ pathname: '/', params: { week: start } });
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Header title={recipe.data?.name ?? ' '} subtitle={`Pour quel repas, du ${weekLabel(start)} ?`} left={<BackButton />} />
      <WeekPicker
        start={start}
        first={mondayOf(today())}
        onChange={(value) => {
          setStart(value);
          setChosen(null);
        }}
      />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 8 }}>
        <ErrorText error={week.error ?? recipe.error} />
        {!!week.error && <Button label="Réessayer" onPress={week.reload} />}
        {!week.data && !week.error && <ActivityIndicator color={colors.action} accessibilityLabel="Chargement" />}
        {week.data &&
          [0, 1, 2, 3, 4, 5, 6]
            .map((index) => addDays(start, index))
            .filter((day) => day >= today())
            .map((day) => (
              <View key={day} style={{ flexDirection: 'row', alignItems: 'stretch', gap: 8 }}>
                <Txt variant="strong" style={{ flex: 1, alignSelf: 'center' }}>
                  {dayLabel(day)}
                </Txt>
                {slots.map((slot) => {
                  const meal = week.data!.meals.find((item) => item.day === day && item.slot === slot)!;
                  const selected = chosen?.day === day && chosen.slot === slot;
                  const dish = meal.dishes[0]?.name;
                  return (
                    <Pressable
                      key={slot}
                      accessibilityRole="button"
                      accessibilityLabel={`${mealLabel(meal)} : ${dish ?? 'libre'}`}
                      aria-pressed={selected}
                      onPress={() => setChosen(meal)}
                      style={{ flex: 1.2, minHeight: 54, borderRadius: 14, padding: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.action : colors.surface }}>
                      <Txt variant="label" color={selected ? 'onAction' : 'ink'}>
                        {slot === 'midi' ? 'Midi' : 'Soir'}
                      </Txt>
                      <Txt variant="detail" color={selected ? 'onAction' : 'secondary'} numberOfLines={1}>
                        {dish ?? 'Libre'}
                      </Txt>
                    </Pressable>
                  );
                })}
              </View>
            ))}
      </ScrollView>
      <BottomBar>
        <View style={{ gap: 10 }}>
          <ErrorText error={error} />
          {!!replaced && (
            <Txt variant="detail" color="secondary" accessibilityLiveRegion="polite">
              Remplacera {replaced} pour tout le monde.
            </Txt>
          )}
          <Button label={chosen ? `Ajouter ${mealLabel(chosen).toLowerCase()}` : 'Choisis un repas'} busy={busy} disabled={!chosen || busy} onPress={() => void add()} />
        </View>
      </BottomBar>
    </View>
  );
}
