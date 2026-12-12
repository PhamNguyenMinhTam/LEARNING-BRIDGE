import { hash, verify } from "@node-rs/argon2";
import { randomBytes } from "node:crypto";

// The library defaults to Argon2id v19 and generates a fresh salt.
const options = {
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
};
export const hashPassword = (password: string) => hash(password, options);

export function passwordVerifier() {
  let dummy: Promise<string> | undefined;
  return async (storedHash: string | null | undefined, password: string) => {
    const enrolled = storedHash?.startsWith("$argon2id$");
    const verifier = enrolled
      ? storedHash!
      : await (dummy ??= hashPassword(randomBytes(32).toString("hex")));
    // Password hashing library errors propagate as service failures.
    return (await verify(verifier, password)) && Boolean(enrolled);
  };
}
