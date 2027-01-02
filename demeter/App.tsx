import { useCallback, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from '@expo-google-fonts/inter';
import { TourGuideProvider, TourGuideOverlay } from '@wrack/react-native-tour-guide';
import { AppRoot } from './src/app/AppRoot';
import { MercappSplash } from './src/features/onboarding/MercappSplash';
import { colors } from './src/shared/theme';
import { BrandLogo } from './src/shared/assets';

export default function App() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
  Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });
  const [splashDone, setSplashDone] = useState(false);
  const onSplashDone = useCallback(() => setSplashDone(true), []);

  if (!fontsLoaded) {
    return (
<View style={styles.boot}>
        <BrandLogo width={236} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <TourGuideProvider>
        {splashDone ? (
          <>
            <AppRoot />
            <TourGuideOverlay />
          </>
        ) : (
          <MercappSplash onDone={onSplashDone} />
        )}
      </TourGuideProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
});
