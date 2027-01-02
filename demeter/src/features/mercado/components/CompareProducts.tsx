import { ProductIcon } from '../../../shared/ProductIcon';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, Image, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import {
  compareProducts,
  emptyCompareDraft,
  extractionToDraft,
  mergeProductExtraction,
  validateCompareDraft,
  type CompareDraft,
  type CompareField,
  type VerifiedConversion,
} from '../../../domain/compareProducts';
import { baseUnit, parseDecimal, positiveNumber } from '../../../domain/food';
import { UNITS } from '../../../domain/units';
import {
  addComparedProductsToCart,
  analyzeProductPhoto,
  CompareError,
  comparisonCartConflict,
  comparisonCartDuplicate,
} from '../../../services/compareProducts';
import { pickComparisonPhoto } from '../../../services/pickPhoto';
import { subscribe } from '../../../services/store';
import { formatCompareNumber, formatCompareQty, formatCopDecimal, formatUnit, uid } from '../../../shared/format';
import { Choice, FeaturePage, Field, Loading, Notice, planningStyles as ps, useStoreTick } from '../../../shared/planningUi';
import { colors, fonts, radius, shadow, softCard, space, typography } from '../../../shared/theme';
import { Button, SoftCard } from '../../../shared/ui';
import { uiCopy } from '../../../shared/uiCopy';
import { Illustration } from '../../../shared/assets';
import { Icon } from '../../../shared/icons';
import { useReducedMotion } from '../../../shared/modalMotion';

const c = uiCopy.compare;
type Step = 'start' | 'edit' | 'list' | 'compare';
type Entry = {
  id: string;
  label: string;
  draft: CompareDraft;
  photo: string | null;
  fromPhoto: boolean;
  conversion: VerifiedConversion | null;
  added: boolean;
};
type Failure = {
  message: string;
  image?: string;
  complementary?: boolean;
};
type Confirmation = {
  title: string;
  messages?: string[];
  action: string;
  run: () => void;
};

const BASE_UNITS = ['kg', 'lt', 'und', 'paq', 'lata', 'bolsa', 'cubeta', 'botella'];

function unitName(unit: string) {
  return c.unitNames[unit] || unit;
}

function letter(index: number) {
  return index < 26 ? String.fromCharCode(65 + index) : String(index + 1);
}

