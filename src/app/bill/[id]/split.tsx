/**
 * Split setup (spec 3, 4.2, 4.3): pre-filled from the housemates' dates. The owner
 * can untick people who don't pay this bill, adjust weights, or enter percentages
 * or portions, with a per-stretch default and owner override.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { formatShortRange } from '../../../core/dates';
import { Fraction } from '../../../core/fraction';
import { formatCents } from '../../../core/money';
import { calculateSplit, housematesInPeriod, listStretches, trimNumber, type StretchOutline } from '../../../core/split';
import type { Housemate, Id, SplitMethod, SplitSettings } from '../../../core/types';
import { billForSplit, billIsReady } from '../../../state/model';
import { useBill, useStore } from '../../../state/store';
import { Badge, Body, Button, Card, Check, Choice, ErrorText, Input, Muted, Row, Screen, Title } from '../../../ui/kit';

function NumInput({ value, onValue, placeholder }: { value: number | undefined; onValue: (v: number | undefined) => void; placeholder?: string }) {
  const [text, setText] = useState(value != null ? String(value) : '');
  return (
    <Input
      value={text}
      placeholder={placeholder}
      keyboardType="decimal-pad"
      style={{ width: 90, textAlign: 'right' }}
      onChangeText={(t) => {
        setText(t);
        const n = Number(t);
        onValue(t.trim() === '' || !Number.isFinite(n) ? undefined : n);
      }}
    />
  );
}

const METHOD_HELP: Record<SplitMethod, string> = {
  weights: 'Each day is split between the people living there that day, by weight. Weight 1 each means an equal split.',
  percentages: 'Enter one set of percentages for the bill. In each stretch they are scaled among the people present. You can change any stretch.',
  portions: 'Enter portions (for example 2 : 1 : 1). In each stretch they are scaled among the people present. You can change any stretch.',
};

export default function SplitSetupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bill = useBill(id);
  const { state, updateBill } = useStore();
  const [editing, setEditing] = useState<string | null>(null);

  if (!bill || !billIsReady(bill)) {
    return (
      <Screen>
        <Body>Confirm the bill's period and total first.</Body>
      </Screen>
    );
  }

  const split = bill.split;
  const setSplit = (f: (s: SplitSettings) => SplitSettings) => updateBill(bill.id, (b) => ({ ...b, split: f(b.split) }));
  const billIn = billForSplit(bill);
  const people = housematesInPeriod(state.housemates, billIn.periodStart, billIn.periodEnd);
  const excluded = new Set(split.excluded);
  const payers = people.filter((h) => !excluded.has(h.id));
  const input = { bill: billIn, rooms: state.rooms, housemates: state.housemates, split };
  const stretches = listStretches(input);
  const result = calculateSplit(input);
  const name = (hid: Id) => state.housemates.find((h) => h.id === hid)?.name ?? '?';

  const defaultWeight = (h: Housemate) => {
    const room = state.rooms.find((r) => r.id === h.roomId);
    return room?.weight != null ? `room ${trimNumber(Fraction.of(room.weight))}` : trimNumber(Fraction.of(h.weight));
  };

  const pctTotal = Fraction.sum(payers.map((h) => Fraction.of(split.values[h.id] ?? 0)));

  /** The values a stretch would use by default: the bill default scaled among those present. */
  const scaledDefault = (s: StretchOutline): Record<Id, number> => {
    const total = Fraction.sum(s.presentIds.map((pid) => Fraction.of(split.values[pid] ?? 0)));
    if (total.isZero()) return {};
    return Object.fromEntries(
      s.presentIds.map((pid) => {
        const v = Fraction.of(split.values[pid] ?? 0);
        return [pid, split.method === 'percentages' ? Number(v.mul(100).div(total).toNumber().toFixed(2)) : v.toNumber()];
      }),
    );
  };

  return (
    <Screen
      footer={
        <>
          {!result.ok ? result.errors.map((e) => <ErrorText key={e}>{e}</ErrorText>) : null}
          <Button title="See breakdown" disabled={!result.ok} onPress={() => router.push(`/bill/${bill.id}`)} />
        </>
      }
    >
      <Card>
        <Title>Who pays this bill</Title>
        <Muted>Untick anyone who doesn't pay this bill. They are left out of every day of it.</Muted>
        {people.map((h) => (
          <Check
            key={h.id}
            label={`${h.name}${h.isOwner ? ' (you)' : ''}`}
            value={!excluded.has(h.id)}
            onChange={(on) =>
              setSplit((s) => ({ ...s, excluded: on ? s.excluded.filter((x) => x !== h.id) : [...s.excluded, h.id] }))
            }
          />
        ))}
        {people.length === 0 ? <ErrorText>Nobody lived here during this bill's period. Check the housemates' dates.</ErrorText> : null}
      </Card>

      <Card>
        <Title>How to split</Title>
        <Choice
          options={[
            { value: 'weights', label: 'By day (weights)' },
            { value: 'percentages', label: 'Percentages' },
            { value: 'portions', label: 'Portions' },
          ]}
          value={split.method}
          onChange={(m) => setSplit((s) => (s.method === m ? s : { ...s, method: m, values: {}, stretchOverrides: {} }))}
        />
        <View style={{ height: 8 }} />
        <Muted>{METHOD_HELP[split.method]}</Muted>
        <View style={{ height: 8 }} />
        {payers.map((h) => (
          <Row key={`${split.method}-${h.id}`} style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
            <Body>{h.name}</Body>
            <Row>
              <NumInput
                value={split.values[h.id]}
                placeholder={split.method === 'weights' ? defaultWeight(h) : '0'}
                onValue={(v) =>
                  setSplit((s) => {
                    const values = { ...s.values };
                    if (v == null) delete values[h.id];
                    else values[h.id] = v;
                    return { ...s, values };
                  })
                }
              />
              {split.method === 'percentages' ? <Body>%</Body> : null}
            </Row>
          </Row>
        ))}
        {split.method === 'percentages' ? (
          <Muted>Total: {trimNumber(pctTotal)}% {pctTotal.cmp(100) === 0 ? '✓' : '(must be 100%)'}</Muted>
        ) : null}
        {split.method === 'weights' ? <Muted>Leave a box empty to use the housemate's (or room's) weight.</Muted> : null}
      </Card>

      <Card>
        <Title>Stretches</Title>
        <Muted>The bill period split into stretches where the same people are present.</Muted>
        {stretches.map((s) => {
          const override = split.stretchOverrides[s.key];
          const shown = override ?? scaledDefault(s);
          const isEditing = editing === s.key;
          return (
            <View key={s.key} style={{ borderTopWidth: 1, borderColor: '#e3e7eb', paddingTop: 8, marginTop: 8 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Body bold>
                  {formatShortRange(s.start, s.end)} ({s.days} days)
                </Body>
                {split.method !== 'weights' ? <Badge label={override ? 'Changed by you' : 'Default'} tone={override ? 'extracted' : 'muted'} /> : null}
              </Row>
              <Muted>{s.presentIds.length ? s.presentIds.map(name).join(', ') : 'Nobody paying'}</Muted>
              {split.method !== 'weights' && !isEditing ? (
                <Muted>
                  {s.presentIds
                    .map((pid) => `${name(pid)} ${trimNumber(Fraction.of(shown[pid] ?? 0))}${split.method === 'percentages' ? '%' : ''}`)
                    .join(' : ')}
                </Muted>
              ) : null}
              {split.method !== 'weights' && isEditing
                ? s.presentIds.map((pid) => (
                    <Row key={pid} style={{ justifyContent: 'space-between', paddingVertical: 4 }}>
                      <Body>{name(pid)}</Body>
                      <NumInput
                        value={shown[pid]}
                        onValue={(v) =>
                          setSplit((sp) => ({
                            ...sp,
                            stretchOverrides: { ...sp.stretchOverrides, [s.key]: { ...(sp.stretchOverrides[s.key] ?? scaledDefault(s)), [pid]: v ?? 0 } },
                          }))
                        }
                      />
                    </Row>
                  ))
                : null}
              {split.method !== 'weights' ? (
                <Row style={{ marginTop: 6 }}>
                  <View style={{ flex: 1 }}>
                    <Button kind="secondary" title={isEditing ? 'Done' : 'Change this stretch'} onPress={() => setEditing(isEditing ? null : s.key)} />
                  </View>
                  {override ? (
                    <View style={{ flex: 1 }}>
                      <Button
                        kind="secondary"
                        title="Use default"
                        onPress={() =>
                          setSplit((sp) => {
                            const o = { ...sp.stretchOverrides };
                            delete o[s.key];
                            return { ...sp, stretchOverrides: o };
                          })
                        }
                      />
                    </View>
                  ) : null}
                </Row>
              ) : null}
            </View>
          );
        })}
        {result.ok && result.staleOverrideKeys.length ? (
          <ErrorText>Some stretch changes no longer match the dates (someone's move-in or move-out changed) and are ignored.</ErrorText>
        ) : null}
      </Card>

      {result.ok ? (
        <Card>
          <Title>Preview</Title>
          {result.lines.map((l) => (
            <Row key={l.label} style={{ justifyContent: 'space-between', paddingVertical: 2 }}>
              <Body>{l.label}</Body>
              <Body bold>{formatCents(l.cents)}</Body>
            </Row>
          ))}
          <Row style={{ justifyContent: 'space-between', paddingTop: 6 }}>
            <Body bold>Total</Body>
            <Body bold>{formatCents(result.lines.reduce((s, l) => s + l.cents, 0))}</Body>
          </Row>
        </Card>
      ) : null}
    </Screen>
  );
}
