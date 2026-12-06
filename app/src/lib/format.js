/** App-specific formatters. Locale-aware helpers live in `@sos-bridge/i18n`. */
export function formatCode(hex = '') {
  return hex.replace(/(.{4})(?=.)/g, '$1-');
}
