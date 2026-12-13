import { randomUUID } from "node:crypto";
import { mkdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import express, { Router, type Request, type Response } from "express";
import type { Pool, RowDataPacket } from "mysql2/promise";
import sharp from "sharp";
import { matchingImages, instructionRecordings } from "@mindora/shared";
import type { createAuthMiddleware } from "../auth/auth.middleware.js";
import { AuthError } from "../auth/auth-error.js";
import { recordPatientEvent } from "../activities/activities.repository.js";
import {
  invalid,
  missing,
  ok,
  recordId,
  rows,
  withPatient,
} from "../specialist-workspace/patient-access.js";

function limit(key: string, fallback: number) {
  const value = Number(process.env[key] ?? fallback);
  if (!Number.isInteger(value) || value < 1 || value > 50 * 1024 * 1024)
    throw new Error(key + " must be a byte count between 1 and 52428800.");
  return value;
}

const syntheticSeedKeys = new Set(
  ["cat-card", "dog-card", "cat-token", "dog-token"].map(
    (name) => "step04-demo/" + name + ".png",
  ),
);
const privateRoot = () => {
  const root = resolve(process.env.MEDIA_STORAGE_DIR || "private-storage");
  const location = new URL("../../../../frontend/", import.meta.url);
  const frontend =
    location.protocol === "file:"
      ? fileURLToPath(location)
      : resolve("frontend");
  const fromFrontend = relative(frontend, root);
  if (
    !fromFrontend ||
    (fromFrontend !== ".." &&
      !/^\.\.[\\/]/.test(fromFrontend) &&
      !isAbsolute(fromFrontend))
  )
    throw new Error("MEDIA_STORAGE_DIR must be outside the frontend tree.");
  return root;
};

function objectPath(key: string) {
  if (syntheticSeedKeys.has(key))
    return fileURLToPath(
      new URL("../../../../database/seeds/media/" + key, import.meta.url),
    );
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(key))
    throw missing();
  return resolve(privateRoot(), key);
}

export async function mediaObjectExists(asset: RowDataPacket) {
  try {
    const file = await stat(objectPath(asset.object_key));
    return file.isFile() && file.size === Number(asset.byte_size);
  } catch (error) {
    if (
      error instanceof AuthError ||
      (error as NodeJS.ErrnoException).code === "ENOENT"
    )
      return false;
    throw error;
  }
}
export async function readMedia(asset: RowDataPacket) {
  try {
    return await readFile(objectPath(asset.object_key));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") throw missing();
    throw error;
  }
}

export function sendMedia(res: Response, asset: RowDataPacket, bytes: Buffer) {
  return res
    .set({
      "Cache-Control": "private, no-store",
      "Cross-Origin-Resource-Policy": "same-site",
      "Content-Type": asset.mime_type,
    })
    .send(bytes);
}

