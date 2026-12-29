/**
 * iPhone launch screens: iOS shows the one whose size matches the phone exactly while the app opens, so the
 * screen is the app's dark page instead of white. Sizes are CSS px in portrait and device pixels per px.
 * `npm run icons` draws the images into public/splash/; add a row here (and rerun) when a new iPhone size ships.
 */
export interface SplashScreen {
  width: number;
  height: number;
  ratio: number;
  file: string;
}

const screens: [width: number, height: number, ratio: number, phones: string][] = [
  [440, 956, 3, "16 Pro Max, 17 Pro Max"],
  [420, 912, 3, "Air"],
  [402, 874, 3, "16 Pro, 17, 17 Pro"],
  [430, 932, 3, "14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus"],
  [393, 852, 3, "14 Pro, 15, 15 Pro, 16, 16e"],
  [428, 926, 3, "12 Pro Max, 13 Pro Max, 14 Plus"],
  [390, 844, 3, "12, 12 Pro, 13, 13 Pro, 14"],
  [375, 812, 3, "X, XS, 11 Pro, 12 mini, 13 mini"],
  [414, 896, 3, "XS Max, 11 Pro Max"],
  [414, 896, 2, "XR, 11"],
  [414, 736, 3, "8 Plus"],
  [375, 667, 2, "SE (2nd and 3rd generation), 8"],
];

export const SPLASH_SCREENS: SplashScreen[] = screens.map(([width, height, ratio]) => ({
  width,
  height,
  ratio,
  file: `iphone-${width * ratio}x${height * ratio}.png`,
}));

/** The media query that picks a launch screen for one phone. */
export function splashMedia({ width, height, ratio }: SplashScreen): string {
  return `(device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)`;
}
