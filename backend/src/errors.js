/**
 * API errors that the Express error middleware knows how to serialize.
 */
export class ApiError extends Error {
  /**
   * @param {number} status HTTP status
   * @param {string} code stable machine code
   * @param {string} message
   * @param {Record<string, unknown>} [details]
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** @param {number} status @param {string} code @param {string} message */
export function badRequest(code, message, details) {
  return new ApiError(400, code, message, details);
}
