import { useState } from 'react';
import { Text, View } from 'react-native';
import { DIETS } from '../../../domain/planning';
import { getPlanning, subscribe } from '../../../services/store';
import { planningStyles, useStoreTick } from '../../../shared/planningUi';
import { Button } from '../../../shared/ui';
import { Illustration } from '../../../shared/assets';
import { colors, space, typography } from '../../../shared/theme';
import { uiCopy } from '../../../shared/uiCopy';
import { MarketProposal } from '../../mercado/components/MarketProposal';

export function FoodProfileSettings() {
  useStoreTick(subscribe);
  const [open, setOpen] = useState(false);
  const profile = getPlanning().profile;
  const c = uiCopy.planning;
  const m = uiCopy.meals;
  const restrictions = profile
    ? [...new Set([...profile.allergies, ...profile.intolerances, ...profile.avoids])]
    : [];
  return (
    <>
      <Text style={[typography.section, { marginTop: space.md }]} accessibilityRole="header">{c.foodProfile}</Text>
      <View style={[planningStyles.card, { padding: space.lg, gap: space.md }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Illustration name="preferencias" size={64} />
          <View style={{ flex: 1, minWidth: 0, gap: space.xs }}>
            <Text style={typography.body}>
              {profile
                ? c.foodProfileSummary(profile.people, profile.days, DIETS.find((d) => d.id === profile.diet)?.label || '')
                : c.foodProfileEmpty}
            </Text>
            <Text style={planningStyles.muted}>{c.foodProfileHint}</Text>
          </View>
        </View>
        {profile?.customDiet ? <Text style={planningStyles.body}>{m.customPreferences(profile.customDiet)}</Text> : null}
        {restrictions.length ? (
          <Text style={[typography.label, { color: colors.errorText }]}>{m.restrictions(restrictions.join(', '))}</Text>
        ) : null}
        {profile?.dislikes.length ? <Text style={planningStyles.muted}>{m.dislikes(profile.dislikes.join(', '))}</Text> : null}
        {profile ? <Text style={planningStyles.muted}>{c.allergyWarning}</Text> : null}
        <Button
          label={profile ? c.openFoodProfile : c.createFoodProfile}
          variant="secondary"
          wrap
          onPress={() => setOpen(true)}
        />
        {open ? <MarketProposal visible onClose={() => setOpen(false)} /> : null}
      </View>
    </>
  );
}
