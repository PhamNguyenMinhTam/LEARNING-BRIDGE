import {
  loginSchema,
  registerSchema,
  type LoginRequest,
  type RegisterRequest,
} from "@mindora/shared";
import { Ajv } from "ajv";
import { Router, type Request, type Response } from "express";
import { createHash } from "node:crypto";
import type { Environment } from "../../config/env.js";
import { AuthError } from "./auth-error.js";
import { createAuthMiddleware, rateLimit } from "./auth.middleware.js";
import type { AuthService } from "./auth.service.js";

const ajv = new Ajv();
const validateLogin = ajv.compile<LoginRequest>(loginSchema);
const validateRegister = ajv.compile<RegisterRequest>(registerSchema);

function normalized(body: unknown): unknown {
  if (!body || typeof body !== "object" || Array.isArray(body)) return body;
  const input = body as Record<string, unknown>;
  return {
    ...input,
    ...(typeof input.email === "string" && {
      email: input.email.trim().toLowerCase(),
    }),
    ...(typeof input.displayName === "string" && {
      displayName: input.displayName.trim(),
    }),
  };
}

function ok<T>(response: Response, data: T, status = 200) {
  response.status(status).json({ success: true, data, error: null });
}

export function createAuthRouter(
  environment: Environment,
  middleware: ReturnType<typeof createAuthMiddleware>,
  service?: AuthService,
) {
  const router = Router();
  const { sessionToken, cookieOptions, requireAuthentication, bootstrap } =
    middleware;
  const { cookieName, absoluteSeconds } = environment.auth;
  const ip = (request: Request) => request.ip ?? "unknown";
  const byAccount = rateLimit(20, (request) => {
    const input = normalized(request.body);
    if (!validateLogin(input)) return;
    return createHash("sha256").update(input.email).digest("hex");
  });
  const auth = () => {
    if (!service)
      throw new AuthError(
        503,
        "DATABASE_UNAVAILABLE",
        "Authentication is temporarily unavailable.",
      );
    return service;
  };
  router.use((_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });
  router.get("/csrf", rateLimit(60, ip), bootstrap);
  router.post("/register", rateLimit(10, ip), async (request, response) => {
    const input = normalized(request.body);
    if (!validateRegister(input))
      throw new AuthError(
        400,
        "VALIDATION_ERROR",
        "Enter a valid name, email, account type and 15–128 character password.",
      );
    ok(response, { user: await auth().register(input) }, 201);
  });
  router.post(
    "/login",
    rateLimit(30, ip),
    byAccount,
    async (request, response) => {
      const input = normalized(request.body);
      if (!validateLogin(input))
        throw new AuthError(
          400,
          "VALIDATION_ERROR",
          "Enter a valid email and password.",
        );
      const { user, token } = await auth().login(input, sessionToken(request));
      response.cookie(cookieName, token, {
        ...cookieOptions,
        maxAge: absoluteSeconds * 1000,
      });
      ok(response, { user });
    },
  );
  router.get("/me", requireAuthentication, (request, response) =>
    ok(response, { user: request.auth!.user }),
  );
  router.post("/logout", async (request, response) => {
    const token = sessionToken(request);
    if (token) await auth().logout(token);
    response.clearCookie(cookieName, cookieOptions);
    ok(response, null);
  });
  router.post(
    "/logout-all",
    requireAuthentication,
    async (request, response) => {
      await auth().logoutAll(request.auth!.user.id);
      response.clearCookie(cookieName, cookieOptions);
      ok(response, null);
    },
  );
  return router;
}
