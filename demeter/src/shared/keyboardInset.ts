import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/** Alto del teclado que tapa la parte baja de la pantalla, en web. */
export function useKeyboardInset() {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const sync = () => {
      const viewport = window.visualViewport;
      if (!viewport) {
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
  return inset;
}

/** Espacio visible para una hoja web; Safari puede desplazar toda la vista al abrir el teclado. */
export function useKeyboardViewport() {
  const [area, setArea] = useState<{ top: number; bottom: number; height: number } | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.visualViewport) return;
    const viewport = window.visualViewport;
    const sync = () => {
      const top = Math.max(0, Math.round(viewport.offsetTop));
      const height = Math.round(viewport.height);
      const bottom = Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
      const open = viewport.scale === 1 && window.innerHeight - viewport.height > 100;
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
