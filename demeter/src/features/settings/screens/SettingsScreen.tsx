import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  Switch,
  ActivityIndicator,
  Platform,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors, radius, space, field, type, card } from '../../../shared/theme';
import { contentBottomPad } from '../../../shared/BottomNav';
import {
  AI_PROVIDERS,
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
import { ProfilePicker } from '../../mercado/components/ProfilePicker';
import type { ShopProfileId } from '../../../domain/shopProfiles';
import { friendlyError } from '../../../shared/appError';

const CAT_EMOJIS = ['🧺', '🏷️', '🏠', '🐶', '💊', '🧸', '🔧', '🎁', '☕', '🌶️'];

type Props = {
  onBack?: () => void;
  onReplayTour?: () => void;
};

export function SettingsScreen({ onBack, onReplayTour }: Props) {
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
  const [toast, setToast] = useState<string | null>(null);
  const [customCats, setCustomCats] = useState(getCustomCategories());
  const [newCatLabel, setNewCatLabel] = useState('');
  const [newCatEmoji, setNewCatEmoji] = useState('🧺');
  const [shopProfile, setShopProfileState] = useState(getShopProfile());
  const [backupPaste, setBackupPaste] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);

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
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  }, []);

  const refreshModels = useCallback(async (cfg: AiSettings) => {
    setLoadingModels(true);
    setModelError(null);
    try {
      const res = await listAiModels(cfg);
      setModels(res.models);
      setModelSource(res.source);
      setModelError(res.error ? friendlyError(res.error, 'No salieron modelos esta vez') : null);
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
    try {
      const budgetN = Number(String(budget).replace(/\D/g, '')) || 200000;
      const monthlyN = Number(String(monthlyBudget).replace(/\D/g, '')) || 0;
      await updateSettings({
        budgetDefault: budgetN,
        monthlyBudget: monthlyN,
        delfosApiBase: delfosUrl.trim(),
      });
      await updateAiSettings(ai);
      showToast('Quedó guardado');
    } finally {
      setSaving(false);
    }
  }

  async function test() {
    setTesting(true);
    setTestMsg(null);
    try {
      const res = await testAiConnection(ai);
      setTestMsg(
        res.ok
          ? `OK · ${res.detail || res.provider}`
          : `No conectó · ${friendlyError(res.error, 'Revisa URL o API key')}`,
      );
    } finally {
      setTesting(false);
    }
  }

  async function syncPending() {
    const url = delfosUrl.trim() || getState().settings.delfosApiBase || '';
    if (!url) {
      setSyncMsg('Pon la URL de Delfos arriba y guarda primero');
      return;
    }
    setSyncing(true);
    setSyncMsg(null);
    try {
      await updateSettings({ delfosApiBase: url });
      const res = await syncAllPendingToDelfos(getState().settings);
      setPendingCount(pendingSyncTrips().length);
      if (res.total === 0) setSyncMsg('Nada pendiente · estás al día');
      else if (res.fail === 0)
        setSyncMsg(`¡Listo! ${res.ok} mercado${res.ok === 1 ? '' : 's'} en Delfos`);
      else setSyncMsg(`${res.ok} bien · ${res.fail} se trabaron`);
    } catch (e: unknown) {
      setSyncMsg(friendlyError(e, 'No pudimos hablar con Delfos ahora'));
    } finally {
      setSyncing(false);
    }
  }

  const eff = effectiveProvider(ai);
  const meta = providerMeta(eff);

  return (
    <View style={[styles.root, { paddingTop: insets.top + 8 }]}>
      <StatusBar style="dark" />
      <View style={styles.topBar}>
        {onBack ? (
          <Pressable
            onPress={onBack}
            hitSlop={10}
            style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.7 }]}
            accessibilityLabel="Atrás"
            accessibilityRole="button"
          >
            <Text style={styles.backTxt}>‹</Text>
          </Pressable>
        ) : (
          <View style={{ width: 40 }} />
        )}
        <Text style={styles.title}>Ajustes</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: contentBottomPad(insets.bottom, 32) }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.section}>Tour</Text>
        <View style={styles.card}>
          <Text style={styles.hint}>
            Un paseo corto por MercApp: carrito, recetas, historial y gadgets.
          </Text>
          <Pressable
            onPress={() => onReplayTour?.()}
            style={({ pressed }) => [styles.tourBtn, pressed && styles.tourBtnPressed]}
            accessibilityLabel="Ver tour de MercApp otra vez"
          >
            <Text style={styles.tourBtnTxt}>Ver el tour otra vez</Text>
          </Pressable>
        </View>

        <Text style={styles.section}>Mercado</Text>
        <View style={styles.card}>
          <Text style={styles.label}>Presupuesto por defecto (COP)</Text>
          <TextInput
            style={styles.input}
            value={budget}
            onChangeText={(t) => setBudget(t.replace(/[^\d]/g, ''))}
            keyboardType="number-pad"
            placeholder="200000"
            placeholderTextColor={colors.muted}
          />
          <Text style={styles.hintSmall}>
            Tope de una compra. El presupuesto del mes va aparte.
          </Text>
          <Text style={[styles.label, { marginTop: 14 }]}>Presupuesto mensual (COP)</Text>
          <TextInput
            style={styles.input}
            value={monthlyBudget}
            onChangeText={(t) => setMonthlyBudget(t.replace(/[^\d]/g, ''))}
            keyboardType="number-pad"
            placeholder="150000"
            placeholderTextColor={colors.muted}
          />
          <Text style={styles.hintSmall}>
            Los mercados viven en tu teléfono. El OCR de factura es opcional y aparte.
          </Text>
          {featureEnabled('delfosSync') ? (
            <>
              <Text style={[styles.label, { marginTop: 14 }]}>URL de Delfos (sync)</Text>
              <TextInput
                style={styles.input}
                value={delfosUrl}
                onChangeText={setDelfosUrl}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="https://tu-delfos:5000"
                placeholderTextColor={colors.muted}
              />
              <Text style={styles.hintSmall}>
                Puedes acumular meses y mandar el lote a Delfos cuando quieras.
              </Text>
              <Pressable
                disabled={syncing}
                onPress={() => void syncPending()}
                style={({ pressed }) => [styles.syncBtn, pressed && { opacity: 0.9 }]}
                accessibilityRole="button"
                accessibilityLabel="Enviar mercados pendientes a Delfos"
              >
                {syncing ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <Text style={styles.syncBtnTxt}>
                    {pendingCount > 0
                      ? `Enviar a Delfos · ${pendingCount}`
                      : 'Enviar a Delfos'}
                  </Text>
                )}
              </Pressable>
              {syncMsg ? <Text style={styles.hintSmall}>{syncMsg}</Text> : null}
            </>
          ) : null}
        </View>

        <Text style={styles.section}>Perfil de mercado</Text>
        <View style={styles.card}>
          <Text style={styles.hintSmall}>
            Marca el mood del mercado: tips y recetas se alinean. También lo cambias en el home.
          </Text>
          <ProfilePicker
            value={shopProfile}
            onChange={(id: ShopProfileId) => {
              setShopProfileState(id);
              void setShopProfile(id).then(() => showToast('Mood guardado'));
            }}
          />
        </View>

        <Text style={styles.section}>Backup</Text>
        <View style={styles.card}>
          <Text style={styles.hintSmall}>
            Saca una copia de seguridad (mercados, productos, ajustes, perfil). Luego la
            recuperas aquí o en otro dispositivo.
          </Text>
          <Pressable
            disabled={backupBusy}
            onPress={() => {
              void (async () => {
                setBackupBusy(true);
                setBackupMsg(null);
                try {
                  const res = await shareOrDownloadBackup();
                  setBackupMsg(
                    res.mode === 'download'
                      ? `Descargado · ${res.name}`
                      : `Listo para compartir · ${res.name}`,
                  );
                } catch (e: unknown) {
                  setBackupMsg(friendlyError(e, 'No pudimos exportar el backup'));
                } finally {
                  setBackupBusy(false);
                }
              })();
            }}
            style={({ pressed }) => [styles.syncBtn, pressed && { opacity: 0.9 }]}
            accessibilityRole="button"
            accessibilityLabel="Exportar backup"
          >
            {backupBusy ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <Text style={styles.syncBtnTxt}>Sacar backup</Text>
            )}
          </Pressable>

          {Platform.OS === 'web' ? (
            <Pressable
              disabled={backupBusy}
              onPress={() => {
                void (async () => {
                  setBackupBusy(true);
                  setBackupMsg(null);
                  try {
                    const text = await pickBackupFileWeb();
                    const ok =
                      typeof window === 'undefined' ||
                      window.confirm('Esto reemplaza mercados y ajustes. ¿Restaurar?');
                    if (!ok) return;
                    await restoreBackupFromText(text);
                    setBackupMsg('Backup restaurado · bienvenido de vuelta');
                    showToast('Datos recuperados');
                  } catch (e: unknown) {
                    setBackupMsg(friendlyError(e, 'No pudimos importar ese archivo'));
                  } finally {
                    setBackupBusy(false);
                  }
                })();
              }}
              style={({ pressed }) => [
                styles.syncBtn,
                { marginTop: 10 },
                pressed && { opacity: 0.9 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Importar backup desde archivo"
            >
              <Text style={styles.syncBtnTxt}>Traer desde archivo</Text>
            </Pressable>
          ) : null}

          <Text style={[styles.label, { marginTop: 14 }]}>Pegar JSON de backup</Text>
          <TextInput
            style={[styles.input, styles.backupInput]}
            value={backupPaste}
            onChangeText={setBackupPaste}
            multiline
            placeholder='{"version":1,"app":"mercapp",...}'
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Pressable
            disabled={backupBusy || !backupPaste.trim()}
            onPress={() => {
              const go = async () => {
                setBackupBusy(true);
                setBackupMsg(null);
                try {
                  await restoreBackupFromText(backupPaste);
                  setBackupPaste('');
                  setBackupMsg('Backup restaurado · bienvenido de vuelta');
                  showToast('Datos recuperados');
                } catch (e: unknown) {
                  setBackupMsg(friendlyError(e, 'Ese JSON no se dejó restaurar'));
                } finally {
                  setBackupBusy(false);
                }
              };
              if (Platform.OS === 'web') {
                const ok =
                  typeof window === 'undefined' ||
                  window.confirm('Esto reemplaza mercados y ajustes. ¿Restaurar?');
                if (ok) void go();
                return;
              }
              Alert.alert(
                'Restaurar backup',
                'Esto reemplaza mercados y ajustes de este teléfono. ¿Seguro?',
                [
                  { text: 'Mejor no', style: 'cancel' },
                  { text: 'Sí, restaurar', style: 'destructive', onPress: () => void go() },
                ],
              );
            }}
            style={({ pressed }) => [
              styles.syncBtn,
              { marginTop: 10 },
              (!backupPaste.trim() || backupBusy) && { opacity: 0.45 },
              pressed && { opacity: 0.9 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Restaurar backup pegado"
          >
            <Text style={styles.syncBtnTxt}>Restaurar desde texto</Text>
          </Pressable>
          {backupMsg ? <Text style={styles.hintSmall}>{backupMsg}</Text> : null}
        </View>

        <Text style={styles.section}>Categorías propias</Text>
        <View style={styles.card}>
          <Text style={styles.hintSmall}>
            Como en Delfos: créalas aquí y elígelas al editar un producto.
          </Text>
          <View style={styles.emojiRow}>
            {CAT_EMOJIS.map((e) => (
              <Pressable
                key={e}
                onPress={() => setNewCatEmoji(e)}
                style={[styles.emojiChip, newCatEmoji === e && styles.emojiChipOn]}
              >
                <Text style={{ fontSize: 18 }}>{e}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            style={styles.input}
            value={newCatLabel}
            onChangeText={setNewCatLabel}
            placeholder="Nombre de categoría"
            placeholderTextColor={colors.muted}
          />
          <Pressable
            onPress={() => {
              void (async () => {
                try {
                  await addCustomCategory({ label: newCatLabel, emoji: newCatEmoji });
                  setNewCatLabel('');
                  showToast('Categoría lista');
                } catch (e: any) {
                  showToast(e?.message || 'No pudimos crear esa categoría');
                }
              })();
            }}
            style={({ pressed }) => [styles.syncBtn, { marginTop: 10 }, pressed && { opacity: 0.9 }]}
          >
            <Text style={styles.syncBtnTxt}>Crear categoría</Text>
          </Pressable>
          {customCats.length === 0 ? (
            <Text style={[styles.hintSmall, { marginTop: 10 }]}>
              Aún no tienes categorías propias. Cuando quieras.
            </Text>
          ) : (
            customCats.map((c) => (
              <View key={c.id} style={styles.catRow}>
                <Text style={styles.catLabel}>
                  {c.emoji}  {c.label}
                </Text>
                <Pressable onPress={() => void removeCustomCategory(c.id)} hitSlop={8}>
                  <Text style={styles.catRemove}>Quitar</Text>
                </Pressable>
              </View>
            ))
          )}
        </View>

        <Text style={styles.section}>IA</Text>
        <Text style={styles.hint}>
          Como en Delfos: Ollama en casa o nube (Gemini / OpenRouter). En MercApp la key se queda
          en este dispositivo.
        </Text>

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={styles.label}>Permitir nube</Text>
              <Text style={styles.hintSmall}>Si está apagado, siempre usamos Ollama local</Text>
            </View>
            <Switch
              value={ai.cloud_enabled}
              onValueChange={(v) => patchAi({ cloud_enabled: v })}
              trackColor={{ true: colors.soft, false: '#d1d5db' }}
              thumbColor={ai.cloud_enabled ? colors.primary : '#f4f4f5'}
            />
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Proveedor</Text>
          <View style={styles.providerRow}>
            {AI_PROVIDERS.map((p) => {
              const on = ai.provider === p.id;
              const disabled = !ai.cloud_enabled && p.id !== 'local';
              return (
                <Pressable
                  key={p.id}
                  disabled={disabled}
                  onPress={() => onProvider(p.id)}
                  style={[styles.providerChip, on && styles.providerChipOn, disabled && { opacity: 0.4 }]}
                >
                  <Text style={[styles.providerTxt, on && styles.providerTxtOn]}>{p.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.hintSmall}>Ahora mismo: {providerMeta(eff).label}</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Modelo de texto</Text>
          <TextInput
            style={styles.input}
            value={ai.text_model}
            onChangeText={(t) => patchAi({ text_model: t })}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={meta.suggested_text_model}
            placeholderTextColor={colors.muted}
          />
          <Text style={[styles.label, { marginTop: 14 }]}>Modelo de visión</Text>
          <TextInput
            style={styles.input}
            value={ai.vision_model}
            onChangeText={(t) => patchAi({ vision_model: t })}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={meta.suggested_vision_model}
            placeholderTextColor={colors.muted}
          />
          <Text style={[styles.label, { marginTop: 14 }]}>Base URL</Text>
          <TextInput
            style={styles.input}
            value={ai.base_url}
            onChangeText={(t) => patchAi({ base_url: t })}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={meta.default_base_url}
            placeholderTextColor={colors.muted}
          />
          {meta.needs_key && (
            <>
              <Text style={[styles.label, { marginTop: 14 }]}>API key</Text>
              <TextInput
                style={styles.input}
                value={ai.api_key}
                onChangeText={(t) => patchAi({ api_key: t })}
                autoCapitalize="none"
                autoCorrect={false}
                secureTextEntry
                placeholder={ai.api_key ? maskKey(ai.api_key) : 'pega tu key aquí'}
                placeholderTextColor={colors.muted}
              />
              <Text style={styles.hintSmall}>
                Se guarda en el Keystore/Keychain del teléfono · no va en el backup JSON.
              </Text>
            </>
          )}
        </View>

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.label}>Modelos disponibles</Text>
            <Pressable onPress={() => void refreshModels(ai)} disabled={loadingModels}>
              <Text style={styles.link}>{loadingModels ? '…' : 'Actualizar'}</Text>
            </Pressable>
          </View>
          {modelError ? <Text style={styles.warn}>{modelError}</Text> : null}
          <Text style={styles.hintSmall}>Fuente: {modelSource || '—'}</Text>
          {loadingModels ? (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 10 }} />
          ) : (
            <View style={styles.modelList}>
              {(models.length ? models : [meta.suggested_text_model]).slice(0, 12).map((m) => (
                <Pressable
                  key={m}
                  style={[styles.modelChip, ai.text_model === m && styles.modelChipOn]}
                  onPress={() => patchAi({ text_model: m })}
                >
                  <Text style={[styles.modelTxt, ai.text_model === m && styles.modelTxtOn]} numberOfLines={1}>
                    {m}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>

        <View style={styles.actions}>
          <Pressable
            style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.85 }]}
            onPress={() => void test()}
            disabled={testing}
          >
            <Text style={styles.secondaryTxt}>{testing ? 'Probando…' : 'Probar'}</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.primary, pressed && { transform: [{ scale: 0.97 }] }]}
            onPress={() => void save()}
            disabled={saving}
          >
            <Text style={styles.primaryTxt}>{saving ? '…' : 'Guardar'}</Text>
          </Pressable>
        </View>
        {testMsg ? <Text style={styles.testMsg}>{testMsg}</Text> : null}
      </ScrollView>

      {toast && (
        <View style={[styles.toast, { top: insets.top + 56 }]}>
          <Text style={styles.toastTxt}>{toast}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    marginBottom: space.sm,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  backTxt: { fontSize: 28, lineHeight: 30, color: colors.text, marginTop: -2 },
  title: { ...type.title, fontSize: 18 },
  body: { paddingHorizontal: space.lg, gap: 10 },
  section: {
    ...type.label,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 10,
    marginBottom: 2,
  },
  hint: { color: colors.muted, fontSize: 13, lineHeight: 18, marginBottom: 4, fontFamily: 'Inter_400Regular' },
  hintSmall: { color: colors.muted, fontSize: 12, marginTop: 6, fontFamily: 'Inter_400Regular' },
  syncBtn: {
    marginTop: 14,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  syncBtnTxt: { color: colors.primary, fontFamily: 'Inter_700Bold', fontSize: 14 },
  emojiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10, marginBottom: 10 },
  emojiChip: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emojiChipOn: {
    borderColor: colors.primary,
    backgroundColor: 'rgba(27,122,74,0.12)',
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    marginTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  catLabel: { fontFamily: 'Inter_600SemiBold', color: colors.text, fontSize: 14 },
  catRemove: { color: colors.danger, fontFamily: 'Inter_600SemiBold', fontSize: 13 },
  backupInput: {
    minHeight: 96,
    textAlignVertical: 'top',
    fontSize: 12,
    fontFamily: Platform.OS === 'web' ? 'monospace' : 'Inter_400Regular',
  },
  tourBtn: {
    marginTop: 10,
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  tourBtnPressed: {
    transform: [{ scale: 0.97 }],
    backgroundColor: colors.primaryDark,
  },
  tourBtnTxt: { color: '#fff', fontFamily: 'Inter_700Bold', fontSize: 14 },
  card: {
    ...card(),
    padding: space.md,
  },
  label: { ...type.label, color: colors.text, marginBottom: 8 },
  input: {
    ...field(),
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.text,
    fontFamily: 'Inter_400Regular',
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  providerRow: { gap: 8 },
  providerChip: {
    ...field(),
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  providerChipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  providerTxt: { color: colors.text, fontFamily: 'Inter_600SemiBold', fontWeight: '600', fontSize: 13 },
  providerTxtOn: { color: '#fff' },
  link: { color: colors.primary, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
  warn: { color: colors.danger, fontSize: 12, marginTop: 6 },
  modelList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  modelChip: {
    ...field(),
    paddingHorizontal: 10,
    paddingVertical: 8,
    maxWidth: '100%',
  },
  modelChipOn: { backgroundColor: 'rgba(27,122,74,0.12)', borderColor: colors.primary },
  modelTxt: { color: colors.text, fontSize: 12, fontFamily: 'Inter_400Regular' },
  modelTxtOn: { color: colors.primary, fontFamily: 'Inter_600SemiBold', fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  secondary: {
    flex: 1,
    ...field(),
    backgroundColor: colors.surface,
    paddingVertical: 14,
    alignItems: 'center',
    borderRadius: radius.pill,
  },
  secondaryTxt: { color: colors.text, fontWeight: '600', fontFamily: 'Inter_600SemiBold' },
  primary: {
    flex: 1,
    backgroundColor: colors.primary,
    paddingVertical: 14,
    alignItems: 'center',
    borderRadius: radius.pill,
  },
  primaryTxt: { color: '#fff', fontWeight: '700', fontFamily: 'Inter_700Bold' },
  testMsg: { textAlign: 'center', color: colors.muted, marginTop: 8, fontFamily: 'Inter_400Regular' },
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: 'rgba(18, 36, 26, 0.92)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radius.pill,
  },
  toastTxt: { color: '#fff', fontWeight: '600', fontSize: 13, fontFamily: 'Inter_600SemiBold' },
});
