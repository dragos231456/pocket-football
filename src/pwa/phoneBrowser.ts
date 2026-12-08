import { Platform } from 'react-native';

const query = (q: string) => (Platform.OS === 'web' && typeof window !== 'undefined' ? window.matchMedia(q) : null);

/**
 * Running in a phone or tablet's browser, or from its home screen: the game
 * fills the screen. In a computer's browser it is drawn inside a phone shape.
 */
export const isPhoneBrowser = query('(pointer: coarse)')?.matches ?? false;

/**
 * Calls back whenever a phone running the web version is turned upright.
 * (The iPhone doesn't let web apps lock the screen to landscape.)
 */
export function onTurnedUpright(callback: () => void): () => void {
  const upright = isPhoneBrowser ? query('(orientation: portrait)') : null;
  const listener = (e: MediaQueryListEvent) => {
    if (e.matches) callback();
  };
  upright?.addEventListener('change', listener);
  return () => upright?.removeEventListener('change', listener);
}
