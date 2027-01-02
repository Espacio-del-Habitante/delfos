import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Button, IconButton, Input } from '../../../shared/ui';
import { Icon } from '../../../shared/icons';
import { colors, layout, radius, space, typography } from '../../../shared/theme';
import { navPillTop } from '../../../shared/BottomNav';
import { friendlyError } from '../../../shared/appError';
import { accountCopy, accountInitials, householdRoleLabel } from '../../../shared/copy/account';
import {
  getAccountState,
  requestPasswordReset,
  signInAccount,
  signOutAccount,
  signUpAccount,
  subscribeAccount,
  updateDisplayName,
  updateHouseholdName,
  updatePassword,
} from '../../../services/authSession';
import { SettingsScreen } from '../../settings/screens/SettingsScreen';

type ViewId = 'home' | 'settings' | 'ai' | 'personal' | 'household' | 'security';

type Props = {
  onReplayTour?: () => void;
  onReset?: () => void;
};

export function AccountScreen({ onReplayTour, onReset }: Props) {
  const insets = useSafeAreaInsets();
  const [account, setAccount] = useState(getAccountState());
  const [view, setView] = useState<ViewId>('home');
  const [mode, setMode] = useState<'in' | 'up' | 'recover'>('in');
  const [name, setName] = useState('');
  const [household, setHousehold] = useState('Mi hogar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => subscribeAccount(() => setAccount(getAccountState())), []);

  useEffect(() => {
    if (!account.email) {
      setView('home');
      return;
    }
    setName(account.displayName || '');
    setHousehold(account.householdName || 'Mi hogar');
  }, [account.email, account.displayName, account.householdName]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setPassword('');
    } catch (err) {
      setError(accountError(err));
    } finally {
      setBusy(false);
    }
  }

  if (view === 'settings' || view === 'ai') {
    return (
      <SettingsScreen
        onBack={() => setView('home')}
        onReplayTour={onReplayTour}
        onReset={onReset}
        focus={view === 'ai' ? 'ai' : undefined}
      />
    );
  }

  const inset = layout.pageInset;
  const signedIn = Boolean(account.email);

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: navPillTop(insets.bottom) }]}>
      <StatusBar style="dark" />
      <View style={[styles.topBar, { paddingHorizontal: inset }]}>
        {view !== 'home' ? (
          <IconButton onPress={() => setView('home')} accessibilityLabel="Atrás" icon="chevron-left" />
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title} accessibilityRole="header">
            {view === 'personal'
              ? accountCopy.personal
              : view === 'household'
                ? accountCopy.householdSection
                : view === 'security'
                  ? accountCopy.security
                  : accountCopy.title}
          </Text>
          {view === 'home' ? <Text style={styles.lead}>{signedIn ? accountCopy.leadUser : accountCopy.leadGuest}</Text> : null}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.body, { paddingHorizontal: inset, paddingBottom: space.xxl }]}
        keyboardShouldPersistTaps="handled"
      >
        {!account.configured ? (
          <View style={styles.card}>
            <Text style={styles.hint}>{accountCopy.missingConfig}</Text>
            <Button label={accountCopy.openSettings} variant="secondary" onPress={() => setView('settings')} />
          </View>
        ) : account.recovery ? (
          <View style={styles.card}>
            <Text style={styles.hint}>{accountCopy.recoveryHint}</Text>
            <Text style={styles.label}>{accountCopy.newPassword}</Text>
            <Input value={password} onChangeText={setPassword} placeholder="Tu clave" secureTextEntry autoCapitalize="none" accessibilityLabel={accountCopy.newPassword} />
            {account.notice ? <Text style={styles.hint}>{account.notice}</Text> : null}
            {error ? <Text style={styles.warn}>{error}</Text> : null}
            <Button label={busy ? 'Un momento…' : accountCopy.savePassword} disabled={busy} onPress={() => void run(() => updatePassword(password))} />
          </View>
        ) : view === 'personal' ? (
          <View style={styles.card}>
            <Text style={styles.label}>{accountCopy.name}</Text>
            <Input value={name} onChangeText={setName} placeholder="Ana" autoCapitalize="words" accessibilityLabel={accountCopy.name} />
            {error ? <Text style={styles.warn}>{error}</Text> : null}
            <Button
              label={busy ? 'Un momento…' : accountCopy.save}
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  await updateDisplayName(name);
                  setView('home');
                })
              }
            />
          </View>
        ) : view === 'household' ? (
          <View style={styles.card}>
            <Text style={styles.hint}>{householdRoleLabel(account.householdRole)}</Text>
            {account.householdRole === 'owner' ? (
              <>
                <Text style={styles.label}>{accountCopy.household}</Text>
                <Input value={household} onChangeText={setHousehold} placeholder="Mi hogar" accessibilityLabel={accountCopy.household} />
                {error ? <Text style={styles.warn}>{error}</Text> : null}
                <Button
                  label={busy ? 'Un momento…' : accountCopy.save}
                  disabled={busy}
                  onPress={() =>
                    void run(async () => {
                      await updateHouseholdName(household);
                      setView('home');
                    })
                  }
                />
              </>
            ) : (
              <Text style={styles.value}>{account.householdName || 'Mi hogar'}</Text>
            )}
          </View>
        ) : view === 'security' ? (
          <View style={styles.card}>
            <Text style={styles.label}>{accountCopy.newPassword}</Text>
            <Input value={password} onChangeText={setPassword} placeholder="Tu clave" secureTextEntry autoCapitalize="none" accessibilityLabel={accountCopy.newPassword} />
            {account.notice ? <Text style={styles.hint}>{account.notice}</Text> : null}
            {error ? <Text style={styles.warn}>{error}</Text> : null}
            <Button label={busy ? 'Un momento…' : accountCopy.savePassword} disabled={busy} onPress={() => void run(() => updatePassword(password))} />
          </View>
        ) : signedIn ? (
          <>
            <View style={styles.profile}>
              <View style={styles.avatar} accessibilityLabel={`Iniciales ${accountInitials(account.displayName || '')}`}>
                <Text style={styles.avatarText}>{accountInitials(account.displayName || '')}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.profileName}>{account.displayName || 'Tu cuenta'}</Text>
                <Text style={styles.hint}>{account.email}</Text>
              </View>
              <IconButton onPress={() => setView('personal')} accessibilityLabel={accountCopy.edit} icon="settings-2" />
            </View>

            <Pressable
              onPress={() => setView('household')}
              accessibilityRole="button"
              accessibilityLabel={`${accountCopy.householdSection}: ${account.householdName || 'Mi hogar'}`}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            >
              <Text style={styles.kicker}>{accountCopy.householdSection}</Text>
              <Text style={styles.value}>{account.householdName || 'Mi hogar'}</Text>
              <Text style={styles.hint}>{householdRoleLabel(account.householdRole) || accountCopy.householdHintMember}</Text>
            </Pressable>

            <View style={styles.card}>
              <AccountRow label={accountCopy.personal} hint={accountCopy.personalHint} onPress={() => setView('personal')} />
              <AccountRow label={accountCopy.settings} hint={accountCopy.settingsHint} onPress={() => setView('settings')} />
              <AccountRow label={accountCopy.ai} hint={accountCopy.aiHint} onPress={() => setView('ai')} />
              <AccountRow label={accountCopy.security} hint={accountCopy.securityHint} onPress={() => setView('security')} last />
            </View>

            {account.notice ? <Text style={styles.warn}>{account.notice}</Text> : null}
            {error ? <Text style={styles.warn}>{error}</Text> : null}
            <Button label={accountCopy.signOut} variant="secondary" disabled={busy} onPress={() => void run(() => signOutAccount())} />
          </>
        ) : (
          <>
            <View style={styles.card}>
              <Text style={styles.hint}>{accountCopy.guestHint}</Text>
              {mode === 'up' ? (
                <>
                  <Text style={styles.label}>{accountCopy.name}</Text>
                  <Input value={name} onChangeText={setName} placeholder="Ana" autoCapitalize="words" accessibilityLabel={accountCopy.name} />
                  <Text style={styles.label}>{accountCopy.household}</Text>
                  <Input value={household} onChangeText={setHousehold} placeholder="Mi hogar" accessibilityLabel={accountCopy.household} />
                </>
              ) : null}
              <Text style={styles.label}>{accountCopy.email}</Text>
              <Input
                value={email}
                onChangeText={setEmail}
                placeholder="tom.h@example.org"
                autoCapitalize="none"
                keyboardType="email-address"
                autoCorrect={false}
                accessibilityLabel={accountCopy.email}
              />
              {mode !== 'recover' ? (
                <>
                  <Text style={styles.label}>{accountCopy.password}</Text>
                  <Input value={password} onChangeText={setPassword} placeholder="Tu clave" secureTextEntry autoCapitalize="none" accessibilityLabel={accountCopy.password} />
                </>
              ) : null}
              {account.notice ? <Text style={styles.hint}>{account.notice}</Text> : null}
              {error ? <Text style={styles.warn}>{error}</Text> : null}
              <Button
                label={busy ? 'Un momento…' : mode === 'up' ? accountCopy.signUp : mode === 'recover' ? accountCopy.sendLink : accountCopy.signIn}
                disabled={busy}
                onPress={() =>
                  void run(async () => {
                    if (mode === 'recover') await requestPasswordReset(email);
                    else if (mode === 'up') await signUpAccount({ email, password, displayName: name, householdName: household });
                    else await signInAccount(email, password);
                  })
                }
              />
              {mode === 'in' ? (
                <Button
                  label={accountCopy.forgot}
                  variant="ghost"
                  disabled={busy}
                  onPress={() => {
                    setMode('recover');
                    setError(null);
                  }}
                />
              ) : null}
              <Button
                label={mode === 'up' ? accountCopy.haveAccount : mode === 'recover' ? accountCopy.backToSignIn : accountCopy.createAccount}
                variant="ghost"
                disabled={busy}
                onPress={() => {
                  setMode(mode === 'in' ? 'up' : 'in');
                  setError(null);
                }}
              />
            </View>
            <View style={styles.card}>
              <AccountRow label={accountCopy.settings} hint={accountCopy.settingsHint} onPress={() => setView('settings')} />
              <AccountRow label={accountCopy.ai} hint={accountCopy.aiHint} onPress={() => setView('ai')} last />
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function AccountRow({
  label,
  hint,
  onPress,
  last,
}: {
  label: string;
  hint: string;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.row, !last && styles.rowLine, pressed && styles.pressed]}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      <Icon name="chevron-right" size={20} color={colors.secondary} />
    </Pressable>
  );
}

