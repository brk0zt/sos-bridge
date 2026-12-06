/**
 * Typed protocol errors. Codes are stable so the backend can classify a
 * failure without parsing error messages.
 */
export class ProtocolError extends Error {
  /**
   * @param {string} code Stable machine-readable code.
   * @param {string} message Human readable detail.
   * @param {Record<string, unknown>} [meta]
   */
  constructor(code, message, meta = {}) {
    super(message);
    this.name = 'ProtocolError';
    this.code = code;
    this.meta = meta;
  }
}
