import { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Button, IconButton, Input } from '../../../shared/ui';
import { Icon, type IconName } from '../../../shared/icons';
import { AccountArt, type AccountIconName } from '../../../shared/assets';
import { colors, layout, motion, radius, space, typography } from '../../../shared/theme';
import { navPillTop } from '../../../shared/BottomNav';
import { useReducedMotion } from '../../../shared/modalMotion';
import { friendlyError } from '../../../shared/appError';
import { askConfirm } from '../../../shared/confirm';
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

type SettingsFocus = 'budget' | 'preferences' | 'data';
type ViewId = 'home' | 'settings' | 'personal' | 'household' | 'security' | SettingsFocus;

type Props = {
  onReplayTour?: () => void;
  onReset?: () => void;
};

const SETTINGS_VIEWS: SettingsFocus[] = ['budget', 'preferences', 'data'];

export function AccountScreen({ onReplayTour, onReset }: Props) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const reduced = useReducedMotion();
  const press = (pressed: boolean) => pressed && (reduced ? styles.pressed : styles.pressedScale);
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

  async function leave() {
    const ok = await askConfirm({
      title: accountCopy.signOutTitle,
      message: accountCopy.signOutBody,
      confirmLabel: accountCopy.signOutConfirm,
      cancelLabel: accountCopy.cancel,
      icon: 'logout',
    });
    if (!ok) return;
    await run(() => signOutAccount());
    setEmail('');
  }

  if (view === 'settings' || SETTINGS_VIEWS.includes(view as SettingsFocus)) {
    return (
      <SettingsScreen
        onBack={() => setView('home')}
        onReplayTour={onReplayTour}
        onReset={onReset}
        focus={view === 'settings' ? undefined : (view as SettingsFocus)}
      />
    );
  }

  const inset = width < 360 ? layout.smallPageInset : layout.pageInset;
  const signedIn = Boolean(account.email);
  const art = compact ? 72 : 104;

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: navPillTop(insets.bottom) }]}>
      <StatusBar style="dark" />
      <View style={[styles.topBar, { paddingHorizontal: inset }]}>
        {view !== 'home' ? (
          <IconButton onPress={() => setView('home')} accessibilityLabel="Atrás" icon="chevron-left" />
        ) : null}
        <Text style={[styles.title, compact && styles.titleCompact]} accessibilityRole="header" numberOfLines={2}>
          {view === 'personal'
            ? accountCopy.personal
            : view === 'household'
              ? accountCopy.householdSection
              : view === 'security'
                ? accountCopy.security
                : accountCopy.title}
        </Text>
        {view === 'home' ? (
          <IconButton onPress={() => setView('settings')} accessibilityLabel={accountCopy.settings} icon="settings" />
        ) : null}
      </View>

      <ScrollView
        key={`${signedIn ? 'in' : 'out'}-${view}`}
        style={styles.scroll}
        contentContainerStyle={[styles.body, { paddingHorizontal: inset, paddingBottom: space.xxl }]}
        keyboardShouldPersistTaps="handled"
      >
        {!account.configured ? (
          <View style={styles.card}>
            <Text style={styles.hint}>{accountCopy.missingConfig}</Text>
            <Button label={accountCopy.openSettings} variant="secondary" onPress={() => setView('settings')} />
          </View>
        ) : account.recovery ? (
          <SecondaryArt name="security" title={accountCopy.recoveryHint}>
            <Text style={styles.label}>{accountCopy.newPassword}</Text>
            <Input value={password} onChangeText={setPassword} placeholder="Tu clave" secureTextEntry autoCapitalize="none" accessibilityLabel={accountCopy.newPassword} />
            {account.notice ? <Text style={styles.hint}>{account.notice}</Text> : null}
            {error ? <Text style={styles.warn}>{error}</Text> : null}
            <Button label={busy ? 'Un momento…' : accountCopy.savePassword} disabled={busy} onPress={() => void run(() => updatePassword(password))} />
          </SecondaryArt>
        ) : view === 'personal' ? (
          <SecondaryArt name="personal-info">
            <Text style={styles.label}>{accountCopy.name}</Text>
            <Input value={name} onChangeText={setName} placeholder="Ana" autoCapitalize="words" accessibilityLabel={accountCopy.name} multiline style={styles.wrapInput} />
            <Text style={styles.label}>{accountCopy.email}</Text>
            <Text style={styles.value} accessibilityLabel={`${accountCopy.email} ${account.email}`}>{account.email}</Text>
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
          </SecondaryArt>
        ) : view === 'household' ? (
          <SecondaryArt name="household-members" title={account.householdName || 'Mi hogar'}>
            <Text style={styles.hint}>{householdRoleLabel(account.householdRole)}</Text>
            {account.householdRole === 'owner' ? (
              <>
                <Text style={styles.label}>{accountCopy.household}</Text>
                <Input value={household} onChangeText={setHousehold} placeholder="Mi hogar" accessibilityLabel={accountCopy.household} multiline style={styles.wrapInput} />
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
              <Text style={styles.hint}>{accountCopy.householdHintMember}</Text>
            )}
          </SecondaryArt>
        ) : view === 'security' ? (
          <SecondaryArt name="security">
            <Text style={styles.label}>{accountCopy.newPassword}</Text>
            <Input value={password} onChangeText={setPassword} placeholder="Tu clave" secureTextEntry autoCapitalize="none" accessibilityLabel={accountCopy.newPassword} />
            {account.notice ? <Text style={styles.hint}>{account.notice}</Text> : null}
            {error ? <Text style={styles.warn}>{error}</Text> : null}
            <Button label={busy ? 'Un momento…' : accountCopy.savePassword} disabled={busy} onPress={() => void run(() => updatePassword(password))} />
          </SecondaryArt>
        ) : signedIn ? (
          <>
            <Pressable
              onPress={() => setView('personal')}
              accessibilityRole="button"
              accessibilityLabel={accountCopy.editProfile}
              style={({ pressed }) => [styles.profile, press(pressed)]}
            >
              <View style={styles.avatar} accessibilityLabel={`Iniciales ${accountInitials(account.displayName || '')}`}>
                <Text style={styles.avatarText}>{accountInitials(account.displayName || '')}</Text>
              </View>
              <View style={styles.profileText}>
                <Text style={styles.profileName}>{account.displayName || 'Tu cuenta'}</Text>
                <Text style={styles.hint}>{accountCopy.editProfile}</Text>
              </View>
              <Icon name="chevron-right" size={20} color={colors.secondary} />
            </Pressable>

            <Pressable
              onPress={() => setView('household')}
              accessibilityRole="button"
              accessibilityLabel={`${accountCopy.manageHousehold}: ${account.householdName || 'Mi hogar'}`}
              style={({ pressed }) => [styles.hero, press(pressed)]}
            >
              <View style={styles.heroText}>
                <Text style={styles.heroKicker}>{accountCopy.householdSection}</Text>
                <Text style={styles.heroTitle}>{account.householdName || 'Mi hogar'}</Text>
                <Text style={styles.heroMeta}>{householdRoleLabel(account.householdRole)}</Text>
                <View style={styles.heroAction}>
                  <Text style={styles.heroActionText}>{accountCopy.manageHousehold}</Text>
                  <Icon name="chevron-right" size={16} color={colors.primaryDark} />
                </View>
              </View>
              <AccountArt name="household" size={art} />
            </Pressable>

            <Group title={accountCopy.preferences}>
              <AccountRow icon="wallet" label={accountCopy.budget} reduced={reduced} onPress={() => setView('budget')} />
              <AccountRow icon="sliders-horizontal" label={accountCopy.personalization} reduced={reduced} onPress={() => setView('preferences')} last />
            </Group>

            <Group title={accountCopy.accountGroup}>
              <AccountRow icon="shield" label={accountCopy.security} reduced={reduced} onPress={() => setView('security')} />
              <AccountRow icon="refresh-cw" label={accountCopy.data} reduced={reduced} onPress={() => setView('data')} last />
            </Group>

            {account.notice ? <Text style={styles.warn}>{account.notice}</Text> : null}
            {error ? <Text style={styles.warn}>{error}</Text> : null}
            <Pressable onPress={() => void leave()} disabled={busy} accessibilityRole="button" accessibilityLabel={accountCopy.signOut} style={styles.logout}>
              <Text style={styles.logoutText}>{accountCopy.signOut}</Text>
            </Pressable>
          </>
        ) : (
          <>
            <View style={styles.guestHead}>
              <AccountArt name="profile" size={compact ? 48 : 56} />
              <Text style={[styles.lead, styles.guestLead]}>{accountCopy.leadGuest}</Text>
            </View>
            <View style={styles.card}>
              <Text style={styles.hint}>{accountCopy.guestHint}</Text>
              {mode === 'up' ? (
                <>
                  <Text style={styles.label}>{accountCopy.name}</Text>
                  <Input value={name} onChangeText={setName} placeholder="Ana" autoCapitalize="words" accessibilityLabel={accountCopy.name} multiline style={styles.wrapInput} />
                  <Text style={styles.label}>{accountCopy.household}</Text>
                  <Input value={household} onChangeText={setHousehold} placeholder="Mi hogar" accessibilityLabel={accountCopy.household} multiline style={styles.wrapInput} />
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
                <Button label={accountCopy.forgot} variant="ghost" disabled={busy} onPress={() => { setMode('recover'); setError(null); }} />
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
            <Group title={accountCopy.preferences}>
              <AccountRow icon="wallet" label={accountCopy.budget} reduced={reduced} onPress={() => setView('budget')} />
              <AccountRow icon="sliders-horizontal" label={accountCopy.personalization} reduced={reduced} onPress={() => setView('preferences')} />
              <AccountRow icon="refresh-cw" label={accountCopy.data} reduced={reduced} onPress={() => setView('data')} last />
            </Group>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function SecondaryArt({ name, title, children }: { name: AccountIconName; title?: string; children: React.ReactNode }) {
  return (
    <View style={styles.card}>
      <View style={styles.secondaryHead}>
        <AccountArt name={name} size={56} />
        {title ? <Text style={styles.secondaryTitle}>{title}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.card}>
      <Text style={styles.groupTitle}>{title}</Text>
      {children}
    </View>
  );
}

function AccountRow({
  icon,
  label,
  onPress,
  last,
  reduced,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  last?: boolean;
  reduced: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.row, !last && styles.rowLine, pressed && (reduced ? styles.pressed : styles.pressedScale)]}
    >
      <Icon name={icon} size={22} color={colors.primaryDark} />
      <Text style={styles.rowLabel} numberOfLines={2}>{label}</Text>
      <Icon name="chevron-right" size={18} color={colors.secondary} />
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
  scroll: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.sm, minHeight: layout.minTouchTarget },
  title: { ...typography.title, color: colors.title, flex: 1 },
  titleCompact: { fontSize: 22, lineHeight: 28 },
  lead: { ...typography.body, color: colors.secondary },
  guestHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  guestLead: { flex: 1, minWidth: 0 },
  body: { gap: space.md },
  wrapInput: { minHeight: layout.minTouchTarget, textAlignVertical: 'top' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: space.sm,
  },
  profile: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  profileText: { flex: 1, minWidth: 0 },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { ...typography.section, color: colors.primaryDark },
  profileName: { ...typography.section, color: colors.text },
  hero: {
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    padding: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    overflow: 'hidden',
  },
  heroText: { flex: 1, minWidth: 0, gap: 4 },
  heroKicker: { ...typography.label, color: colors.onPrimaryMuted },
  heroTitle: { ...typography.section, color: colors.onPrimary },
  heroMeta: { ...typography.caption, color: colors.onPrimaryMuted },
  heroAction: {
    alignSelf: 'flex-start',
    marginTop: space.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    minHeight: layout.minTouchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  heroActionText: { ...typography.label, color: colors.primaryDark },
  groupTitle: { ...typography.section, color: colors.title, marginBottom: 2 },
  secondaryHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  secondaryTitle: { ...typography.section, color: colors.text, flex: 1 },
  label: { ...typography.label, color: colors.text, marginTop: 4 },
  value: { ...typography.body, color: colors.text, alignSelf: 'stretch', ...(Platform.OS === 'web' ? { overflowWrap: 'anywhere' as const } : null) },
  hint: { ...typography.caption, color: colors.secondary },
  warn: { ...typography.caption, color: colors.danger },
  row: { minHeight: layout.minTouchTarget, flexDirection: 'row', alignItems: 'center', gap: space.md },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rowLabel: { ...typography.body, color: colors.text, flex: 1 },
  logout: { minHeight: layout.minTouchTarget, alignItems: 'center', justifyContent: 'center' },
  logoutText: { ...typography.label, color: colors.primaryDark, textDecorationLine: 'underline' },
  pressed: { opacity: 0.88 },
  pressedScale: { opacity: 0.92, transform: [{ scale: motion.pressScale }] },
});
