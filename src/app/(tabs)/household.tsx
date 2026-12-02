/** Household: name, rooms and housemates (spec 3). */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { formatDate } from '../../core/dates';
import type { Housemate } from '../../core/types';
import { useStore } from '../../state/store';
import { Badge, Body, Button, Card, Field, Input, Muted, Row, Screen, Title } from '../../ui/kit';

export default function HouseholdScreen() {
  const { state, setHousehold } = useStore();
  const [name, setName] = useState(state.household?.name ?? '');

  const saveName = () => setHousehold({ name: name.trim() || 'My household', currency: 'AUD' });
  const ensureHousehold = () => {
    if (!state.household) saveName();
  };

  const current = state.housemates.filter((h) => !h.moveOut || h.moveOut >= new Date().toISOString().slice(0, 10));
  const past = state.housemates.filter((h) => !current.includes(h));
  const roomName = (id: string) => state.rooms.find((r) => r.id === id)?.name ?? 'No room';
  const nameOf = (id: string | undefined) => state.housemates.find((x) => x.id === id)?.name;

  const HousemateRow = ({ h }: { h: Housemate }) => {
    const partner = nameOf(h.partnerId);
    return (
      <Pressable onPress={() => router.push(`/housemate/${h.id}`)} style={{ paddingVertical: 8 }}>
        <Row style={{ flexWrap: 'wrap' }}>
          <Body bold>{h.name}</Body>
          {h.isOwner ? <Badge label="Owner" tone="ok" /> : null}
          {partner ? <Badge label={`Couple with ${partner}`} tone="muted" /> : null}
        </Row>
        <Muted>
          {roomName(h.roomId)} · {h.moveOut ? `${formatDate(h.moveIn, true)} to ${formatDate(h.moveOut, true)}` : `from ${formatDate(h.moveIn, true)}`}
          {h.weight !== 1 ? ` · weight ${h.weight}` : ''}
        </Muted>
      </Pressable>
    );
  };

  return (
    <Screen inTabs>
      <Card>
        <Field label="Household name">
          <Input value={name} onChangeText={setName} onBlur={saveName} placeholder="e.g. Smith St flat" />
        </Field>
        <Muted>Currency: AUD</Muted>
      </Card>

      <Card>
        <Title>Rooms</Title>
        {state.rooms.length === 0 ? <Muted>Add each bedroom. Empty rooms matter when someone moves out before the next person moves in.</Muted> : null}
        {state.rooms.map((r) => {
          const people = state.housemates.filter((h) => h.roomId === r.id && current.includes(h));
          return (
            <Pressable key={r.id} onPress={() => router.push(`/room/${r.id}`)} style={{ paddingVertical: 8 }}>
              <Body bold>{r.name}</Body>
              <Muted>
                {people.length ? people.map((p) => p.name).join(', ') : 'Nobody now'}
                {r.weight != null ? ` · room weight ${r.weight}` : ''}
              </Muted>
            </Pressable>
          );
        })}
        <View style={{ height: 8 }} />
        <Button
          kind="secondary"
          title="Add room"
          onPress={() => {
            ensureHousehold();
            router.push('/room/new');
          }}
        />
      </Card>

      <Card>
        <Title>Housemates</Title>
        {state.housemates.length === 0 ? <Muted>Add everyone who lives here, including yourself as the owner.</Muted> : null}
        {current.map((h) => (
          <HousemateRow key={h.id} h={h} />
        ))}
        {past.length ? (
          <>
            <View style={{ height: 8 }} />
            <Muted>Moved out (kept so older bills still work)</Muted>
            {past.map((h) => (
              <HousemateRow key={h.id} h={h} />
            ))}
          </>
        ) : null}
        <View style={{ height: 8 }} />
        <Button
          kind="secondary"
          title="Add housemate"
          disabled={state.rooms.length === 0}
          onPress={() => {
            ensureHousehold();
            router.push('/housemate/new');
          }}
        />
        {state.rooms.length === 0 ? <Muted>Add a room first.</Muted> : null}
      </Card>
    </Screen>
  );
}
