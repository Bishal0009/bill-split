/** Who owes me: what each housemate (a couple as one) still owes across all bills, with a Paid tick per bill. */
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { formatCents } from '../../core/money';
import { payers, withLinePaid } from '../../state/payments';
import { useStore } from '../../state/store';
import { Body, Card, Check, Muted, Row, Screen, Title } from '../../ui/kit';

export default function OwedScreen() {
  const { state, updateBill } = useStore();
  const list = payers(state.bills, state.housemates, state.rooms);
  const total = list.reduce((s, p) => s + p.owedCents, 0);
  const owner = state.housemates.find((h) => h.isOwner);

  if (list.length === 0) {
    return (
      <Screen inTabs>
        <Card>
          <Body>Nothing here yet. Once a bill is confirmed, each housemate's share shows here so you can tick it off when they pay you.</Body>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen inTabs>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Body bold>Still to be paid to you</Body>
          <Body bold>{formatCents(total)}</Body>
        </Row>
        <Muted>
          {owner ? `Your own share (${owner.name}) is not counted. ` : 'Tip: mark yourself as the owner in Household so your own share is left out. '}
          Tick a bill when that person has paid you.
        </Muted>
      </Card>
      {list.map((p) => {
        const unpaid = p.bills.filter((b) => !b.paid);
        const paid = p.bills.filter((b) => b.paid);
        return (
          <Card key={p.key}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Title>{p.label}</Title>
              </View>
              <Body bold>{p.owedCents === 0 ? 'All paid' : `Owes ${formatCents(p.owedCents)}`}</Body>
            </Row>
            {[...unpaid, ...paid].map((b) => (
              <View key={b.bill.id} style={{ borderTopWidth: 1, borderColor: '#e3e7eb', paddingTop: 4, marginTop: 4 }}>
                <Pressable onPress={() => router.push(`/bill/${b.bill.id}`)}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <View style={{ flex: 1 }}>
                      <Body>{b.title}</Body>
                    </View>
                    <Body bold>{formatCents(b.line.cents)}</Body>
                  </Row>
                </Pressable>
                <Check
                  label={b.paid ? 'Paid' : 'Paid?'}
                  value={b.paid}
                  onChange={(v) => updateBill(b.bill.id, (x) => withLinePaid(x, b.line, v))}
                />
              </View>
            ))}
          </Card>
        );
      })}
    </Screen>
  );
}
