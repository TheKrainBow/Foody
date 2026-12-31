import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '@/api';
import { RecipePhoto } from '@/RecipeCard';
import { formatDuration, type Recipe } from '@/recipes';
import { days, isAway, weekdayOf } from '@/schedule';
import { useHome, type Member } from '@/session';
import { useColors } from '@/theme';
import { useLoad } from '@/useLoad';
import { mealLabel, type Meal, type Week } from '@/week';
import { Button, ErrorText, Icon, RoundButton, Txt } from '@/ui';

/** "Modifier un repas": change the dish of one person, or of everyone, for this week only. */
export function MealSheet({ week, meal, onChange, onClose }: { week: Week; meal: Meal; onChange: (week: Week) => void; onClose: () => void }) {
  const colors = useColors();
  const { bottom } = useSafeAreaInsets();
  const { home } = useHome();
  const { data: recipes, error: loadError, reload } = useLoad<Recipe[]>('/recipes');
  /** Whose dish is being chosen. */
  const [choosing, setChoosing] = useState<Member | 'everyone' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const path = `/meals/${meal.day}/${meal.slot}`;
  const choose = async (who: Member | 'everyone', recipeId: string | null) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      onChange(await api<Week>('PUT', who === 'everyone' ? path : `${path}/members/${who.id}`, { recipeId }));
      setChoosing(null);
    } catch (failure) {
      setError(failure);
    }
    setBusy(false);
  };

  const planned = new Set(week.meals.flatMap(({ dishes }) => dishes.map(({ recipeId }) => recipeId)));
  const here = new Set(meal.dishes.map(({ recipeId }) => recipeId));
  // Two ideas, first among what is not on the menu yet.
  const ideas = (recipes ?? []).filter(({ id }) => !here.has(id)).sort((a, b) => Number(planned.has(a.id)) - Number(planned.has(b.id))).slice(0, 2);
  const dishOf = (member: Member) => meal.dishes.find(({ memberIds }) => memberIds.includes(member.id));

  return (
    <Modal transparent visible animationType="slide" onRequestClose={choosing ? () => setChoosing(null) : onClose}>
      <Pressable aria-hidden tabIndex={-1} onPress={onClose} style={{ flex: 1, minHeight: 60, opacity: 0.55, backgroundColor: colors.veil }} />
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 24, backgroundColor: colors.background }} />
      <View style={{ width: '100%', maxWidth: 600, maxHeight: '85%', alignSelf: 'center', marginTop: -24, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.background }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
          {choosing && <RoundButton icon="back" label="Revenir au repas" onPress={() => setChoosing(null)} />}
          <View style={{ flex: 1 }}>
            <Txt variant="title" accessibilityRole="header">
              {!choosing ? mealLabel(meal) : choosing === 'everyone' ? 'Pour tout le monde' : choosing.displayName}
            </Txt>
            {choosing && <Txt color="secondary">{mealLabel(meal)}</Txt>}
          </View>
          <RoundButton icon="close" label="Fermer" onPress={onClose} />
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottom + 24, gap: 12 }}>
          <ErrorText error={error ?? loadError} />
          {!!loadError && <Button kind="soft" label="Réessayer" onPress={reload} />}
          {choosing ? (
            <>
              {choosing !== 'everyone' && dishOf(choosing) && <Button kind="soft" label="Ne mange pas à la maison" disabled={busy} onPress={() => void choose(choosing, null)} />}
              {recipes?.map((recipe) => (
                <DishRow
                  key={recipe.id}
                  photoUrl={recipe.photoUrl}
                  title={recipe.name}
                  detail={recipe.durationMin ? formatDuration(recipe.durationMin) : undefined}
                  onPress={() => void choose(choosing, recipe.id)}
                  disabled={busy}
                />
              ))}
              {recipes?.length === 0 && <Txt color="secondary">Ajoute d&apos;abord des recettes dans l&apos;onglet Recettes.</Txt>}
            </>
          ) : (
            <>
              <Txt variant="section">Qui mange quoi ?</Txt>
              {home.members.map((member) => {
                const dish = dishOf(member);
                return (
                  <DishRow
                    key={member.id}
                    photoUrl={dish?.photoUrl}
                    title={member.displayName}
                    detail={dish?.name ?? describeAbsence(member, meal)}
                    right={<Button kind="soft" label="Changer" accessibilityLabel={`Changer pour ${member.displayName}`} disabled={busy} onPress={() => setChoosing(member)} />}
                  />
                );
              })}
              {ideas.length > 0 && (
                <>
                  <Txt variant="section" style={{ marginTop: 8 }}>
                    Changer pour tout le monde
                  </Txt>
                  {ideas.map((recipe) => (
                    <DishRow
                      key={recipe.id}
                      photoUrl={recipe.photoUrl}
                      title={recipe.name}
                      detail={recipe.durationMin ? formatDuration(recipe.durationMin) : undefined}
                      onPress={() => void choose('everyone', recipe.id)}
                      disabled={busy}
                    />
                  ))}
                </>
              )}
              <Button kind="plain" label="Voir toutes mes recettes" disabled={busy} onPress={() => setChoosing('everyone')} />
            </>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

function describeAbsence(member: Member, meal: Meal): string {
  const weekday = weekdayOf(meal.day);
  return isAway(member.away, weekday, meal.slot) ? `Mange dehors tous les ${days[weekday - 1]}s ${meal.slot}` : 'Rien de prévu';
}

function DishRow({
  photoUrl,
  title,
  detail,
  right,
  onPress,
  disabled,
}: {
  /** undefined: nobody eats, shown as a cross. */
  photoUrl: string | null | undefined;
  title: string;
  detail?: string;
  right?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
}) {
  const colors = useColors();
  const content = (
    <>
      <View style={{ width: 52, height: 52, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}>
        {photoUrl === undefined ? <Icon name="close" size={20} color={colors.secondary} /> : <RecipePhoto url={photoUrl} iconSize={22} />}
      </View>
      <View style={{ flex: 1 }}>
        <Txt variant="strong">{title}</Txt>
        {detail && (
          <Txt variant="detail" color="secondary">
            {detail}
          </Txt>
        )}
      </View>
      {right}
    </>
  );
  const style = { flexDirection: 'row', alignItems: 'center', gap: 12 } as const;
  return onPress ? (
    <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled} onPress={onPress} style={style}>
      {content}
    </Pressable>
  ) : (
    <View style={style}>{content}</View>
  );
}