function accountError(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err || '');
  if (/invalid login credentials/i.test(msg)) return 'El correo o la clave no coinciden.';
  if (/already registered|already been registered/i.test(msg)) return 'Ese correo ya tiene una cuenta.';
  if (/email not confirmed/i.test(msg)) return 'Confirma el correo antes de entrar.';
  if (/password/i.test(msg) && /least|short|weak/i.test(msg)) return 'La clave es demasiado corta.';
  return friendlyError(err, 'No pudimos completar la solicitud. Revisa los datos.');
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.md },
  title: { ...typography.title, color: colors.title },
  lead: { ...typography.body, color: colors.secondary, marginTop: 2 },
  body: { gap: space.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.sm,
  },
  profile: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { ...typography.section, color: colors.primaryDark },
  profileName: { ...typography.section, color: colors.text },
  kicker: { ...typography.label, color: colors.secondary },
  value: { ...typography.section, color: colors.text },
  label: { ...typography.label, color: colors.text, marginTop: 4 },
  hint: { ...typography.caption, color: colors.secondary },
  warn: { ...typography.caption, color: colors.danger },
  row: { minHeight: layout.minTouchTarget, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.sm },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.border },
  rowLabel: { ...typography.body, color: colors.text },
  pressed: { opacity: 0.86 },
});