export function CompareProducts({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { width } = useWindowDimensions();
  const desktop = width >= 768;
  const reduced = useReducedMotion();
  useStoreTick(subscribe);

  const [step, setStep] = useState<Step>('start');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [editor, setEditor] = useState<Entry | null>(null);
  const [returnTo, setReturnTo] = useState<Step>('list');
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState<'picking' | 'analyzing' | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [more, setMore] = useState(false);
  const [formulaOpen, setFormulaOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [saving, setSaving] = useState(false);
  const [conversionEdit, setConversionEdit] = useState<{
    id: string;
    to: string;
    factor: string;
    source: string;
    verified: boolean;
    error: boolean;
  } | null>(null);

  const request = useRef(0);
  const busyRef = useRef(false);
  const savingRef = useRef(false);
  const originalEditor = useRef('');
  const heading = useRef<ComponentRef<typeof Text>>(null);

  function cancelPending() {
    request.current += 1;
    busyRef.current = false;
    setBusy(null);
  }

  useEffect(() => {
    if (!visible) {
      request.current += 1;
      busyRef.current = false;
      setBusy(null);
    }
  }, [visible]);

  useEffect(() => () => {
    request.current += 1;
  }, []);

  useEffect(() => {
    if (!visible || !heading.current) return;
    const timer = setTimeout(() => {
      const node = heading.current;
      if (!node) return;
      if (Platform.OS === 'web') {
        const el = node as unknown as HTMLElement;
        if (el.focus) {
          // Conserva el foco si la persona ya empezó a escribir en este paso.
          const active = document.activeElement;
          if (active instanceof HTMLElement && active.matches('input, textarea, select, [contenteditable="true"]')) {
            const dialog = el.closest('[role="dialog"], [aria-modal="true"]');
            if (!dialog || dialog.contains(active)) return;
          }
          el.setAttribute('tabindex', '-1');
          el.focus({ preventScroll: true });
        }
      } else {
        AccessibilityInfo.sendAccessibilityEvent(node, 'focus');
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [step, visible]);

  function nextLabel() {
    const used = new Set(entries.map((e) => e.label));
    let i = 0;
    while (used.has(letter(i))) i += 1;
    return letter(i);
  }

  function go(next: Step) {
    setFailure(null);
    setMessage('');
    setConversionEdit(null);
    setStep(next);
  }

  function openEditor(entry: Entry, back: Step) {
    originalEditor.current = JSON.stringify(entry);
    setEditor(entry);
    setReturnTo(back);
    setSubmitted(false);
    // En las fotos se muestran todos los datos detectados para poder corregirlos.
    setMore(entry.fromPhoto);
    go('edit');
  }

  function newEntry(draft: CompareDraft, photo: string | null, fromPhoto: boolean): Entry {
    return { id: uid('cmp'), label: nextLabel(), draft, photo, fromPhoto, conversion: null, added: false };
  }

  function startAdding(back: Step) {
    go('start');
    setReturnTo(back);
  }

  function manual() {
    const photo = failure && !failure.complementary ? failure.image || null : null;
    cancelPending();
    openEditor(newEntry(emptyCompareDraft(), photo, false), entries.length ? returnTo === 'compare' ? 'compare' : 'list' : 'start');
  }

  async function analyze(image: string, complementary: boolean, token: number) {
    try {
      setBusy('analyzing');
      const extracted = await analyzeProductPhoto(image);
      if (token !== request.current) return;
      if (complementary) {
        setEditor((current) => {
          if (!current) return current;
          const merged = mergeProductExtraction(current.draft, extracted);
          return { ...current, draft: merged.draft, photo: current.photo || image };
        });
        // El aviso se calcula con el borrador actual; el editor está bloqueado durante el análisis.
        if (editor) {
          const merged = mergeProductExtraction(editor.draft, extracted);
          setMessage(merged.conflict ? c.complementaryConflict : c.complementaryDone);
          setMore(true);
        }
      } else {
        openEditor(
          newEntry(extractionToDraft(extracted), image, true),
          entries.length ? (returnTo === 'compare' ? 'compare' : 'list') : 'start',
        );
      }
      setFailure(null);
    } catch (e) {
      if (token !== request.current) return;
      const code = e instanceof CompareError ? e.code : 'unavailable';
      setFailure({
        message: code === 'invalid_product' ? c.errors.invalid_response : c.errors[code],
        image,
        complementary,
      });
    } finally {
      if (token === request.current) {
        busyRef.current = false;
        setBusy(null);
      }
    }
  }

  async function takePhoto(source: 'camera' | 'gallery', complementary = false) {
    if (busyRef.current || savingRef.current) return;
    busyRef.current = true;
    const token = ++request.current;
    setMessage('');
    try {
      // Abrir el selector durante el mismo evento del usuario.
      const picking = pickComparisonPhoto(source);
      setBusy('picking');
      const image = await picking;
      if (token !== request.current) return;
      if (!image) {
        busyRef.current = false;
        setBusy(null);
        return;
      }
      setFailure(null);
      await analyze(image, complementary, token);
    } catch (e) {
      if (token !== request.current) return;
      const text = e instanceof Error ? e.message : '';
      setFailure({
        message: /permiso/i.test(text) ? c.errors.permission : c.errors.photo,
        complementary,
      });
      busyRef.current = false;
      setBusy(null);
    }
  }

  function retry() {
    if (!failure?.image || busyRef.current) return;
    const { image, complementary } = failure;
    busyRef.current = true;
    const token = ++request.current;
    setFailure(null);
    void analyze(image, !!complementary, token);
  }

  function reset() {
    cancelPending();
    setEntries([]);
    setEditor(null);
    setSelected([]);
    setConfirmation(null);
    setConversionEdit(null);
    setFailure(null);
    setMessage('');
    setStep('start');
    setReturnTo('list');
  }

  function close() {
    if (savingRef.current) return;
    if (confirmation) {
      setConfirmation(null);
      return;
    }
    const dirty = entries.some((e) => !e.added) || !!editor || !!busy || !!failure;
    if (!dirty) {
      reset();
      onClose();
      return;
    }
    setConfirmation({
      title: c.exitTitle,
      messages: [c.exitText],
      action: c.exit,
      run: () => {
        reset();
        onClose();
      },
    });
  }

  function leaveEditor() {
    const target = returnTo === 'start' && entries.length ? 'list' : returnTo;
    setEditor(null);
    go(target === 'compare' && entries.length < 2 ? 'list' : target);
  }

  function back() {
    if (savingRef.current) return;
    if (confirmation) {
      setConfirmation(null);
      return;
    }
    if (conversionEdit) {
      setConversionEdit(null);
      return;
    }
    if (busy) {
      cancelPending();
      return;
    }
    if (step === 'edit' && editor) {
      const changed =
        (editor.fromPhoto && !entries.some((e) => e.id === editor.id)) ||
        JSON.stringify(editor) !== originalEditor.current;
      if (changed) {
        setConfirmation({ title: c.discardTitle, action: c.discard, run: leaveEditor });
      } else leaveEditor();
      return;
    }
    if (step === 'start') {
      if (entries.length) go(returnTo === 'compare' && entries.length >= 2 ? 'compare' : 'list');
      else close();
      return;
    }
    if (step === 'compare') {
      go('list');
      return;
    }
    if (step === 'list') {
      close();
    }
  }

  function change<K extends keyof CompareDraft>(key: K, value: CompareDraft[K]) {
    setEditor((current) => {
      if (!current) return current;
      const draft = { ...current.draft, [key]: value };
      const conversion =
        key === 'unit' && baseUnit(String(value)) !== baseUnit(current.draft.unit)
          ? null
          : current.conversion;
      return { ...current, draft, conversion };
    });
  }

  const editorValidation = editor ? validateCompareDraft(editor.id, editor.draft, editor.conversion) : null;
  // La vista previa no depende de que el usuario ya haya escrito el nombre.
  const preview = editor
    ? validateCompareDraft(editor.id, { ...editor.draft, name: 'producto', brand: '' }, editor.conversion).product
    : null;

  function saveEditor() {
    if (!editor || busyRef.current) return;
    setSubmitted(true);
    if (!editorValidation?.product) {
      const issues = editorValidation?.issues || {};
      if (issues.brand || issues.packCount || issues.contentBasis) setMore(true);
      return;
    }
    const exists = entries.some((e) => e.id === editor.id);
    const changed = JSON.stringify(editor) !== originalEditor.current;
    const saved = { ...editor, added: exists && changed ? false : editor.added };
    setEntries((current) => exists ? current.map((e) => e.id === saved.id ? saved : e) : [...current, saved]);
    if (exists && changed) setSelected((current) => current.filter((id) => id !== saved.id));
    setEditor(null);
    go(returnTo === 'compare' && entries.length >= 2 ? 'compare' : 'list');
  }

  function remove(id: string) {
    const next = entries.filter((e) => e.id !== id);
    setEntries(next);
    setSelected((current) => current.filter((x) => x !== id));
    setConversionEdit(null);
    setMessage('');
    if (!next.length) {
      setReturnTo('list');
      go('start');
    } else if (step === 'compare' && next.length < 2) {
      go('list');
    }
  }

  function edit(entry: Entry) {
    openEditor(entry, step === 'compare' ? 'compare' : 'list');
  }

  const products = entries.flatMap((e) => {
    const p = validateCompareDraft(e.id, e.draft, e.conversion).product;
    return p ? [p] : [];
  });
  const result = compareProducts(products);
  const entryById = (id: string) => entries.find((e) => e.id === id)!;
  const labelOf = (id: string) => entryById(id)?.label || '';
  const chosen = products.filter((p) => selected.includes(p.id));

  async function saveToCart(allowDuplicate = false) {
    if (savingRef.current || !chosen.length) return;
    savingRef.current = true;
    setSaving(true);
    setMessage('');
    try {
      const saved = await addComparedProductsToCart(chosen, { allowDuplicate });
      if (!saved.added && saved.skipped.length) {
        setConfirmation({
          title: c.confirmCart,
          messages: [c.duplicateConfirm([...new Set(saved.skipped)].join(', '))],
          action: c.confirmAdd,
          run: () => void saveToCart(true),
        });
        return;
      }
      const ids = chosen.map((p) => p.id);
      setEntries((current) => current.map((e) => ids.includes(e.id) ? { ...e, added: true } : e));
      setSelected([]);
      setMessage(c.addedMessage(saved.added));
    } catch {
      setMessage(c.errors.cart);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function addToCart() {
    if (!chosen.length || savingRef.current) return;
    const duplicates = chosen.filter((p, i) =>
      comparisonCartDuplicate(p) ||
      chosen.slice(0, i).some((other) => other.name.toLowerCase() === p.name.toLowerCase()),
    );
    const warnings = chosen.flatMap((p) => {
      const conflict = comparisonCartConflict(p);
      return conflict ? [c.conflictConfirm(p.name, conflict.term)] : [];
    });
    if (duplicates.length) warnings.unshift(c.duplicateConfirm([...new Set(duplicates.map((p) => p.name))].join(', ')));
    if (warnings.length) {
      setConfirmation({
        title: c.confirmCart,
        messages: warnings,
        action: c.confirmAdd,
        run: () => void saveToCart(true),
      });
      return;
    }
    void saveToCart(false);
  }

  function toggle(id: string) {
    if (savingRef.current) return;
    setSelected((current) => current.includes(id) ? current.filter((x) => x !== id) : [...current, id]);
  }

  function fieldError(field: CompareField): string | null {
    if (!editor || !editorValidation) return null;
    const issue = editorValidation.issues[field];
    if (!issue) return null;
    if (submitted || issue === 'invalid') return c[issue][field];
    if (editor.fromPhoto && issue === 'missing') return c.missing[field];
    return null;
  }

  const locked = !!busy || saving || !!confirmation;

  const status = (
    <>
      {busy ? (
        <View style={ps.stack}>
          <Loading text={busy === 'analyzing' ? c.reading : c.picking} />
          {busy === 'analyzing' ? (
            <Button wrap variant="ghost" label={c.cancelAnalysis} onPress={cancelPending} />
          ) : null}
        </View>
      ) : null}
      {failure ? (
        <SoftCard style={[s.card, { backgroundColor: colors.errorBg }]}>
          <View accessibilityRole="alert" accessibilityLiveRegion="polite">
            <Text style={[ps.body, { color: colors.errorText }]}>{failure.message}</Text>
          </View>
          <View style={ps.row}>
            {failure.image ? <Button wrap label={c.retry} onPress={retry} disabled={locked} /> : null}
            <Button
              wrap
              variant="ghost"
              label={c.anotherPhoto}
              onPress={() => void takePhoto('camera', !!failure.complementary)}
              disabled={locked}
            />
            {!failure.complementary ? (
              <Button wrap variant="ghost" label={c.manual} onPress={manual} disabled={locked} />
            ) : null}
          </View>
        </SoftCard>
      ) : null}
      {message ? <Notice text={message} tone={message === c.errors.cart ? 'error' : 'info'} /> : null}
    </>
  );

  function title(text: string) {
    return (
      <Text ref={heading} accessibilityRole="header" style={ps.question}>
        {text}
      </Text>
    );
  }

  function conversionPanel(entry: Entry) {
    const p = products.find((x) => x.id === entry.id);
    if (!p) return null;
    const editing = conversionEdit?.id === entry.id ? conversionEdit : null;
    return (
      <View style={ps.stack}>
        {p.conversion ? (
          <>
            <Text style={ps.body}>
              {c.conversionSummary(
                p.conversion.from,
                formatCompareNumber(p.conversion.factor, 6),
                p.conversion.to,
                p.conversion.source,
              )}
            </Text>
            <Button
              wrap
              variant="ghost"
              label={c.conversionRemove}
              accessibilityLabel={`${c.conversionRemove}, ${c.product(entry.label, p.name)}`}
              disabled={locked}
              onPress={() => setEntries((current) => current.map((e) => e.id === entry.id ? { ...e, conversion: null } : e))}
            />
          </>
        ) : null}
        {editing ? (
          <View style={[ps.divider, ps.stack]}>
            <Text style={ps.body}>{c.conversionHelp}</Text>
            <Text style={ps.label}>{c.conversionTarget}</Text>
            <View style={ps.row} accessibilityRole="radiogroup" accessibilityLabel={c.conversionTarget}>
              {BASE_UNITS.filter((u) => u !== p.normalizedUnit).map((u) => (
                <Choice
                  key={u}
                  compact
                  label={formatUnit(u)}
                  accessibilityLabel={c.fieldLabel(`${c.conversionTarget}: ${formatUnit(u)}`, entry.label)}
                  selected={editing.to === u}
                  onPress={() => setConversionEdit({ ...editing, to: u, verified: false })}
                />
              ))}
            </View>
            <Field
              label={c.conversionFactor(p.normalizedUnit, editing.to)}
              accessibilityLabel={c.fieldLabel(c.conversionFactor(p.normalizedUnit, editing.to), entry.label)}
              value={editing.factor}
              numeric
              onChangeText={(factor) => setConversionEdit({ ...editing, factor, verified: false })}
            />
            <Field
              label={c.conversionSource}
              accessibilityLabel={c.fieldLabel(c.conversionSource, entry.label)}
              value={editing.source}
              placeholder={c.conversionSourceHint}
              onChangeText={(source) => setConversionEdit({ ...editing, source, verified: false })}
            />
            <Choice
              multiple
              compact
              label={`${editing.verified ? '✓ ' : ''}${c.conversionVerified}`}
              accessibilityLabel={c.fieldLabel(c.conversionVerified, entry.label)}
              selected={editing.verified}
              onPress={() => setConversionEdit({ ...editing, verified: !editing.verified })}
            />
            {editing.error ? <Notice tone="error" text={c.conversionError} /> : null}
            <View style={ps.row}>
              <Button
                wrap
                label={c.conversionSave}
                onPress={() => {
                  const factor = parseDecimal(editing.factor);
                  if (
                    positiveNumber(factor) == null ||
                    !editing.source.trim() ||
                    !editing.verified ||
                    !BASE_UNITS.includes(editing.to) ||
                    editing.to === p.normalizedUnit
                  ) {
                    setConversionEdit({ ...editing, error: true });
                    return;
                  }
                  const conversion: VerifiedConversion = {
                    from: p.normalizedUnit,
                    to: editing.to,
                    factor: factor!,
                    source: editing.source.trim().slice(0, 160),
                  };
                  setEntries((current) => current.map((e) => e.id === entry.id ? { ...e, conversion } : e));
                  setConversionEdit(null);
                }}
              />
              <Button wrap variant="ghost" label={c.cancel} onPress={() => setConversionEdit(null)} />
            </View>
          </View>
        ) : !p.conversion && result.status === 'incompatible' ? (
          <Button
            wrap
            variant="ghost"
            label={c.conversion}
            accessibilityLabel={c.conversionLabel(entry.label)}
            disabled={locked}
            onPress={() => setConversionEdit({
              id: entry.id,
              to: products.find((x) => x.normalizedUnit !== p.normalizedUnit)?.normalizedUnit || 'kg',
              factor: '',
              source: '',
              verified: false,
              error: false,
            })}
          />
        ) : null}
      </View>
    );
  }

  let footer = null;
  if (confirmation) {
    footer = (
      <View style={ps.stack} accessibilityLiveRegion="polite">
        <Text accessibilityRole="header" style={ps.heading}>{confirmation.title}</Text>
        {confirmation.messages?.map((m) => <Text key={m} style={ps.body}>{m}</Text>)}
        <View style={s.footerRow}>
          <Button wrap style={s.flex} variant="ghost" label={c.stay} onPress={() => setConfirmation(null)} />
          <Button
            wrap
            style={s.flex}
            label={confirmation.action}
            onPress={() => {
              const run = confirmation.run;
              setConfirmation(null);
              run();
            }}
          />
        </View>
      </View>
    );
  } else if (step === 'edit') {
    footer = (
      <View style={s.footerRow}>
        <Button wrap variant="ghost" label={c.back} onPress={back} disabled={saving} />
        <Button wrap style={s.flex} label={c.save} onPress={saveEditor} disabled={locked} />
      </View>
    );
  } else if (step === 'list') {
    footer = (
      <View style={s.footerRow}>
        <Button wrap style={s.flex} variant="ghost" label={c.addAnother} onPress={() => startAdding('list')} />
        <Button
          wrap
          style={s.flex}
          label={c.compare(entries.length)}
          disabled={entries.length < 2}
          onPress={() => go('compare')}
        />
      </View>
    );
  } else if (step === 'compare') {
    footer = (
      <View style={s.footerRow}>
        <Button wrap variant="ghost" label={c.back} onPress={back} disabled={saving} />
        <Button
          wrap
          style={s.flex}
          label={saving ? c.saving : chosen.length ? c.addCart : c.choose}
          onPress={addToCart}
          disabled={!chosen.length || locked}
        />
      </View>
    );
  } else if (step === 'start' && entries.length) {
    footer = <Button wrap variant="ghost" label={c.back} onPress={back} />;
  }

  const d = editor?.draft;

  return (
    <FeaturePage
      visible={visible}
      title={c.title}
      onClose={close}
      onBack={back}
      wide={step === 'compare'}
      scrollKey={`${step}:${message}`}
      footer={footer}
    >
      {step === 'start' ? (
        <>
          <View style={s.intro}>
            <View style={[ps.row, { flexWrap: 'nowrap' }]}>
              <View style={s.flex}>{title(entries.length ? c.addAnother : c.startTitle)}</View>
              <Illustration name="comparar-productos" size={width < 340 ? 64 : 80} />
            </View>
            <Text style={[ps.body, { color: colors.onCompare }]}>{c.intro}</Text>
          </View>
          {status}
          <View style={[s.grid, desktop && s.gridDesktop]}>
            {[
              { label: c.camera, hint: c.cameraHint, icon: '📷', run: () => void takePhoto('camera') },
              { label: c.gallery, hint: c.galleryHint, icon: '🖼️', run: () => void takePhoto('gallery') },
              { label: c.manual, hint: c.manualHint, icon: '✏️', run: manual },
            ]
              .filter((option) => !(failure && !failure.complementary && option.label === c.manual))
              .map((option) => (
              <Pressable
                key={option.label}
                accessibilityRole="button"
                accessibilityLabel={option.label}
                accessibilityHint={option.hint}
                accessibilityState={{ disabled: locked }}
                disabled={locked}
                onPress={option.run}
                style={({ pressed }) => [
                  s.option,
                  desktop && s.optionDesktop,
                  locked && { opacity: 0.45 },
                  pressed && !locked && (reduced ? { opacity: 0.8 } : { transform: [{ scale: 0.97 }] }),
                ]}
              >
                <View style={s.iconBox}>
                  <Text style={s.icon} accessible={false}>{option.icon}</Text>
                </View>
                <View style={s.flex}>
                  <Text style={ps.heading}>{option.label}</Text>
                  <Text style={ps.muted}>{option.hint}</Text>
                </View>
                {!desktop ? <Icon name="chevron-right" size={20} /> : null}
              </Pressable>
            ))}
          </View>
        </>
      ) : null}

      {step === 'edit' && editor && d ? (
        <>
          {title(editor.fromPhoto ? c.review : c.editTitle(editor.label))}
          <SoftCard style={s.card}>
            <View style={ps.row}>
              {editor.photo ? (
                <Image
                  source={{ uri: editor.photo }}
                  style={s.photo}
                  resizeMode="contain"
                  accessibilityLabel={c.photoAlt(editor.label)}
                  accessible
                />
              ) : null}
              <Text style={[ps.body, s.flex]}>
                {editor.fromPhoto ? c.reviewPhoto : c.manualHelp}
              </Text>
            </View>
            {status}
            {submitted && editorValidation && !editorValidation.product ? (
              <Notice tone="error" text={c.fixErrors} />
            ) : editor.fromPhoto && editorValidation && Object.keys(editorValidation.issues).length ? (
              <Notice text={c.missingPhoto} />
            ) : null}

            <View pointerEvents={busy ? 'none' : 'auto'} style={ps.stack}>
              <Field
                label={c.name}
                accessibilityLabel={c.fieldLabel(c.name, editor.label)}
                value={d.name}
                onChangeText={(v) => change('name', v)}
                error={fieldError('name')}
              />
              <Field
                label={c.price}
                accessibilityLabel={c.fieldLabel(c.price, editor.label)}
                value={d.price}
                numeric
                placeholder={c.priceHint}
                onChangeText={(v) => change('price', v)}
                error={fieldError('price')}
              />
              {d.promotionPending ? (
                <View style={ps.stack}>
                  <Notice tone="warn" text={c.promotion} />
                  <Button
                    wrap
                    variant="ghost"
                    label={c.confirmPrice}
                    disabled={locked || !d.price.trim()}
                    onPress={() => change('promotionPending', false)}
                  />
                </View>
              ) : null}

              <Field
                label={c.content}
                accessibilityLabel={c.fieldLabel(c.content, editor.label)}
                value={d.content}
                numeric
                placeholder={c.contentHint}
                onChangeText={(v) => change('content', v)}
                error={fieldError('content')}
              />
              <Text style={ps.label}>{c.unit}</Text>
              <View style={ps.row} accessibilityRole="radiogroup" accessibilityLabel={c.fieldLabel(c.unit, editor.label)}>
                {UNITS.map((u) => (
                  <Choice
                    key={u.id}
                    compact
                    label={`${d.unit === u.id ? '✓ ' : ''}${u.label}`}
                    accessibilityLabel={c.fieldLabel(`${c.unit}: ${u.label}`, editor.label)}
                    selected={d.unit === u.id}
                    onPress={() => change('unit', u.id)}
                  />
                ))}
              </View>
              {fieldError('unit') ? <Text style={ps.error}>{fieldError('unit')}</Text> : null}
              {d.unit === 'lb' ? <Text style={ps.muted}>{c.pound}</Text> : null}

              <View style={s.preview} accessibilityLiveRegion="polite" testID="compare-preview">
                <Text style={[ps.label, { color: colors.onCompare }]}>{c.preview}</Text>
                {preview ? (
                  <>
                    <Text style={[ps.amount, { color: colors.onCompare }]}>
                      {c.per(formatCopDecimal(preview.unitPrice), unitName(preview.normalizedUnit))}
                    </Text>
                    {preview.packCount > 1 ? (
                      <Text style={[ps.body, { color: colors.onCompare }]}>
                        {c.totalContent}: {formatCompareQty(preview.totalContent, preview.unit)}
                      </Text>
                    ) : null}
                  </>
                ) : (
                  <Text style={[ps.body, { color: colors.onCompare }]}>{c.previewEmpty}</Text>
                )}
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={more ? c.less : c.more}
                accessibilityState={{ expanded: more }}
                aria-expanded={more}
                onPress={() => setMore(!more)}
                style={[s.toggle, ps.between]}
              >
                <Text style={[ps.label, { color: colors.primaryDark }]}>{more ? c.less : c.more}</Text>
                <Icon name={more ? 'chevron-up' : 'chevron-down'} size={20} />
              </Pressable>
              {!more && (d.brand || (d.packCount && d.packCount !== '1')) ? (
                <Text style={ps.muted}>
                  {[
                    d.brand ? `${c.brand}: ${d.brand}` : '',
                    d.packCount && d.packCount !== '1' ? `${c.packCount}: ${d.packCount}` : '',
                  ].filter(Boolean).join(' · ')}
                </Text>
              ) : null}
              {more ? (
                <View style={ps.stack}>
                  <Field
                    label={c.brand}
                    accessibilityLabel={c.fieldLabel(c.brand, editor.label)}
                    value={d.brand}
                    onChangeText={(v) => change('brand', v)}
                    error={fieldError('brand')}
                  />
                  <Field
                    label={c.packCount}
                    accessibilityLabel={c.fieldLabel(c.packCount, editor.label)}
                    value={d.packCount}
                    numeric
                    onChangeText={(v) => change('packCount', v)}
                    error={fieldError('packCount')}
                  />
                  <Text style={ps.muted}>{c.packHint}</Text>
                  {!d.packCount.trim() ? (
                    <Button
                      wrap
                      variant="ghost"
                      label={c.oneUnit}
                      accessibilityLabel={c.fieldLabel(c.oneUnit, editor.label)}
                      onPress={() => change('packCount', '1')}
                    />
                  ) : null}

                  <Text style={ps.label}>{c.basis}</Text>
                  <View style={ps.row} accessibilityRole="radiogroup" accessibilityLabel={c.fieldLabel(c.basis, editor.label)}>
                    {(['per_unit', 'total'] as const).map((basis) => (
                      <Choice
                        key={basis}
                        compact
                        label={`${d.contentBasis === basis ? '✓ ' : ''}${basis === 'per_unit' ? c.perUnit : c.total}`}
                        accessibilityLabel={c.fieldLabel(basis === 'per_unit' ? c.perUnit : c.total, editor.label)}
                        selected={d.contentBasis === basis}
                        onPress={() => change('contentBasis', basis)}
                      />
                    ))}
                  </View>
                  {fieldError('contentBasis') ? <Text style={ps.error}>{fieldError('contentBasis')}</Text> : null}
                  <Text style={ps.muted}>{c.basisHelp}</Text>

                  <View style={[ps.divider, ps.stack]}>
                    <Text style={ps.label}>{c.complementary}</Text>
                    <View style={ps.row}>
                      <Button
                        wrap
                        variant="ghost"
                        label={c.camera}
                        accessibilityLabel={c.complementaryCamera}
                        disabled={locked}
                        onPress={() => void takePhoto('camera', true)}
                      />
                      <Button
                        wrap
                        variant="ghost"
                        label={c.gallery}
                        accessibilityLabel={c.complementaryGallery}
                        disabled={locked}
                        onPress={() => void takePhoto('gallery', true)}
                      />
                    </View>
                  </View>
                </View>
              ) : null}
            </View>
          </SoftCard>
        </>
      ) : null}

      {step === 'list' ? (
        <>
          {title(c.list)}
          {status}
          {entries.map((entry) => {
            const p = products.find((x) => x.id === entry.id);
            if (!p) return null;
            return (
              <SoftCard key={entry.id} style={s.listItem}>
                <View style={[ps.row, { flexWrap: 'nowrap' }]}>
                  <ProductIcon name={p.name} photo={entry.photo} size={entry.photo ? 56 : 32} />
                  <View style={s.flex}>
                    <Text style={[ps.heading, s.break]}>{c.product(entry.label, p.name)}</Text>
                    {p.brand ? <Text style={[ps.muted, s.break]}>{p.brand}</Text> : null}
                    <Text style={ps.muted}>
                      {c.presentation(p.packCount, formatCompareQty(p.content, p.unit), p.contentBasis)}
                      {' · '}{formatCopDecimal(p.price)}
                    </Text>
                  </View>
                </View>
                <Text style={s.unitPrice}>{c.per(formatCopDecimal(p.unitPrice), unitName(p.normalizedUnit))}</Text>
                {entry.added ? <Text style={ps.label}>✓ {c.added}</Text> : null}
                <View style={[ps.divider, ps.row]}>
                  <Button wrap variant="ghost" label={entry.fromPhoto ? c.correctPhoto : c.edit} accessibilityLabel={c.editLabel(entry.label)} onPress={() => edit(entry)} />
                  <Button wrap variant="ghost" label={c.remove} accessibilityLabel={c.removeLabel(entry.label)} onPress={() => remove(entry.id)} />
                </View>
              </SoftCard>
            );
          })}
          {entries.length < 2 ? <Text style={ps.body}>{c.empty}</Text> : null}
        </>
      ) : null}

      {step === 'compare' ? (
        <>
          {title(c.comparison)}
          {status}
          {result.status === 'incompatible' ? (
            <Notice tone="warn" text={`${c.incompatible}. ${c.incompatibleHelp}`} />
          ) : null}
          {result.status === 'ok' ? (() => {
            const best = result.rows.find((r) => r.id === result.bestIds[0])!;
            const alternatives = result.differences
              .filter((diff) => diff.savingsPct > 1e-9)
              .sort((a, b) => a.savingsPct - b.savingsPct);
            const nearest = alternatives[0];
            const nearestRow = nearest ? result.rows.find((r) => r.id === nearest.otherId) : undefined;
            return (
              <>
                <SoftCard tone="compare" style={[s.card, s.winner]}>
                  <View style={[ps.row, { flexWrap: 'nowrap' }]}>
                    <View style={[s.flex, { gap: space.xs }]}>
                      <Text style={[ps.label, { color: colors.onCompare }]}>{c.lowestUnit(unitName(result.unit))}</Text>
                      <Text style={[typography.heroAmount, { color: colors.onCompare }, width < 340 && { fontSize: 28, lineHeight: 34 }]}>
                        {formatCopDecimal(best.comparedPrice)}
                        {' / '}{result.unit}
                      </Text>
                      <Text style={[ps.heading, s.break, { color: colors.onCompare }]}>
                        {result.bestIds.map((id) => c.product(labelOf(id), entryById(id).draft.name)).join(', ')}
                        {result.bestIds.length > 1 ? ` · ${c.tie}` : ''}
                      </Text>
                    </View>
                  </View>
                  <Text style={[ps.body, { color: colors.onCompare }]}>
                    {nearest && nearestRow
                      ? c.savings(
                          formatCopDecimal(nearestRow.comparedPrice - best.comparedPrice),
                          unitName(result.unit),
                          formatCompareNumber(nearest.savingsPct, 2),
                          c.product(labelOf(nearest.otherId), entryById(nearest.otherId).draft.name),
                        )
                      : c.allSame(unitName(result.unit))}
                  </Text>
                </SoftCard>
                <SoftCard style={[s.card, s.lowestTotal]}>
                  <View style={s.flex}>
                    <Text style={ps.label}>{c.lowestTotal}</Text>
                    <Text style={ps.amount}>
                      {formatCopDecimal(result.rows.find((r) => r.id === result.lowestTotalIds[0])!.price)}
                    </Text>
                    <Text style={[ps.muted, s.break]}>
                      {result.lowestTotalIds.map((id) => c.product(labelOf(id), entryById(id).draft.name)).join(', ')}
                      {result.lowestTotalIds.length > 1 ? ` · ${c.tie}` : ''}
                    </Text>
                  </View>
                </SoftCard>
              </>
            );
          })() : null}
          {result.status === 'incompatible' && products.length > 1 ? (() => {
            const minimum = Math.min(...products.map((p) => p.price));
            const lowest = products.filter((p) => p.price === minimum);
            return (
              <SoftCard style={[s.card, s.lowestTotal]}>
                <Text style={ps.label}>{c.lowestTotal}</Text>
                <Text style={ps.amount}>{formatCopDecimal(minimum)}</Text>
                <Text style={[ps.muted, s.break]}>
                  {lowest.map((p) => c.product(labelOf(p.id), p.name)).join(', ')}
                  {lowest.length > 1 ? ` · ${c.tie}` : ''}
                </Text>
              </SoftCard>
            );
          })() : null}
          {result.status === 'ok' && result.differentProducts ? <Notice text={c.differentProducts} /> : null}

          <View style={[s.grid, desktop && s.table]}>
            {entries.map((entry) => {
              const p = products.find((x) => x.id === entry.id);
              if (!p) return null;
              const row = result.status === 'ok' ? result.rows.find((r) => r.id === p.id) : undefined;
              const isSelected = selected.includes(p.id);
              const duplicate = comparisonCartDuplicate(p);
              const best = result.status === 'ok' ? result.rows.find((r) => r.id === result.bestIds[0]) : undefined;
              return (
                <View
                  key={entry.id}
                  style={[
                    s.productCard,
                    desktop && s.column,
                    isSelected && { borderColor: colors.primary, borderWidth: 2 },
                  ]}
                >
                  <View style={[ps.row, { flexWrap: 'nowrap' }]}>
                    <ProductIcon name={p.name} photo={entry.photo} size={entry.photo ? 56 : 32} />
                    <View style={s.flex}>
                      <Text style={[ps.heading, s.break]}>{c.product(entry.label, p.name)}</Text>
                      {p.brand ? <Text style={[ps.muted, s.break]}>{p.brand}</Text> : null}
                    </View>
                  </View>
                  {result.status === 'ok' && result.bestIds.includes(p.id) ? (
                    <Text style={s.badge}>✓ {c.lowestUnit(unitName(result.unit))}</Text>
                  ) : null}
                  {result.status === 'ok' && result.lowestTotalIds.includes(p.id) ? (
                    <Text style={s.badgeNeutral}>✓ {c.lowestTotal}</Text>
                  ) : null}
                  <Text style={s.unitPrice}>
                    {row && result.status === 'ok'
                      ? c.per(formatCopDecimal(row.comparedPrice), unitName(result.unit))
                      : c.per(formatCopDecimal(p.unitPrice), unitName(p.normalizedUnit))}
                  </Text>
                  {row && best && result.status === 'ok' && !result.bestIds.includes(p.id) ? (
                    <Text style={ps.muted}>
                      {c.extra(formatCopDecimal(row.comparedPrice - best.comparedPrice), unitName(result.unit))}
                    </Text>
                  ) : null}
                  <View style={s.metrics}>
                    <View style={s.metric}>
                      <Text style={ps.muted}>{c.totalPrice}</Text>
                      <Text style={ps.amount}>{formatCopDecimal(p.price)}</Text>
                    </View>
                    <View style={s.metric}>
                      <Text style={ps.muted}>{c.totalContent}</Text>
                      <Text style={ps.amount}>
                        {formatCompareQty(p.totalContent, p.unit)}
                        {row && result.status === 'ok' && (p.unit !== result.unit || row.comparedQty !== p.totalContent)
                          ? ` (${formatCompareNumber(row.comparedQty, 3)} ${result.unit})`
                          : ''}
                      </Text>
                    </View>
                  </View>
                  {duplicate ? <Text style={ps.label}>{c.inCart}</Text> : null}
                  {entry.added && !duplicate ? <Text style={ps.label}>✓ {c.added}</Text> : null}
                  <View style={[ps.row, ps.divider]}>
                    <Choice
                      multiple
                      compact
                      label={`${isSelected ? '✓ ' : ''}${isSelected ? c.selected : c.selectAction}`}
                      accessibilityLabel={c.select(entry.label)}
                      selected={isSelected}
                      disabled={locked}
                      onPress={() => toggle(p.id)}
                    />
                    <Button wrap variant="ghost" label={entry.fromPhoto ? c.correctPhoto : c.edit} accessibilityLabel={c.editLabel(entry.label)} onPress={() => edit(entry)} disabled={locked} />
                    <Button wrap variant="ghost" label={c.remove} accessibilityLabel={c.removeLabel(entry.label)} onPress={() => remove(entry.id)} disabled={locked} />
                  </View>
                  {conversionPanel(entry)}
                </View>
              );
            })}
          </View>

          {result.status === 'ok' ? (
            <SoftCard style={s.card}>
              <Text accessibilityRole="header" style={ps.heading}>{c.summaryTitle}</Text>
              {result.differences.map((diff) => {
                const unit = unitName(result.unit);
                const pay = Math.abs(diff.priceDifference) < 1e-9
                  ? c.samePay
                  : diff.priceDifference > 0
                    ? c.morePay(formatCopDecimal(diff.priceDifference))
                    : c.lessPay(formatCopDecimal(Math.abs(diff.priceDifference)));
                const content = Math.abs(diff.contentDifference) < 1e-9
                  ? c.sameContent
                  : diff.contentDifference > 0
                    ? c.moreContent(formatCompareQty(diff.contentDifference, result.unit))
                    : c.lessContent(formatCompareQty(diff.contentDifference, result.unit));
                const contrast =
                  (diff.priceDifference > 1e-9 && diff.contentDifference > 1e-9) ||
                  (diff.priceDifference < -1e-9 && diff.contentDifference < -1e-9);
                const parts = [
                  Math.abs(diff.savingsPct) < 1e-9
                    ? c.sameUnit(unit)
                    : c.cheaper(formatCompareNumber(diff.savingsPct, 2), unit),
                  `${pay}${contrast ? ', pero ' : ' y '}${content}.`,
                ];
                return (
                  <Text key={diff.otherId} style={ps.body}>
                    {c.difference(labelOf(diff.bestId), labelOf(diff.otherId), parts)}
                  </Text>
                );
              })}
              <View style={ps.divider}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={c.formulaTitle}
                  accessibilityState={{ expanded: formulaOpen }}
                  aria-expanded={formulaOpen}
                  onPress={() => setFormulaOpen((value) => !value)}
                  style={[s.toggle, ps.between]}
                >
                  <Text style={[ps.label, s.flex]}>{c.formulaTitle}</Text>
                  <Icon name={formulaOpen ? 'chevron-up' : 'chevron-down'} size={20} />
                </Pressable>
                {formulaOpen ? <Text style={ps.muted}>{c.formula}</Text> : null}
              </View>
            </SoftCard>
          ) : null}

          {products.some((p) => p.unit === 'lb') ? <Text style={ps.body}>{c.pound}</Text> : null}
          <Text style={ps.body}>{c.cartHint}</Text>
          {chosen.some((p) => !Number.isInteger(p.price)) ? <Text style={ps.body}>{c.rounded}</Text> : null}
          <View style={ps.row}>
            <Button wrap variant="ghost" label={c.addAnother} disabled={locked} onPress={() => startAdding('compare')} />
            <Button
              wrap
              variant="ghost"
              label={c.clear}
              disabled={locked}
              onPress={() => setConfirmation({ title: c.clearTitle, action: c.clear, run: reset })}
            />
          </View>
        </>
      ) : null}
    </FeaturePage>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  break: { flexShrink: 1 },
  card: { padding: space.lg, gap: space.md, minWidth: 0 },
  intro: {
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.hero,
    backgroundColor: colors.compare,
  },
  grid: { gap: space.md },
  gridDesktop: { flexDirection: 'row' },
  option: {
    ...softCard(),
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 80,
    padding: space.lg,
  },
  optionDesktop: { flex: 1, flexDirection: 'column', alignItems: 'flex-start', minWidth: 0 },
  iconBox: { width: 44, height: 44, borderRadius: radius.sm, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  icon: { fontSize: 24 },
  photo: { width: 112, height: 112, borderRadius: radius.md, backgroundColor: colors.bg },
  thumb: { width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.bg },
  preview: { backgroundColor: colors.compare, borderRadius: radius.md, padding: space.md, gap: 2 },
  toggle: { minHeight: 44, justifyContent: 'center' },
  listItem: { padding: space.lg, gap: space.sm, minWidth: 0 },
  productCard: { ...softCard(), padding: space.lg, gap: space.sm, minWidth: 0 },
  table: { flexDirection: 'row', flexWrap: 'wrap' },
  column: { flexGrow: 1, flexBasis: 220 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  metric: { flexGrow: 1, flexBasis: 100, minWidth: 0, gap: 2, paddingVertical: 2 },
  unitPrice: { ...typography.amount, color: colors.text },
  winner: { borderColor: colors.compare, borderRadius: radius.hero },
  lowestTotal: { paddingVertical: space.md },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.compare,
    color: colors.onCompare,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    fontFamily: fonts.semibold,
    fontSize: 12,
  },
  badgeNeutral: {
    alignSelf: 'flex-start',
    backgroundColor: colors.bg,
    color: colors.text,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    fontFamily: fonts.semibold,
    fontSize: 12,
  },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
