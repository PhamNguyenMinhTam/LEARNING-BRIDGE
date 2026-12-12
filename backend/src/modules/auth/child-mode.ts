import type { RequestHandler } from "express";
import { denied } from "./auth-error.js";

// Mount this guard until run issuance, live authority checks and adult re-entry are available.
export const requireChildMode: RequestHandler = () => {
  throw denied();
};
