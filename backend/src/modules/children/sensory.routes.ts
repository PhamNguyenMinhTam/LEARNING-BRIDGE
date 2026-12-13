import {
  defaultSensory,
  sensoryThemes,
  type SensorySettings,
} from "@mindora/shared";
import { Ajv } from "ajv";
import { Router } from "express";
import type { Pool, PoolConnection } from "mysql2/promise";
import type { createAuthMiddleware } from "../auth/auth.middleware.js";
import { AuthError } from "../auth/auth-error.js";
import {
  invalid,
  ok,
  rows,
  withPatient,
} from "../specialist-workspace/patient-access.js";

const values = (...entries: unknown[]) => ({ enum: entries });
const properties = {
  theme: values("neutral", ...sensoryThemes),
  backgroundPalette: values(
    "plain",
    "neutral",
    "botanical",
    "ocean",
    "cloud",
    "lavender",
  ),
  contrast: values("standard", "high", "clear"),
  imageScale: { type: "number", minimum: 0.8, maximum: 1.5 },
  decorationLevel: values("off", "low", "normal"),
  audioVolume: { type: "integer", minimum: 0, maximum: 100 },
  instructionAudio: { type: "boolean" },
  motionLevel: values("normal", "reduced", "disabled"),
  mascotVisible: { type: "boolean" },
  instructionPresentation: values("text_visual"),
  reducedMotion: { type: "boolean" },
};
const ajv = new Ajv();
const validate = ajv.compile<{ revision: number; settings: SensorySettings }>({
  type: "object",
  required: ["revision", "settings"],
  additionalProperties: false,
  properties: {
    revision: { type: "integer", minimum: 0, maximum: 4294967295 },
    settings: {
      type: "object",
      properties,
      required: Object.keys(properties),
      additionalProperties: false,
    },
  },
});

export function resolveSensory(input: Record<string, unknown> = {}) {
  const settings = { ...defaultSensory };
  for (const key of Object.keys(properties)) {
    const value: unknown = input[key];
    const rule = properties[key as keyof typeof properties];
    if (value !== undefined && ajv.validate(rule, value))
      Object.assign(settings, { [key]: value });
  }
  return settings;
}

export async function sensoryProfile(
  connection: PoolConnection,
  child: string,
) {
  const [profile] = await rows(
    connection,
    "SELECT revision, settings FROM sensory_profiles WHERE child_id = ?",
    [child],
  );
  return {
    revision: Number(profile?.revision ?? 0),
    settings: resolveSensory(profile?.settings),
  };
}

export function createSensoryRouter(
  pool: Pool,
  auth: ReturnType<typeof createAuthMiddleware>,
) {
  const router = Router();
  const patient = withPatient(pool);
  const path = "/children/:childId/sensory-profile";
  router.get(path, auth.requireAuthentication, async (req, res) => {
    ok(res, await patient(req, "manageSensory", sensoryProfile));
  });
  router.patch(path, auth.requireAuthentication, async (req, res) => {
    const body: unknown = req.body;
    if (!validate(body))
      throw invalid("Check the sensory settings and try again.");
    const profile = await patient(
      req,
      "manageSensory",
      async (connection, child, actor) => {
        const current = await sensoryProfile(connection, child);
        if (current.revision !== body.revision)
          throw new AuthError(
            409,
            "SENSORY_REVISION_CONFLICT",
            "These settings changed. Reload before saving.",
          );
        const settings = JSON.stringify(body.settings);
        await connection.execute(
          `INSERT INTO sensory_profiles (child_id, settings, updated_by) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE settings = ?, updated_by = ?, revision = revision + 1`,
          [child, settings, actor, settings, actor],
        );
        return { revision: current.revision + 1, settings: body.settings };
      },
    );
    ok(res, profile);
  });
  return router;
}
