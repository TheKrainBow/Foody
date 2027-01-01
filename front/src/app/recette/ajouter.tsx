import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { findLink } from '@/recipes';
import { useColors } from '@/theme';
import { BackButton, BottomBar, Button, Header, Icon, Input, Txt } from '@/ui';

/** "Ajouter une recette": from a link, or by hand. The form then replaces this screen. */
export default function AddRecipe() {
  const router = useRouter();
  const colors = useColors();
  const [pasted, setPasted] = useState('');
  const [invalid, setInvalid] = useState(false);

  const read = () => {
    const link = findLink(pasted);
    setInvalid(!link);
    if (link) router.replace({ pathname: '/recette/edition', params: { link } });
  };

  return (
    <View style={{ flex: 1 }}>
      <Header title="Ajouter une recette" left={<BackButton />} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 16 }}>
        <Txt color="secondary">Colle le lien d&apos;une recette trouvée sur le web, TikTok ou Instagram.</Txt>
        <View>
          <Input label="Lien de la recette" placeholder="https://" value={pasted} onChangeText={setPasted} onSubmitEditing={read} inputMode="url" autoCapitalize="none" autoCorrect={false} maxLength={2000} style={{ paddingLeft: 46 }} />
          <View style={{ position: 'absolute', left: 14, top: 14, pointerEvents: 'none' }}>
            <Icon name="link" size={22} color={colors.secondary} />
          </View>
        </View>
        <Txt variant="detail" color="secondary">
          L&apos;application remplit ce qu&apos;elle trouve. Tu vérifies et tu complètes ensuite.
        </Txt>
        <Pressable accessibilityRole="button" onPress={() => router.replace('/recette/edition')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 14, backgroundColor: colors.surface }}>
          <View style={{ flex: 1 }}>
            <Txt variant="strong">Écrire la recette moi-même</Txt>
            <Txt variant="detail" color="secondary">
              Sans lien, avec ta propre photo
            </Txt>
          </View>
          <Icon name="forward" color={colors.secondary} />
        </Pressable>
      </ScrollView>
      <BottomBar>
        <View style={{ gap: 10 }}>
          {invalid && (
            <Txt variant="strong" accessibilityRole="alert">
              Colle un lien complet, qui commence par https://
            </Txt>
          )}
          <Button label="Continuer" disabled={!pasted.trim()} onPress={read} />
        </View>
      </BottomBar>
    </View>
  );
}
