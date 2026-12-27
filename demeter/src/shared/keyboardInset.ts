import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

type Area = { top: number; bottom: number; height: number };

function useNativeKeyboard(enabled: boolean) {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    setHeight(Keyboard.metrics()?.height ?? 0);
    const show = Keyboard.addListener('keyboardDidShow', (e) => setHeight(Math.max(0, e.endCoordinates.height)));
    const hide = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [enabled]);
  return height;
}

/** Alto del teclado sobre el área segura inferior. */
export function useKeyboardInset() {
  const native = useNativeKeyboard(Platform.OS === 'android');
  const [inset, setInset] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const sync = () => {
      const viewport = window.visualViewport;
      if (!viewport) {
        setInset(0);
        return;
      }
      // El zoom con dos dedos también reduce el viewport visual; no es el teclado.
      if (viewport.scale > 1.01) {
        setInset(0);
        return;
      }
      setInset(Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop)));
    };
    sync();
    window.visualViewport?.addEventListener('resize', sync);
    window.visualViewport?.addEventListener('scroll', sync);
    window.addEventListener('resize', sync);
    return () => {
      window.visualViewport?.removeEventListener('resize', sync);
      window.visualViewport?.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    };
  }, []);
  return Platform.OS === 'android' ? native : inset;
}

/** Espacio visible para una hoja; Safari puede desplazar toda la vista al abrir el teclado. */
export function useKeyboardViewport() {
  const native = useNativeKeyboard(Platform.OS === 'android');
  const [area, setArea] = useState<Area | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.visualViewport) return;
    const viewport = window.visualViewport;
    const sync = () => {
      const top = Math.max(0, Math.round(viewport.offsetTop));
      const height = Math.round(viewport.height);
      const bottom = Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
      const open = viewport.scale <= 1.01 && window.innerHeight - viewport.height > 100;
      setArea((prev) => {
        if (!open) return null;
        if (prev && prev.top === top && prev.bottom === bottom && prev.height === height) return prev;
        return { top, bottom, height };
      });
    };
    sync();
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    window.addEventListener('resize', sync);
    return () => {
      viewport.removeEventListener('resize', sync);
      viewport.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    };
  }, []);
  return area;
}

/** Android edge-to-edge no redimensiona la ventana al abrir el teclado. */
export function useAndroidKeyboard() {
  return useNativeKeyboard(Platform.OS === 'android');
}

/** Mantiene visible el campo enfocado sin cambiar el foco ni el texto. */
export function useRevealFocusedInput() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || !window.visualViewport) return;
    const viewport = window.visualViewport;
    let frame = 0;
    let second = 0;
    const reveal = () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(second);
      frame = requestAnimationFrame(() => {
        second = requestAnimationFrame(() => {
          const active = document.activeElement;
          if (!(active instanceof HTMLElement) || !active.matches('input, textarea')) return;
          if (viewport.scale > 1.01 || window.innerHeight - viewport.height <= 100) return;
          let scroller = active.parentElement;
          while (scroller && scroller !== document.body) {
            const overflow = getComputedStyle(scroller).overflowY;
            if ((overflow === 'auto' || overflow === 'scroll') && scroller.scrollHeight > scroller.clientHeight + 1) break;
            scroller = scroller.parentElement;
          }
          if (!scroller || scroller === document.body) return;
          const box = scroller.getBoundingClientRect();
          const top = Math.max(box.top, viewport.offsetTop) + 8;
          const bottom = Math.min(box.bottom, viewport.offsetTop + viewport.height) - 8;
          if (bottom <= top) return;
          const rect = active.getBoundingClientRect();
          if (rect.top < top) scroller.scrollTop -= top - rect.top;
          else if (rect.bottom > bottom) scroller.scrollTop += Math.min(rect.bottom - bottom, rect.top - top);
        });
      });
    };
    document.addEventListener('focusin', reveal);
    viewport.addEventListener('resize', reveal);
    window.addEventListener('resize', reveal);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(second);
      document.removeEventListener('focusin', reveal);
      viewport.removeEventListener('resize', reveal);
      window.removeEventListener('resize', reveal);
    };
  }, []);
}
