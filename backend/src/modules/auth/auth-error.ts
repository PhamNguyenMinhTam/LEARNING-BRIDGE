import type { ApiErrorCode } from "@mindora/shared";

export class AuthError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ApiErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export const unauthenticated = () =>
  new AuthError(401, "AUTHENTICATION_REQUIRED", "Sign in to continue.");
export const denied = () =>
  new AuthError(403, "ACCESS_DENIED", "Access denied.");
