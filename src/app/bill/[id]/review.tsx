/**
 * Review bill (spec 3): values read from the bill are tagged "Extracted" and
 * highlighted. The owner confirms or corrects each one. Nothing is used until
 * period start, period end and total are confirmed.
 */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Image, View } from 'react-native';

import { formatDate, isValidISODate } from '../../../core/dates';
import { centsToInput, formatCents, parseAmountToCents } from '../../../core/money';
import { describeExtractError, extractBill } from '../../../services/extract';
import { deleteBillFile, isPdf } from '../../../services/files';
import { BILL_FIELDS, billIsReady, type Bill, type BillFieldName } from '../../../state/model';
import { useBill, useStore } from '../../../state/store';
import { Badge, Body, Button, Card, Check, Choice, DateInput, ErrorText, Field, Input, Muted, Row, Screen } from '../../../ui/kit';

const TYPES = ['Electricity', 'Gas', 'Internet', 'Water', 'Phone'];

function displayExtracted(name: BillFieldName, v: string | null | undefined): string {
  if (v == null || v === '') return 'not found on the bill';
  if (name === 'totalAmount') return formatCents(Number(v));
  if (isValidISODate(v)) return formatDate(v, true);
  return v;
}

export default function ReviewBillScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bill = useBill(id);
  const { updateBill, deleteBill } = useStore();
  const [amountText, setAmountText] = useState(centsToInput(bill?.totalCents));
  const started = useRef(false);

  const runExtraction = async () => {
    if (!bill?.file) return;
    const file = bill.file;
    updateBill(bill.id, (b) => ({ ...b, extraction: { status: 'running' } }));
    try {
      const x = await extractBill(file);
      updateBill(bill.id, (b) => {
        const fields = { ...b.fields };
        const set = (name: BillFieldName, v: string | null) => {
          fields[name] = { extracted: v, confirmed: false };
        };
        set('type', x.type);
        set('provider', x.provider);
        set('periodStart', x.periodStart);
        set('periodEnd', x.periodEnd);
        set('dueDate', x.dueDate);
        set('totalAmount', x.totalCents != null ? String(x.totalCents) : null);
        return {
          ...b,
          type: x.type ?? b.type,
          provider: x.provider ?? b.provider,
          periodStart: x.periodStart ?? b.periodStart,
          periodEnd: x.periodEnd ?? b.periodEnd,
          dueDate: x.dueDate ?? b.dueDate,
          totalCents: x.totalCents ?? b.totalCents,
          fields,
          extraction: { status: 'done' },
        };
      });
      if (x.totalCents != null) setAmountText(centsToInput(x.totalCents));
    } catch (e) {
      updateBill(bill.id, (b) => ({ ...b, extraction: { status: 'failed', error: describeExtractError(e) } }));
    }
  };

  useEffect(() => {
    if (bill?.file && !bill.extraction && !started.current) {
      started.current = true;
      runExtraction();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bill?.id]);

  if (!bill) return <Screen><Body>Bill not found.</Body></Screen>;

  /** Set a value the owner typed or picked: that counts as their confirmation. */
  const setValue = (name: BillFieldName, patch: Partial<Bill>) =>
    updateBill(bill.id, (b) => ({ ...b, ...patch, fields: { ...b.fields, [name]: { ...b.fields[name], confirmed: true } } }));
  const setConfirmed = (name: BillFieldName, confirmed: boolean) =>
    updateBill(bill.id, (b) => ({ ...b, fields: { ...b.fields, [name]: { ...b.fields[name], confirmed } } }));

  const isExtracted = (name: BillFieldName) => bill.fields[name].extracted !== undefined;
  const highlight = (name: BillFieldName) => isExtracted(name) && !bill.fields[name].confirmed;
  const ready = billIsReady(bill);
  const running = bill.extraction?.status === 'running';
  const missing = BILL_FIELDS.filter((f) => f.required && !bill.fields[f.name].confirmed).map((f) => f.label.replace(' (AUD)', ''));

  const fieldHeader = (name: BillFieldName) =>
    isExtracted(name) ? (
      <Row style={{ marginBottom: 6 }}>
        <Badge label="Extracted" />
        <Muted>Read: {displayExtracted(name, bill.fields[name].extracted)}</Muted>
      </Row>
    ) : null;

  const confirmBox = (name: BillFieldName, hasValue: boolean) =>
    hasValue ? <Check label="Confirmed" value={bill.fields[name].confirmed} onChange={(v) => setConfirmed(name, v)} /> : null;

  const confirmAllExtracted = () =>
    updateBill(bill.id, (b) => {
      const fields = { ...b.fields };
      const has: Record<BillFieldName, boolean> = {
        type: !!b.type,
        provider: !!b.provider,
        periodStart: !!b.periodStart,
        periodEnd: !!b.periodEnd,
        dueDate: !!b.dueDate,
        totalAmount: b.totalCents != null,
      };
      for (const f of BILL_FIELDS) if (has[f.name]) fields[f.name] = { ...fields[f.name], confirmed: true };
      return { ...b, fields };
    });

  return (
    <>
      <Stack.Screen options={{ title: bill.source === 'manual' ? 'Enter bill' : 'Review bill' }} />
      <Screen
        footer={
          <>
            {!ready ? <Muted>Confirm {missing.join(', ')} to continue.</Muted> : null}
            {bill.periodStart && bill.periodEnd && bill.periodEnd < bill.periodStart ? (
              <ErrorText>Period end is before period start.</ErrorText>
            ) : null}
            <Button
              title="Continue to split"
              disabled={!ready || (bill.periodEnd ?? '') < (bill.periodStart ?? '')}
              onPress={() => router.push(`/bill/${bill.id}/split`)}
            />
          </>
        }
      >
        {bill.file ? (
          <Card>
            {isPdf(bill.file) ? (
              <Body>PDF attached: {bill.file.name}</Body>
            ) : (
              <Image source={{ uri: bill.file.uri }} style={{ width: '100%', height: 260 }} resizeMode="contain" />
            )}
            <View style={{ height: 8 }} />
            {running ? <Muted>Reading the bill…</Muted> : null}
            {bill.extraction?.status === 'failed' ? (
              <>
                <ErrorText>{bill.extraction.error}</ErrorText>
                <Button kind="secondary" title="Try reading again" onPress={runExtraction} />
              </>
            ) : null}
            {bill.extraction?.status === 'done' ? (
              <>
                <Muted>Values read from the bill are highlighted. Check each one against the bill, correct it if needed, and tick Confirmed.</Muted>
                <View style={{ height: 8 }} />
                <Button kind="secondary" title="Confirm all read values" onPress={confirmAllExtracted} />
              </>
            ) : null}
          </Card>
        ) : null}

        <Card>
          <Field label="Bill type">
            {fieldHeader('type')}
            <Choice options={TYPES.map((t) => ({ value: t, label: t }))} value={TYPES.includes(bill.type) ? bill.type : undefined} onChange={(v) => setValue('type', { type: v })} />
            <View style={{ height: 8 }} />
            <Input value={bill.type} onChangeText={(v) => setValue('type', { type: v })} placeholder="Or type another" highlight={highlight('type')} />
            {confirmBox('type', !!bill.type)}
          </Field>
          <Field label="Provider">
            {fieldHeader('provider')}
            <Input value={bill.provider} onChangeText={(v) => setValue('provider', { provider: v })} placeholder="e.g. AGL" highlight={highlight('provider')} />
            {confirmBox('provider', !!bill.provider)}
          </Field>
          <Field label="Period start (first day the bill covers)">
            {fieldHeader('periodStart')}
            <DateInput value={bill.periodStart} onChange={(v) => setValue('periodStart', { periodStart: v })} highlight={highlight('periodStart')} />
            {confirmBox('periodStart', !!bill.periodStart)}
          </Field>
          <Field label="Period end (last day the bill covers)">
            {fieldHeader('periodEnd')}
            <DateInput value={bill.periodEnd} onChange={(v) => setValue('periodEnd', { periodEnd: v })} highlight={highlight('periodEnd')} />
            {confirmBox('periodEnd', !!bill.periodEnd)}
          </Field>
          <Field label="Due date (optional)">
            {fieldHeader('dueDate')}
            <DateInput value={bill.dueDate} onChange={(v) => setValue('dueDate', { dueDate: v })} optional highlight={highlight('dueDate')} />
            {confirmBox('dueDate', !!bill.dueDate)}
          </Field>
          <Field label="Total amount (AUD)">
            {fieldHeader('totalAmount')}
            <Input
              value={amountText}
              onChangeText={(t) => {
                setAmountText(t);
                const c = parseAmountToCents(t);
                if (c != null) setValue('totalAmount', { totalCents: c });
                else updateBill(bill.id, (b) => ({ ...b, totalCents: undefined, fields: { ...b.fields, totalAmount: { ...b.fields.totalAmount, confirmed: false } } }));
              }}
              keyboardType="decimal-pad"
              placeholder="0.00"
              highlight={highlight('totalAmount')}
            />
            {amountText && parseAmountToCents(amountText) == null ? <ErrorText>Enter an amount like 183.50</ErrorText> : null}
            {confirmBox('totalAmount', bill.totalCents != null)}
          </Field>
          <Muted>The split uses only the period start, period end and total. The whole bill is shared by days lived.</Muted>
        </Card>

        <Button
          kind="danger"
          title="Delete bill"
          onPress={() =>
            Alert.alert('Delete this bill?', 'This removes the bill and its file from the phone.', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: () => {
                  deleteBillFile(bill.file);
                  deleteBill(bill.id);
                  router.dismissTo('/');
                },
              },
            ])
          }
        />
      </Screen>
    </>
  );
}
