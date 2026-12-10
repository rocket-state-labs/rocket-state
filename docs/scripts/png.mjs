// Makes a PNG smaller, for a picture that is embedded in a file instead of linked: the README's
// race tables carry every library's logo inside the SVG, and a 128 px logo drawn at 16 px would
// be most of the file. Plain Node (zlib) and nothing else, so the result is the same on every
// machine. Only what the logos are made of is read: 8-bit RGBA without interlacing. Any other
// PNG is handed back as it is.
import { deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const BYTES_PER_PIXEL = 4;
const RGBA = 6;

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function readChunks(png) {
  const chunks = [];
  let offset = SIGNATURE.length;
  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.toString('latin1', offset + 4, offset + 8);
    chunks.push({ type, data: png.subarray(offset + 8, offset + 8 + length) });
    offset += 12 + length;
  }
  return chunks;
}

/** The width and height a PNG says it has. */
export function pngSize(png) {
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

/** Paeth's predictor, as the PNG specification defines it. */
function paeth(left, above, aboveLeft) {
  const estimate = left + above - aboveLeft;
  const toLeft = Math.abs(estimate - left);
  const toAbove = Math.abs(estimate - above);
  const toAboveLeft = Math.abs(estimate - aboveLeft);
  if (toLeft <= toAbove && toLeft <= toAboveLeft) return left;
  if (toAbove <= toAboveLeft) return above;
  return aboveLeft;
}

function predict(filter, left, above, aboveLeft) {
  if (filter === 1) return left;
  if (filter === 2) return above;
  if (filter === 3) return (left + above) >> 1;
  if (filter === 4) return paeth(left, above, aboveLeft);
  return 0;
}

/** Undoes the filter of every row: what comes out is the pixels, four bytes each. */
function unfilter(raw, width, height) {
  const stride = width * BYTES_PER_PIXEL;
  const pixels = Buffer.alloc(stride * height);
  for (let row = 0; row < height; row += 1) {
    const filter = raw[row * (stride + 1)];
    for (let column = 0; column < stride; column += 1) {
      const at = row * stride + column;
      const left = column >= BYTES_PER_PIXEL ? pixels[at - BYTES_PER_PIXEL] : 0;
      const above = row > 0 ? pixels[at - stride] : 0;
      const aboveLeft =
        row > 0 && column >= BYTES_PER_PIXEL ? pixels[at - stride - BYTES_PER_PIXEL] : 0;
      const value = raw[row * (stride + 1) + 1 + column];
      pixels[at] = (value + predict(filter, left, above, aboveLeft)) & 0xff;
    }
  }
  return pixels;
}

/**
 * Each pixel of the smaller picture is the average of the area of the larger one it covers,
 * weighted by opacity, so that a transparent edge does not darken what it touches.
 */
function shrink(pixels, width, height, newWidth, newHeight) {
  const result = Buffer.alloc(newWidth * newHeight * BYTES_PER_PIXEL);
  const scaleX = width / newWidth;
  const scaleY = height / newHeight;
  for (let y = 0; y < newHeight; y += 1) {
    for (let x = 0; x < newWidth; x += 1) {
      const sums = [0, 0, 0, 0];
      let area = 0;
      for (
        let sourceY = Math.floor(y * scaleY);
        sourceY < Math.ceil((y + 1) * scaleY);
        sourceY += 1
      ) {
        const coverY = Math.min(sourceY + 1, (y + 1) * scaleY) - Math.max(sourceY, y * scaleY);
        for (
          let sourceX = Math.floor(x * scaleX);
          sourceX < Math.ceil((x + 1) * scaleX);
          sourceX += 1
        ) {
          const coverX = Math.min(sourceX + 1, (x + 1) * scaleX) - Math.max(sourceX, x * scaleX);
          const weight = coverX * coverY;
          const at = (sourceY * width + sourceX) * BYTES_PER_PIXEL;
          const alpha = pixels[at + 3] / 255;
          sums[0] += pixels[at] * alpha * weight;
          sums[1] += pixels[at + 1] * alpha * weight;
          sums[2] += pixels[at + 2] * alpha * weight;
          sums[3] += alpha * weight;
          area += weight;
        }
      }
      const at = (y * newWidth + x) * BYTES_PER_PIXEL;
      const opacity = sums[3];
      for (let channel = 0; channel < 3; channel += 1) {
        result[at + channel] = opacity === 0 ? 0 : Math.round(sums[channel] / opacity);
      }
      result[at + 3] = Math.round((opacity / area) * 255);
    }
  }
  return result;
}

function chunk(type, data) {
  const typeAndData = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData));
  return Buffer.concat([length, typeAndData, crc]);
}

/** Every row with Paeth's filter: for small pictures with soft edges it packs best. */
function encode(pixels, width, height) {
  const stride = width * BYTES_PER_PIXEL;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let row = 0; row < height; row += 1) {
    raw[row * (stride + 1)] = 4;
    for (let column = 0; column < stride; column += 1) {
      const at = row * stride + column;
      const left = column >= BYTES_PER_PIXEL ? pixels[at - BYTES_PER_PIXEL] : 0;
      const above = row > 0 ? pixels[at - stride] : 0;
      const aboveLeft =
        row > 0 && column >= BYTES_PER_PIXEL ? pixels[at - stride - BYTES_PER_PIXEL] : 0;
      raw[row * (stride + 1) + 1 + column] = (pixels[at] - paeth(left, above, aboveLeft)) & 0xff;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, RGBA, 0, 0, 0], 8);
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** The PNG with its longer side at most `longestSide` pixels. */
export function shrinkPng(png, longestSide) {
  const { width, height } = pngSize(png);
  const chunks = readChunks(png);
  const header = chunks.find((each) => each.type === 'IHDR').data;
  const [bitDepth, colorType, , , interlace] = header.subarray(8, 13);
  if (bitDepth !== 8 || colorType !== RGBA || interlace !== 0) {
    return png;
  }
  if (Math.max(width, height) <= longestSide) {
    return png;
  }
  const scale = longestSide / Math.max(width, height);
  const newWidth = Math.max(1, Math.round(width * scale));
  const newHeight = Math.max(1, Math.round(height * scale));
  const compressed = Buffer.concat(
    chunks.filter((each) => each.type === 'IDAT').map((each) => each.data),
  );
  const pixels = unfilter(inflateSync(compressed), width, height);
  return encode(shrink(pixels, width, height, newWidth, newHeight), newWidth, newHeight);
}
