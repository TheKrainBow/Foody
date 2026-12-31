import { ScrollView, View } from 'react-native';

import { api } from '@/api';
import { useHome, useHomeAction, useSession, type Home } from '@/session';
import { Button, Card, ErrorText, Header, PersonRow, Txt } from '@/ui';

/** First screen of someone without a household: answer an invitation, or create one. */
export default function Welcome() {
  const { user, home } = useHome();
  const { refresh, logout } = useSession();
  const { busy, error, run } = useHomeAction();
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
      <Header title={`Bonjour ${user?.displayName ?? ''}`} subtitle="Foody prépare les repas de tout un foyer." />
      <View style={{ paddingHorizontal: 16, paddingBottom: 24, gap: 12 }}>
        {home.received.map(({ id, person }) => (
          <Card key={id}>
            <PersonRow name={person.displayName} detail="T'invite à rejoindre son foyer" />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Button kind="soft" label="Refuser" busy={busy === `no-${id}`} disabled={!!busy} onPress={() => run(`no-${id}`, () => api<Home>('DELETE', `/household/invitations/${id}`))} />
              </View>
              <View style={{ flex: 1 }}>
                <Button label="Rejoindre" busy={busy === id} disabled={!!busy} onPress={() => run(id, () => api<Home>('POST', `/household/invitations/${id}/accept`))} />
              </View>
            </View>
          </Card>
        ))}
        <Card>
          <Txt variant="section">Créer mon foyer</Txt>
          <Txt color="secondary">Tu pourras ensuite inviter tes amis Planit.</Txt>
          <Button label="Créer mon foyer" busy={busy === 'create'} disabled={!!busy} onPress={() => run('create', () => api<Home>('POST', '/household'))} />
        </Card>
        {!home.received.length && (
          <Card>
            <Txt variant="section">Rejoindre un foyer</Txt>
            <Txt color="secondary">Demande à un membre du foyer, ami avec toi sur Planit, de t&apos;inviter. Son invitation s&apos;affichera ici.</Txt>
            <Button kind="soft" label="Actualiser" onPress={refresh} />
          </Card>
        )}
        <ErrorText error={error} />
        <SignOut logout={logout} />
      </View>
    </ScrollView>
  );
}

function SignOut({ logout }: { logout: () => Promise<void> }) {
  return <Button kind="plain" label="Se déconnecter" onPress={() => void logout().catch(() => {})} />;
}
