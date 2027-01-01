import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, ScrollView, View } from 'react-native';

import { ApiError } from '@/api';
import { byAisle, type Change, type Item } from '@/shopping';
import { changeShopping, currentList, loadShopping, useShopping } from '@/shoppingStore';
import { useColors } from '@/theme';
import { BottomBar, Button, Choices, ErrorText, Header, Icon, Input, RoundButton, Txt, WeekPicker } from '@/ui';
import { weekLabel } from '@/week';

/** "Courses": what to buy for the week, by aisle. Works without network. */
export default function ShoppingScreen() {
  const params = useLocalSearchParams<{ week?: string }>();
  const router = useRouter();
  const colors = useColors();
  const start = params.week ?? currentList();
  const { list, waiting, error } = useShopping(start);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  /** Not null: touching an item opens its aisles instead of ticking it. It holds the open one. */
  const [editing, setEditing] = useState<string | null>(null);

  const reload = useCallback(() => void loadShopping(start), [start]);
  useFocusEffect(reload);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => state === 'active' && reload());
    return () => subscription.remove();
  }, [reload]);

  const groups = list ? byAisle(list) : [];
  const items = groups.flatMap((group) => group.items);
  const taken = items.filter(({ ticked }) => ticked).length;
  const change = (made: Change) => changeShopping(start, made);
  const add = () => {
    if (!name.trim()) return;
    change({ kind: 'extra', id: crypto.randomUUID(), name: name.trim(), ticked: false });
    setName('');
  };
  const offline = error instanceof ApiError && error.status === 0;

  return (
    <View style={{ flex: 1 }}>
      <Header
        title="Courses"
        subtitle={`Semaine du ${weekLabel(start)}`}
        right={list && <RoundButton icon={adding ? 'close' : 'plus'} kind="soft" label={adding ? "Fermer l'ajout" : 'Ajouter un article'} onPress={() => setAdding(!adding)} />}
      />
      <WeekPicker start={start} onChange={(week) => router.setParams({ week })} />
      {!list ? (
        error ? (
          <View style={{ padding: 16, gap: 12 }}>
            <ErrorText error={error} />
            <Button label="Réessayer" onPress={reload} />
          </View>
        ) : (
          <ActivityIndicator style={{ flex: 1 }} color={colors.action} accessibilityLabel="Chargement" />
        )
      ) : (
        <>
          <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 8 }}>
            {offline ? (
              <Txt variant="detail" color="secondary" accessibilityLiveRegion="polite">
                {waiting ? 'Hors ligne. Tes changements partiront au retour du réseau.' : 'Hors ligne. Voici la dernière liste reçue.'}
              </Txt>
            ) : (
              <ErrorText error={error} />
            )}
            {items.length > 0 && (
              <>
                <Txt variant="detail" color="secondary" accessibilityLiveRegion="polite">
                  {taken} {taken > 1 ? 'articles pris' : 'article pris'} sur {items.length}
                </Txt>
                <View aria-hidden style={{ height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.line }}>
                  <View style={{ height: 8, borderRadius: 4, width: `${(100 * taken) / items.length}%`, backgroundColor: colors.action }} />
                </View>
              </>
            )}
            {adding && (
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Input label="Article à ajouter" placeholder="Pain, éponges…" autoFocus value={name} onChangeText={setName} onSubmitEditing={add} submitBehavior="submit" maxLength={80} style={{ flex: 1 }} />
                <Button label="Ajouter" disabled={!name.trim()} onPress={add} />
              </View>
            )}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 14 }}>
            {!items.length && <Txt color="secondary">Rien à acheter pour cette semaine. La liste se remplit avec les ingrédients des repas prévus dans Semaine.</Txt>}
            {groups.map((group) => (
              <View key={group.aisle} style={{ gap: 6 }}>
                <Txt variant="section" accessibilityRole="header">
                  {group.aisle}
                </Txt>
                <View style={{ borderRadius: 16, paddingVertical: 4, backgroundColor: colors.surface }}>
                  {group.items.map((item) => (
                    <View key={item.id}>
                      <Row item={item} open={editing === null ? undefined : editing === item.id} onPress={() => (editing === null ? change(item.toggle) : setEditing(editing === item.id ? '' : item.id))} />
                      {editing === item.id && (
                        <View style={{ paddingHorizontal: 14, paddingBottom: 12, gap: 6 }}>
                          <Choices
                            items={list.aisles.filter((aisle) => aisle !== item.aisle).map((aisle) => ({ label: aisle, value: aisle }))}
                            onChoose={(aisle) => change({ kind: 'aisle', name: item.name, aisle })}
                          />
                          {item.removal && <Button kind="plain" label={`Retirer « ${item.name} »`} onPress={() => change(item.removal!)} />}
                        </View>
                      )}
                    </View>
                  ))}
                </View>
              </View>
            ))}
            {items.length > 0 && editing === null && <Button kind="plain" label="Changer de rayon ou retirer" onPress={() => setEditing('')} />}
          </ScrollView>
          {editing !== null && (
            <BottomBar inTabs>
              <View style={{ gap: 10 }}>
                <Txt variant="detail" color="secondary">
                  Touche un article pour changer son rayon, ou le retirer si tu l&apos;as ajouté.
                </Txt>
                <Button label="Terminer" onPress={() => setEditing(null)} />
              </View>
            </BottomBar>
          )}
        </>
      )}
    </View>
  );
}

/** A checkbox, or with `open` a button showing what is under it. */
function Row({ item, open, onPress }: { item: Item; open?: boolean; onPress: () => void }) {
  const colors = useColors();
  const { name, quantity, detail, ticked } = item;
  const color = ticked ? 'secondary' : 'ink';
  return (
    <Pressable
      accessibilityRole={open === undefined ? 'checkbox' : 'button'}
      accessibilityLabel={[name, quantity, detail].filter(Boolean).join(', ')}
      aria-checked={open === undefined ? ticked : undefined}
      aria-expanded={open}
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, paddingVertical: 8 }}>
      <View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: ticked ? 0 : 1.5, borderColor: colors.secondary, alignItems: 'center', justifyContent: 'center', backgroundColor: ticked ? colors.action : undefined }}>
        {ticked && <Icon name="check" size={18} color={colors.onAction} />}
      </View>
      <View style={{ flex: 1 }}>
        <Txt variant="strong" color={color}>
          {name}
        </Txt>
        {!!detail && (
          <Txt variant="detail" color="secondary">
            {detail}
          </Txt>
        )}
      </View>
      {!!quantity && (
        <Txt variant="strong" color={color}>
          {quantity}
        </Txt>
      )}
    </Pressable>
  );
}
