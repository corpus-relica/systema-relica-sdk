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

/**
 * Thrown when the method runtime is unavailable (e.g., Portal endpoint
 * not deployed, Archivist runtime not initialized).
 */
export class MethodRuntimeUnavailableError extends Error {
  readonly code = 'METHOD_RUNTIME_UNAVAILABLE';

  constructor(
    message = 'Method runtime is not available',
    public readonly methodName?: string,
  ) {
    super(message);
    this.name = 'MethodRuntimeUnavailableError';
    Object.setPrototypeOf(this, MethodRuntimeUnavailableError.prototype);
  }
}

/**
 * Thrown when a method invocation fails (method exists but execution errored).
 */
export class MethodInvokeError extends Error {
  readonly code = 'METHOD_INVOKE_FAILED';

  constructor(
    message: string,
    public readonly methodName: string,
    public readonly entityUid: number,
  ) {
    super(message);
    this.name = 'MethodInvokeError';
    Object.setPrototypeOf(this, MethodInvokeError.prototype);
  }
}
