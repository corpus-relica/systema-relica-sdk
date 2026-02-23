/**
 * Authentication error thrown when a user token is required but not provided.
 *
 * Consuming apps can catch this with `instanceof AuthenticationError`
 * and map it to HTTP 401 responses.
 */
export class AuthenticationError extends Error {
  readonly code = 'AUTHENTICATION_REQUIRED';

  constructor(message = 'User authentication required for data access') {
    super(message);
    this.name = 'AuthenticationError';
    Object.setPrototypeOf(this, AuthenticationError.prototype);
  }
}
