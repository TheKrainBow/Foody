import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { api } from '@/api';
import { days, isAway, slots, toggleAway } from '@/schedule';
import { useHome, useHomeAction, type Home, type Member } from '@/session';
import { useColors } from '@/theme';
import { Avatar, BackButton, BottomBar, Button, Card, ErrorText, Header, Txt } from '@/ui';

export default function MemberScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, home } = useHome();
  const member = home.members.find((item) => item.id === id);
  // Removed from the household, here or by someone else.
  if (!member) return <Redirect href="/foyer" />;
  return <UsualWeek key={id} member={member} isMe={id === user?.id} />;
}

function UsualWeek({ member, isMe }: { member: Member; isMe: boolean }) {
  const router = useRouter();
  const colors = useColors();
  const { busy, error, run } = useHomeAction();
  const [away, setAway] = useState(member.away);
  const [removing, setRemoving] = useState(false);
  const name = member.displayName;

  const save = () =>
    run('save', async () => {
      const home = await api<Home>('PUT', `/household/members/${member.id}/away`, away);
      router.back();
      return home;
    });

  return (
    <View style={{ flex: 1 }}>
      <Header title={name} subtitle={isMe ? 'Ta semaine type' : 'Sa semaine type'} left={<BackButton />} right={<Avatar person={member} />} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, gap: 14 }}>
        <Txt color="secondary">Touche un repas pour indiquer s&apos;il est pris à la maison ou dehors. Ces habitudes se répètent chaque semaine.</Txt>
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }} />
            {slots.map((slot) => (
              <Txt key={slot} variant="label" style={{ flex: 1.4, textAlign: 'center' }}>
                {slot === 'midi' ? 'Midi' : 'Soir'}
              </Txt>
            ))}
          </View>
          {days.map((day, index) => (
            <View key={day} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Txt variant="strong" style={{ flex: 1 }}>
                {day[0].toUpperCase() + day.slice(1)}
              </Txt>
              {slots.map((slot) => {
                const out = isAway(away, index + 1, slot);
                return (
                  <Pressable
                    key={slot}
                    accessibilityRole="button"
                    accessibilityLabel={`${day} ${slot} : ${out ? 'dehors' : 'maison'}`}
                    onPress={() => setAway((current) => toggleAway(current, index + 1, slot))}
                    style={{ flex: 1.4, minHeight: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: out ? colors.action : colors.surface }}>
                    <Txt variant="label" color={out ? 'onAction' : 'secondary'}>
                      {out ? 'Dehors' : 'Maison'}
                    </Txt>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
        <Txt variant="detail" color="secondary">
          Pour une exception d&apos;une seule semaine, modifie le repas dans « Semaine ».
        </Txt>
        {!isMe &&
          (removing ? (
            <Card>
              <Txt variant="strong">Retirer {name} du foyer ?</Txt>
              <Txt color="secondary">{name} ne verra plus les recettes ni les semaines du foyer, et sa semaine type sera effacée.</Txt>
              <Button label={`Retirer ${name}`} busy={busy === 'remove'} disabled={!!busy} onPress={() => run('remove', () => api<Home>('DELETE', `/household/members/${member.id}`))} />
              <Button kind="soft" label="Garder" disabled={!!busy} onPress={() => setRemoving(false)} />
            </Card>
          ) : (
            <Button kind="plain" label={`Retirer ${name} du foyer`} onPress={() => setRemoving(true)} />
          ))}
      </ScrollView>
      <BottomBar>
        <View style={{ gap: 10 }}>
          <ErrorText error={error} />
          <Button label="Enregistrer" busy={busy === 'save'} disabled={!!busy} onPress={save} />
        </View>
      </BottomBar>
    </View>
  );
}
