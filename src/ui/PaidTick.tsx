/** A small tick box for "paid", meant to sit on the same line as an amount. */
import { Pressable, Text } from 'react-native';

import { colors } from './kit';

export function PaidTick({ paid, onChange, label }: { paid: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: paid }}
      accessibilityLabel={`${label} paid`}
      hitSlop={10}
      onPress={() => onChange(!paid)}
      style={{
        width: 26,
        height: 26,
        borderRadius: 7,
        borderWidth: 2,
        borderColor: paid ? colors.ok : colors.border,
        backgroundColor: paid ? colors.ok : '#fff',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {paid ? <Text style={{ color: '#fff', fontWeight: '800', fontSize: 14 }}>✓</Text> : null}
    </Pressable>
  );
}
