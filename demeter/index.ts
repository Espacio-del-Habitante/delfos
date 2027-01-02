import { registerRootComponent } from 'expo';
import { Platform } from 'react-native';

import App from './App';
import { tokens } from './src/shared/theme';

if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.documentElement.lang = 'es';
  const focusStyle = document.createElement('style');
  const fields = 'input:not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="range"]):not([type="button"]):not([type="submit"]), textarea, select';
  focusStyle.textContent = `
    :is(${fields}):focus { outline: none; caret-color: ${tokens.color.brand.primary}; }
    [data-field-focus="border"] {
      border-color: ${tokens.color.focus} !important;
      background-color: ${tokens.color.brand.light} !important;
    }
    [data-field-focus="error"] {
      background-color: ${tokens.color.expiration.light} !important;
    }
    [data-field-focus="fill"] {
      background-color: ${tokens.color.brand.light} !important;
      border-radius: ${tokens.radius.medium}px;
    }
  `;
  document.head.appendChild(focusStyle);

  const errorColors = [tokens.color.status.danger, tokens.color.expiration.text].map((hex) =>
    `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`);
  let focused: HTMLElement | null = null;
  let observer: MutationObserver | null = null;
  const clearFocus = () => {
    observer?.disconnect();
    observer = null;
    document.querySelectorAll('[data-field-focus]').forEach((el) => el.removeAttribute('data-field-focus'));
    focused = null;
  };
  const hasBorder = (el: HTMLElement) => {
    const style = getComputedStyle(el);
    return parseFloat(style.borderTopWidth) > 0 && style.borderTopStyle !== 'none';
  };
  document.addEventListener('focusin', (event) => {
    clearFocus();
    const el = event.target;
    if (!(el instanceof HTMLElement) || !el.matches(fields)) return;
    focused = el;
    let target: HTMLElement | null = hasBorder(el) ? el : null;
    if (!target) {
      // ponytail: busca el contenedor en tres niveles; los campos más anidados usarían un fondo propio.
      for (let parent = el.parentElement, depth = 0; parent && depth < 3; parent = parent.parentElement, depth++) {
        if (hasBorder(parent)) {
          if (parent.getBoundingClientRect().height <= 220) target = parent;
          break;
        }
      }
    }
    const container = target || el;
    const update = () => {
      container.removeAttribute('data-field-focus');
      const style = getComputedStyle(container);
      const error = el.getAttribute('aria-invalid') === 'true' ||
        errorColors.includes(style.borderTopColor);
      container.setAttribute('data-field-focus', error ? 'error' : target ? 'border' : 'fill');
    };
    update();
    observer = new MutationObserver(update);
    observer.observe(container, { attributes: true, attributeFilter: ['class', 'style', 'aria-invalid'] });
    if (container !== el) observer.observe(el, { attributes: true, attributeFilter: ['class', 'style', 'aria-invalid'] });
  });
  document.addEventListener('focusout', (event) => {
    if (event.target === focused) clearFocus();
  });
  const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (viewport && !viewport.content.includes('viewport-fit')) {
    viewport.content += ', viewport-fit=cover';
  }
}

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
