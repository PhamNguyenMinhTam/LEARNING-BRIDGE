import type { ApiResponse, DatabaseId } from "./api.js";

export const userRoles = ["SPECIALIST", "PARENT", "ADMIN"] as const;
export const registrationRoles = ["SPECIALIST", "PARENT"] as const;
export type UserRole = (typeof userRoles)[number];
export type AccountStatus = "ACTIVE" | "DISABLED" | "ERASED";
export interface PublicUser {
  id: DatabaseId;
  displayName: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
}

export interface LoginRequest {
  email: string;
  password: string;
}
export interface RegisterRequest extends LoginRequest {
  displayName: string;
  role: (typeof registrationRoles)[number];
}

export type AuthenticationResponse = ApiResponse<{ user: PublicUser }>;
export type CurrentUserResponse = AuthenticationResponse;
export type CsrfResponse = ApiResponse<{ csrfToken: string }>;
export type AuthErrorCode =
  | "VALIDATION_ERROR"
  | "INVALID_CREDENTIALS"
  | "AUTHENTICATION_REQUIRED"
  | "ACCESS_DENIED"
  | "CSRF_VALIDATION_FAILED"
  | "RATE_LIMIT_EXCEEDED"
  | "EMAIL_UNAVAILABLE";

export const passwordRules = { minLength: 15, maxLength: 128 } as const;
const emailAtom = "[a-z0-9!#$%&'*+/=?^_`{|}~-]+";
const emailLabel = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
const loginProperties = {
  email: {
    type: "string",
    maxLength: 254,
    pattern:
      "^(?=[^@]{1,64}@)" +
      emailAtom +
      "(?:[.]" +
      emailAtom +
      ")*@" +
      emailLabel +
      "(?:[.]" +
      emailLabel +
      ")+$",
  },
  password: {
    type: "string",
    ...passwordRules,
    pattern: "^[^\\uD800-\\uDFFF]+$",
  },
} as const;
export const loginSchema = {
  type: "object",
  additionalProperties: false,
  required: ["email", "password"],
  properties: {
    ...loginProperties,
    password: { ...loginProperties.password, minLength: 1 },
  },
} as const;
export const registerSchema = {
  type: "object",
  additionalProperties: false,
  required: ["email", "password", "displayName", "role"],
  properties: {
    ...loginProperties,
    displayName: {
      type: "string",
      minLength: 1,
      maxLength: 100,
      pattern: "^[^\\u0000-\\u001f\\u007f]+$",
    },
    role: { enum: registrationRoles },
  },
} as const;

export const childModeOperations = [
  "view_assigned_activity",
  "start_run",
  "submit_trial",
  "request_help",
  "pause_run",
  "end_run",
] as const;
export type ChildModeOperation = (typeof childModeOperations)[number];

export interface ChildModeScope {
  audience: "mindora-child-run";
  parentSessionId: DatabaseId;
  childId: DatabaseId;
  assignmentId: DatabaseId;
  runId: DatabaseId;
  expiresAt: number;
}
