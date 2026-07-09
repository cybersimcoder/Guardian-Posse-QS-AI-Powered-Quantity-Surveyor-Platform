/**
 * Safetensors reader — real parser for the HuggingFace safetensors format.
 *
 * Format (little-endian):
 *   [0:8)   u64  header byte length N
 *   [8:8+N) JSON header: { "<tensor>": { dtype, shape, data_offsets: [s,e] }, ... }
 *   [8+N:)  raw tensor bytes, each tensor's slice at data_offsets relative to
 *           the start of this region.
 *
 * Pure byte parsing — no fs, no native deps, works identically in Node and
 * the browser. Only F32, F16, and BF16 are decoded to numbers; every other
 * dtype (I8/U8/I32/I64/BOOL/F64/F8_*) throws rather than silently
 * misinterpreting bytes, since this module's only consumer (LWQP) needs real
 * floating-point weight values.
 */

export type SafetensorsDtype =
  | "F64" | "F32" | "F16" | "BF16"
  | "I64" | "I32" | "I16" | "I8" | "U8" | "BOOL";

export interface SafetensorsTensorMeta {
  dtype: SafetensorsDtype;
  shape: number[];
  data_offsets: [number, number];
}

export interface SafetensorsFile {
  tensors: Record<string, SafetensorsTensorMeta>;
  metadata: Record<string, string> | undefined;
  /** Byte offset where the data region begins (8 + header length). */
  dataStart: number;
  bytes: Uint8Array;
}

const SUPPORTED_FLOAT_DTYPES = new Set<SafetensorsDtype>(["F32", "F16", "BF16"]);

export function parseSafetensorsHeader(bytes: Uint8Array): SafetensorsFile {
  if (bytes.length < 8) {
    throw new Error("safetensors: file too short to contain an 8-byte header length");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerLen = view.getBigUint64(0, true);
  if (headerLen > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error("safetensors: header length exceeds safe integer range");
  }
  const headerLenNum = Number(headerLen);
  const dataStart = 8 + headerLenNum;
  if (bytes.length < dataStart) {
    throw new Error(
      `safetensors: declared header length ${headerLenNum} exceeds file size ${bytes.length}`,
    );
  }
  const headerBytes = bytes.subarray(8, dataStart);
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(new TextDecoder("utf-8").decode(headerBytes));
  } catch (err) {
    throw new Error(`safetensors: header is not valid JSON (${(err as Error).message})`);
  }

  const tensors: Record<string, SafetensorsTensorMeta> = {};
  let metadata: Record<string, string> | undefined;
  for (const [key, value] of Object.entries(parsed)) {
    if (key === "__metadata__") {
      metadata = value as Record<string, string>;
      continue;
    }
    const v = value as { dtype?: string; shape?: number[]; data_offsets?: [number, number] };
    if (!v.dtype || !v.shape || !v.data_offsets) {
      throw new Error(`safetensors: tensor "${key}" is missing dtype/shape/data_offsets`);
    }
    tensors[key] = {
      dtype: v.dtype as SafetensorsDtype,
      shape: v.shape,
      data_offsets: v.data_offsets,
    };
  }

  return { tensors, metadata, dataStart, bytes };
}

function f16ToF32(h: number): number {
  const sign = (h & 0x8000) >> 15;
  const exponent = (h & 0x7c00) >> 10;
  const fraction = h & 0x03ff;
  let value: number;
  if (exponent === 0) {
    value = fraction === 0 ? 0 : (fraction / 1024) * Math.pow(2, -14);
  } else if (exponent === 0x1f) {
    value = fraction === 0 ? Infinity : NaN;
  } else {
    value = (1 + fraction / 1024) * Math.pow(2, exponent - 15);
  }
  return sign ? -value : value;
}

function bf16ToF32(h: number): number {
  const bits = (h << 16) >>> 0;
  const buf = new ArrayBuffer(4);
  new DataView(buf).setUint32(0, bits, false);
  return new DataView(buf).getFloat32(0, false);
}

/**
 * Extract one named tensor's values as a plain Float32Array, decoding F16/BF16
 * to full precision. Throws for any unsupported dtype rather than
 * misinterpreting raw bytes.
 */
export function readSafetensorsTensor(file: SafetensorsFile, name: string): {
  values: Float32Array;
  shape: number[];
  dtype: SafetensorsDtype;
} {
  const meta = file.tensors[name];
  if (!meta) {
    const available = Object.keys(file.tensors).slice(0, 20).join(", ");
    throw new Error(
      `safetensors: tensor "${name}" not found. Available (first 20): ${available}`,
    );
  }
  if (!SUPPORTED_FLOAT_DTYPES.has(meta.dtype)) {
    throw new Error(
      `safetensors: dtype "${meta.dtype}" is not supported by this reader (only F32/F16/BF16 are decoded).`,
    );
  }
  const [start, end] = meta.data_offsets;
  const slice = file.bytes.subarray(file.dataStart + start, file.dataStart + end);
  const view = new DataView(slice.buffer, slice.byteOffset, slice.byteLength);

  let values: Float32Array;
  if (meta.dtype === "F32") {
    const count = slice.byteLength / 4;
    values = new Float32Array(count);
    for (let i = 0; i < count; i++) values[i] = view.getFloat32(i * 4, true);
  } else if (meta.dtype === "F16") {
    const count = slice.byteLength / 2;
    values = new Float32Array(count);
    for (let i = 0; i < count; i++) values[i] = f16ToF32(view.getUint16(i * 2, true));
  } else {
    const count = slice.byteLength / 2;
    values = new Float32Array(count);
    for (let i = 0; i < count; i++) values[i] = bf16ToF32(view.getUint16(i * 2, true));
  }

  return { values, shape: meta.shape, dtype: meta.dtype };
}

export function listSafetensorsTensors(
  file: SafetensorsFile,
): Array<{ name: string; dtype: SafetensorsDtype; shape: number[]; numElements: number }> {
  return Object.entries(file.tensors).map(([name, meta]) => ({
    name,
    dtype: meta.dtype,
    shape: meta.shape,
    numElements: meta.shape.reduce((a, b) => a * b, 1),
  }));
}
