import { useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { api, errorMessage } from '@/api';
import { googleIdToken } from '@/google';
import { useSession, type User } from '@/session';
import { text, useColors } from '@/theme';
import { Button, Txt } from '@/ui';

export default function SignIn() {
  const { setUser } = useSession();
  const insets = useSafeAreaInsets();
  const [creating, setCreating] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'password' | 'google' | null>(null);
  const [error, setError] = useState('');

  const run = async (kind: 'password' | 'google', signIn: () => Promise<User | null>) => {
    if (busy) return;
    setBusy(kind);
    setError('');
    try {
      const user = await signIn();
      if (user) return setUser(user);
    } catch (failure) {
      setError(errorMessage(failure));
    }
    setBusy(null);
  };

  const withGoogle = () =>
    run('google', async () => {
      const idToken = await googleIdToken();
      return idToken ? api<User>('POST', '/auth/google', { idToken }) : null;
    });

  const withPassword = () => {
    // Same rules as Planit's sign-up.
    if (creating && !displayName.trim()) return setError('Indique ton prénom.');
    if (creating && !/^[a-zA-Z0-9_.-]{3,32}$/.test(username.trim())) {
      return setError("Le nom d'utilisateur fait 3 à 32 caractères : lettres sans accent, chiffres, point, tiret.");
    }
    if (!email.trim() || !password) return setError('Indique ton e-mail et ton mot de passe.');
    if (creating && password.length < 8) return setError('Le mot de passe fait au moins 8 caractères.');
    const credentials = { email: email.trim(), password };
    return run('password', () =>
      creating
        ? api<User>('POST', '/auth/register', { ...credentials, username: username.trim(), displayName: displayName.trim() })
        : api<User>('POST', '/auth/login', credentials),
    );
  };

  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: 16, padding: 16, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }}>
      <View style={{ marginBottom: 8 }}>
        <Txt variant="title" accessibilityRole="header">
          Foody
        </Txt>
        <Txt color="secondary">{creating ? 'Crée ton compte Planit : il sert aussi pour Foody.' : 'Connecte-toi avec ton compte Planit.'}</Txt>
      </View>
      {creating && (
        <>
          <Field label="Prénom" value={displayName} onChangeText={setDisplayName} autoComplete="name" maxLength={80} />
          <Field label="Nom d'utilisateur" value={username} onChangeText={setUsername} autoComplete="username" autoCapitalize="none" autoCorrect={false} />
        </>
      )}
      <Field label="E-mail" value={email} onChangeText={setEmail} autoComplete="email" inputMode="email" autoCapitalize="none" autoCorrect={false} onSubmitEditing={withPassword} />
      <Field
        label="Mot de passe"
        value={password}
        onChangeText={setPassword}
        autoComplete={creating ? 'new-password' : 'current-password'}
        secureTextEntry
        maxLength={128}
        onSubmitEditing={withPassword}
      />
      {!!error && (
        <Txt variant="strong" accessibilityRole="alert">
          {error}
        </Txt>
      )}
      <Button label={creating ? 'Créer mon compte' : 'Se connecter'} onPress={withPassword} busy={busy === 'password'} disabled={busy === 'google'} />
      {Platform.OS === 'web' && (
        <Button kind="soft" label="Continuer avec Google" icon={<GoogleLogo />} onPress={withGoogle} busy={busy === 'google'} disabled={busy === 'password'} />
      )}
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setCreating(!creating);
          setError('');
        }}
        style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Txt variant="strong" color="action">
          {creating ? "J'ai déjà un compte" : 'Créer un compte'}
        </Txt>
      </Pressable>
    </ScrollView>
  );
}

function Field({ label, ...props }: TextInputProps & { label: string }) {
  const colors = useColors();
  return (
    <View style={{ gap: 6 }}>
      <Txt variant="label" color="secondary">
        {label}
      </Txt>
      <TextInput
        {...props}
        accessibilityLabel={label}
        style={[text.body, { minHeight: 50, borderRadius: 14, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, color: colors.ink, backgroundColor: colors.surface }]}
      />
    </View>
  );
}

function GoogleLogo() {
  return (
    <Svg width={20} height={20} viewBox="0 0 48 48">
      <Path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" />
      <Path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" />
      <Path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" />
      <Path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" />
    </Svg>
  );
}
