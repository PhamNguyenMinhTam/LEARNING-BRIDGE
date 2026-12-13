import cors from "cors";

export function configureCors(frontendOrigin: string) {
  return cors({
    origin: (origin, done) => done(null, origin === frontendOrigin),
    credentials: true,
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "X-CSRF-Token", "X-Media-Metadata"],
  });
}
