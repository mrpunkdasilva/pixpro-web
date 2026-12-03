import { deflateSync } from 'node:zlib';

const CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME ?? 'dqfskeyhk';
const UPLOAD_PRESET = process.env.CLOUDINARY_UPLOAD_PRESET ?? 'vividchan_preset';
const UPLOAD_COUNT = positiveInt(process.env.LOAD_TEST_UPLOADS, 10);
const CONCURRENCY = positiveInt(process.env.LOAD_TEST_CONCURRENCY, 3);
const IMAGE_SIZE = positiveInt(process.env.LOAD_TEST_IMAGE_SIZE, 128);
const ROOT_FOLDER = process.env.LOAD_TEST_FOLDER ?? 'pixpro/load-tests';
const MAX_UPLOAD_P95_MS = positiveInt(process.env.LOAD_TEST_MAX_UPLOAD_P95_MS, 8000);
const MAX_DELIVERY_P95_MS = positiveInt(process.env.LOAD_TEST_MAX_DELIVERY_P95_MS, 3000);
const MIN_SUCCESS_RATE = positiveNumber(process.env.LOAD_TEST_MIN_SUCCESS_RATE, 95);
const SKIP_DELIVERY = process.env.LOAD_TEST_SKIP_DELIVERY === '1';
const CLEANUP = process.env.LOAD_TEST_CLEANUP !== '0' && Boolean(process.env.CLOUDINARY_API_KEY);

const runId = `run-${new Date().toISOString().replace(/[:.]/g, '-')}`;
const folder = `${ROOT_FOLDER}/${runId}`;
const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUD_NAME)}/image/upload`;
const png = createPng(IMAGE_SIZE, IMAGE_SIZE);

console.log(
  [
    'Cloudinary load test',
    `  cloud: ${CLOUD_NAME}`,
    `  preset: ${UPLOAD_PRESET}`,
    `  uploads: ${UPLOAD_COUNT}`,
    `  concurrency: ${CONCURRENCY}`,
    `  folder: ${folder}`,
    `  delivery check: ${SKIP_DELIVERY ? 'disabled' : 'enabled'}`,
    `  cleanup: ${CLEANUP ? 'enabled' : 'disabled'}`,
  ].join('\n'),
);

const startedAt = performance.now();
const results = await runPool(UPLOAD_COUNT, CONCURRENCY, uploadAndMeasure);
const elapsedMs = performance.now() - startedAt;

const successful = results.filter((result) => result.ok);
const failed = results.filter((result) => !result.ok);
const uploadLatencies = successful.map((result) => result.uploadMs);
const deliveryLatencies = successful.filter((result) => result.deliveryMs !== null).map((result) => result.deliveryMs);
const successRate = (successful.length / UPLOAD_COUNT) * 100;
const uploadP95 = percentile(uploadLatencies, 95);
const deliveryP95 = percentile(deliveryLatencies, 95);

console.log('\nResults');
console.log(`  duration: ${formatMs(elapsedMs)}`);
console.log(`  throughput: ${(UPLOAD_COUNT / (elapsedMs / 1000)).toFixed(2)} uploads/s`);
console.log(`  success: ${successful.length}/${UPLOAD_COUNT} (${successRate.toFixed(1)}%)`);
console.log(`  upload p50/p95: ${formatMs(percentile(uploadLatencies, 50))} / ${formatMs(uploadP95)}`);
if (!SKIP_DELIVERY) {
  console.log(`  delivery p50/p95: ${formatMs(percentile(deliveryLatencies, 50))} / ${formatMs(deliveryP95)}`);
  const deliveredBytes = successful.reduce((total, result) => total + (result.deliveryBytes ?? 0), 0);
  console.log(`  delivered bytes: ${formatBytes(deliveredBytes)}`);
}
console.log(`  public ids: ${successful.map((result) => result.publicId).join(', ') || 'none'}`);

if (failed.length > 0) {
  console.log('\nFailures');
  for (const failure of failed) {
    console.log(`  #${failure.index}: ${failure.error}`);
  }
}

if (CLEANUP && successful.length > 0) {
  console.log('\nCleanup');
  try {
    const deleted = await cleanupAssets(successful.map((result) => result.publicId));
    console.log(`  deleted: ${deleted}/${successful.length}`);
  } catch (error) {
    console.log(`  failed: ${error instanceof Error ? error.message : String(error)}`);
    console.log(`  remove manually from folder: ${folder}`);
  }
} else if (successful.length > 0) {
  console.log(`\nAssets kept in Cloudinary folder: ${folder}`);
}

const thresholdFailures = [];
if (successRate < MIN_SUCCESS_RATE) {
  thresholdFailures.push(`success rate ${successRate.toFixed(1)}% < ${MIN_SUCCESS_RATE}%`);
}
if (uploadP95 > MAX_UPLOAD_P95_MS) {
  thresholdFailures.push(`upload p95 ${formatMs(uploadP95)} > ${formatMs(MAX_UPLOAD_P95_MS)}`);
}
if (!SKIP_DELIVERY && deliveryP95 > MAX_DELIVERY_P95_MS) {
  thresholdFailures.push(`delivery p95 ${formatMs(deliveryP95)} > ${formatMs(MAX_DELIVERY_P95_MS)}`);
}

