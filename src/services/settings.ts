/** The owner's Anthropic API key for reading bills, kept in the phone's secure storage. */
import * as SecureStore from 'expo-secure-store';

const KEY = 'anthropic-api-key';

export async function getApiKey(): Promise<string | null> {
  return SecureStore.getItemAsync(KEY);
}

export async function setApiKey(value: string): Promise<void> {
  const v = value.trim();
  if (v) await SecureStore.setItemAsync(KEY, v);
  else await SecureStore.deleteItemAsync(KEY);
}
