/** Who owes me: one row per person or group with what they still owe; tap to see their bills and tick them paid. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { formatShortRange } from '../../core/dates';
import { formatCents } from '../../core/money';
import { payers, withLinePaid } from '../../state/payments';
import { useStore } from '../../state/store';
import { PDF_SHARING_AVAILABLE, shareStatementPdf } from '../../services/pdf';
import { PaidTick } from '../../ui/PaidTick';
import { Body, Button, Card, Check, colors, ErrorText, Muted, Screen } from '../../ui/kit';

export default function OwedScreen() {
  const { state, updateBill } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  const [includePaid, setIncludePaid] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState('');
  const list = payers(state.bills, state.housemates, state.rooms);
  const total = list.reduce((s, p) => s + p.owedCents, 0);

  if (list.length === 0) {
    return (
      <Screen inTabs>
        <Card>
          <Body>Confirmed bills show here, so you can tick off who has paid you.</Body>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen inTabs>
      <Card>
        <Muted>Still to be paid to you</Muted>
        <Text style={{ fontSize: 30, fontWeight: '800', color: total ? colors.text : colors.ok }}>{formatCents(total)}</Text>
        <Muted>Your own share is not included.</Muted>
      </Card>

      <Card style={{ paddingVertical: 4 }}>
        {list.map((p, i) => {
          const isOpen = open === p.key;
          const unpaid = p.bills.filter((b) => !b.paid).length;
          return (
            <View key={p.key} style={{ borderTopWidth: i ? 1 : 0, borderColor: '#e3e7eb' }}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: isOpen }}
                onPress={() => {
                  setOpen(isOpen ? null : p.key);
                  setIncludePaid(false);
                  setShareError('');
                }}
                style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 8 }}
              >
                <View style={{ flex: 1 }}>
                  <Body bold>{p.label}</Body>
                  <Muted>{!unpaid ? 'All paid' : unpaid === p.bills.length ? `${unpaid} ${unpaid === 1 ? 'bill' : 'bills'} unpaid` : `${unpaid} of ${p.bills.length} bills unpaid`}</Muted>
                </View>
                <Text style={{ fontSize: 16, fontWeight: '700', color: p.owedCents ? colors.text : colors.ok }}>
                  {p.owedCents ? formatCents(p.owedCents) : '✓'}
                </Text>
                <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
              </Pressable>
              {isOpen
                ? p.bills.map((b) => (
                    <View key={b.bill.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingLeft: 4 }}>
                      <PaidTick paid={b.paid} label={`${p.label} ${b.bill.type}`} onChange={(v) => updateBill(b.bill.id, (x) => withLinePaid(x, b.line, v))} />
                      <Pressable style={{ flex: 1 }} onPress={() => router.push(`/bill/${b.bill.id}`)}>
                        <Text style={{ fontSize: 15, color: b.paid ? colors.muted : colors.text }}>
                          {b.bill.type.trim() || 'Bill'}
                          <Text style={{ color: colors.muted }}>
                            {b.bill.periodStart && b.bill.periodEnd ? `  ${formatShortRange(b.bill.periodStart, b.bill.periodEnd)}` : ''}
                          </Text>
                        </Text>
                      </Pressable>
                      <Text style={{ fontSize: 15, fontWeight: '600', color: b.paid ? colors.muted : colors.text, textDecorationLine: b.paid ? 'line-through' : 'none' }}>
                        {formatCents(b.line.cents)}
                      </Text>
                    </View>
                  ))
                : null}
              {isOpen && PDF_SHARING_AVAILABLE ? (
                <View style={{ gap: 4, paddingBottom: 12, paddingTop: 4 }}>
                  {p.bills.some((b) => b.paid) && unpaid ? <Check label="Include paid bills" value={includePaid} onChange={setIncludePaid} /> : null}
                  {shareError ? <ErrorText>{shareError}</ErrorText> : null}
                  <Button
                    kind="secondary"
                    title={unpaid && !includePaid ? 'Share statement of unpaid bills' : 'Share statement of all bills'}
                    busy={sharing}
                    onPress={async () => {
                      setSharing(true);
                      setShareError('');
                      try {
                        await shareStatementPdf({
                          payer: p,
                          includePaid: includePaid || !unpaid,
                          householdName: state.household?.name ?? 'Household',
                          housemates: state.housemates,
                          rooms: state.rooms,
                        });
                      } catch (e) {
                        setShareError(`Could not create the statement: ${e instanceof Error ? e.message : String(e)}`);
                      } finally {
                        setSharing(false);
                      }
                    }}
                  />
                </View>
              ) : isOpen ? (
                <View style={{ height: 6 }} />
              ) : null}
            </View>
          );
        })}
      </Card>
      <Muted>Tap a name to see their bills. Tick a bill once it's paid.</Muted>
    </Screen>
  );
}
