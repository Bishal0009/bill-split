/** Add or edit a housemate: name, room, move-in, move-out, weight, who they pay together with, owner (spec 3). */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { toISODate, type ISODate } from '../../core/dates';
import { capitalise, RELATIONS } from '../../core/names';
import type { Housemate } from '../../core/types';
import { newId } from '../../state/model';
import { useStore } from '../../state/store';
import { ConfirmButton } from '../../ui/ConfirmButton';
import { Button, Card, Check, Choice, DateInput, ErrorText, Field, Input, Muted, MultiChoice, Screen } from '../../ui/kit';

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
  const [together, setTogether] = useState<string[]>(
    existing?.groupId ? state.housemates.filter((h) => h.groupId === existing.groupId && h.id !== existing.id).map((h) => h.id) : [],
  );
  const startRelation = existing?.relation ?? 'couple';
  const isPreset = (RELATIONS as readonly string[]).includes(startRelation);
  const [relationChoice, setRelationChoice] = useState<string>(isPreset ? startRelation : 'other');
  const [otherRelation, setOtherRelation] = useState(isPreset ? '' : startRelation);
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
      groupId: existing?.groupId,
      relation: existing?.relation,
      isOwner,
    };
    const relation = relationChoice === 'other' ? otherRelation.trim().toLowerCase() : relationChoice;
    if (together.length && !relation) return setError('Write how they are related, e.g. sisters.');
    saveHousemate(h, together, relation);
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
          <Field label="Pays together with (optional)">
            <MultiChoice options={others.map((h) => ({ value: h.id, label: h.name }))} value={together} onChange={setTogether} />
            <Muted>People who pay together are shown as one line with one combined amount. Each person's share is still worked out by their own days.</Muted>
          </Field>
          {together.length ? (
            <Field label="They are">
              <Choice
                options={[...RELATIONS.map((r) => ({ value: r, label: capitalise(r) })), { value: 'other', label: 'Other' }]}
                value={relationChoice}
                onChange={setRelationChoice}
              />
              {relationChoice === 'other' ? (
                <Input value={otherRelation} onChangeText={setOtherRelation} placeholder="e.g. sisters" style={{ marginTop: 8 }} />
              ) : null}
            </Field>
          ) : null}
          <Check label="This is me, the owner" value={isOwner} onChange={setIsOwner} />
          {error ? <ErrorText>{error}</ErrorText> : null}
        </Card>
        {existing ? (
          <>
            <Muted>To keep older bills right when someone leaves, set a move-out date instead of removing them.</Muted>
            <ConfirmButton
              title="Remove housemate"
              confirmTitle="Tap again to remove"
              onConfirm={() => {
                deleteHousemate(existing.id);
                router.back();
              }}
            />
          </>
        ) : null}
      </Screen>
    </>
  );
}
