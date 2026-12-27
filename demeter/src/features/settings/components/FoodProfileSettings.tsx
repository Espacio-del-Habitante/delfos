import { useState } from 'react';
import { Text, View } from 'react-native';
import { DIETS } from '../../../domain/planning';
import { getPlanning, subscribe } from '../../../services/store';
import { planningStyles, useStoreTick } from '../../../shared/planningUi';
import { Button } from '../../../shared/ui';
import { uiCopy } from '../../../shared/uiCopy';
import { MarketProposal } from '../../mercado/components/MarketProposal';

export function FoodProfileSettings() {
  useStoreTick(subscribe);
  const [open, setOpen] = useState(false);
  const profile = getPlanning().profile;
  const c = uiCopy.planning;
  return (
    <View style={planningStyles.card}>
      <Text style={planningStyles.heading} accessibilityRole="header">{c.foodProfile}</Text>
      <Text style={planningStyles.body}>
        {profile
          ? c.foodProfileSummary(profile.people, profile.days, DIETS.find((d) => d.id === profile.diet)?.label || '')
          : c.foodProfileEmpty}
      </Text>
      <Text style={planningStyles.muted}>{c.foodProfileHint}</Text>
      <Button
        label={profile ? c.openFoodProfile : c.createFoodProfile}
        variant="ghost"
        wrap
        onPress={() => setOpen(true)}
      />
      {open ? <MarketProposal visible onClose={() => setOpen(false)} /> : null}
    </View>
  );
}
