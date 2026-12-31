import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import { api } from '@/api';
import { useHome, useHomeAction, type Home, type Person } from '@/session';
import { useColors } from '@/theme';
import { BackButton, Button, Card, ErrorText, Header, PersonRow, Txt } from '@/ui';

type Friend = Person & { status: 'available' | 'invited' | 'member' | 'taken' };
const details = { available: undefined, invited: 'Invitation envoyée', member: 'Déjà dans ton foyer', taken: 'Déjà dans un autre foyer' };

export default function Invite() {
  const colors = useColors();
  const { home } = useHome();
  const { busy, error, run } = useHomeAction();
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);

  const load = useCallback(() => {
    setLoadError(null);
    api<Friend[]>('GET', '/household/friends').then(setFriends, setLoadError);
  }, []);
  useEffect(load, [load, home]);

  return (
    <View style={{ flex: 1 }}>
      <Header title="Ajouter un membre" subtitle="Parmi tes amis Planit" left={<BackButton />} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 12 }}>
        <ErrorText error={error} />
        {loadError ? (
          <>
            <ErrorText error={loadError} />
            <Button label="Réessayer" onPress={load} />
          </>
        ) : !friends ? (
          <ActivityIndicator color={colors.action} accessibilityLabel="Chargement" />
        ) : (
          friends.map((friend) => (
            <Card key={friend.id}>
              <PersonRow
                name={friend.displayName}
                detail={details[friend.status]}
                right={
                  friend.status === 'available' && (
                    <Button
                      kind="soft"
                      label="Inviter"
                      accessibilityLabel={`Inviter ${friend.displayName}`}
                      busy={busy === friend.id}
                      disabled={!!busy}
                      onPress={() => run(friend.id, () => api<Home>('POST', '/household/invitations', { userId: friend.id }))}
                    />
                  )
                }
              />
            </Card>
          ))
        )}
        <Txt variant="detail" color="secondary">
          {friends && !friends.length ? "Tu n'as pas encore d'ami sur Planit. " : ''}
          Il manque quelqu&apos;un ? Ajoute cette personne comme amie dans Planit. Elle verra ensuite ton invitation en ouvrant Foody.
        </Txt>
      </ScrollView>
    </View>
  );
}
