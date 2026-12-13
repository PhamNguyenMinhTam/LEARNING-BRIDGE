import type { UserRole } from "@mindora/shared";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { CookieOptions, Request, RequestHandler } from "express";
import type { Environment } from "../../config/env.js";
import { AuthError, denied, unauthenticated } from "./auth-error.js";
import {
  tokenPattern,
  type AuthContext,
  type AuthService,
} from "./auth.service.js";

declare module "express-serve-static-core" {
  interface Request {
    auth?: AuthContext;
  }
}

function readCookie(request: Request, name: string) {
  const matches = request.headers.cookie
    ?.split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith(name + "="));
  const token =
    matches?.length === 1 ? matches[0]?.slice(name.length + 1) : undefined;
  return token && tokenPattern.test(token) ? token : undefined;
}

export function createAuthMiddleware(
  environment: Environment,
  service?: AuthService,
) {
  const { auth: config, frontendOrigin } = environment;
  const csrfCookie = config.secure ? "__Host-mindora_csrf" : "mindora_csrf";
  const cookieOptions: CookieOptions = {
    httpOnly: true,
    secure: config.secure,
    sameSite: "strict",
    path: "/",
  };
  const sessionToken = (request: Request) =>
    readCookie(request, config.cookieName);
  const csrfToken = (nonce: string, session: string | undefined) =>
    createHmac("sha256", config.csrfKey)
      .update("mindora-csrf-v1:" + nonce + ":" + (session ?? ""))
      .digest("base64url");

  const bootstrap: RequestHandler = (request, response) => {
    const origin = request.get("Origin");
    if (origin && origin !== frontendOrigin) throw denied();
    let nonce = readCookie(request, csrfCookie);
    if (!nonce) {
      nonce = randomBytes(32).toString("base64url");
      response.cookie(csrfCookie, nonce, {
        ...cookieOptions,
        maxAge: config.absoluteSeconds * 1000,
      });
    }
    response.set("Cache-Control", "no-store").json({
      success: true,
      data: { csrfToken: csrfToken(nonce, sessionToken(request)) },
      error: null,
    });
  };

  const protectWrites: RequestHandler = (request, _response, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return next();
    const nonce = readCookie(request, csrfCookie);
    const supplied = request.get("X-CSRF-Token");
    if (
      request.get("Origin") !== frontendOrigin ||
      !nonce ||
      !supplied ||
      !tokenPattern.test(supplied) ||
      !timingSafeEqual(
        Buffer.from(supplied),
        Buffer.from(csrfToken(nonce, sessionToken(request))),
      )
    )
      throw new AuthError(
        403,
        "CSRF_VALIDATION_FAILED",
        "Request verification failed. Please try again.",
      );
    next();
  };

  const requireAuthentication: RequestHandler = async (
    request,
    response,
    next,
  ) => {
    response.set("Cache-Control", "no-store");
    // Future child-mode credentials use a separate transport and route surface.
    if (request.get("X-Child-Capability") !== undefined)
      throw unauthenticated();
    const token = sessionToken(request);
    if (!token) throw unauthenticated();
    if (!service)
      throw new AuthError(
        503,
        "DATABASE_UNAVAILABLE",
        "Authentication is temporarily unavailable.",
      );
    request.auth = await service.resolve(token);
    if (!request.auth) throw unauthenticated();
    next();
  };
  const learningAccess =
    (allowAdult = false, touch = true): RequestHandler =>
    async (req, res, next) => {
      res.set("Cache-Control", "no-store");
      const token = sessionToken(req);
      req.auth =
        token && service
          ? await service.resolve(token, true, touch)
          : undefined;
      if (!req.auth?.learningChildId && allowAdult)
        return requireAuthentication(req, res, next);
      if (!req.auth?.learningChildId)
        throw new AuthError(
          401,
          "CHILD_MODE_REQUIRED",
          "Launch learning from the parent workspace.",
        );
      next();
    };
  return {
    learningAccess,
    bootstrap,
    protectWrites,
    requireAuthentication,
    sessionToken,
    cookieOptions,
  };
}

export function requireRole(...allowedRoles: UserRole[]): RequestHandler {
  return (request, _response, next) => {
    if (!request.auth) throw unauthenticated();
    if (!allowedRoles.includes(request.auth.user.role)) throw denied();
    next();
  };
}

export function rateLimit(
  limit: number,
  key: (request: Request) => string | undefined,
  windowSeconds = 60,
): RequestHandler {
  const counts = new Map<string, number>();
  let windowEnds = 0;
  return (request, response, next) => {
    const id = key(request);
    if (id === undefined) return next();
    const now = Date.now();
    if (now >= windowEnds) {
      counts.clear();
      windowEnds = now + windowSeconds * 1000;
    }
    const count = counts.get(id) ?? 0;
    if (count >= limit || (!counts.has(id) && counts.size >= 10000)) {
      response.set("Retry-After", String(Math.ceil((windowEnds - now) / 1000)));
      throw new AuthError(
        429,
        "RATE_LIMIT_EXCEEDED",
        "Too many attempts. Please try again shortly.",
      );
    }
    counts.set(id, count + 1);
    next();
  };
}
