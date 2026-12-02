/** Add bill: upload a PDF, take or pick a photo, or enter manually (spec 3). */
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';

import { keepBillFile } from '../../services/files';
import { emptyFields, newBill, type Bill } from '../../state/model';
import { useStore } from '../../state/store';
import { Body, Button, Card, ErrorText, Muted, Screen } from '../../ui/kit';

export default function AddBillScreen() {
  const { saveBill } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const fromFile = async (uri: string, name: string, mimeType: string) => {
    const bill = newBill('upload');
    bill.file = await keepBillFile(uri, name, mimeType, bill.id);
    open(bill);
  };

  const open = (bill: Bill) => {
    saveBill(bill);
    router.replace(`/bill/${bill.id}/review`);
  };

  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await f();
    } catch (e) {
      setError(`Could not add the bill: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  const pickDocument = () =>
    run(async () => {
      const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
      if (r.canceled) return;
      const a = r.assets[0];
      await fromFile(a.uri, a.name, a.mimeType ?? (a.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'));
    });

  const photo = (camera: boolean) =>
    run(async () => {
      const perm = Platform.OS === 'web' ? { granted: true } : camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setError(camera ? 'Allow camera access to photograph a bill.' : 'Allow photo access to choose a bill photo.');
        return;
      }
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };
      const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (r.canceled) return;
      const a = r.assets[0];
      await fromFile(a.uri, a.fileName ?? 'bill.jpg', a.mimeType ?? 'image/jpeg');
    });

  const manual = () => {
    const bill = newBill('manual');
    bill.fields = emptyFields(false);
    open(bill);
  };

  return (
    <Screen>
      <Card>
        <Body>Upload the bill and BillSplit reads the dates and total for you to check. Or type them in yourself.</Body>
      </Card>
      <Button title="Upload PDF or image file" onPress={pickDocument} busy={busy} />
      {Platform.OS !== 'web' ? <Button title="Take a photo" kind="secondary" onPress={() => photo(true)} disabled={busy} /> : null}
      <Button title="Choose a photo" kind="secondary" onPress={() => photo(false)} disabled={busy} />
      <Button title="Enter manually" kind="secondary" onPress={manual} disabled={busy} />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Muted>The original file is kept with the bill and attached to the shared breakdown.</Muted>
    </Screen>
  );
}
