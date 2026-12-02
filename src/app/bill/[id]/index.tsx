/** Breakdown (spec 3, 4.7): each share with its step-by-step calculation, and Share as PDF. */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';

import { formatShortRange } from '../../../core/dates';
import { billHeadline, dailyCostLine, explainLine, stretchAmounts, stretchSplitLabel } from '../../../core/explain';
import { formatCents } from '../../../core/money';
import { joinNames } from '../../../core/names';
import { calculateSplit, money } from '../../../core/split';
import { isPdf } from '../../../services/files';
import { PDF_SHARING_AVAILABLE, shareBreakdownPdf } from '../../../services/pdf';
import { billForSplit, billIsReady } from '../../../state/model';
import { isLinePaid, isOwnerLine, withLinePaid } from '../../../state/payments';
import { useBill, useStore } from '../../../state/store';
import { PaidTick } from '../../../ui/PaidTick';
import { Body, Button, Card, colors, MultiChoice, ErrorText, Muted, Row, Screen, Title } from '../../../ui/kit';

export default function BreakdownScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bill = useBill(id);
  const { state, updateBill } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState('');
  /** Lines (by first id) the PDF is for; their amounts are highlighted. */
  const [shareFor, setShareFor] = useState<string[]>([]);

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
        highlightIds: result.lines.filter((l) => shareFor.includes(l.ids[0])).flatMap((l) => l.ids),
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
              <Muted>Who is it for? Their amount is highlighted in the PDF (optional).</Muted>
              <MultiChoice
                options={result.lines.map((l) => ({ value: l.ids[0], label: joinNames(l.ids.map((x) => names.get(x) ?? '')) }))}
                value={shareFor}
                onChange={setShareFor}
              />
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
          <Muted>Tick when someone has paid you. Tap a name to see how it was worked out.</Muted>
          {result.lines.map((l) => {
            const e = explainLine(result, l, state.housemates);
            const isOpen = open === l.label;
            const mine = isOwnerLine(l, state.housemates);
            return (
              <Pressable key={l.label} onPress={() => setOpen(isOpen ? null : l.label)} style={{ paddingVertical: 8, borderTopWidth: 1, borderColor: '#e3e7eb' }}>
                <Row style={{ alignItems: 'flex-start' }}>
                  {mine ? (
                    <View style={{ width: 26 }} />
                  ) : (
                    <PaidTick paid={isLinePaid(bill, l)} label={l.label} onChange={(v) => updateBill(bill.id, (b) => withLinePaid(b, l, v))} />
                  )}
                  <View style={{ flex: 1 }}>
                    <Body bold>{l.label}</Body>
                    <Muted>{mine ? `Your share · ${e.calc}` : e.calc}</Muted>
                  </View>
                  <Body bold>{formatCents(l.cents)}</Body>
                </Row>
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
