import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Gabarito_700Bold } from '@expo-google-fonts/gabarito/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';

import { errorMessage } from '@/api';
import { SessionProvider, useSession } from '@/session';
import { useColors } from '@/theme';
import { Button, Txt } from '@/ui';

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Gabarito: Gabarito_700Bold,
    Figtree: Figtree_400Regular,
    FigtreeSemiBold: Figtree_600SemiBold,
  });
  const colors = useColors();
  return (
    <SessionProvider>
      <StatusBar style="auto" />
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={{ flex: 1, width: '100%', maxWidth: 600, alignSelf: 'center' }}>{(loaded || error) && <Screens />}</View>
      </View>
    </SessionProvider>
  );
}

function Screens() {
  const { state, reload } = useSession();
  const colors = useColors();
  if (state.status === 'loading') {
    return <ActivityIndicator style={{ flex: 1 }} color={colors.action} accessibilityLabel="Chargement" />;
  }
  if (state.status === 'error') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', gap: 16, padding: 16 }}>
        <Txt style={{ textAlign: 'center' }}>{errorMessage(state.error)}</Txt>
        <Button label="Réessayer" onPress={reload} />
      </View>
    );
  }
  const signedIn = state.status === 'signedIn';
  const housed = signedIn && state.home.members.length > 0;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Protected guard={housed}>
        <Stack.Screen name="(tabs)" options={{ title: 'Foody' }} />
        <Stack.Screen name="foyer" options={{ title: 'Foyer' }} />
        <Stack.Screen name="choisir" options={{ title: 'Choisir les recettes' }} />
        <Stack.Screen name="planifier" options={{ title: 'Ajouter à ma semaine' }} />
        <Stack.Screen name="membre/[id]" options={{ title: 'Semaine type' }} />
        <Stack.Screen name="recette/[id]" options={{ title: 'Recette' }} />
        <Stack.Screen name="recette/ajouter" options={{ title: 'Ajouter une recette' }} />
        <Stack.Screen name="recette/edition" options={{ title: 'Modifier la recette' }} />
        <Stack.Screen name="inviter" options={{ title: 'Ajouter un membre' }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !housed}>
        <Stack.Screen name="bienvenue" options={{ title: 'Bienvenue' }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="connexion" options={{ title: 'Connexion' }} />
      </Stack.Protected>
    </Stack>
  );
}
