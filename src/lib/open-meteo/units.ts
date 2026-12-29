/** Celsius to Fahrenheit, rounded. Apart from the mappers so the browser can use it without zod. */
export function toFahrenheit(c: number): number {
  return Math.round((c * 9) / 5 + 32);
}
