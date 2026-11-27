import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const rootDir = path.resolve('.');
const publicDir = path.join(rootDir, 'public');
const sourceIconPath = path.join(rootDir, 'assets', 'icon-source.png');

if (!fs.existsSync(sourceIconPath)) {
  throw new Error(`File icona sorgente non trovato: ${sourceIconPath}`);
}

if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}

/**
 * Impacchetta più frame PNG in un vero file .ico multi-risoluzione (16x16, 32x32, 48x48).
 */
function buildMultiSizeIco(entries) {
  const count = entries.length;
  const headerSize = 6;
  const dirEntrySize = 16;
  let offset = headerSize + count * dirEntrySize;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // Reserved = 0
  header.writeUInt16LE(1, 2); // Type = 1 (ICO)
  header.writeUInt16LE(count, 4);

  const dirBuffers = [];
  const dataBuffers = [];

  for (const { size, pngBuffer } of entries) {
    const dir = Buffer.alloc(dirEntrySize);
    dir.writeUInt8(size >= 256 ? 0 : size, 0); // Width
    dir.writeUInt8(size >= 256 ? 0 : size, 1); // Height
    dir.writeUInt8(0, 2); // Color palette
    dir.writeUInt8(0, 3); // Reserved
    dir.writeUInt16LE(1, 4); // Color planes
    dir.writeUInt16LE(32, 6); // Bits per pixel
    dir.writeUInt32LE(pngBuffer.length, 8); // Image byte size
    dir.writeUInt32LE(offset, 12); // Data offset

    offset += pngBuffer.length;
    dirBuffers.push(dir);
    dataBuffers.push(pngBuffer);
  }

  return Buffer.concat([header, ...dirBuffers, ...dataBuffers]);
}

async function generateContainPng(size) {
  return sharp(sourceIconPath)
    .resize(size, size, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
      kernel: sharp.kernel.lanczos3,
    })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function generateOpaqueFlattenedPng(canvasSize, innerSize, bg) {
  const innerBuffer = await sharp(sourceIconPath)
    .resize(innerSize, innerSize, {
      fit: 'contain',
      background: { r: bg.r, g: bg.g, b: bg.b, alpha: 0 },
      kernel: sharp.kernel.lanczos3,
    })
    .png()
    .toBuffer();

  return sharp({
    create: {
      width: canvasSize,
      height: canvasSize,
      channels: 4,
      background: { r: bg.r, g: bg.g, b: bg.b, alpha: 1 },
    },
  })
    .composite([{ input: innerBuffer, gravity: 'center' }])
    .flatten({ background: bg })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function run() {
  // Rimozione delle vecchie icone SVG, -v2 e -v3 obsolete per evitare residui in precache
  const obsoleteFiles = [
    'icon.svg',
    'icon-v2.svg',
    'app-icon-v3.png',
    'favicon-16x16-v3.png',
    'favicon-32x32-v2.png',
    'favicon-32x32-v3.png',
    'favicon-48x48-v3.png',
    'apple-touch-icon-v2.png',
    'apple-touch-icon-v3.png',
    'pwa-192x192-v2.png',
    'pwa-192x192-v3.png',
    'pwa-512x512-v2.png',
    'pwa-512x512-v3.png',
    'pwa-maskable-512x512-v2.png',
    'pwa-maskable-512x512-v3.png',
  ];
  for (const fname of obsoleteFiles) {
    const fpath = path.join(publicDir, fname);
    if (fs.existsSync(fpath)) {
      fs.unlinkSync(fpath);
    }
  }

  // 1. Icone standard trasparenti (proporzioni originali 1024x1024 preservate senza deformazioni né ritagli)
  const fav16 = await generateContainPng(16);
  const fav32 = await generateContainPng(32);
  const fav48 = await generateContainPng(48);
  const pwa192 = await generateContainPng(192);
  const appIcon256 = await generateContainPng(256);
  const pwa512 = await generateContainPng(512);

  // 2. Apple Touch Icon 180x180 (opaca su #000000 per iOS/iPadOS coerente con il bordo scuro dell'icona)
  const apple180 = await generateOpaqueFlattenedPng(180, 180, { r: 0, g: 0, b: 0 });

  // 3. Maskable PWA 512x512 (margine safe-zone ~11% su fondo #223B43 estratto dall'icona originale)
  const maskable512 = await generateOpaqueFlattenedPng(512, 400, { r: 34, g: 59, b: 67 });

  // 4. Multi-resolution favicon.ico (16, 32, 48)
  const icoBuffer = buildMultiSizeIco([
    { size: 16, pngBuffer: fav16 },
    { size: 32, pngBuffer: fav32 },
    { size: 48, pngBuffer: fav48 },
  ]);

  // Scrittura file versionati (-v4) e file canonici
  const writes = [
    ['app-icon-v4.png', appIcon256],
    ['favicon-16x16-v4.png', fav16],
    ['favicon-32x32-v4.png', fav32],
    ['favicon-32x32.png', fav32],
    ['favicon-48x48-v4.png', fav48],
    ['apple-touch-icon-v4.png', apple180],
    ['apple-touch-icon.png', apple180],
    ['pwa-192x192-v4.png', pwa192],
    ['pwa-192x192.png', pwa192],
    ['pwa-512x512-v4.png', pwa512],
    ['pwa-512x512.png', pwa512],
    ['pwa-maskable-512x512-v4.png', maskable512],
    ['pwa-maskable-512x512.png', maskable512],
    ['favicon.ico', icoBuffer],
  ];

  for (const [filename, buf] of writes) {
    fs.writeFileSync(path.join(publicDir, filename), buf);
  }

  console.log('Generated all MongeLab v4 icon variants from assets/icon-source.png.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
