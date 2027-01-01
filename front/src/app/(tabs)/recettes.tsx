import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';

import { RecipeCard } from '@/RecipeCard';
import { searchKey, type Recipe } from '@/recipes';
import { useColors } from '@/theme';
import { useLoad } from '@/useLoad';
import { Button, ErrorText, Header, RoundButton, SearchInput, Txt } from '@/ui';

export default function Recipes() {
  const router = useRouter();
  const colors = useColors();
  const { data: recipes, error, reload } = useLoad<Recipe[]>('/recipes');
  const [search, setSearch] = useState('');

  const add = () => router.push('/recette/ajouter');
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
        <SearchInput value={search} onChangeText={setSearch} />
      )}
      {error ? (
        <View style={{ padding: 16, gap: 12 }}>
          <ErrorText error={error} />
          <Button label="Réessayer" onPress={reload} />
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
