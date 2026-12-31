import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '@/api';
import { RecipePhoto } from '@/RecipeCard';
import { formatDuration, formatQuantity, type Recipe } from '@/recipes';
import { useColors } from '@/theme';
import { BackButton, BottomBar, Button, ErrorText, RoundButton, Servings, Txt } from '@/ui';

export default function RecipeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const colors = useColors();
  const { top } = useSafeAreaInsets();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [servings, setServings] = useState(0);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(() => {
    setError(null);
    api<Recipe>('GET', `/recipes/${id}`).then((loaded) => {
      setRecipe(loaded);
      setServings(loaded.servings);
    }, setError);
  }, [id]);
  useFocusEffect(load);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView>
        <View style={{ height: 300 }}>
          <RecipePhoto url={recipe?.photoUrl ?? null} iconSize={64} />
        </View>
        <View style={{ padding: 16, gap: 16 }}>
          <ErrorText error={error} />
          {!!error && <Button label="Réessayer" onPress={load} />}
          {!recipe && !error && <ActivityIndicator color={colors.action} accessibilityLabel="Chargement" />}
          {recipe && (
            <>
              <View>
                <Txt variant="title" accessibilityRole="header">
                  {recipe.name}
                </Txt>
                {recipe.durationMin && <Txt color="secondary">{formatDuration(recipe.durationMin)}</Txt>}
              </View>
              <Servings value={servings} onChange={setServings} />
              <View style={{ gap: 12 }}>
                <Txt variant="section" accessibilityRole="header">
                  Ingrédients
                </Txt>
                {recipe.ingredients.map(({ name, quantity, unit }, index) => (
                  <View key={index} style={{ flexDirection: 'row', gap: 12 }}>
                    <Txt style={{ flex: 1 }}>{name}</Txt>
                    <Txt variant="strong">{formatQuantity((quantity * servings) / recipe.servings, unit)}</Txt>
                  </View>
                ))}
                {!recipe.ingredients.length && <Txt color="secondary">Aucun ingrédient pour l&apos;instant.</Txt>}
              </View>
            </>
          )}
        </View>
      </ScrollView>
      <View style={{ position: 'absolute', top: top + 16, left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', pointerEvents: 'box-none' }}>
        <BackButton />
        {recipe && <RoundButton icon="edit" label="Modifier la recette" onPress={() => router.push({ pathname: '/recette/edition', params: { id } })} />}
      </View>
      {recipe && (
        <BottomBar>
          <View style={{ gap: 10 }}>
            {recipe.sourceUrl && <Button kind="soft" label="Voir la recette en ligne" onPress={() => void Linking.openURL(recipe.sourceUrl!)} />}
            <Button label="Ajouter à ma semaine" onPress={() => router.push({ pathname: '/planifier', params: { recipe: id } })} />
          </View>
        </BottomBar>
      )}
    </View>
  );
}
