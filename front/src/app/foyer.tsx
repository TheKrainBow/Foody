import { useFocusEffect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { api } from '@/api';
import { days, describeAway, isAway, slots } from '@/schedule';
import { useHome, useHomeAction, useSession, type AwayMeal, type Home } from '@/session';
import { useColors } from '@/theme';
import { BackButton, BottomBar, Button, Card, ErrorText, Header, Icon, PersonRow, Txt } from '@/ui';

export default function Household() {
  const router = useRouter();
  const colors = useColors();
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
          <Pressable key={member.id} accessibilityRole="button" onPress={() => router.push(`/membre/${member.id}`)}>
            <Card>
              <PersonRow person={member} name={member.id === user?.id ? `${member.displayName} (toi)` : undefined} detail={describeAway(member.away)} right={<Icon name="forward" color={colors.secondary} />} />
              <WeekStrip away={member.away} />
            </Card>
          </Pressable>
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 24, height: 10, borderRadius: 5, backgroundColor: colors.action }} />
          <Txt variant="detail" color="secondary" style={{ flex: 1 }}>
            Repas pris dehors (midi en haut, soir en bas)
          </Txt>
        </View>
        {home.sent.map(({ id, person }) => (
          <Card key={id}>
            <PersonRow
              person={person}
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

/** The week at a glance; its content is read aloud by the sentence above it. */
function WeekStrip({ away }: { away: AwayMeal[] }) {
  const colors = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 6 }} aria-hidden>
      {days.map((day, index) => (
        <View key={day} style={{ flex: 1, gap: 4 }}>
          <Txt variant="label" color="secondary" style={{ textAlign: 'center' }}>
            {day[0].toUpperCase()}
          </Txt>
          {slots.map((slot) => (
            <View key={slot} style={{ height: 10, borderRadius: 5, backgroundColor: isAway(away, index + 1, slot) ? colors.action : colors.soft }} />
          ))}
        </View>
      ))}
    </View>
  );
}
