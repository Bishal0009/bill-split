/** Bills: all bills, newest first (spec 3). */
import { router, Stack } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { formatRange } from '../core/dates';
import { formatCents } from '../core/money';
import { billIsReady, type Bill } from '../state/model';
import { useStore } from '../state/store';
import { Badge, Body, Button, Card, colors, Muted, Row, Screen, Title } from '../ui/kit';

function sortKey(b: Bill) {
  return b.periodEnd ?? b.createdAt.slice(0, 10);
}

export default function BillsScreen() {
  const { state } = useStore();
  const bills = [...state.bills].sort((a, b) => sortKey(b).localeCompare(sortKey(a)) || b.createdAt.localeCompare(a.createdAt));
  const setUp = !!state.household && state.housemates.length > 0;

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Row>
              <Pressable onPress={() => router.push('/household')} hitSlop={8}>
                <Text style={{ color: colors.primary, fontSize: 16 }}>Household</Text>
              </Pressable>
              <Pressable onPress={() => router.push('/settings')} hitSlop={8} style={{ marginLeft: 12 }}>
                <Text style={{ color: colors.primary, fontSize: 16 }}>Settings</Text>
              </Pressable>
            </Row>
          ),
        }}
      />
      <Screen footer={setUp ? <Button title="Add bill" onPress={() => router.push('/bill/new')} /> : undefined}>
        {!setUp ? (
          <Card>
            <Title>Welcome to BillSplit</Title>
            <Body>
              BillSplit works out each person's share of a bill when someone moves in or out during the billing period.
            </Body>
            <View style={{ height: 12 }} />
            <Body>Start by adding your household, its rooms and the people who live there (including you).</Body>
            <View style={{ height: 16 }} />
            <Button title="Set up household" onPress={() => router.push('/household')} />
          </Card>
        ) : bills.length === 0 ? (
          <Card>
            <Body>No bills yet. Tap "Add bill" to upload a bill or enter one by hand.</Body>
          </Card>
        ) : (
          bills.map((b) => {
            const ready = billIsReady(b);
            return (
              <Pressable key={b.id} onPress={() => router.push(ready ? `/bill/${b.id}` : `/bill/${b.id}/review`)}>
                <Card>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Body bold>{b.type || 'Bill'}{b.provider ? ` · ${b.provider}` : ''}</Body>
                    <Body bold>{b.totalCents != null ? formatCents(b.totalCents) : ''}</Body>
                  </Row>
                  <Muted>{b.periodStart && b.periodEnd ? formatRange(b.periodStart, b.periodEnd) : 'Period not set'}</Muted>
                  <View style={{ marginTop: 6 }}>
                    {ready ? <Badge label="Ready" tone="ok" /> : <Badge label="Needs review" />}
                  </View>
                </Card>
              </Pressable>
            );
          })
        )}
      </Screen>
    </>
  );
}
