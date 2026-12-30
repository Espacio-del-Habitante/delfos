import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

type Area = { top: number; bottom: number; height: number };

const TEXT_FIELD = 'input:not([type="date"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="range"]), textarea';

/** Área visible con el teclado abierto; null si está cerrado o la vista tiene zoom. */
export function keyboardArea(
  layoutHeight: number,
  viewport: { height: number; offsetTop: number; scale: number },
): Area | null {
  // El zoom con dos dedos también reduce el viewport visual; no es el teclado.
  if (viewport.scale > 1.01 || layoutHeight - viewport.height <= 100) return null;
  return {
    top: Math.max(0, Math.round(viewport.offsetTop)),
    bottom: Math.max(0, Math.round(layoutHeight - viewport.height - viewport.offsetTop)),
    height: Math.round(viewport.height),
  };
}

/** En iOS, innerHeight se encoge cuando la vista se desplaza con el teclado; clientHeight no. */
function readArea() {
  const viewport = window.visualViewport;
  if (!viewport) return null;
  return keyboardArea(Math.max(window.innerHeight, document.documentElement.clientHeight), viewport);
}

function watchViewport(sync: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // WebKit a veces termina de mover la vista después del último evento.
  const later = () => {
    sync();
    clearTimeout(timer);
    timer = setTimeout(sync, 350);
  };
  const viewport = window.visualViewport;
  sync();
  viewport?.addEventListener('resize', later);
  viewport?.addEventListener('scroll', sync);
  window.addEventListener('resize', later);
  document.addEventListener('focusin', later);
  document.addEventListener('focusout', later);
  return () => {
    clearTimeout(timer);
    viewport?.removeEventListener('resize', later);
    viewport?.removeEventListener('scroll', sync);
    window.removeEventListener('resize', later);
    document.removeEventListener('focusin', later);
    document.removeEventListener('focusout', later);
  };
}

function useNativeKeyboard(enabled: boolean) {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    const ios = Platform.OS === 'ios';
    setHeight(Keyboard.metrics()?.height ?? 0);
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => setHeight(Math.max(0, e.endCoordinates.height)));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, [enabled]);
  return height;
}

/** Alto del teclado sobre el borde inferior de la pantalla. */
export function useKeyboardInset() {
  const native = useNativeKeyboard(true);
  const area = useKeyboardViewport();
  return Platform.OS === 'web' ? area?.bottom ?? 0 : native;
}

/** Espacio visible para una hoja; Safari puede desplazar toda la vista al abrir el teclado. */
export function useKeyboardViewport() {
  const [area, setArea] = useState<Area | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.visualViewport) return;
    return watchViewport(() => {
      const next = readArea();
      setArea((prev) =>
        prev && next && prev.top === next.top && prev.bottom === next.bottom && prev.height === next.height ? prev : next);
    });
  }, []);
  return area;
}

/** Ni Android edge-to-edge ni iOS redimensionan la ventana al abrir el teclado. */
export function useNativeKeyboardInset() {
  return useNativeKeyboard(true);
}

export function useKeyboardOpen() {
  const area = useKeyboardViewport();
  const native = useNativeKeyboard(true);
  return !!area || native > 0;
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
          if (!(active instanceof HTMLElement) || !active.matches(TEXT_FIELD)) return;
          if (!readArea()) return;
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
    const stop = watchViewport(reveal);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(second);
      stop();
    };
  }, []);
}
