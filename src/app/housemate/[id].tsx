/** Add or edit a housemate: name, room, move-in, move-out, weight, partner, owner (spec 3). */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { toISODate, type ISODate } from '../../core/dates';
import type { Housemate } from '../../core/types';
import { newId } from '../../state/model';
import { useStore } from '../../state/store';
import { Button, Card, Check, Choice, DateInput, ErrorText, Field, Input, Muted, Screen } from '../../ui/kit';

export default function HousemateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, saveHousemate, deleteHousemate } = useStore();
  const existing = state.housemates.find((h) => h.id === id);
  const noOwnerYet = !state.housemates.some((h) => h.isOwner);

  const [name, setName] = useState(existing?.name ?? '');
  const [roomId, setRoomId] = useState(existing?.roomId ?? state.rooms[0]?.id);
  const [moveIn, setMoveIn] = useState<ISODate | undefined>(existing?.moveIn ?? toISODate(new Date()));
  const [moveOut, setMoveOut] = useState<ISODate | undefined>(existing?.moveOut);
  const [weight, setWeight] = useState(String(existing?.weight ?? 1));
  const [partnerId, setPartnerId] = useState<string | undefined>(existing?.partnerId);
  const [isOwner, setIsOwner] = useState(existing?.isOwner ?? noOwnerYet);
  const [error, setError] = useState('');

  const others = state.housemates.filter((h) => h.id !== existing?.id);

  const save = () => {
    const w = Number(weight);
    if (!name.trim()) return setError('Enter a name.');
    if (!roomId) return setError('Choose a room.');
    if (!moveIn) return setError('Choose a move-in date.');
    if (moveOut && moveOut < moveIn) return setError('Move-out date is before move-in date.');
    if (!Number.isFinite(w) || w <= 0) return setError('Weight must be a number above 0.');
    const h: Housemate = {
      id: existing?.id ?? newId(),
      name: name.trim(),
      roomId,
      moveIn,
      moveOut,
      weight: w,
      partnerId,
      isOwner,
    };
    saveHousemate(h);
    router.back();
  };

  return (
    <>
      <Stack.Screen options={{ title: existing ? existing.name : 'Add housemate' }} />
      <Screen footer={<Button title="Save" onPress={save} />}>
        <Card>
          <Field label="Name">
            <Input value={name} onChangeText={setName} placeholder="Name" autoFocus={!existing} />
          </Field>
          <Field label="Room">
            <Choice options={state.rooms.map((r) => ({ value: r.id, label: r.name }))} value={roomId} onChange={setRoomId} />
          </Field>
          <Field label="Move-in date">
            <DateInput value={moveIn} onChange={setMoveIn} />
          </Field>
          <Field label="Move-out date (optional)" hint="The move-out day counts as a day lived here.">
            <DateInput value={moveOut} onChange={setMoveOut} optional placeholder="Still living here" />
          </Field>
          <Field label="Weight" hint="1 means an equal share per day. A couple counts as 2 people: give each partner weight 1.">
            <Input value={weight} onChangeText={setWeight} keyboardType="decimal-pad" />
          </Field>
          <Field label="Partner (marks a couple)">
            <Choice
              options={[{ value: '', label: 'None' }, ...others.map((h) => ({ value: h.id, label: h.name }))]}
              value={partnerId ?? ''}
              onChange={(v) => setPartnerId(v || undefined)}
            />
            <Muted>Couples are shown on the breakdown as one line with one combined amount.</Muted>
          </Field>
          <Check label="This is me, the owner" value={isOwner} onChange={setIsOwner} />
          {error ? <ErrorText>{error}</ErrorText> : null}
        </Card>
        {existing ? (
          <Button
            kind="danger"
            title="Remove housemate"
            onPress={() =>
              Alert.alert(
                'Remove housemate?',
                'Bills that include this person will no longer count them. To keep older bills right when someone leaves, set a move-out date instead.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: () => {
                      deleteHousemate(existing.id);
                      router.back();
                    },
                  },
                ],
              )
            }
          />
        ) : null}
      </Screen>
    </>
  );
}