function pcmWave(bytes: Buffer) {
  const bad = () => invalid("Upload a PCM WAV recording up to 120 seconds.");
  if (
    bytes.length < 44 ||
    bytes.toString("ascii", 0, 4) !== "RIFF" ||
    bytes.toString("ascii", 8, 12) !== "WAVE" ||
    bytes.readUInt32LE(4) !== bytes.length - 8
  )
    throw bad();
  let format: Buffer | undefined;
  let samples: Buffer | undefined;
  for (let offset = 12; offset < bytes.length;) {
    if (offset + 8 > bytes.length) throw bad();
    const kind = bytes.toString("ascii", offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    offset = start + size + (size % 2);
    if (offset > bytes.length) throw bad();
    if (kind === "fmt ") {
      if (format || size < 16) throw bad();
      format = bytes.subarray(start, start + 16);
    }
    if (kind === "data") {
      if (samples) throw bad();
      samples = bytes.subarray(start, start + size);
    }
  }
  if (!format || !samples?.length || format.readUInt16LE(0) !== 1) throw bad();
  const channels = format.readUInt16LE(2);
  const rate = format.readUInt32LE(4);
  const bits = format.readUInt16LE(14);
  const block = (channels * bits) / 8;
  if (
    ![1, 2].includes(channels) ||
    rate < 8000 ||
    rate > 96000 ||
    ![8, 16, 24, 32].includes(bits) ||
    format.readUInt16LE(12) !== block ||
    format.readUInt32LE(8) !== rate * block ||
    samples.length % block
  )
    throw bad();
  const duration = Math.ceil((samples.length * 1000) / (rate * block));
  if (duration > 120000) throw bad();
  const output = Buffer.alloc(44 + samples.length + (samples.length % 2));
  output.write("RIFF", 0);
  output.writeUInt32LE(output.length - 8, 4);
  output.write("WAVEfmt ", 8);
  output.writeUInt32LE(16, 16);
  format.copy(output, 20);
  output.write("data", 36);
  output.writeUInt32LE(samples.length, 40);
  samples.copy(output, 44);
  return { bytes: output, mime: "audio/wav", duration };
}

async function image(bytes: Buffer) {
  try {
    const input = sharp(bytes, {
      limitInputPixels: 16_000_000,
      failOn: "warning",
    });
    const { format, width, height, pages } = await input.metadata();
    if (
      !format ||
      !["jpeg", "png", "webp"].includes(format) ||
      !width ||
      !height ||
      width > 4096 ||
      height > 4096 ||
      (pages ?? 1) > 1
    )
      throw new Error("Unsupported image");
    return {
      bytes: await input.rotate().webp().toBuffer(),
      mime: "image/webp",
      duration: null,
    };
  } catch {
    throw invalid(
      "Upload a valid JPEG, PNG or WebP image up to 4096 pixels per side and 16 megapixels.",
    );
  }
}

function metadata(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw invalid("Provide a title and tags.");
  const { title, tags } = value as Record<string, unknown>;
  if (
    Object.keys(value).some((key) => key !== "title" && key !== "tags") ||
    typeof title !== "string" ||
    !title.trim() ||
    title.length > 160 ||
    !Array.isArray(tags) ||
    tags.length > 10 ||
    tags.some(
      (tag: unknown) =>
        typeof tag !== "string" || !tag.trim() || tag.length > 40,
    )
  )
    throw invalid("Provide a title and up to ten short tags.");
  return {
    title: title.trim(),
    tags: (tags as string[]).map((tag) => tag.trim()),
  };
}

const fields = "id, type, scope, title, tags";
export function createMediaRouter(
  pool: Pool,
  auth: ReturnType<typeof createAuthMiddleware>,
) {
  privateRoot();
  const router = Router();
  const patient = withPatient(pool);
  const authenticate = auth.requireAuthentication;
  const imageLimit = limit("MEDIA_IMAGE_MAX_BYTES", 10 * 1024 * 1024);
  const audioLimit = limit("MEDIA_AUDIO_MAX_BYTES", 20 * 1024 * 1024);
  const library = "/children/:childId/media-assets";
  router.use([library, "/media-assets"], (_req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    next();
  });

  router.get("/media-assets/system", authenticate, async (_req, res) => {
    const [system] = await pool.execute<RowDataPacket[]>(
      `SELECT ${fields} FROM media_assets WHERE scope='SYSTEM' AND status='READY' ORDER BY title, id`,
    );
    ok(res, [
      ...matchingImages.map((id) => ({
        id,
        title: id,
        tags: ["animals"],
        type: "IMAGE",
        scope: "SYSTEM",
      })),
      ...instructionRecordings.map((id) => ({
        id,
        title: id + " instruction",
        tags: [],
        type: "AUDIO",
        scope: "SYSTEM",
      })),
      ...system.map((asset) => ({ ...asset, id: "media-" + asset.id })),
    ]);
  });

  router.get(library, authenticate, async (req, res) => {
    ok(
      res,
      await patient(req, "readPrivateMedia", async (c, child) =>
        (
          await rows(
            c,
            `SELECT ${fields} FROM media_assets WHERE child_id=? AND scope='CHILD' AND status='READY' ORDER BY title,id`,
            [child],
          )
        ).map((asset) => ({ ...asset, id: "media-" + asset.id })),
      ),
    );
  });

  router.post(
    library,
    authenticate,
    async (req, _res, next) => {
      await patient(req, "managePrivateMedia", async () => undefined);
      next();
    },
    express.raw({
      type: "application/octet-stream",
      limit: Math.max(imageLimit, audioLimit),
      inflate: false,
    }),
    async (req, res) => {
      const type = req.query.type;
      if (!Buffer.isBuffer(req.body) || (type !== "IMAGE" && type !== "AUDIO"))
        throw invalid("Choose an image or audio file.");
      const maximum = type === "IMAGE" ? imageLimit : audioLimit;
      if (req.body.length > maximum)
        throw new AuthError(
          413,
          "PAYLOAD_TOO_LARGE",
          "This file exceeds the upload limit.",
        );
      let input: unknown;
      try {
        input = JSON.parse(
          decodeURIComponent(req.get("X-Media-Metadata") ?? ""),
        );
      } catch {
        throw invalid("Provide valid media metadata.");
      }
      const { title, tags } = metadata(input);
      const file = type === "IMAGE" ? await image(req.body) : pcmWave(req.body);
      const key = randomUUID();
      const path = objectPath(key);
      let wrote = false;
      try {
        const asset = await patient(
          req,
          "managePrivateMedia",
          async (c, child, actor) => {
            await mkdir(resolve(path, ".."), { recursive: true, mode: 0o700 });
            try {
              await writeFile(path, file.bytes, { flag: "wx", mode: 0o600 });
              wrote = true;
            } catch (error) {
              if ((error as NodeJS.ErrnoException).code !== "EEXIST")
                await unlink(path).catch(() => undefined);
              throw error;
            }
            await c.execute(
              `INSERT INTO media_assets
            (child_id, uploaded_by, scope, type, object_key, mime_type, byte_size, duration_ms, title, tags, status)
            VALUES (?,?,'CHILD',?,?,?,?,?,?,?,'READY')`,
              [
                child,
                actor,
                type,
                key,
                file.mime,
                file.bytes.length,
                file.duration,
                title,
                JSON.stringify(tags),
              ],
            );
            const [created] = await rows(
              c,
              "SELECT CAST(LAST_INSERT_ID() AS CHAR) id",
            );
            await recordPatientEvent(
              c,
              actor,
              child,
              "MEDIA_READY",
              "MEDIA_ASSET",
              created!.id,
            );
            return {
              id: "media-" + created!.id,
              type,
              scope: "CHILD",
              title,
              tags,
            };
          },
        );
        ok(res, asset, 201);
      } catch (error) {
        if (wrote) {
          // Check for a committed row before compensating an ambiguous commit failure.
          const [saved] = await pool
            .execute<RowDataPacket[]>(
              "SELECT id FROM media_assets WHERE object_key=?",
              [key],
            )
            .catch(() => [null]);
          if (saved && saved.length === 0)
            await unlink(path).catch(() => undefined);
        }
        throw error;
      }
    },
  );

  async function assetRequest(
    req: Request,
    res: Response,
    action: "metadata" | "content" | "update" | "archive",
  ) {
    const id = recordId(req.params.assetId);
    const [owners] = await pool.execute<RowDataPacket[]>(
      "SELECT child_id, scope FROM media_assets WHERE id=?",
      [id],
    );
    const owner = owners[0];
    if (!owner) throw missing();
    const writing = action === "update" || action === "archive";
    const select = `SELECT ${fields}, object_key, mime_type, status FROM media_assets WHERE id=?`;
    if (owner.scope === "SYSTEM") {
      if (writing) throw missing();
      const [assets] = await pool.execute<RowDataPacket[]>(
        select + " AND scope='SYSTEM' AND status='READY'",
        [id],
      );
      const asset = assets[0];
      if (!asset) throw missing();
      if (action === "content")
        return sendMedia(res, asset, await readMedia(asset));
      return ok(res, {
        id: "media-" + id,
        type: asset.type,
        scope: asset.scope,
        title: asset.title,
        tags: asset.tags,
      });
    }
    req.params.childId = String(owner.child_id);
    const result = await patient(
      req,
      writing ? "managePrivateMedia" : "readPrivateMedia",
      async (c, child) => {
        const [asset] = await rows(
          c,
          select + " AND child_id=? AND scope='CHILD' FOR UPDATE",
          [id, child],
        );
        if (
          !asset ||
          (asset.status !== "READY" &&
            !(action === "archive" && asset.status === "RETIRED"))
        )
          throw missing();
        if (action === "content")
          return { asset, bytes: await readMedia(asset) };
        if (action === "update") {
          const { title, tags } = metadata(req.body);
          await c.execute("UPDATE media_assets SET title=?,tags=? WHERE id=?", [
            title,
            JSON.stringify(tags),
            id,
          ]);
          Object.assign(asset, { title, tags });
        }
        if (action === "archive")
          await c.execute(
            "UPDATE media_assets SET status='RETIRED' WHERE id=?",
            [id],
          );
        return {
          data: {
            id: "media-" + id,
            type: asset.type,
            scope: asset.scope,
            title: asset.title,
            tags: asset.tags,
          },
        };
      },
    );
    if (result.bytes) return sendMedia(res, result.asset, result.bytes);
    return ok(res, result.data);
  }

  router.get("/media-assets/:assetId", authenticate, (req, res) =>
    assetRequest(req, res, "metadata"),
  );
  router.get("/media-assets/:assetId/content", authenticate, (req, res) =>
    assetRequest(req, res, "content"),
  );
  router.patch("/media-assets/:assetId", authenticate, (req, res) =>
    assetRequest(req, res, "update"),
  );
  router.post("/media-assets/:assetId/archive", authenticate, (req, res) =>
    assetRequest(req, res, "archive"),
  );
  return router;
}
