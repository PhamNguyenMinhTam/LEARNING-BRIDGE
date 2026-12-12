import cors from "cors";

export function configureCors(frontendOrigin: string) {
  return cors({ origin: frontendOrigin });
}
