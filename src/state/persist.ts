/** Saves app state on the phone in a local SQLite database (expo-sqlite key-value store). */
import Storage from 'expo-sqlite/kv-store';

export function loadRaw(key: string): string | null {
  return Storage.getItemSync(key);
}

export function saveRaw(key: string, value: string): void {
  Storage.setItemAsync(key, value).catch((e) => console.warn('Could not save', e));
}
