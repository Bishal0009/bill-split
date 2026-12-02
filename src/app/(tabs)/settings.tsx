/** Settings: the API key used to read bills automatically. */
import { useEffect, useState } from 'react';

import { getApiKey, setApiKey } from '../../services/settings';
import { Body, Button, Card, Field, Input, Muted, Screen, Title } from '../../ui/kit';

export default function SettingsScreen() {
  const [key, setKey] = useState('');
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    getApiKey().then((k) => setSaved(k));
  }, []);

  return (
    <Screen inTabs>
      <Card>
        <Title>Bill reading</Title>
        <Body>
          When you upload a bill, BillSplit sends the bill file to Anthropic's Claude API to read the dates and amount.
          You confirm every value before it is used. Your household data never leaves the phone; only the bill file is sent.
        </Body>
        <Muted>Without a key you can still enter bills by hand.</Muted>
        <Field label={saved ? 'API key (saved, enter a new one to replace it)' : 'Anthropic API key'}>
          <Input value={key} onChangeText={setKey} placeholder="sk-ant-..." autoCapitalize="none" autoCorrect={false} secureTextEntry />
        </Field>
        <Button
          title="Save key"
          disabled={!key.trim()}
          onPress={async () => {
            await setApiKey(key);
            setSaved(key.trim());
            setKey('');
          }}
        />
        {saved ? (
          <>
            <Muted>Key saved: ...{saved.slice(-4)}</Muted>
            <Button
              kind="secondary"
              title="Remove key"
              onPress={async () => {
                await setApiKey('');
                setSaved(null);
              }}
            />
          </>
        ) : null}
      </Card>
    </Screen>
  );
}
