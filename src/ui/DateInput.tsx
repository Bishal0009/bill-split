/** Date input: native picker on iOS and Android, stored as YYYY-MM-DD. */
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { formatDate, fromISODateLocal, toISODate, type ISODate } from '../core/dates';
import { colors, styles } from './kit';

export interface DateInputProps {
  value: ISODate | undefined;
  onChange: (v: ISODate | undefined) => void;
  optional?: boolean;
  highlight?: boolean;
  placeholder?: string;
}

export function DateInput({ value, onChange, optional, highlight, placeholder = 'Pick a date' }: DateInputProps) {
  const [showIos, setShowIos] = useState(false);
  const current = value ? fromISODateLocal(value) : new Date();
  const open = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: current,
        mode: 'date',
        onChange: (e, d) => {
          if (e.type === 'set' && d) onChange(toISODate(d));
        },
      });
    } else {
      setShowIos((s) => !s);
    }
  };
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Pressable
          onPress={open}
          style={[styles.input, { flex: 1, justifyContent: 'center' }, highlight && { backgroundColor: colors.extracted, borderColor: colors.extractedBorder }]}
        >
          <Text style={{ color: value ? colors.text : '#9aa3ad', fontSize: 16 }}>{value ? formatDate(value, true) : placeholder}</Text>
        </Pressable>
        {optional && value ? (
          <Pressable onPress={() => onChange(undefined)} hitSlop={8}>
            <Text style={{ color: colors.primary }}>Clear</Text>
          </Pressable>
        ) : null}
      </View>
      {Platform.OS === 'ios' && showIos ? (
        <DateTimePicker
          value={current}
          mode="date"
          display="inline"
          onChange={(_e, d) => {
            if (d) onChange(toISODate(d));
          }}
        />
      ) : null}
    </View>
  );
}

