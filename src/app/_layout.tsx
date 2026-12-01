import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { StoreProvider } from '../state/store';
import { colors } from '../ui/kit';

export default function RootLayout() {
  return (
    <StoreProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTintColor: colors.primary,
          headerTitleStyle: { color: colors.text },
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Bills' }} />
        <Stack.Screen name="household" options={{ title: 'Household' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="room/[id]" options={{ title: 'Room' }} />
        <Stack.Screen name="housemate/[id]" options={{ title: 'Housemate' }} />
        <Stack.Screen name="bill/new" options={{ title: 'Add bill' }} />
        <Stack.Screen name="bill/[id]/review" options={{ title: 'Review bill' }} />
        <Stack.Screen name="bill/[id]/split" options={{ title: 'Split setup' }} />
        <Stack.Screen name="bill/[id]/index" options={{ title: 'Breakdown' }} />
      </Stack>
    </StoreProvider>
  );
}
