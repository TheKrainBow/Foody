import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';

import { api } from '@/api';
import { knownIngredients, parseQuantity, suggestIngredients, units, type Ingredient, type Recipe, type RecipeDraft, type RecipeInput, type Unit } from '@/recipes';
import { useColors } from '@/theme';
import { BackButton, BottomBar, Button, Card, Choices, ErrorText, Field, Header, Icon, Input, Servings, Txt } from '@/ui';

type Row = { key: number; name: string; quantity: string; unit: Unit };

/** Add a recipe, or change it when the route has its id. With a link, filled with what the backend reads there. */
export default function RecipeForm() {
  const { id, link } = useLocalSearchParams<{ id?: string; link?: string }>();
  const router = useRouter();
  const colors = useColors();
  const nextKey = useRef(1);
  // Set as soon as the recipe exists: if the photo then fails, saving again must not create a second one.
  const savedId = useRef(id);

  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [name, setName] = useState('');
  const [servings, setServings] = useState(4);
  const [duration, setDuration] = useState('');
  const [sourceUrl, setSourceUrl] = useState(link ?? '');
  /** What to say about the import. */
  const [notice, setNotice] = useState('');
  const [rows, setRows] = useState<Row[]>([{ key: 0, name: '', quantity: '', unit: 'g' }]);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [newPhoto, setNewPhoto] = useState(false);
  /** The row whose suggestions or units are shown under it. */
  const [open, setOpen] = useState<{ key: number; choice: 'name' | 'unit' } | null>(null);
  /** The row being typed in: kept at the top, so that its suggestions show above the keyboard. */
  const [typing, setTyping] = useState<number | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const listTop = useRef(0);
  const rowTops = useRef(new Map<number, number>());
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [invalid, setInvalid] = useState('');
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(() => {
    setLoadError(null);
    const toRow = (item: Ingredient): Row => ({ key: nextKey.current++, name: item.name, quantity: String(item.quantity).replace('.', ','), unit: item.unit });
    // A failed import never prevents from typing the recipe.
    const draft = link ? api<RecipeDraft>('POST', '/recipes/import', { url: link }).catch(() => null) : null;
    Promise.all([api<Recipe[]>('GET', '/recipes'), draft]).then(([loaded, found]) => {
      setRecipes(loaded);
      if (link) {
        if (found?.name) setName(found.name);
        if (found?.servings) setServings(found.servings);
        if (found?.durationMin) setDuration(String(found.durationMin));
        if (found?.photo) {
          setPhotoUri(found.photo);
          setNewPhoto(true);
        }
        if (found?.ingredients.length) setRows(found.ingredients.map(toRow));
        setNotice(
          found?.ingredients.length
            ? 'Vérifie ce que Foody a trouvé. Les ingrédients sans quantité, comme le sel, ne sont pas repris.'
            : found?.name
              ? "Foody n'a pas trouvé les ingrédients derrière ce lien. Ajoute-les ici."
              : "Foody n'a pas pu lire ce lien. Tu peux écrire la recette ici, le lien est gardé.",
        );
      }
      if (!id) return;
      const recipe = loaded.find((item) => item.id === id);
      if (!recipe) return router.replace('/recettes');
      setName(recipe.name);
      setServings(recipe.servings);
      setDuration(recipe.durationMin ? String(recipe.durationMin) : '');
      setSourceUrl(recipe.sourceUrl ?? '');
      setPhotoUri(recipe.photoUrl);
      setRows(recipe.ingredients.map(toRow));
    }, setLoadError);
  }, [id, link, router]);
  useEffect(load, [load]);

  const known = knownIngredients(recipes ?? []);
  const change = (key: number, changes: Partial<Row>) => setRows((current) => current.map((row) => (row.key === key ? { ...row, ...changes } : row)));

  const reveal = (key: number | null) => {
    const top = key === null ? undefined : rowTops.current.get(key);
    if (top !== undefined) scroll.current?.scrollTo({ y: listTop.current + top - 8, animated: true });
  };

  // After the room below the list has been added.
  useEffect(() => reveal(typing), [typing]);

  const leaveIngredients = () => {
    setTyping(null);
    setOpen(null);
  };

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
    if (result.canceled) return;
    setPhotoUri(result.assets[0].uri);
    setNewPhoto(true);
  };

  /** What to send, or the first thing to correct. */
  const validate = (): RecipeInput | string => {
    if (!name.trim()) return 'Donne un nom à la recette.';
    const minutes = duration.trim() ? Number(duration) : null;
    if (minutes !== null && !(Number.isInteger(minutes) && minutes >= 1 && minutes <= 2880)) return 'La durée est un nombre de minutes, par exemple 45.';
    const url = sourceUrl.trim();
    if (url && !/^https?:\/\/\S+$/.test(url)) return 'Le lien doit commencer par https://';
    const ingredients: Ingredient[] = [];
    for (const row of rows) {
      if (!row.name.trim() && !row.quantity.trim()) continue;
      const quantity = parseQuantity(row.quantity);
      if (!row.name.trim()) return 'Un ingrédient n’a pas de nom.';
      if (quantity === null) return `Indique la quantité de « ${row.name.trim()} », par exemple 200 ou 1,5.`;
      ingredients.push({ name: row.name.trim(), quantity, unit: row.unit });
    }
    return { name: name.trim(), servings, durationMin: minutes, sourceUrl: url || null, ingredients };
  };

  const save = async () => {
    const recipe = validate();
    setError(null);
    setInvalid(typeof recipe === 'string' ? recipe : '');
    if (typeof recipe === 'string') return;
    setBusy('save');
    try {
      const saved = savedId.current ? await api<Recipe>('PUT', `/recipes/${savedId.current}`, recipe) : await api<Recipe>('POST', '/recipes', recipe);
      savedId.current = saved.id;
      if (newPhoto && photoUri) {
        const photo = await (await fetch(photoUri)).blob();
        await api('PUT', `/recipes/${saved.id}/photo`, photo);
      }
      if (id) router.back();
      else router.replace(`/recette/${saved.id}`);
    } catch (failure) {
      setError(failure);
      setBusy(null);
    }
  };

  const remove = async () => {
    setError(null);
    setBusy('delete');
    try {
      await api('DELETE', `/recipes/${id}`);
      router.dismissTo('/recettes');
    } catch (failure) {
      setError(failure);
      setBusy(null);
      setDeleting(false);
    }
  };

  const title = id ? 'Modifier la recette' : link ? 'Vérifier la recette' : 'Ajouter une recette';
  if (!recipes) {
    return (
      <View style={{ flex: 1 }}>
        <Header title={title} left={<BackButton />} />
        <View style={{ padding: 16, gap: 12 }}>
          {loadError ? (
            <>
              <ErrorText error={loadError} />
              <Button label="Réessayer" onPress={load} />
            </>
          ) : (
            <>
              <ActivityIndicator color={colors.action} accessibilityLabel="Chargement" />
              {link && (
                <Txt color="secondary" style={{ textAlign: 'center' }}>
                  Foody lit la recette…
                </Txt>
              )}
            </>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Header title={title} left={<BackButton />} />
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        // The height changes when the keyboard opens.
        onLayout={() => reveal(typing)}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: typing === null ? 24 : 320, gap: 16 }}>
        {!!notice && <Txt color="secondary">{notice}</Txt>}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={photoUri ? 'Changer la photo' : 'Ajouter une photo'}
          onPress={() => void pickPhoto()}
          style={{ height: 130, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.soft }}>
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={{ width: '100%', height: '100%' }} alt="" />
          ) : (
            <>
              <Icon name="plus" color={colors.action} />
              <Txt variant="strong" color="action">
                Ajouter une photo
              </Txt>
            </>
          )}
        </Pressable>
        <Field label="Nom" onFocus={leaveIngredients} value={name} onChangeText={setName} maxLength={120} />
        <Servings value={servings} onChange={setServings} detail="Quantités prévues par la recette" />
        <Field label="Durée en minutes (facultatif)" onFocus={leaveIngredients} value={duration} onChangeText={setDuration} inputMode="numeric" maxLength={4} />
        <Field label="Lien de la recette en ligne (facultatif)" onFocus={leaveIngredients} value={sourceUrl} onChangeText={setSourceUrl} inputMode="url" autoCapitalize="none" autoCorrect={false} placeholder="https://" maxLength={2000} />

        <View style={{ gap: 8 }} onLayout={(event) => (listTop.current = event.nativeEvent.layout.y)}>
          <Txt variant="section" accessibilityRole="header">
            Ingrédients
          </Txt>
          {rows.map((row, index) => {
            const suggestions = open?.key === row.key && open.choice === 'name' ? suggestIngredients(row.name, known) : [];
            return (
              <View key={row.key} style={{ gap: 6 }} onLayout={(event) => rowTops.current.set(row.key, event.nativeEvent.layout.y)}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Input
                    label={`Ingrédient ${index + 1}`}
                    placeholder="Ingrédient"
                    value={row.name}
                    onChangeText={(value) => {
                      change(row.key, { name: value });
                      setOpen({ key: row.key, choice: 'name' });
                    }}
                    onFocus={() => {
                      setOpen({ key: row.key, choice: 'name' });
                      setTyping(row.key);
                    }}
                    autoComplete="off"
                    maxLength={80}
                    style={{ flex: 1 }}
                  />
                  <Input
                    label={`Quantité ${index + 1}`}
                    placeholder="Qté"
                    value={row.quantity}
                    onChangeText={(value) => change(row.key, { quantity: value })}
                    onFocus={() => {
                      setOpen(null);
                      setTyping(row.key);
                    }}
                    inputMode="decimal"
                    maxLength={9}
                    style={{ width: 66, paddingHorizontal: 10 }}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Unité ${index + 1} : ${units[row.unit]}`}
                    onPress={() => setOpen(open?.key === row.key && open.choice === 'unit' ? null : { key: row.key, choice: 'unit' })}
                    style={{ width: 62, minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}>
                    <Txt>{units[row.unit]}</Txt>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Retirer l'ingrédient ${index + 1}`}
                    onPress={() => setRows((current) => current.filter((item) => item.key !== row.key))}
                    style={{ width: 44, marginRight: -8, minHeight: 50, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="close" size={20} color={colors.secondary} />
                  </Pressable>
                </View>
                {suggestions.length > 0 && (
                  <Choices
                    items={suggestions.map((item) => ({ label: item.name, value: item }))}
                    onChoose={(item) => {
                      // The usual unit, unless a quantity was already typed with another one.
                      change(row.key, row.quantity ? { name: item.name } : item);
                      setOpen(null);
                    }}
                  />
                )}
                {open?.key === row.key && open.choice === 'unit' && (
                  <Choices
                    items={(Object.keys(units) as Unit[]).map((unit) => ({ label: units[unit], value: unit }))}
                    onChoose={(unit) => {
                      change(row.key, { unit });
                      setOpen(null);
                    }}
                  />
                )}
              </View>
            );
          })}
          <Button kind="plain" label="Ajouter un ingrédient" disabled={rows.length >= 60} onPress={() => setRows((current) => [...current, { key: nextKey.current++, name: '', quantity: '', unit: 'g' }])} />
        </View>

        {id &&
          (deleting ? (
            <Card>
              <Txt variant="strong">Supprimer cette recette ?</Txt>
              <Txt color="secondary">Elle disparaîtra pour tout le foyer, y compris des semaines passées.</Txt>
              <Button label="Supprimer" busy={busy === 'delete'} disabled={!!busy} onPress={() => void remove()} />
              <Button kind="soft" label="Garder" disabled={!!busy} onPress={() => setDeleting(false)} />
            </Card>
          ) : (
            <Button kind="plain" label="Supprimer la recette" onPress={() => setDeleting(true)} />
          ))}
      </ScrollView>
      <BottomBar>
        <View style={{ gap: 10 }}>
          {!!invalid && (
            <Txt variant="strong" accessibilityRole="alert">
              {invalid}
            </Txt>
          )}
          <ErrorText error={error} />
          <Button label="Enregistrer la recette" busy={busy === 'save'} disabled={!!busy} onPress={() => void save()} />
        </View>
      </BottomBar>
    </View>
  );
}
