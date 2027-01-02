import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { AI_USAGE_LIMIT, groupAiUsage, summarizeAiUsage, type AiFeature, type AiUsageRecord, type AiUsageSummary as Summary } from '../../../domain/aiUsage';
import { clearAiUsage, getAiUsage, subscribeAiUsage } from '../../../services/aiUsage';
import { getActiveTrip } from '../../../services/store';
import { planningStyles as p } from '../../../shared/planningUi';
import { uxCopy } from '../../../shared/copy/ux';
import { Button } from '../../../shared/ui';
import { space } from '../../../shared/theme';

const c = uxCopy.aiUsage;

const counts = (s: Summary) =>
  [c.requests(s.requests), ...(s.errors ? [c.errors(s.errors)] : []), ...(s.retries ? [c.retries(s.retries)] : [])].join(' · ');

function Group({ title, rows }: { title: string; rows: Array<Summary & { label: string }> }) {
  return (
    <View style={p.divider}>
      <Text style={p.label}>{title}</Text>
      {rows.map((r) => (
        <View key={r.label}>
          <Text style={p.body}>{r.label}</Text>
          <Text style={p.muted}>{counts(r)} · {c.cost(r.costCop, r.unpriced)}</Text>
        </View>
      ))}
    </View>
  );
}

export function AiUsageSummary() {
  const [records, setRecords] = useState<AiUsageRecord[]>([]);
  useEffect(() => {
    const load = () => void getAiUsage().then(setRecords);
    load();
    return subscribeAiUsage(load);
  }, []);

  const total = summarizeAiUsage(records);
  const active = getActiveTrip()?.id;
  const trip = active ?? [...records].reverse().find((r) => r.tripId)?.tripId;
  const inTrip = summarizeAiUsage(records.filter((r) => trip && r.tripId === trip));

  return (
    <View style={[p.card, { padding: space.lg }]}>
      <Text style={p.heading} accessibilityRole="header">{c.title}</Text>
      {records.length ? (
        <>
          <View style={{ gap: space.xs }}>
            <Text style={p.body}>{counts(total)} · {c.latency(total.avgLatencyMs)}</Text>
            <Text style={p.body}>{total.withTokens ? c.tokens(total.inputTokens, total.outputTokens) : c.noTokens}</Text>
            <Text style={p.body}>{c.cost(total.costCop, total.unpriced)}</Text>
            {inTrip.calls ? <Text style={p.muted}>{c.trip(!!active, counts(inTrip))}</Text> : null}
          </View>
          <Group title={c.byFeature} rows={groupAiUsage(records, (r) => r.feature).map((g) => ({ ...g, label: c.features[g.key as AiFeature] }))} />
          <Group title={c.byModel} rows={groupAiUsage(records, (r) => (r.model === 'desconocido' ? c.unknownModel : r.model)).map((g) => ({ ...g, label: g.key }))} />
          <Text style={p.muted}>{c.note(AI_USAGE_LIMIT)}</Text>
          <Button label={c.clear} variant="ghost" wrap onPress={() => void clearAiUsage()} />
        </>
      ) : <Text style={p.muted}>{c.empty}</Text>}
    </View>
  );
}
