import {
  DataTexture,
  EquirectangularReflectionMapping,
  FileLoader,
  FloatType,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Loader,
  RGBAFormat,
} from './three.module.js';

/**
 * Lightweight zero-dependency Radiance (.hdr) RGBE loader for Three.js r179.
 * Produces an Equirectangular Float/HalfFloat DataTexture compatible with PMREMGenerator.
 */
export class RGBELoader extends Loader {
  constructor(manager) {
    super(manager);
    this.type = HalfFloatType;
  }

  setDataType(value) {
    this.type = value;
    return this;
  }

  load(url, onLoad, onProgress, onError) {
    const loader = new FileLoader(this.manager);
    loader.setPath(this.path);
    loader.setResponseType('arraybuffer');
    loader.setRequestHeader(this.requestHeader);
    loader.setWithCredentials(this.withCredentials);

    loader.load(
      url,
      (buffer) => {
        try {
          const parsed = this.parse(buffer);
          const tex = new DataTexture(parsed.data, parsed.width, parsed.height, RGBAFormat, this.type);
          tex.mapping = EquirectangularReflectionMapping;
          tex.minFilter = LinearFilter;
          tex.magFilter = LinearFilter;
          tex.generateMipmaps = false;
          tex.flipY = true;
          tex.needsUpdate = true;
          if (onLoad) onLoad(tex, parsed);
        } catch (err) {
          if (onError) onError(err);
          else console.error('[RGBELoader] Parse failed:', err);
        }
      },
      onProgress,
      onError
    );
  }

  parse(buffer) {
    const bytes = new Uint8Array(buffer);
    let pos = 0;
    const readLine = () => {
      let s = '';
      while (pos < bytes.length) {
        const c = bytes[pos++];
        if (c === 10) return s;
        if (c !== 13) s += String.fromCharCode(c);
      }
      return s;
    };

    const magic = readLine();
    if (!magic.startsWith('#?RADIANCE') && !magic.startsWith('#?RGBE')) {
      throw new Error(`Invalid HDR header: ${magic}`);
    }

    while (pos < bytes.length) {
      const line = readLine();
      if (line.length === 0) break;
    }

    const resLine = readLine();
    const match = /-Y\s+(\d+)\s+\+X\s+(\d+)/.exec(resLine);
    if (!match) throw new Error(`Unsupported HDR resolution line: ${resLine}`);

    const height = parseInt(match[1], 10);
    const width = parseInt(match[2], 10);
    const numPixels = width * height;
    const rgbe = new Uint8Array(numPixels * 4);
    const scanline = new Uint8Array(width * 4);

    for (let y = 0; y < height; y++) {
      const rowOffset = y * width * 4;
      if (
        width >= 8 &&
        width <= 0x7fff &&
        bytes[pos] === 2 &&
        bytes[pos + 1] === 2 &&
        (bytes[pos + 2] & 0x80) === 0 &&
        ((bytes[pos + 2] << 8) | bytes[pos + 3]) === width
      ) {
        pos += 4;
        for (let ch = 0; ch < 4; ch++) {
          let x = 0;
          while (x < width) {
            const count = bytes[pos++];
            if (count > 128) {
              const run = count - 128;
              const val = bytes[pos++];
              for (let i = 0; i < run; i++) scanline[(x + i) * 4 + ch] = val;
              x += run;
            } else {
              for (let i = 0; i < count; i++) scanline[(x + i) * 4 + ch] = bytes[pos++];
              x += count;
            }
          }
        }
        rgbe.set(scanline, rowOffset);
      } else {
        rgbe.set(bytes.subarray(pos, pos + width * 4), rowOffset);
        pos += width * 4;
      }
    }

    const floatData = new Float32Array(numPixels * 4);
    for (let i = 0; i < numPixels; i++) {
      const o = i * 4;
      const e = rgbe[o + 3];
      if (e > 0) {
        const s = Math.pow(2, e - 136);
        floatData[o] = rgbe[o] * s;
        floatData[o + 1] = rgbe[o + 1] * s;
        floatData[o + 2] = rgbe[o + 2] * s;
        floatData[o + 3] = 1.0;
      } else {
        floatData[o] = 0;
        floatData[o + 1] = 0;
        floatData[o + 2] = 0;
        floatData[o + 3] = 1.0;
      }
    }

    if (this.type === FloatType) {
      return { width, height, data: floatData };
    }

    // HalfFloat encode (IEEE 754 binary16)
    const halfData = new Uint16Array(numPixels * 4);
    for (let i = 0; i < floatData.length; i++) {
      halfData[i] = floatToHalf(floatData[i]);
    }
    return { width, height, data: halfData };
  }
}

const f32 = new Float32Array(1);
const u32 = new Uint32Array(f32.buffer);

function floatToHalf(val) {
  if (val > 65504) val = 65504;
  else if (val < -65504) val = -65504;
  f32[0] = val;
  const x = u32[0];
  let bits = (x >> 16) & 0x8000;
  let m = (x >> 12) & 0x07ff;
  const e = (x >> 23) & 0xff;
  if (e < 103) return bits;
  if (e > 142) {
    bits |= 0x7c00;
    bits |= (e === 255 ? 0 : 1) && (x & 0x007fffff);
    return bits;
  }
  if (e < 113) {
    m |= 0x0800;
    bits |= (m >> (114 - e)) + ((m >> (113 - e)) & 1);
    return bits;
  }
  bits |= ((e - 112) << 10) | (m >> 1);
  bits += m & 1;
  return bits;
}
