import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { errorMessage } from '@/api';
import { useSession } from '@/session';
import { useColors } from '@/theme';
import { Button, Header, Icon, Txt } from '@/ui';

export default function Household() {
  const router = useRouter();
  const colors = useColors();
  const { state, logout } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const user = state.status === 'ready' ? state.user : null;

  const signOut = async () => {
    setBusy(true);
    try {
      await logout();
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Header
        title="Foyer"
        left={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retour"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}>
            <Icon name="back" color={colors.ink} />
          </Pressable>
        }
      />
      <View style={{ paddingHorizontal: 16, gap: 16 }}>
        <Txt color="secondary">Les membres et leurs semaines types arriveront ici.</Txt>
        <View style={{ borderRadius: 16, padding: 16, backgroundColor: colors.surface }}>
          <Txt variant="strong">{user?.displayName}</Txt>
          <Txt variant="detail" color="secondary">
            {user?.email}
          </Txt>
        </View>
        <Button kind="soft" label="Se déconnecter" onPress={signOut} busy={busy} />
        {!!error && <Txt accessibilityLiveRegion="polite">{error}</Txt>}
      </View>
    </View>
  );
}
