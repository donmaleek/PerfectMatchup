import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import sharp from 'sharp';
import { config } from './config.js';
import { HttpError } from './lib.js';

await fs.mkdir(path.join(config.uploadDir, 'photos'), { recursive: true });
await fs.mkdir(path.join(config.uploadDir, 'private'), { recursive: true });

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    // Some clients send octet-stream; sharp validates the real contents in savePhoto/saveSelfie.
    if (/^image\/(jpeg|jpg|png|webp|heic|heif)$/.test(file.mimetype) || file.mimetype === 'application/octet-stream') cb(null, true);
    else cb(new HttpError(400, 'Photos must be JPEG, PNG, WebP or HEIC'));
  },
});

const name = () => crypto.randomBytes(16).toString('hex');
const urlFor = (rel) => `${config.publicUrl}/uploads/${rel}`;

/** Resize, strip metadata (including GPS), and save a photo plus a blurred copy for "Liked you". */
export async function savePhoto(buffer) {
  const id = name();
  let img;
  try {
    img = sharp(buffer, { failOn: 'error' }).rotate();
    await img.metadata();
  } catch {
    throw new HttpError(400, 'That file is not a readable image');
  }
  const full = `photos/${id}.jpg`;
  const blur = `photos/${id}-b.jpg`;
  await img.clone().resize(1080, 1350, { fit: 'cover' }).jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(config.uploadDir, full));
  await img.clone().resize(270, 338, { fit: 'cover' }).blur(18).jpeg({ quality: 60 }).toFile(path.join(config.uploadDir, blur));
  return { url: urlFor(full), blurUrl: urlFor(blur) };
}

/** Verification selfies are kept outside the public folder and only served to admins. */
export async function saveSelfie(buffer) {
  try {
    await sharp(buffer, { failOn: 'error' }).metadata();
  } catch {
    throw new HttpError(400, 'That file is not a readable image');
  }
  const rel = `private/${name()}.jpg`;
  await sharp(buffer).rotate().resize(1080, 1080, { fit: 'inside' }).jpeg({ quality: 85 }).toFile(path.join(config.uploadDir, rel));
  return rel;
}

export async function removeFile(url) {
  const rel = url.split('/uploads/')[1];
  if (!rel || rel.includes('..')) return;
  await fs.unlink(path.join(config.uploadDir, rel)).catch(() => {});
}
