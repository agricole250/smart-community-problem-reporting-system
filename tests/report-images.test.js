import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createReportImageService } from '../src/services/report-images.js';

const pngBytes = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010806000000',
  'hex',
);

test('private Blob storage uploads, reads, and deletes report images by stable pathname', async () => {
  const calls = [];
  const blobClient = {
    async put(pathname, body, options) {
      calls.push({ operation: 'put', pathname, body, options });
      return { pathname };
    },
    async get(pathname, options) {
      calls.push({ operation: 'get', pathname, options });
      return { statusCode: 200, stream: new Blob([pngBytes]).stream() };
    },
    async del(pathname) {
      calls.push({ operation: 'del', pathname });
    },
  };
  const service = createReportImageService({
    storageMode: 'vercel_blob',
    blobClient,
  });

  const uploaded = await service.saveReportImage({
    buffer: pngBytes,
    originalname: 'evidence.png',
    size: pngBytes.length,
  });

  assert.match(uploaded.imagePath, /^report-images\/[0-9a-f-]+\.png$/);
  assert.equal(uploaded.mimeType, 'image/png');
  assert.equal(uploaded.fileSize, pngBytes.length);
  assert.deepEqual(calls[0].options, {
    access: 'private',
    addRandomSuffix: false,
    contentType: 'image/png',
  });
  assert.deepEqual(await service.getReportImage(uploaded.imagePath), pngBytes);
  assert.deepEqual(calls[1], {
    operation: 'get',
    pathname: uploaded.imagePath,
    options: { access: 'private' },
  });

  await service.deleteReportImageFile(uploaded.imagePath);
  assert.deepEqual(calls[2], { operation: 'del', pathname: uploaded.imagePath });
});

test('local report image storage remains available outside Vercel', async (context) => {
  const storageRoot = await mkdtemp(path.join(os.tmpdir(), 'scrs-report-images-'));
  context.after(() => rm(storageRoot, { recursive: true, force: true }));
  const service = createReportImageService({
    storageMode: 'local',
    storageRoot,
  });

  const uploaded = await service.saveReportImage({
    buffer: pngBytes,
    originalname: 'evidence.png',
    size: pngBytes.length,
  });

  assert.deepEqual(await service.getReportImage(uploaded.imagePath), pngBytes);
  await service.deleteReportImageFile(uploaded.imagePath);
  await assert.rejects(
    service.getReportImage(uploaded.imagePath),
    (error) => error.status === 404,
  );
});

test('image paths outside the report image directory are rejected', async () => {
  const service = createReportImageService({ storageMode: 'vercel_blob' });

  await assert.rejects(
    service.getReportImage('report-images/../../private.txt'),
    (error) => error.status === 404,
  );
});
