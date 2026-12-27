import { useEffect, useState } from 'react';
import { startExpiryReminderSync } from '../services/expiryReminders';
import { View, StyleSheet } from 'react-native';
import { MercadoScreen } from '../features/mercado/screens/MercadoScreen';
import { RecipesScreen } from '../features/recipes/screens/RecipesScreen';
import { HistoryScreen } from '../features/history/screens/HistoryScreen';
import { StatsScreen } from '../features/stats/screens/StatsScreen';
import { SettingsScreen } from '../features/settings/screens/SettingsScreen';
import { BottomNav, type BottomNavId } from '../shared/BottomNav';
import { TourBootstrap } from '../features/onboarding/TourBootstrap';
import { colors } from '../shared/theme';
import { AlertHost } from '../shared/AlertHost';
import { ProductVisualProvider } from '../shared/ProductIcon';
import { getState, subscribe } from '../services/store';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardViewport, useAndroidKeyboard, useRevealFocusedInput } from '../shared/keyboardInset';

export function AppRoot() {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardViewport();
  const android = useAndroidKeyboard();
  useRevealFocusedInput();
  const [tab, setTab] = useState<BottomNavId>('mercado');
  const [tourForce, setTourForce] = useState(0);
  const [focusFood, setFocusFood] = useState<string | null>(null);
  const [, setStoreTick] = useState(0);

  useEffect(() => startExpiryReminderSync(), []);
  useEffect(() => subscribe(() => setStoreTick((n) => n + 1)), []);

  return (
    <ProductVisualProvider state={getState()}>
    <View style={styles.root}>
      <View
        style={[
          styles.body,
          {
            paddingLeft: insets.left,
            paddingRight: insets.right,
            // Mercado ajusta su propia lista y sus controles flotantes.
            paddingBottom: tab === 'mercado' ? 0 : keyboard?.bottom ?? android,
            paddingTop: keyboard?.top ?? 0,
          },
        ]}
      >
        {tab === 'mercado' && (
          <MercadoScreen
            onOpenSettings={() => setTab('ajustes')}
            onExploreRecipes={(food) => {
              setFocusFood(food);
              setTab('recetas');
            }}
          />
        )}
        {tab === 'recetas' && <RecipesScreen initialFocusFood={focusFood} />}
        {tab === 'historial' && <HistoryScreen onNewTrip={() => setTab('mercado')} />}
        {tab === 'stats' && <StatsScreen />}
        {tab === 'ajustes' && (
          <SettingsScreen
            onReplayTour={() => setTourForce((n) => n + 1)}
            onReset={() => {
              setFocusFood(null);
              setTab('mercado');
              setTourForce((n) => n + 1);
            }}
          />
        )}
      </View>
      <BottomNav
        active={tab}
        onChange={(next) => {
          setFocusFood(null);
          setTab(next);
        }}
      />
      <TourBootstrap go={setTab} forceToken={tourForce} />
      <AlertHost />
    </View>
    </ProductVisualProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1 },
});
