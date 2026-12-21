export const brand = '#D81B4F';

// One look everywhere: the dark, cinematic "night" palette of the website and sign-in screen.
const night = {
  bg: '#14030B',
  card: '#230A18',
  raised: '#2E0F21',
  soft: '#311224',
  ink: '#FFF5F8',
  mute: '#C3A2B0',
  line: '#43203A',
  brand,
  brandHi: '#FF4D80',
  brandDeep: '#7A0D2C',
  spark: '#FFC83D',
  sparkInk: '#3B2600',
  pink: '#FF9AB6',
  danger: '#FF5A6E',
  verified: '#2F80FF',
  dark: true,
};

export function useTheme() {
  return night;
}

/** Brand typefaces: Sora for headings, DM Sans for everything else. Loaded in app/_layout.js. */
export const fonts = {
  display: 'Sora_700Bold',
  displayHeavy: 'Sora_800ExtraBold',
  body: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  bold: 'DMSans_700Bold',
};
export function font(weight, size = 16) {
  const w = Number(weight) || 400;
  if (w >= 700) return size >= 19 ? (w >= 800 ? fonts.displayHeavy : fonts.display) : fonts.bold;
  if (w >= 500) return fonts.medium;
  return fonts.body;
}
