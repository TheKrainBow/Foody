import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, View } from 'react-native';

import { api } from '@/api';
import { formatDuration, searchKey, type Recipe } from '@/recipes';
import { useColors } from '@/theme';
import { Button, ErrorText, Header, Icon, Input, RoundButton, Txt } from '@/ui';

export default function Recipes() {
  const router = useRouter();
  const colors = useColors();
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [search, setSearch] = useState('');

  const load = useCallback(() => {
    setError(null);
    api<Recipe[]>('GET', '/recipes').then(setRecipes, setError);
  }, []);
  useFocusEffect(load);

  const add = () => router.push('/recette/edition');
  const found = recipes?.filter(({ name }) => searchKey(name).includes(searchKey(search))) ?? [];
  const count = recipes?.length ?? 0;

  return (
    <View style={{ flex: 1 }}>
      <Header
        title="Recettes"
        subtitle={recipes ? `${count} ${count > 1 ? 'recettes enregistrées' : 'recette enregistrée'}` : ' '}
        right={<RoundButton icon="plus" kind="action" label="Ajouter une recette" onPress={add} />}
      />
      {count > 0 && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 12, justifyContent: 'center' }}>
          <Input label="Chercher dans mes recettes" placeholder="Chercher dans mes recettes" value={search} onChangeText={setSearch} style={{ paddingLeft: 44 }} />
          <View style={{ position: 'absolute', left: 28, top: 14, pointerEvents: 'none' }}>
            <Icon name="search" size={22} color={colors.secondary} />
          </View>
        </View>
      )}
      {error ? (
        <View style={{ padding: 16, gap: 12 }}>
          <ErrorText error={error} />
          <Button label="Réessayer" onPress={load} />
        </View>
      ) : !recipes ? (
        <ActivityIndicator color={colors.action} accessibilityLabel="Chargement" />
      ) : (
        <FlatList
          data={found}
          keyExtractor={({ id }) => id}
          numColumns={2}
          columnWrapperStyle={{ gap: 12 }}
          contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingBottom: 16 }}
          renderItem={({ item }) => <RecipeCard recipe={item} onPress={() => router.push(`/recette/${item.id}`)} />}
          ListEmptyComponent={
            count ? (
              <Txt color="secondary">Aucune recette ne correspond à « {search} ».</Txt>
            ) : (
              <View style={{ gap: 16 }}>
                <Txt color="secondary">Ajoute les recettes que ton foyer aime. Elles serviront à composer la semaine.</Txt>
                <Button label="Ajouter une recette" onPress={add} />
              </View>
            )
          }
        />
      )}
    </View>
  );
}

function RecipeCard({ recipe, onPress }: { recipe: Recipe; onPress: () => void }) {
  const colors = useColors();
  return (
    // Half the width, even alone on the last row.
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flex: 1, maxWidth: '50%', borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surface }}>
      <View style={{ height: 112, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft }}>
        {recipe.photoUrl ? <Image source={{ uri: recipe.photoUrl }} style={{ width: '100%', height: '100%' }} alt="" /> : <Icon name="recipes" size={32} color={colors.action} />}
      </View>
      <View style={{ padding: 12, paddingTop: 8 }}>
        <Txt variant="strong">{recipe.name}</Txt>
        {recipe.durationMin && (
          <Txt variant="detail" color="secondary">
            {formatDuration(recipe.durationMin)}
          </Txt>
        )}
      </View>
    </Pressable>
  );
}
