import { useCallback, useEffect, useState } from 'react';
import { FoodProfileSettings } from '../components/FoodProfileSettings';
import { VocabularySettings } from '../components/VocabularySettings';
import { AiUsageSummary } from '../components/AiUsageSummary';
import { settingsCopy as t } from '../../../shared/copy/settings';
import { Button, IconButton, Input } from '../../../shared/ui';
import { Notice } from '../../../shared/planningUi';
import { InfoModal } from '../../../shared/InfoModal';
import { syncExpiryReminders } from '../../../services/expiryReminders';
import { cancelMarketProposal } from '../../../services/marketProposal';
import { Icon } from '../../../shared/icons';
import { AccountArt, Illustration } from '../../../shared/assets';
import { accountCopy } from '../../../shared/copy/account';
import { uiCopy } from '../../../shared/uiCopy';
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  Switch,
  Platform,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors, radius, space, card, fonts, layout, typography } from '../../../shared/theme';
import { showAlert } from '../../../shared/alerts';
import { askConfirm } from '../../../shared/confirm';
import { FeedbackIcon } from '../../../shared/feedback';
import { navPillTop } from '../../../shared/BottomNav';
import {
  AI_PROVIDERS,
  isImageGenerationModel,
  effectiveProvider,
  listAiModels,
  maskKey,
  providerMeta,
  testAiConnection,
  type AiProviderId,
  type AiSettings,
} from '../../../services/aiSettings';
import {
  getAiSettings,
  getState,
  getCustomCategories,
  addCustomCategory,
  deleteAppData,
  removeCustomCategory,
  getShopProfile,
  setShopProfile,
  subscribe,
  updateAiSettings,
  updateSettings,
} from '../../../services/store';
import { pendingSyncTrips, syncAllPendingToDelfos } from '../../../services/syncDelfos';
import { featureEnabled } from '../../../shared/featureFlags';
import {
  pickBackupFileWeb,
  restoreBackupFromText,
  shareOrDownloadBackup,
} from '../../../services/backup';
import { ProfilePicker } from '../../../shared/ProfilePicker';
import type { ShopProfileId } from '../../../domain/shopProfiles';
import { friendlyError } from '../../../shared/appError';

const CAT_EMOJIS = ['🧺', '🏷️', '🏠', '🐶', '💊', '🧸', '🔧', '🎁', '☕', '🌶️'];

type Props = {
  onBack?: () => void;
  onReplayTour?: () => void;
  onReset?: () => void;
  focus?: 'budget' | 'preferences' | 'data';
};

