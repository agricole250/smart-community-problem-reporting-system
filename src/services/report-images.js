import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { del, get, put } from '@vercel/blob';
import { fileTypeFromBuffer } from 'file-type';
import { env } from '../config/env.js';
import { badRequest, notFound } from '../lib/http-error.js';

const allowedTypes = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);

function isBlobStorage(storageMode) {
  return storageMode === 'vercel_blob';
}

export function createReportImageService({
  storageMode = env.REPORT_IMAGE_STORAGE,
  storageRoot = env.STORAGE_PATH,
  blobClient = { put, get, del },
} = {}) {
  const resolvedStorageRoot = path.resolve(storageRoot);

  function getImageFilePath(relativePath) {
    if (
      typeof relativePath !== 'string'
      || !relativePath.startsWith('report-images/')
      || relativePath.includes('\\')
    ) {
      throw notFound('Image not found.');
    }

    const absolutePath = path.resolve(resolvedStorageRoot, relativePath);
    if (!absolutePath.startsWith(`${resolvedStorageRoot}${path.sep}`)) {
      throw notFound('Image not found.');
    }

    return absolutePath;
  }

  async function saveReportImage(file) {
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
    const originalName = path.basename(file.originalname || `evidence.${extension}`).slice(0, 255);

    if (isBlobStorage(storageMode)) {
      const blob = await blobClient.put(relativePath, file.buffer, {
        access: 'private',
        addRandomSuffix: false,
        contentType: detectedType.mime,
      });

      return {
        imagePath: blob.pathname,
        originalName,
        mimeType: detectedType.mime,
        fileSize: file.buffer.length,
      };
    }

    const absolutePath = getImageFilePath(relativePath);
    await mkdir(path.dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, file.buffer, { flag: 'wx' });

    return {
      imagePath: relativePath,
      originalName,
      mimeType: detectedType.mime,
      fileSize: file.buffer.length,
    };
  }

  async function getReportImage(imagePath) {
    getImageFilePath(imagePath);

    if (isBlobStorage(storageMode)) {
      const blob = await blobClient.get(imagePath, { access: 'private' });
      if (!blob || blob.statusCode !== 200 || !blob.stream) {
        throw notFound('The stored report image file is missing.');
      }

      return Buffer.from(await new Response(blob.stream).arrayBuffer());
    }

    try {
      return await readFile(getImageFilePath(imagePath));
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw notFound('The stored report image file is missing.');
      }

      throw error;
    }
  }

  async function deleteReportImageFile(imagePath) {
    getImageFilePath(imagePath);

    if (isBlobStorage(storageMode)) {
      await blobClient.del(imagePath);
      return;
    }

    try {
      await unlink(getImageFilePath(imagePath));
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw notFound('The stored report image file is missing.');
      }

      throw error;
    }
  }

  async function removeReportImageFileIfPresent(imagePath) {
    getImageFilePath(imagePath);

    if (isBlobStorage(storageMode)) {
      await blobClient.del(imagePath);
      return;
    }

    try {
      await unlink(getImageFilePath(imagePath));
    } catch (error) {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    }
  }

  return {
    getImageFilePath,
    getReportImage,
    saveReportImage,
    deleteReportImageFile,
    removeReportImageFileIfPresent,
  };
}

const reportImageService = createReportImageService();

export const {
  getImageFilePath: getReportImagePath,
  getReportImage,
  saveReportImage,
  deleteReportImageFile,
  removeReportImageFileIfPresent,
} = reportImageService;
