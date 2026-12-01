/** Date input for the web preview: the browser's own date field. */
import { createElement } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { DateInputProps } from './DateInput';
import { colors } from './kit';

export type { DateInputProps };

export function DateInput({ value, onChange, optional, highlight }: DateInputProps) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {createElement('input', {
        type: 'date',
        value: value ?? '',
        onChange: (e: { target: { value: string } }) => onChange(e.target.value || undefined),
        style: {
          flex: 1,
          minHeight: 44,
          fontSize: 16,
          padding: '0 12px',
          borderRadius: 8,
          border: `1px solid ${highlight ? colors.extractedBorder : colors.border}`,
          background: highlight ? colors.extracted : '#fff',
          color: colors.text,
          fontFamily: 'inherit',
          boxSizing: 'border-box',
        },
      })}
      {optional && value ? (
        <Pressable onPress={() => onChange(undefined)} hitSlop={8}>
          <Text style={{ color: colors.primary }}>Clear</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
