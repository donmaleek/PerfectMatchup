// Screen size that accounts for the page zoom used on big monitors and TVs (see public/index.html).
import { Platform, useWindowDimensions } from 'react-native';

export function pageZoom() {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || !document.body) return 1;
  const z = parseFloat(getComputedStyle(document.body).zoom);
  return z > 0 ? z : 1;
}

/** Like useWindowDimensions, but in the app's own (zoomed) units on the web. */
export function useScreen() {
  const d = useWindowDimensions();
  const z = pageZoom();
  return z === 1 ? d : { ...d, width: d.width / z, height: d.height / z };
}
