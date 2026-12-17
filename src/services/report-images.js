import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import { env } from '../config/env.js';
import { badRequest, notFound } from '../lib/http-error.js';

const allowedTypes = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

const storageRoot = path.resolve(env.STORAGE_PATH);

function getImageFilePath(relativePath) {
  const absolutePath = path.resolve(storageRoot, relativePath);

  if (!absolutePath.startsWith(`${storageRoot}${path.sep}`)) {
    throw notFound('Image not found.');
  }

  return absolutePath;
}

export async function saveReportImage(file) {
  if (!file?.buffer) {
    throw badRequest('The image field is required.', { image: ['The image field is required.'] });
  }

  const detectedType = await fileTypeFromBuffer(file.buffer);
  const extension = detectedType ? allowedTypes.get(detectedType.mime) : null;

  if (!extension) {
    throw badRequest('The image must be a JPEG, PNG, or WebP file.', {
      image: ['The image must be a JPEG, PNG, or WebP file.'],
    });
  }

  const relativePath = path.posix.join('report-images', `${randomUUID()}.${extension}`);
  const absolutePath = getImageFilePath(relativePath);
  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, file.buffer, { flag: 'wx' });

  return {
    imagePath: relativePath,
    originalName: path.basename(file.originalname || `evidence.${extension}`).slice(0, 255),
    mimeType: detectedType.mime,
    fileSize: file.size,
    absolutePath,
  };
}

export function getReportImagePath(imagePath) {
  return getImageFilePath(imagePath);
}

export async function deleteReportImageFile(imagePath) {
  const absolutePath = getImageFilePath(imagePath);

  try {
    await unlink(absolutePath);
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw notFound('The stored report image file is missing.');
    }

    throw error;
  }
}

export async function removeReportImageFileIfPresent(imagePath) {
  try {
    await unlink(getImageFilePath(imagePath));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }
}