export function SettingsScreen({ onBack, onReplayTour, onReset, focus }: Props) {
  const insets = useSafeAreaInsets();
  const [budget, setBudget] = useState(String(getState().settings.budgetDefault || 200000));
  const [monthlyBudget, setMonthlyBudget] = useState(String(getState().settings.monthlyBudget || ''));
  const [delfosUrl, setDelfosUrl] = useState(getState().settings.delfosApiBase || '');
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [ai, setAi] = useState<AiSettings>(getAiSettings());
  const [models, setModels] = useState<string[]>([]);
  const [modelSource, setModelSource] = useState('');
  const [modelError, setModelError] = useState<string | null>(null);
  const [loadingModels, setLoadingModels] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [customCats, setCustomCats] = useState(getCustomCategories());
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatEmoji, setNewCatEmoji] = useState('🧺');
  const [shopProfile, setShopProfileState] = useState(getShopProfile());
  const [backupPaste, setBackupPaste] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [backupError, setBackupError] = useState(false);
  const [testError, setTestError] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleteScope, setDeleteScope] = useState<'markets' | 'all' | null>(null);
  const [deleting, setDeleting] = useState<'markets' | 'all' | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const inset = width < layout.smallScreen ? layout.smallPageInset : layout.pageInset;

  useEffect(
    () =>
      subscribe(() => {
        setAi(getAiSettings());
        setPendingCount(pendingSyncTrips().length);
        setCustomCats(getCustomCategories());
        setShopProfileState(getShopProfile());
      }),
    [],
  );

  useEffect(() => {
    setPendingCount(pendingSyncTrips().length);
  }, []);

  const showToast = useCallback((msg: string) => {
    showAlert(msg);
  }, []);

  const refreshModels = useCallback(async (cfg: AiSettings) => {
    setLoadingModels(true);
    setModelError(null);
    try {
      const res = await listAiModels(cfg);
      setModels(res.models);
      setModelSource(res.source);
      setModelError(res.error ? friendlyError(res.error, t.modelsError) : null);
    } finally {
      setLoadingModels(false);
    }
  }, []);

  useEffect(() => {
    void refreshModels(ai);
  }, [ai.provider, ai.cloud_enabled, ai.base_url, refreshModels]);

  function patchAi(partial: Partial<AiSettings>) {
    setAi((prev) => ({ ...prev, ...partial }));
    setTestMsg(null);
  }

  function onProvider(id: AiProviderId) {
    const meta = providerMeta(id);
    patchAi({
      provider: id,
      text_model: meta.suggested_text_model,
      vision_model: meta.suggested_vision_model,
      base_url: meta.default_base_url,
    });
  }

  async function save() {
    setSaving(true);
    setSaveError(null);
    try {
      const budgetN = Number(String(budget).replace(/\D/g, '')) || 200000;
      const monthlyN = Number(String(monthlyBudget).replace(/\D/g, '')) || 0;
      await updateSettings({
        budgetDefault: budgetN,
        monthlyBudget: monthlyN,
        delfosApiBase: delfosUrl.trim(),
      });
      await updateAiSettings(ai);
      showToast(t.saved);
    } catch (e: unknown) {
      setSaveError(friendlyError(e, t.saveError));
    } finally {
      setSaving(false);
    }
  }

  async function test() {
    setTesting(true);
    setTestMsg(null);
    try {
      const res = await testAiConnection(ai);
      setTestError(!res.ok);
      setTestMsg(
        res.ok
          ? t.connected(providerMeta(res.provider).label)
          : `${t.connectError} ${friendlyError(res.error, t.connectHint)}`,
      );
    } finally {
      setTesting(false);
    }
  }

  async function syncPending() {
    const url = delfosUrl.trim() || getState().settings.delfosApiBase || '';
    if (!url) {
      setSyncMsg(t.syncMissing);
      return;
    }
    setSyncing(true);
    setSyncMsg(null);
    try {
      await updateSettings({ delfosApiBase: url });
      const res = await syncAllPendingToDelfos(getState().settings);
      setPendingCount(pendingSyncTrips().length);
      if (res.total === 0) setSyncMsg(t.syncNone);
      else if (res.fail === 0)
        setSyncMsg(t.syncOk(res.ok));
      else setSyncMsg(t.syncPartial(res.ok, res.fail));
    } catch (e: unknown) {
      setSyncMsg(friendlyError(e, t.syncError));
    } finally {
      setSyncing(false);
    }
  }

  async function confirmDelete() {
    if (!deleteScope || deleting) return;
    const scope = deleteScope;
    setDeleteScope(null);
    setDeleting(scope);
    setDeleteError(null);
    try {
      if (scope === 'all') cancelMarketProposal();
      await syncExpiryReminders();
      await deleteAppData(scope);
    } catch {
      setDeleteError(t.deleteError);
      setDeleting(null);
      return;
    }
    const reminders = await syncExpiryReminders();
    setDeleting(null);
    if (reminders === 'error') showAlert(t.deleteReminderError, 'warn');
    else showAlert(scope === 'all' ? t.deleteAllDone : t.deleteMarketsDone, 'info', 'delete');
    if (scope === 'all') onReset?.();
  }

  const deleteBusy = deleting !== null || saving || backupBusy || syncing;
  const eff = effectiveProvider(ai);
  const meta = providerMeta(eff);
  const showAll = !focus;
  const showBudget = showAll || focus === 'budget';
  const showPreferences = showAll || focus === 'preferences';
  const showData = showAll || focus === 'data';
  const showAi = showAll;
  const focusTitle =
    focus === 'budget' ? accountCopy.budget
      : focus === 'preferences' ? accountCopy.personalization
        : focus === 'data' ? accountCopy.data
          : t.title;

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8, paddingBottom: navPillTop(insets.bottom) }]}>
      <StatusBar style="dark" />
      <View style={[styles.topBar, { paddingHorizontal: inset }]}>
        {onBack ? <IconButton onPress={onBack} accessibilityLabel={t.back} icon="chevron-left" /> : null}
        {focus === 'budget' ? <Illustration name="presupuesto" size={40} /> : null}
        {focus === 'preferences' ? <AccountArt name="preferences" size={40} /> : null}
        {focus === 'data' ? <AccountArt name="device-sync" size={40} /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.title, width < 360 && styles.titleCompact]} accessibilityRole="header" numberOfLines={2}>{focusTitle}</Text>
          {showAll ? <Text style={styles.lead}>{t.lead}</Text> : null}
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.body, { paddingHorizontal: inset, paddingBottom: space.xxl }]}
        keyboardShouldPersistTaps="handled"
      >
        {showAll ? (
          <>
            <Text style={[styles.section, { marginTop: 0 }]} accessibilityRole="header">{t.tour}</Text>
            <View style={styles.card}>
              <Text style={styles.hint}>{t.tourHint}</Text>
              <Button label={t.tourAction} accessibilityLabel={t.tourLabel} variant="secondary" wrap onPress={() => onReplayTour?.()} />
            </View>
          </>
        ) : null}

        {showBudget ? (
          <>
        {showAll ? (
        <Text
          style={styles.section}
          accessibilityRole="header"
        >
          {t.market}
        </Text>
        ) : null}
        <View style={styles.card}>
          <Text style={styles.label}>{t.budget}</Text>
          <Input
            style={styles.input}
            value={budget ? Number(budget).toLocaleString('es-CO') : ''}
            accessibilityLabel={t.budget}
            onChangeText={(t) => setBudget(t.replace(/[^\d]/g, ''))}
            keyboardType="number-pad"
            placeholder="200.000"
          />
          <Text style={styles.hintSmall}>{t.budgetHint}</Text>
          <Text style={[styles.label, styles.nextLabel]}>{t.monthlyBudget}</Text>
          <Input
            style={styles.input}
            value={monthlyBudget ? Number(monthlyBudget).toLocaleString('es-CO') : ''}
            accessibilityLabel={t.monthlyBudget}
            onChangeText={(t) => setMonthlyBudget(t.replace(/[^\d]/g, ''))}
            keyboardType="number-pad"
            placeholder="150.000"
          />
          <Text style={styles.hintSmall}>{t.monthlyHint}</Text>
          <Text style={styles.hintSmall}>{t.localData}</Text>
          {featureEnabled('delfosSync') ? (
            <>
              <Text style={[styles.label, styles.nextLabel]}>{t.delfos}</Text>
              <Input
                style={styles.input}
                value={delfosUrl}
            accessibilityLabel={t.delfos}
                onChangeText={setDelfosUrl}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="https://tu-delfos:5000"
                  />
              <Text style={styles.hintSmall}>{t.delfosHint}</Text>
              <Button
                label={t.sync(pendingCount)}
                accessibilityLabel={t.syncLabel}
                variant="secondary"
                wrap
                onPress={() => void syncPending()}
                disabled={syncing}
                loading={syncing}
              />
              {syncMsg ? <Text style={styles.hintSmall} accessibilityLiveRegion="polite">{syncMsg}</Text> : null}
            </>
          ) : null}
        </View>
          </>
        ) : null}

        {showPreferences ? (
          <>
        <FoodProfileSettings />
        <VocabularySettings />

        <Text
          style={styles.section}
          accessibilityRole="header"
        >
          {uiCopy.planning.suggestionStyle}
        </Text>
        <View style={styles.card}>
          <Text style={styles.hintSmall}>{t.styleHint}</Text>
          <ProfilePicker
            value={shopProfile}
            onChange={(id: ShopProfileId) => {
              setShopProfileState(id);
              void setShopProfile(id)
                .then(() => showToast(t.styleSaved))
                .catch((e: unknown) => {
                  setShopProfileState(getShopProfile());
                  showAlert(friendlyError(e, t.profileStyleError), 'error');
                });
            }}
          />
        </View>
          </>
        ) : null}

        {showData ? (
          <>
        <Text
          style={[styles.section, showAll ? null : { marginTop: 0 }]}
          accessibilityRole="header"
        >
          {t.backup}
        </Text>
        <View style={styles.card}>
          <Text style={styles.hintSmall}>{t.backupHint}</Text>
          <Button
            label={t.exportBackup}
            accessibilityLabel={t.exportBackup}
            variant="secondary"
            wrap
            onPress={() => {
              void (async () => {
                setBackupBusy(true);
                setBackupError(false);
                setBackupMsg(null);
                try {
                  const res = await shareOrDownloadBackup();
                  setBackupMsg(
                    res.mode === 'download'
                      ? t.downloaded(res.name)
                      : t.shared(res.name),
                  );
                } catch (e: unknown) {
                  setBackupError(true);
                  setBackupMsg(friendlyError(e, t.exportError));
                } finally {
                  setBackupBusy(false);
                }
              })();
            }}
            disabled={backupBusy}
          />

          {Platform.OS === 'web' ? (
            <Button
              label={t.restoreFile}
              accessibilityLabel={t.restoreFileLabel}
              variant="secondary"
              wrap
              onPress={() => {
                void (async () => {
                  setBackupBusy(true);
                  setBackupError(false);
                  setBackupMsg(null);
                  try {
                    const text = await pickBackupFileWeb();
                    const ok = await askConfirm({
                      title: t.restoreTitle,
                      message: t.restoreConfirm,
                      confirmLabel: t.confirmRestore,
                      cancelLabel: t.cancelRestore,
                      destructive: true,
                      icon: 'backup',
                    });
                    if (!ok) return;
                    await restoreBackupFromText(text);
                    setBackupMsg(t.restored);
                    showAlert(t.restoredToast, 'info', 'backup');
                  } catch (e: unknown) {
                      setBackupError(true);
                    setBackupMsg(friendlyError(e, t.restoreFileError));
                  } finally {
                    setBackupBusy(false);
                  }
                })();
              }}
              disabled={backupBusy}
            />
          ) : null}

          <Text style={[styles.label, styles.nextLabel]}>{t.pasteBackup}</Text>
          <Input
            style={[styles.input, styles.backupInput]}
            value={backupPaste}
            accessibilityLabel={t.pasteBackup}
            onChangeText={setBackupPaste}
            multiline
            placeholder={t.pastePlaceholder}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Button
            label={t.restorePaste}
            accessibilityLabel={t.restorePasteLabel}
            variant="secondary"
            wrap
            onPress={() => {
              const go = async () => {
                setBackupBusy(true);
                setBackupError(false);
                setBackupMsg(null);
                try {
                  await restoreBackupFromText(backupPaste);
                  setBackupPaste('');
                  setBackupMsg(t.restored);
                  showAlert(t.restoredToast, 'info', 'backup');
                } catch (e: unknown) {
                  setBackupError(true);
                  setBackupMsg(friendlyError(e, t.restoreTextError));
                } finally {
                  setBackupBusy(false);
                }
              };
              void askConfirm({
                title: t.restoreTitle,
                message: Platform.OS === 'web' ? t.restoreConfirm : t.restoreNative,
                confirmLabel: t.confirmRestore,
                cancelLabel: t.cancelRestore,
                destructive: true,
                icon: 'backup',
              }).then((ok) => {
                if (ok) void go();
              });
            }}
            disabled={backupBusy || !backupPaste.trim()}
          />
          {backupMsg ? <Notice text={backupMsg} tone={backupError ? 'error' : 'info'} /> : null}
        </View>
          </>
        ) : null}

        {showAll ? (
          <>
        <Text style={styles.section} accessibilityRole="header">{t.categories}</Text>
        <View style={styles.card}>
          <Text style={styles.hintSmall}>{t.categoriesHint}</Text>
          <Text style={styles.label}>{t.categoryEmoji}</Text>
          <View style={styles.emojiRow}>
            {CAT_EMOJIS.map((e) => (
              <Pressable
                key={e}
                onPress={() => setNewCatEmoji(e)}
                accessibilityRole="radio"
                accessibilityLabel={t.categoryEmojiLabel(e)}
                accessibilityState={{ checked: newCatEmoji === e }}
                aria-checked={newCatEmoji === e}
                style={({ pressed }) => [styles.emojiChip, newCatEmoji === e && styles.emojiChipOn, pressed && { opacity: 0.7 }]}
              >
                <Text style={{ fontSize: 20 }}>{e}</Text>
                {newCatEmoji === e ? (
                  <View style={styles.emojiCheck} aria-hidden>
                    <Icon name="check" size={10} color={colors.onPrimary} strokeWidth={3} />
                  </View>
                ) : null}
              </Pressable>
            ))}
          </View>
          <Text style={styles.label}>{t.categoryName}</Text>
          <Input
            style={styles.input}
            value={newCatLabel}
            accessibilityLabel={t.categoryName}
            onChangeText={setNewCatLabel}
            placeholder={t.categoryName}
          />
          <Button
            label={t.createCategory}
            variant="secondary"
            icon="plus"
            wrap
            onPress={() => {
              void (async () => {
                try {
                  await addCustomCategory({ label: newCatLabel, emoji: newCatEmoji });
                  setNewCatLabel('');
                  showToast(t.categorySaved);
                } catch (e: unknown) {
                  showAlert(friendlyError(e, t.categoryError), 'error');
                }
              })();
            }}
          />
          {customCats.length === 0 ? (
            <Text style={[styles.hintSmall, styles.divider]}>{t.noCategories}</Text>
          ) : (
            customCats.map((c) => (
              <View key={c.id} style={styles.catRow}>
                <Text style={styles.catLabel}>
                  {c.emoji}  {c.label}
                </Text>
                <Button
                  label={t.remove}
                  accessibilityLabel={t.removeCategory(c.label)}
                  variant="ghost"
                  onPress={() => {
                    void removeCustomCategory(c.id).catch((e: unknown) => {
                      showAlert(friendlyError(e, t.categoryRemoveError), 'error');
                    });
                  }}
                />
              </View>
            ))
          )}
        </View>
          </>
        ) : null}

        {showAi ? (
          <>
        {showAll ? (
          <View style={styles.aiHead}>
            <FeedbackIcon name="ai-assistant" size="alert" />
            <Text style={[styles.section, styles.aiTitle]} accessibilityRole="header">{t.ai}</Text>
          </View>
        ) : null}
        <View style={styles.card}>
          <Text style={styles.hint}>{t.aiHint}</Text>
          <Pressable
            style={styles.rowBetween}
            accessibilityRole="switch"
            accessibilityLabel={t.cloud}
            accessibilityState={{ checked: ai.cloud_enabled }}
            aria-checked={ai.cloud_enabled}
            onPress={() => patchAi({ cloud_enabled: !ai.cloud_enabled })}
            onKeyDown={(e) => {
              if (Platform.OS === 'web' && e.nativeEvent?.key === ' ') {
                e.preventDefault();
                patchAi({ cloud_enabled: !ai.cloud_enabled });
              }
            }}
          >
            <View style={{ flex: 1, minWidth: 0, gap: space.xs }}>
              <Text style={[styles.label, { marginBottom: 0 }]}>{t.cloud}</Text>
              <Text style={styles.hintSmall}>{t.cloudHint}</Text>
            </View>
            <View style={styles.switch} pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Switch
                focusable={false}
                tabIndex={-1}
                accessibilityLabel={t.cloud}
                value={ai.cloud_enabled}
                onValueChange={(v) => patchAi({ cloud_enabled: v })}
                trackColor={{ true: colors.primary, false: colors.controlBorder }}
                thumbColor={colors.surface}
              />
            </View>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>{t.provider}</Text>
          <View style={styles.providerRow}>
            {AI_PROVIDERS.map((p) => {
              const on = ai.provider === p.id;
              const disabled = !ai.cloud_enabled && p.id !== 'local';
              return (
                <Pressable
                  key={p.id}
                  disabled={disabled}
                  onPress={() => onProvider(p.id)}
                  accessibilityRole="radio"
                  accessibilityLabel={p.label}
                  accessibilityState={{ checked: on, disabled }}
                  aria-checked={on}
                  style={({ pressed }) => [
                    styles.providerChip,
                    on && styles.providerChipOn,
                    disabled && styles.disabled,
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <Text style={[styles.providerTxt, on && styles.providerTxtOn, disabled && { color: colors.disabledText }]}>{p.label}</Text>
                  {on ? <Icon name="check" size={20} color={disabled ? colors.disabledText : colors.onPrimary} /> : null}
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.hintSmall}>{t.currentProvider(providerMeta(eff).label)}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>{t.textModel}</Text>
          <Input
            style={styles.input}
            value={ai.text_model}
            accessibilityLabel={t.textModel}
            onChangeText={(t) => patchAi({ text_model: t })}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={meta.suggested_text_model}
          />
          <Text style={[styles.label, styles.nextLabel]}>{t.visionModel}</Text>
          <Input
            style={styles.input}
            value={ai.vision_model}
            accessibilityLabel={t.visionModel}
            onChangeText={(t) => patchAi({ vision_model: t })}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={meta.suggested_vision_model}
          />
          {isImageGenerationModel(ai.vision_model) ? (
            <Notice tone="warn" text={t.imageGenerationWarning(ai.vision_model)} />
          ) : ai.provider === 'gemini' ? (
            <Text style={styles.hintSmall}>{t.visionSuggestion(meta.suggested_vision_model)}</Text>
          ) : null}
          <Text style={[styles.label, styles.nextLabel]}>{t.serviceUrl}</Text>
          <Input
            style={styles.input}
            value={ai.base_url}
            accessibilityLabel={t.serviceUrl}
            onChangeText={(t) => patchAi({ base_url: t })}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={meta.default_base_url}
          />
          {meta.needs_key && (
            <>
              <Text style={[styles.label, styles.nextLabel]}>{t.apiKey}</Text>
              <Input
                style={styles.input}
                value={ai.api_key}
                accessibilityLabel={t.apiKey}
                onChangeText={(t) => patchAi({ api_key: t })}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                placeholder={ai.api_key ? maskKey(ai.api_key) : t.apiKeyPlaceholder}
              />
              <Text style={styles.hintSmall}>{t.apiKeyHint}</Text>
            </>
          )}
        </View>

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={[styles.label, { flex: 1, marginBottom: 0 }]}>{t.models}</Text>
            <Button label={t.refresh} accessibilityLabel={t.refreshLabel} variant="ghost" onPress={() => void refreshModels(ai)} disabled={loadingModels} />
          </View>
          {modelError ? <Notice text={modelError} tone="error" /> : null}
          <Text style={styles.hintSmall}>{t.source(modelSource)}</Text>
          {loadingModels ? (
            <View style={styles.loading} accessibilityLiveRegion="polite">
              <FeedbackIcon name="processing" size="alert" />
              <ActivityIndicator color={colors.primary} />
              <Text style={styles.hintSmall}>{t.loadingModels}</Text>
            </View>
          ) : (
            <View style={styles.modelList}>
              {(models.length ? models : [meta.suggested_text_model]).slice(0, 12).map((m) => (
                <Pressable
                  key={m}
                  accessibilityRole="radio"
                  accessibilityLabel={m}
                  accessibilityState={{ checked: ai.text_model === m }}
                  aria-checked={ai.text_model === m}
                  style={({ pressed }) => [styles.modelChip, ai.text_model === m && styles.modelChipOn, pressed && { opacity: 0.7 }]}
                  onPress={() => patchAi({ text_model: m })}
                >
                  {ai.text_model === m ? <Icon name="check" size={16} color={colors.primaryDark} /> : null}
                  <Text style={[styles.modelTxt, ai.text_model === m && styles.modelTxtOn]}>
                    {m}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.hint}>{t.saveHint}</Text>
          {testMsg ? <Notice text={testMsg} tone={testError ? 'error' : 'info'} /> : null}
          {saveError ? <Notice text={saveError} tone="error" /> : null}
          <View style={styles.actions}>
            <Button label={testing ? t.testing : t.test} variant="secondary" wrap style={{ flex: 1 }} onPress={() => void test()} disabled={testing} />
            <Button label={saving ? t.saving : t.save} wrap style={{ flex: 1 }} onPress={() => void save()} disabled={saving} />
          </View>
        </View>

        <AiUsageSummary />
          </>
        ) : null}

        {focus === 'budget' ? (
          <View style={styles.card}>
            {saveError ? <Notice text={saveError} tone="error" /> : null}
            <Button label={saving ? t.saving : t.save} wrap onPress={() => void save()} disabled={saving} />
          </View>
        ) : null}

        {showData ? (
          <>
        <Text style={[styles.section, { color: colors.errorText }]} accessibilityRole="header">{t.dangerTitle}</Text>
        <View style={styles.card}>
          <Text style={styles.hintSmall}>{t.dangerHint}</Text>
          <Text style={styles.hintSmall}>{t.deleteMarketsHint}</Text>
          <Button
            label={t.deleteMarkets}
            variant="danger"
            icon="trash"
            wrap
            loading={deleting === 'markets'}
            disabled={deleteBusy}
            onPress={() => { setDeleteError(null); setDeleteScope('markets'); }}
          />
          <Text style={[styles.hintSmall, styles.divider]}>{t.deleteAllHint}</Text>
          <Button
            label={t.deleteAll}
            variant="danger"
            icon="trash"
            wrap
            loading={deleting === 'all'}
            disabled={deleteBusy}
            onPress={() => { setDeleteError(null); setDeleteScope('all'); }}
          />
          {deleteError ? <Notice text={deleteError} tone="error" /> : null}
        </View>
          </>
        ) : null}
      </ScrollView>

      <InfoModal
        visible={deleteScope !== null}
        title={deleteScope === 'all' ? t.deleteAllTitle : t.deleteMarketsTitle}
        body={`${deleteScope === 'all' ? t.deleteAllHint : t.deleteMarketsHint} ${t.deleteFinal}`}
        confirmLabel={deleteScope === 'all' ? t.deleteAllConfirm : t.deleteMarketsConfirm}
        cancelLabel={t.deleteCancel}
        destructive
        icon="delete"
        onClose={() => setDeleteScope(null)}
        onConfirm={() => void confirmDelete()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { flex: 1 },
  aiHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.md },
  aiTitle: { marginTop: 0, flex: 1 },
  topBar: {
    width: '100%',
    maxWidth: layout.contentMaxWidth,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginBottom: space.lg,
  },
  title: { ...typography.title },
  titleCompact: { fontSize: 22, lineHeight: 28 },
  lead: { ...typography.body, color: colors.secondary, marginTop: space.xs },
  body: { width: '100%', maxWidth: layout.contentMaxWidth, alignSelf: 'center', gap: space.md },
  section: {
    ...typography.section,
    marginTop: space.md,
  },
  hint: { ...typography.body, fontSize: 14, lineHeight: 20, color: colors.secondary },
  hintSmall: { ...typography.caption, fontSize: 13, lineHeight: 19 },
  emojiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  emojiChip: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emojiChipOn: {
    borderColor: colors.primary,
    borderWidth: 2,
    backgroundColor: colors.primarySoft,
  },
  emojiCheck: {
    position: 'absolute',
    right: 1,
    bottom: 1,
    width: 14,
    height: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  catLabel: { ...typography.body, fontFamily: fonts.semibold, flex: 1, minWidth: 0 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: space.md },
  backupInput: {
    minHeight: 112,
    textAlignVertical: 'top',
  },
  card: {
    ...card(),
    padding: space.lg,
    gap: space.md,
    minWidth: 0,
  },
  label: { ...typography.label, fontSize: 14, lineHeight: 20, color: colors.text, marginBottom: -space.xs },
  nextLabel: { marginTop: space.xs },
  input: { minHeight: 48, width: '100%' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  switch: { minWidth: 52, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  providerRow: { gap: space.sm },
  providerChip: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  providerChipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  providerTxt: { ...typography.body, fontSize: 14, lineHeight: 20, fontFamily: fonts.semibold, flex: 1 },
  providerTxtOn: { color: colors.onPrimary },
  disabled: { backgroundColor: colors.disabledSurface, borderColor: colors.disabledSurface },
  loading: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  modelList: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  modelChip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    maxWidth: '100%',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  modelChipOn: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  modelTxt: { ...typography.label, color: colors.text, flexShrink: 1 },
  modelTxtOn: { color: colors.primaryDark, fontFamily: fonts.bold },
  actions: { flexDirection: 'row', gap: space.sm },
});
