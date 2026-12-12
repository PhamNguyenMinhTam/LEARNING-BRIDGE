import type { ApiError, ApiErrorCode } from "@mindora/shared";
import type { ErrorRequestHandler, RequestHandler, Response } from "express";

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
