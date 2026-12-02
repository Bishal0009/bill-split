/** Breakdown (spec 3, 4.7): each share with its step-by-step calculation, and Share as PDF. */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';

import { formatShortRange } from '../../../core/dates';
import { billHeadline, dailyCostLine, explainLine, stretchAmounts, stretchSplitLabel } from '../../../core/explain';
import { formatCents } from '../../../core/money';
import { calculateSplit, money } from '../../../core/split';
import { isPdf } from '../../../services/files';
import { PDF_SHARING_AVAILABLE, shareBreakdownPdf } from '../../../services/pdf';
import { billForSplit, billIsReady } from '../../../state/model';
import { isLinePaid, isOwnerLine, withLinePaid } from '../../../state/payments';
import { useBill, useStore } from '../../../state/store';
import { Badge, Body, Button, Card, Check, colors, ErrorText, Muted, Row, Screen, Title } from '../../../ui/kit';

export default function BreakdownScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bill = useBill(id);
  const { state, updateBill } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState('');

  if (!bill) return <Screen><Body>Bill not found.</Body></Screen>;
  if (!billIsReady(bill)) {
    return (
      <Screen>
        <Body>This bill still needs its period and total confirmed.</Body>
        <Button title="Review bill" onPress={() => router.replace(`/bill/${bill.id}/review`)} />
      </Screen>
    );
  }

  const result = calculateSplit({ bill: billForSplit(bill), rooms: state.rooms, housemates: state.housemates, split: bill.split });
  const names = new Map(state.housemates.map((h) => [h.id, h.name]));

  const edit = (
    <Row>
      <Button kind="secondary" title="Edit bill" onPress={() => router.push(`/bill/${bill.id}/review`)} />
      <Button kind="secondary" title="Edit split" onPress={() => router.push(`/bill/${bill.id}/split`)} />
    </Row>
  );

  if (!result.ok) {
    return (
      <Screen>
        <Card>
          {result.errors.map((e) => (
            <ErrorText key={e}>{e}</ErrorText>
          ))}
        </Card>
        {edit}
      </Screen>
    );
  }

  const share = async () => {
    setSharing(true);
    setShareError('');
    try {
      await shareBreakdownPdf({
        result,
        bill,
        householdName: state.household?.name ?? 'Household',
        housemates: state.housemates,
        rooms: state.rooms,
      });
    } catch (e) {
      setShareError(`Could not create the PDF: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setSharing(false);
    }
  };

  const excluded = result.excludedIds.map((x) => names.get(x)).filter(Boolean);

  return (
    <>
      <Stack.Screen options={{ title: bill.type || 'Breakdown' }} />
      <Screen
        footer={
          PDF_SHARING_AVAILABLE ? (
            <>
              {shareError ? <ErrorText>{shareError}</ErrorText> : null}
              <Button title="Share as PDF" onPress={share} busy={sharing} />
            </>
          ) : (
            <Muted>Sharing as PDF works in the phone app. This preview shows the same breakdown on screen.</Muted>
          )
        }
      >
        <Card>
          <Body bold>{billHeadline(result)}</Body>
          {bill.provider ? <Muted>Provider: {bill.provider}</Muted> : null}
          <Body>{dailyCostLine(result)}</Body>
        </Card>

        <Card>
          <Title>Amount to pay</Title>
          <Muted>Tap a name to see how it was worked out. Tick when someone has paid you.</Muted>
          {result.lines.map((l) => {
            const e = explainLine(result, l, state.housemates);
            const isOpen = open === l.label;
            return (
              <Pressable key={l.label} onPress={() => setOpen(isOpen ? null : l.label)} style={{ paddingVertical: 8, borderTopWidth: 1, borderColor: '#e3e7eb' }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Body bold>{l.label}</Body>
                  <Body bold>{formatCents(l.cents)}</Body>
                </Row>
                <Muted>{e.calc}</Muted>
                {isOwnerLine(l, state.housemates) ? (
                  <View style={{ marginTop: 4 }}>
                    <Badge label="Your share" tone="muted" />
                  </View>
                ) : (
                  <Check
                    label={isLinePaid(bill, l) ? 'Paid' : 'Paid?'}
                    value={isLinePaid(bill, l)}
                    onChange={(v) => updateBill(bill.id, (b) => withLinePaid(b, l, v))}
                  />
                )}
                {isOpen ? (
                  <View style={{ marginTop: 6, gap: 4 }}>
                    {e.text.slice(2).map((t, i) => (
                      <Text key={i} style={{ fontSize: 14, color: colors.text, lineHeight: 20 }}>
                        {t}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </Pressable>
            );
          })}
          <Row style={{ justifyContent: 'space-between', paddingTop: 8, borderTopWidth: 1, borderColor: '#e3e7eb' }}>
            <Body bold>Total</Body>
            <Body bold>{formatCents(result.lines.reduce((s, l) => s + l.cents, 0))}</Body>
          </Row>
          {excluded.length ? <Muted>Not paying this bill: {excluded.join(', ')}.</Muted> : null}
          {result.roundingAdjusted ? (
            <Muted>Amounts were rounded to the cent; the leftover cent(s) went to the share(s) that lost the most in rounding, so the total matches the bill.</Muted>
          ) : null}
        </Card>

        <Card>
          <Title>Who lived here when</Title>
          {result.stretches.map((s) => (
            <View key={s.key} style={{ paddingVertical: 6, borderTopWidth: 1, borderColor: '#e3e7eb' }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Body bold>
                  {formatShortRange(s.start, s.end)} ({s.days} days)
                </Body>
                <Body>{money(s.cost)}</Body>
              </Row>
              <Muted>{stretchSplitLabel(s, names)}</Muted>
              <Muted>{stretchAmounts(result, s).map((a) => `${a.label} ${money(a.amount)}`).join(', ')}</Muted>
            </View>
          ))}
        </Card>

        {bill.file ? (
          <Card>
            <Title>The bill</Title>
            {isPdf(bill.file) ? (
              <Muted>PDF: {bill.file.name}. It is attached to the shared breakdown.</Muted>
            ) : (
              <Image source={{ uri: bill.file.uri }} style={{ width: '100%', height: 320 }} resizeMode="contain" />
            )}
          </Card>
        ) : null}

        {edit}
      </Screen>
    </>
  );
}
