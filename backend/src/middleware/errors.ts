import { AuthError } from "../modules/auth/auth-error.js";
import type { ApiError, ApiErrorCode } from "@mindora/shared";
import type { ErrorRequestHandler, RequestHandler, Response } from "express";

const unavailableCodes = new Set([
  "ECONNREFUSED",
  "ETIMEDOUT",
  "ECONNRESET",
  "PROTOCOL_CONNECTION_LOST",
  "ER_CON_COUNT_ERROR",
]);

function sendError(
  response: Response<ApiError>,
  status: number,
  code: ApiErrorCode,
  message: string,
) {
  response
    .status(status)
    .json({ success: false, data: null, error: { code, message } });
}

export const notFound: RequestHandler = (_request, response) => {
  sendError(response, 404, "NOT_FOUND", "Endpoint not found.");
};

export const handleError: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next,
) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (error instanceof AuthError) {
    sendError(response, error.status, error.code, error.message);
    return;
  }
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? error.code
      : undefined;
  if (typeof code === "string" && unavailableCodes.has(code)) {
    sendError(
      response,
      503,
      "DATABASE_UNAVAILABLE",
      "The database is temporarily unavailable.",
    );
    return;
  }
  const type =
    typeof error === "object" && error !== null && "type" in error
      ? error.type
      : undefined;

  switch (type) {
    case "entity.parse.failed":
      sendError(
        response,
        400,
        "INVALID_JSON",
        "Request body must contain valid JSON.",
      );
      break;
    case "entity.too.large":
      sendError(
        response,
        413,
        "PAYLOAD_TOO_LARGE",
        "Request body exceeds the allowed size.",
      );
      break;
    case "charset.unsupported":
    case "encoding.unsupported":
      sendError(
        response,
        415,
        "UNSUPPORTED_BODY",
        "Request body encoding is unsupported.",
      );
      break;
    case "request.aborted":
    case "request.size.invalid":
      sendError(
        response,
        400,
        "INVALID_JSON",
        "The JSON request body could not be read.",
      );
      break;
    default:
      sendError(
        response,
        500,
        "INTERNAL_ERROR",
        "An unexpected error occurred.",
      );
  }
};
