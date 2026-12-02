/** Add or edit a room. */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { newId } from '../../state/model';
import { useStore } from '../../state/store';
import { ConfirmButton } from '../../ui/ConfirmButton';
import { Button, Card, ErrorText, Field, Input, Screen } from '../../ui/kit';

export default function RoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state, saveRoom, deleteRoom } = useStore();
  const existing = state.rooms.find((r) => r.id === id);
  const [name, setName] = useState(existing?.name ?? `Room ${state.rooms.length + 1}`);
  const [weight, setWeight] = useState(existing?.weight != null ? String(existing.weight) : '');
  const [error, setError] = useState('');
  const used = state.housemates.some((h) => h.roomId === id);

  const save = () => {
    const w = weight.trim() ? Number(weight) : undefined;
    if (!name.trim()) return setError('Give the room a name.');
    if (w != null && (!Number.isFinite(w) || w <= 0)) return setError('Room weight must be a number above 0, or empty.');
    saveRoom({ id: existing?.id ?? newId(), name: name.trim(), weight: w });
    router.back();
  };

  return (
    <>
      <Stack.Screen options={{ title: existing ? 'Edit room' : 'Add room' }} />
      <Screen footer={<Button title="Save" onPress={save} />}>
        <Card>
          <Field label="Name">
            <Input value={name} onChangeText={setName} />
          </Field>
          <Field
            label="Room weight (optional)"
            hint="Leave empty to use each person's own weight. If set, the room's weight is split equally between the people in it on each day."
          >
            <Input value={weight} onChangeText={setWeight} keyboardType="decimal-pad" placeholder="e.g. 2" />
          </Field>
          {error ? <ErrorText>{error}</ErrorText> : null}
        </Card>
        {existing ? (
          <ConfirmButton
            title="Delete room"
            confirmTitle="Tap again to delete"
            disabled={used}
            onConfirm={() => {
              deleteRoom(existing.id);
              router.back();
            }}
          />
        ) : null}
        {existing && used ? <ErrorText>Someone lives (or lived) in this room, so it can't be deleted.</ErrorText> : null}
      </Screen>
    </>
  );
}
