import Busboy from 'busboy';
import { pipeline } from 'node:stream/promises';
import { sendApiError } from '../../middleware/error-handler.js';
import { newStorageKey, removeSafely, safePdfName } from './pdf-storage.js';
import { readResourceInput } from './resources.validation.js';
import { sendResourceWriteDenial } from './resources.controller.js';
import { publicMetadata } from './resources.service.js';

const uploadFields = new Set(['title', 'description', 'attribution', 'rightsDeclaration',
  'resourceRole', 'languageNote', 'editionNote']);

class UploadError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const invalid = () => new UploadError(400, 'INVALID_PDF_UPLOAD', 'Provide one PDF and valid resource metadata.');

async function receive(req, storage, maxBytes, timeoutMs) {
  let parser;
  try {
    if (!req.is('multipart/form-data')) throw invalid();
    parser = Busboy({ headers: req.headers, preservePath: true, defParamCharset: 'utf8',
      limits: { fileSize: maxBytes + 1, files: 1, fields: 7, fieldSize: 32_000, parts: 9 } });
  } catch {
    throw invalid();
  }

  const key = newStorageKey();
  const fields = Object.create(null);
  const abort = new AbortController();
  const { promise, resolve, reject } = Promise.withResolvers();
  let owned = false;
  let fileTask;
  let originalFilename;

  const onAbort = () => reject(invalid());
  let received = 0;
  const count = chunk => {
    received += chunk.length;
    if (received > maxBytes + 256 * 1024) {
      reject(new UploadError(413, 'PDF_TOO_LARGE', 'The multipart request exceeds the upload limit.'));
    }
  };
  req.once('aborted', onAbort);
  req.once('error', onAbort);
  const timeout = setTimeout(() => reject(new UploadError(408, 'UPLOAD_TIMEOUT', 'PDF upload timed out.')), timeoutMs);
  parser.on('error', onAbort);
  parser.on('close', resolve);
  for (const event of ['partsLimit', 'filesLimit', 'fieldsLimit']) parser.on(event, onAbort);

  parser.on('field', (name, value, info) => {
    if (!uploadFields.has(name) || Object.hasOwn(fields, name) || info.valueTruncated) return onAbort();
    fields[name] = value;
  });
  parser.on('file', (name, stream, { filename, mimeType }) => {
    stream.on('error', onAbort);
    if (name !== 'file' || !filename || /[\\/]/.test(filename)
      || !/\.pdf$/i.test(filename) || mimeType !== 'application/pdf') {
      stream.resume();
      return onAbort();
    }

    originalFilename = safePdfName(filename);
    stream.once('limit', () => reject(new UploadError(413, 'PDF_TOO_LARGE', 'The PDF exceeds the upload limit.')));
    fileTask = (async () => {
      const handle = await storage.stage(key);
      owned = true;
      await pipeline(stream, handle.createWriteStream(), { signal: abort.signal });
    })();
    fileTask.catch(reject);
  });

  req.on('data', count);
  req.pipe(parser);
  try {
    await promise;
    await fileTask;
    if (!owned) throw invalid();
    const input = readResourceInput(fields, true, { pdf: true });
    if (!input) throw invalid();
    const file = await storage.openFile('staged', key);
    try {
      const signature = Buffer.alloc(5);
      const { bytesRead } = await file.handle.read(signature, 0, signature.length, 0);
      if (file.stat.size > maxBytes) throw new UploadError(413, 'PDF_TOO_LARGE', 'The PDF exceeds the upload limit.');
      if (bytesRead !== 5 || signature.toString('ascii') !== '%PDF-') throw invalid();
      return { ...input, storageKey: key, originalFilename, fileSizeBytes: file.stat.size };
    } finally {
      await file.handle.close();
    }
  } catch (error) {
    req.unpipe(parser);
    abort.abort();
    parser.destroy();
    if (!req.destroyed) req.resume();
    await fileTask?.catch(() => {});
    if (owned) await removeSafely(storage, 'staged', key);
    throw error;
  } finally {
    clearTimeout(timeout);
    req.off('aborted', onAbort);
    req.off('error', onAbort);
    req.off('data', count);
  }
}

export function createPdfUpload({ storage, repository, maxBytes, timeoutMs = 30_000, concurrency = 2 }) {
  let pending = 0;
  return async (req, res) => {
    if (pending >= concurrency) {
      return sendApiError(res, 429, 'UPLOAD_BUSY', 'Upload capacity is temporarily full.');
    }
    const finishUpload = storage.beginUpload();
    if (!finishUpload) return sendApiError(res, 503, 'UPLOAD_UNAVAILABLE', 'PDF upload is temporarily unavailable.');
    pending++;
    let staged;
    try {
      staged = await receive(req, storage, maxBytes, timeoutMs);
      if (req.aborted || res.destroyed) return;
      const result = await repository.uploadPdf(req.user.id, req.guide.id, staged);
      if (result.denial) return sendResourceWriteDenial(res, result);
      return res.status(201).json({ success: true, data: { resource: publicMetadata(result.resource) } });
    } catch (error) {
      if (!(error instanceof UploadError)) throw error;
      if (error.status === 408 || !req.complete) res.set('Connection', 'close');
      if (!res.destroyed) return sendApiError(res, error.status, error.code, error.message);
    } finally {
      if (staged) await removeSafely(storage, 'staged', staged.storageKey);
      pending--;
      finishUpload();
    }
  };
}
