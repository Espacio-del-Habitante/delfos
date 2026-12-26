import { useEffect, useState } from 'react';
import { Platform, View, StyleSheet } from 'react-native';
import { MercadoScreen } from '../features/mercado/screens/MercadoScreen';
import { RecipesScreen } from '../features/recipes/screens/RecipesScreen';
import { HistoryScreen } from '../features/history/screens/HistoryScreen';
import { StatsScreen } from '../features/stats/screens/StatsScreen';
import { SettingsScreen } from '../features/settings/screens/SettingsScreen';
import { BottomNav, type BottomNavId } from '../shared/BottomNav';
import { TourBootstrap } from '../features/onboarding/TourBootstrap';
import { colors } from '../shared/theme';
import { AlertHost } from '../shared/AlertHost';

function useVisibleFrame() {
  const [frame, setFrame] = useState<{ height?: number; offsetTop: number }>({ offsetTop: 0 });
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const viewport = window.visualViewport;
    const sync = () => {
      setFrame({
        height: viewport?.height ?? window.innerHeight,
        offsetTop: viewport?.offsetTop ?? 0,
      });
      if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
    };
    sync();
    viewport?.addEventListener('resize', sync);
    viewport?.addEventListener('scroll', sync);
    window.addEventListener('resize', sync);
    return () => {
      viewport?.removeEventListener('resize', sync);
      viewport?.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    };
  }, []);
  return frame;
}

export function AppRoot() {
  const [tab, setTab] = useState<BottomNavId>('mercado');
  const [tourForce, setTourForce] = useState(0);
  const frame = useVisibleFrame();

  return (
    <View
      style={[
        styles.root,
        frame.height ? { height: frame.height, marginTop: frame.offsetTop } : null,
      ]}
    >
      <View style={styles.body}>
        {tab === 'mercado' && (
          <MercadoScreen onOpenSettings={() => setTab('ajustes')} />
        )}
        {tab === 'recetas' && <RecipesScreen />}
        {tab === 'historial' && <HistoryScreen onNewTrip={() => setTab('mercado')} />}
        {tab === 'stats' && <StatsScreen />}
        {tab === 'ajustes' && (
          <SettingsScreen onReplayTour={() => setTourForce((n) => n + 1)} />
        )}
      </View>
      <BottomNav active={tab} onChange={setTab} />
      <TourBootstrap go={setTab} forceToken={tourForce} />
      <AlertHost />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1 },
});
