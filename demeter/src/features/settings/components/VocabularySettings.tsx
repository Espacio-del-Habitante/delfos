import { useState } from 'react';
import { Text, View } from 'react-native';
import { forgetWord, getVocabulary, learnWord, subscribe } from '../../../services/store';
import { Field, planningStyles, useStoreTick } from '../../../shared/planningUi';
import { Button } from '../../../shared/ui';
import { space, typography } from '../../../shared/theme';
import { entryCopy as c } from '../../../shared/copy/entry';

export function VocabularySettings() {
  useStoreTick(subscribe);
  const [word, setWord] = useState('');
  const [heard, setHeard] = useState('');
  const list = getVocabulary();
  const save = () => {
    if (!word.trim()) return;
    void learnWord({ word, heard: heard.split(',').map((h) => h.trim()).filter(Boolean), kind: 'marca' }).then(() => {
      setWord('');
      setHeard('');
    });
  };
  return (
    <>
      <Text style={[typography.section, { marginTop: space.md }]} accessibilityRole="header">{c.vocabTitle}</Text>
      <View style={[planningStyles.card, { padding: space.lg, gap: space.md }]}>
        <Text style={planningStyles.muted}>{c.vocabHint}</Text>
        {list.map((w) => (
          <View key={w.word} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={typography.body}>{w.word}</Text>
              {w.heard?.length ? <Text style={planningStyles.muted}>{c.vocabHeardList(w.heard.join(', '))}</Text> : null}
            </View>
            <Button label={c.vocabRemoveShort} accessibilityLabel={c.vocabRemove(w.word)} variant="ghost" onPress={() => void forgetWord(w.word)} />
          </View>
        ))}
        <Field label={c.vocabWord} value={word} onChangeText={setWord} />
        <Field label={c.vocabHeard} value={heard} onChangeText={setHeard} />
        <Button label={c.vocabSave} variant="plan" disabled={!word.trim()} onPress={save} wrap />
      </View>
    </>
  );
}
