import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { put } from '@vercel/blob';
import { prisma } from '../src/lib/prisma.js';
import { getReportImagePath } from '../src/services/report-images.js';

async function migrateReportImages() {
  const images = await prisma.reportImage.findMany({
    select: {
      id: true,
      imagePath: true,
      mimeType: true,
      fileSize: true,
    },
    orderBy: { id: 'asc' },
  });

  for (const image of images) {
    const bytes = await readFile(getReportImagePath(image.imagePath));
    if (bytes.length !== image.fileSize) {
      throw new Error(`Local image ${image.id} does not match its recorded file size.`);
    }

    await put(image.imagePath, bytes, {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: image.mimeType,
    });
  }

  console.info(`Uploaded ${images.length} report image(s) to private Vercel Blob storage.`);
}

try {
  await migrateReportImages();
} finally {
  await prisma.$disconnect();
}
