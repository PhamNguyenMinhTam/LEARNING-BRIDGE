import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";

export function requestContext(logging: boolean): RequestHandler {
  return (request, response, next) => {
    const id = randomUUID();
    response.setHeader("X-Request-Id", id);

    if (logging) {
      const started = performance.now();
      response.once("finish", () => {
        console.info(
          JSON.stringify({
            requestId: id,
            method: request.method,
            status: response.statusCode,
            durationMs: Math.round(performance.now() - started),
          }),
        );
      });
    }

    next();
  };
}