if (thresholdFailures.length > 0) {
  console.error(`\nLoad test failed: ${thresholdFailures.join('; ')}`);
  process.exitCode = 1;
} else {
  console.log('\nLoad test passed');
}

async function uploadAndMeasure(index) {
  const fileName = `pixpro-load-${index}.png`;
  const form = new FormData();
  form.append('file', new Blob([png], { type: 'image/png' }), fileName);
  form.append('upload_preset', UPLOAD_PRESET);
  form.append('folder', folder);
  form.append('tags', 'pixpro,load-test');
  form.append('context', `run_id=${runId}|index=${index}`);

  const uploadStartedAt = performance.now();
  try {
    const response = await fetch(endpoint, { method: 'POST', body: form });
    const uploadMs = performance.now() - uploadStartedAt;
    const payload = await parseJson(response);

    if (!response.ok || !payload.secure_url) {
      return {
        index,
        ok: false,
        uploadMs,
        deliveryMs: null,
        deliveryBytes: null,
        publicId: '',
        error: payload.error?.message ?? `HTTP ${response.status}`,
      };
    }

    let deliveryMs = null;
    let deliveryBytes = null;

    if (!SKIP_DELIVERY) {
      const deliveryUrl = optimizedUrl(payload.secure_url, 320);
      const deliveryStartedAt = performance.now();
      const deliveryResponse = await fetch(deliveryUrl, {
        headers: { Accept: 'image/avif,image/webp,image/*' },
      });
      deliveryMs = performance.now() - deliveryStartedAt;
      deliveryBytes = (await deliveryResponse.arrayBuffer()).byteLength;

      if (!deliveryResponse.ok) {
        return {
          index,
          ok: false,
          uploadMs,
          deliveryMs,
          deliveryBytes,
          publicId: payload.public_id ?? '',
          error: `delivery HTTP ${deliveryResponse.status}`,
        };
      }
    }

    return {
      index,
      ok: true,
      uploadMs,
      deliveryMs,
      deliveryBytes,
      publicId: payload.public_id ?? '',
      error: '',
    };
  } catch (error) {
    return {
      index,
      ok: false,
      uploadMs: performance.now() - uploadStartedAt,
      deliveryMs: null,
      deliveryBytes: null,
      publicId: '',
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

async function cleanupAssets(publicIds) {
  const auth =
    'Basic ' +
    Buffer.from(`${process.env.CLOUDINARY_API_KEY}:${process.env.CLOUDINARY_API_SECRET ?? ''}`).toString('base64');
  let deleted = 0;

  for (let offset = 0; offset < publicIds.length; offset += 100) {
    const batch = publicIds.slice(offset, offset + 100);
    const query = batch.map((publicId) => `public_ids[]=${encodeURIComponent(publicId)}`).join('&');
    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUD_NAME)}/resources/image/upload?${query}`,
      { method: 'DELETE', headers: { Authorization: auth } },
    );
    if (!response.ok) {
      const payload = await parseJson(response);
      throw new Error(payload.error?.message ?? `HTTP ${response.status}`);
    }
    const payload = await parseJson(response);
    deleted += payload.deleted?.length ?? batch.length;
  }

  return deleted;
}

async function runPool(total, concurrency, worker) {
  const results = new Array(total);
  let nextIndex = 0;
  const workerCount = Math.min(concurrency, total);

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < total) {
        const index = nextIndex;
        nextIndex += 1;
        results[index] = await worker(index);
      }
    }),
  );

  return results.filter(Boolean);
}

function optimizedUrl(url, width) {
  return url.replace('/upload/', `/upload/f_auto,q_auto,c_limit,w_${width}/`);
}

function percentile(values, value) {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((value / 100) * sorted.length) - 1));
  return sorted[index];
}

function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function positiveNumber(value, fallback) {
  const parsed = Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function formatMs(value) {
  return `${value.toFixed(0)}ms`;
}

function formatBytes(value) {
  if (value < 1024) {
    return `${value}B`;
  }
  return `${(value / 1024).toFixed(1)}kB`;
}

async function parseJson(response) {
  try {
    return await response.json();
  } catch {
    return {};
  }
}

function createPng(width, height) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * (width * 3 + 1);
    raw[rowOffset] = 0;
    for (let x = 0; x < width; x += 1) {
      const pixelOffset = rowOffset + 1 + x * 3;
      raw[pixelOffset] = (x * 255) / Math.max(1, width - 1);
      raw[pixelOffset + 1] = (y * 255) / Math.max(1, height - 1);
      raw[pixelOffset + 2] = ((x + y) * 255) / Math.max(1, width + height - 2);
    }
  }

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 6 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function pngChunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
