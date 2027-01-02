import { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Button, Input } from '../../../shared/ui';
import { colors, space, type, card } from '../../../shared/theme';
import { friendlyError } from '../../../shared/appError';
import {
  getAccountState,
  signInAccount,
  signOutAccount,
  signUpAccount,
  subscribeAccount,
} from '../../../services/authSession';

export function AccountSettings() {
  const [account, setAccount] = useState(getAccountState());
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [name, setName] = useState('');
  const [household, setHousehold] = useState('Mi hogar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => subscribeAccount(() => setAccount(getAccountState())), []);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      if (mode === 'up') {
        await signUpAccount({ email, password, displayName: name, householdName: household });
      } else {
        await signInAccount(email, password);
      }
      setPassword('');
    } catch (err) {
      setError(accountError(err));
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    setBusy(true);
    setError(null);
    try {
      await signOutAccount();
    } catch (err) {
      setError(friendlyError(err, 'No pudimos cerrar la sesión.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View>
      <Text style={styles.section}>Cuenta</Text>
      <View style={styles.card}>
        {!account.configured ? (
          <Text style={styles.hint}>
            Esta copia no tiene la URL o la clave publicable. El mercado sigue guardado en este teléfono.
          </Text>
        ) : account.email ? (
          <>
            <Text style={styles.label}>{account.displayName || 'Tu cuenta'}</Text>
            <Text style={styles.hint}>{account.email}</Text>
            {account.householdName ? <Text style={styles.hint}>Hogar: {account.householdName}</Text> : null}
            {account.notice ? <Text style={styles.warn}>{account.notice}</Text> : null}
            <Button label="Salir" variant="ghost" disabled={busy} onPress={() => void leave()} />
          </>
        ) : (
          <>
            <Text style={styles.hint}>
              Entra para guardar tu perfil y tu hogar. Tus compras siguen en este teléfono.
            </Text>
            {mode === 'up' ? (
              <>
                <Text style={styles.label}>Tu nombre</Text>
                <Input value={name} onChangeText={setName} placeholder="Ana" autoCapitalize="words" />
                <Text style={styles.label}>Nombre del hogar</Text>
                <Input value={household} onChangeText={setHousehold} placeholder="Mi hogar" />
              </>
            ) : null}
            <Text style={styles.label}>Correo</Text>
            <Input
              value={email}
              onChangeText={setEmail}
              placeholder="tom.h@example.org"
              autoCapitalize="none"
              keyboardType="email-address"
              autoCorrect={false}
            />
            <Text style={styles.label}>Clave</Text>
            <Input
              value={password}
              onChangeText={setPassword}
              placeholder="Tu clave"
              secureTextEntry
              autoCapitalize="none"
            />
            {account.notice ? <Text style={styles.hint}>{account.notice}</Text> : null}
            {error ? <Text style={styles.warn}>{error}</Text> : null}
            <Button
              label={busy ? 'Un momento…' : mode === 'up' ? 'Crear cuenta' : 'Entrar'}
              disabled={busy}
              onPress={() => void submit()}
            />
            <Button
              label={mode === 'up' ? 'Ya tengo cuenta' : 'Crear una cuenta'}
              variant="ghost"
              disabled={busy}
              onPress={() => {
                setMode(mode === 'up' ? 'in' : 'up');
                setError(null);
              }}
            />
          </>
        )}
      </View>
    </View>
  );
}

function accountError(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err || '');
  if (/invalid login credentials/i.test(msg)) return 'El correo o la clave no coinciden.';
  if (/already registered|already been registered/i.test(msg)) return 'Ese correo ya tiene una cuenta.';
  if (/email not confirmed/i.test(msg)) return 'Confirma el correo antes de entrar.';
  if (/password/i.test(msg) && /least|short|weak/i.test(msg)) return 'La clave es demasiado corta.';
  return friendlyError(err, 'No pudimos entrar. Revisa el correo y la clave.');
}

const styles = StyleSheet.create({
  section: { ...type.label, color: colors.muted, marginBottom: space.sm, marginTop: space.md },
  card: { ...card(), padding: space.md, gap: 8 },
  label: { ...type.label, color: colors.text, marginTop: 6 },
  hint: { color: colors.muted, fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 18 },
  warn: { color: colors.danger, fontFamily: 'Inter_400Regular', fontSize: 13 },
});
