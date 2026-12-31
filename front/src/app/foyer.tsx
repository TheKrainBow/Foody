import { useFocusEffect, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { api } from '@/api';
import { useHome, useHomeAction, useSession, type Home } from '@/session';
import { BackButton, BottomBar, Button, Card, ErrorText, Header, PersonRow, Txt } from '@/ui';

export default function Household() {
  const router = useRouter();
  const { user, home } = useHome();
  const { refresh, logout } = useSession();
  const { busy, error, run } = useHomeAction();
  const [leaving, setLeaving] = useState(false);
  const [logoutError, setLogoutError] = useState<unknown>(null);
  useFocusEffect(refresh);

  const alone = home.members.length === 1;
  return (
    <View style={{ flex: 1 }}>
      <Header title="Foyer" subtitle={alone ? '1 personne à table' : `${home.members.length} personnes à table`} left={<BackButton />} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 12 }}>
        {home.members.map((member) => (
          <Card key={member.id}>
            <PersonRow name={member.displayName} detail={member.id === user?.id ? 'Toi' : undefined} />
          </Card>
        ))}
        {home.sent.map(({ id, person }) => (
          <Card key={id}>
            <PersonRow
              name={person.displayName}
              detail="Invitation envoyée"
              right={
                <Button
                  kind="soft"
                  label="Annuler"
                  accessibilityLabel={`Annuler l'invitation de ${person.displayName}`}
                  busy={busy === id}
                  disabled={!!busy}
                  onPress={() => run(id, () => api<Home>('DELETE', `/household/invitations/${id}`))}
                />
              }
            />
          </Card>
        ))}
        <ErrorText error={error ?? logoutError} />
        <View style={{ marginTop: 12 }}>
          {leaving ? (
            <Card>
              <Txt variant="strong">Quitter ce foyer ?</Txt>
              <Txt color="secondary">
                {alone
                  ? 'Tu es la dernière personne : le foyer, ses recettes et ses semaines seront supprimés définitivement.'
                  : 'Tu ne verras plus ses recettes ni ses semaines. Les autres membres les gardent.'}
              </Txt>
              <Button label={alone ? 'Quitter et tout supprimer' : 'Quitter le foyer'} busy={busy === 'leave'} disabled={!!busy} onPress={() => run('leave', () => api<Home>('POST', '/household/leave'))} />
              <Button kind="soft" label="Rester" disabled={!!busy} onPress={() => setLeaving(false)} />
            </Card>
          ) : (
            <Button kind="plain" label="Quitter le foyer" onPress={() => setLeaving(true)} />
          )}
          <Button kind="plain" label="Se déconnecter" onPress={() => void logout().catch(setLogoutError)} />
        </View>
      </ScrollView>
      <BottomBar>
        <Button label="Ajouter un membre" onPress={() => router.push('/inviter')} />
      </BottomBar>
    </View>
  );
}
