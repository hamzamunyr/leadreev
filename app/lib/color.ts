// Text colour that stays readable on an accent colour (hex like #292929).
export function onAccent(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? "#111111" : "#ffffff";
}

export const isHexColor = (c: string) => /^#[0-9a-fA-F]{6}$/.test(c);
