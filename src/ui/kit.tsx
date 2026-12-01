/** Small set of shared UI pieces so every screen looks the same. */
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { formatDate, fromISODateLocal, toISODate, type ISODate } from '../core/dates';

export const colors = {
  bg: '#f4f6f8',
  card: '#ffffff',
  text: '#1b1f24',
  muted: '#5b6470',
  border: '#d5dae0',
  primary: '#1f6feb',
  primaryText: '#ffffff',
  danger: '#c62828',
  extracted: '#fff4d6',
  extractedBorder: '#e0a800',
  ok: '#1a7f37',
};

export function Screen({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={styles.title}>{children}</Text>;
}

export function Muted({ children }: { children: ReactNode }) {
  return <Text style={styles.muted}>{children}</Text>;
}

export function Body({ children, bold }: { children: ReactNode; bold?: boolean }) {
  return <Text style={[styles.body, bold && { fontWeight: '600' }]}>{children}</Text>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  return <Text style={styles.error}>{children}</Text>;
}

export function Badge({ label, tone = 'extracted' }: { label: string; tone?: 'extracted' | 'ok' | 'muted' }) {
  const bg = tone === 'extracted' ? colors.extracted : tone === 'ok' ? '#e6f4ea' : '#eef1f4';
  const fg = tone === 'extracted' ? '#7a5a00' : tone === 'ok' ? colors.ok : colors.muted;
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={styles.label}>{label}</Text>
      {children}
      {hint ? <Text style={[styles.muted, { marginTop: 4 }]}>{hint}</Text> : null}
    </View>
  );
}

export function Input(props: TextInputProps & { highlight?: boolean }) {
  const { highlight, style, ...rest } = props;
  return (
    <TextInput
      placeholderTextColor="#9aa3ad"
      {...rest}
      style={[styles.input, highlight && { backgroundColor: colors.extracted, borderColor: colors.extractedBorder }, style]}
    />
  );
}

export function Button({
  title,
  onPress,
  kind = 'primary',
  disabled,
  busy,
}: {
  title: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  busy?: boolean;
}) {
  const bg = kind === 'primary' ? colors.primary : kind === 'danger' ? colors.danger : colors.card;
  const fg = kind === 'secondary' ? colors.primary : colors.primaryText;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        kind === 'secondary' && { borderWidth: 1, borderColor: colors.primary },
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

/** A row of choices; one is selected. */
export function Choice<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T | undefined;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.chip, on && styles.chipOn]}
          >
            <Text style={{ color: on ? colors.primaryText : colors.text }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={styles.checkRow}
    >
      <View style={[styles.checkBox, value && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
        {value ? <Text style={{ color: '#fff', fontWeight: '700' }}>✓</Text> : null}
      </View>
      <Text style={styles.body}>{label}</Text>
    </Pressable>
  );
}

/** Date input: native picker on both platforms, stored as YYYY-MM-DD. */
export function DateInput({
  value,
  onChange,
  optional,
  highlight,
  placeholder = 'Pick a date',
}: {
  value: ISODate | undefined;
  onChange: (v: ISODate | undefined) => void;
  optional?: boolean;
  highlight?: boolean;
  placeholder?: string;
}) {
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

export function Row({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 8 }, style]}>{children}</View>;
}

export const styles = StyleSheet.create({
  screen: { padding: 16, paddingBottom: 40, gap: 12 },
  footer: { padding: 16, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.card, gap: 8 },
  card: { backgroundColor: colors.card, borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#e3e7eb' },
  title: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 8 },
  body: { fontSize: 15, color: colors.text, lineHeight: 21 },
  muted: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  error: { fontSize: 14, color: colors.danger, marginVertical: 2 },
  label: { fontSize: 13, fontWeight: '600', color: colors.muted, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    minHeight: 44,
    fontSize: 16,
    color: colors.text,
    backgroundColor: '#fff',
  },
  button: { minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonText: { fontSize: 16, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff' },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  badge: { alignSelf: 'flex-start', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  checkBox: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
});
