import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';

import { api } from '@/api';
import { RecipeCard } from '@/RecipeCard';
import { searchKey, type Recipe } from '@/recipes';
import { useColors } from '@/theme';
import { useLoad } from '@/useLoad';
import { mondayOf, today, weekLabel, type Week } from '@/week';
import { BackButton, BottomBar, Button, ErrorText, Header, SearchInput, Txt } from '@/ui';

/** "Choisir les recettes": tick what the household wants to eat, then let the app fill the week. */
export default function ChooseRecipes() {
  const params = useLocalSearchParams<{ week?: string }>();
  const start = params.week ?? mondayOf(today());
  const router = useRouter();
  const colors = useColors();
  const recipes = useLoad<Recipe[]>('/recipes');
  const week = useLoad<Week>(`/weeks/${start}`);
  /** null until something is ticked here: then the week's own choice shows. */
  const [changed, setChanged] = useState<string[] | null>(null);
  const [search, setSearch] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const loadError = recipes.error ?? week.error;
  const ticked = (changed ?? week.data?.recipeIds ?? []).filter((id) => recipes.data?.some((recipe) => recipe.id === id));
  // Only what is still to come would be replaced.
  const replaces = !!week.data?.meals.some(({ day, dishes }) => day >= today() && dishes.length);
  const toggle = (id: string) => {
    setChanged(ticked.includes(id) ? ticked.filter((item) => item !== id) : [...ticked, id]);
    setConfirming(false);
  };

  const plan = async () => {
    if (replaces && !confirming) return setConfirming(true);
    setBusy(true);
    setError(null);
    try {
      await api('PUT', `/weeks/${start}/plan`, { recipeIds: ticked });
      router.dismissTo({ pathname: '/', params: { week: start } });
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  };

  const count = ticked.length;
  return (
    <View style={{ flex: 1 }}>
      <Header title="Ma semaine" subtitle={`Que veux-tu manger du ${weekLabel(start)} ?`} left={<BackButton />} />
      {loadError ? (
        <View style={{ padding: 16, gap: 12 }}>
          <ErrorText error={loadError} />
          <Button
            label="Réessayer"
            onPress={() => {
              recipes.reload();
              week.reload();
            }}
          />
        </View>
      ) : !recipes.data || !week.data ? (
        <ActivityIndicator style={{ flex: 1 }} color={colors.action} accessibilityLabel="Chargement" />
      ) : !recipes.data.length ? (
        <View style={{ padding: 16, gap: 16 }}>
          <Txt color="secondary">Ton foyer n&apos;a pas encore de recette. Ajoutes-en quelques-unes pour composer la semaine.</Txt>
          <Button label="Ajouter une recette" onPress={() => router.push('/recette/ajouter')} />
        </View>
      ) : (
        <>
          <SearchInput value={search} onChangeText={setSearch} />
          <FlatList
            style={{ flex: 1 }}
            data={recipes.data.filter(({ name }) => searchKey(name).includes(searchKey(search)))}
            extraData={ticked}
            keyExtractor={({ id }) => id}
            numColumns={2}
            columnWrapperStyle={{ gap: 12 }}
            contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingBottom: 16 }}
            renderItem={({ item }) => <RecipeCard recipe={item} ticked={ticked.includes(item.id)} onPress={() => toggle(item.id)} />}
            ListEmptyComponent={<Txt color="secondary">Aucune recette ne correspond à « {search} ».</Txt>}
          />
          <BottomBar>
            <View style={{ gap: 10 }}>
              <Txt variant="detail" color="secondary" accessibilityLiveRegion="polite">
                {!count
                  ? 'Coche les recettes qui te font envie.'
                  : `${count} ${count > 1 ? 'recettes choisies' : 'recette choisie'}. ${count < 4 ? "Avec moins de 4 recettes, les mêmes plats vont beaucoup revenir." : 'Elles alterneront sur la semaine.'}`}
              </Txt>
              <ErrorText error={error} />
              {confirming && <Txt variant="strong">Les repas à venir de cette semaine seront remplacés, avec les changements déjà faits.</Txt>}
              <Button label={confirming ? 'Remplacer les repas' : 'Répartir dans la semaine'} busy={busy} disabled={!count || busy} onPress={() => void plan()} />
              {confirming && <Button kind="soft" label="Garder ma semaine" disabled={busy} onPress={() => setConfirming(false)} />}
            </View>
          </BottomBar>
        </>
      )}
    </View>
  );
}
