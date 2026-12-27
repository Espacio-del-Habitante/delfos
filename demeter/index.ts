import { registerRootComponent } from 'expo';
import { Platform } from 'react-native';

import App from './App';
import { tokens } from './src/shared/theme';

if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.documentElement.lang = 'es';
  const focusStyle = document.createElement('style');
  focusStyle.textContent = `:is(input, textarea, select):focus-visible { outline: 2px solid ${tokens.color.focus}; }`;
  document.head.appendChild(focusStyle);
  const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (viewport && !viewport.content.includes('viewport-fit')) {
    viewport.content += ', viewport-fit=cover';
  }
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
