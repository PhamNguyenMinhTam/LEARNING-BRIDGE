import { randomBytes } from "node:crypto";

export function readAuthConfig(
  source: NodeJS.ProcessEnv,
  { production, secure }: { production: boolean; secure: boolean },
) {
  function lifetime(key: string, fallback: number, maximum: number) {
    const raw = source[key] ?? String(fallback);
    const seconds = Number(raw);
    if (!/^\d+$/.test(raw) || seconds < 1 || seconds > maximum)
      throw new Error(
        key +
          " must be an integer number of seconds between 1 and " +
          maximum +
          ".",
      );
    return seconds;
  }
  const absoluteSeconds = lifetime("AUTH_ABSOLUTE_SECONDS", 43200, 604800);
  const idleSeconds = lifetime("AUTH_IDLE_SECONDS", 1800, absoluteSeconds);
  const key = source.AUTH_CSRF_SECRET;
  if ((production || key !== undefined) && !/^[a-f0-9]{64}$/i.test(key ?? ""))
    throw new Error("AUTH_CSRF_SECRET must contain 64 hexadecimal characters.");
  if (production && /^([a-f0-9]{2})\1{31}$/i.test(key ?? ""))
    throw new Error("AUTH_CSRF_SECRET must be generated from random bytes.");
  return {
    absoluteSeconds,
    idleSeconds,
    csrfKey: key ? Buffer.from(key, "hex") : randomBytes(32),
    secure,
    cookieName: secure ? "__Host-mindora_session" : "mindora_session",
  };
}
export type AuthConfig = ReturnType<typeof readAuthConfig>;
