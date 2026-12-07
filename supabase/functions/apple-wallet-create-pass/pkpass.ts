// Minimal .pkpass builder: SHA-1 manifest, detached PKCS#7 signature, stored ZIP.
// Uses only WebCrypto so it runs unchanged in Deno (Edge) and Node (tests).

const encoder = new TextEncoder();

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.length; }
  return out;
}

export function base64ToBytes(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}

/** Accepts a PEM block even if the dashboard flattened or escaped its newlines. */
export function pemToDer(pem: string): Uint8Array {
  return base64ToBytes(pem.replace(/\\n/g, "").replace(/-----[^-]+-----/g, "").replace(/\s/g, ""));
}

// ---- DER ----
function tlv(tag: number, ...content: Uint8Array[]): Uint8Array {
  const body = concat(content);
  const length: number[] = [];
  if (body.length < 128) length.push(body.length);
  else {
    for (let n = body.length; n > 0; n >>>= 8) length.unshift(n & 0xff);
    length.unshift(0x80 | length.length);
  }
  return concat([new Uint8Array([tag, ...length]), body]);
}
const sequence = (...c: Uint8Array[]) => tlv(0x30, ...c);
const set = (...c: Uint8Array[]) => tlv(0x31, ...c);
const octets = (v: Uint8Array) => tlv(0x04, v);
const integer = (v: number) => tlv(0x02, new Uint8Array([v]));
const NULL = new Uint8Array([0x05, 0x00]);

function oid(value: string): Uint8Array {
  const [a, b, ...rest] = value.split(".").map(Number);
  const bytes = [a * 40 + b];
  for (const arc of rest) {
    const group = [arc & 0x7f];
    for (let n = Math.floor(arc / 128); n > 0; n = Math.floor(n / 128)) group.unshift(0x80 | (n & 0x7f));
    bytes.push(...group);
  }
  return tlv(0x06, new Uint8Array(bytes));
}

function readTlv(data: Uint8Array, start: number) {
  let length = data[start + 1];
  let header = 2;
  if (length & 0x80) {
    const count = length & 0x7f;
    length = 0;
    for (let i = 0; i < count; i++) length = length * 256 + data[start + 2 + i];
    header += count;
  }
  return { tag: data[start], contentStart: start + header, end: start + header + length };
}

/** Issuer name and serial number exactly as encoded in the certificate. */
function issuerAndSerial(certificate: Uint8Array): Uint8Array {
  const tbs = readTlv(certificate, readTlv(certificate, 0).contentStart);
  let offset = tbs.contentStart;
  if (certificate[offset] === 0xa0) offset = readTlv(certificate, offset).end; // version
  const serialEnd = readTlv(certificate, offset).end;
  const serial = certificate.subarray(offset, serialEnd);
  const algorithmEnd = readTlv(certificate, serialEnd).end;
  const issuer = certificate.subarray(algorithmEnd, readTlv(certificate, algorithmEnd).end);
  return sequence(issuer, serial);
}

async function digest(algorithm: "SHA-1" | "SHA-256", data: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest(algorithm, data as BufferSource));
}

export async function signDetached(
  content: Uint8Array,
  signerCert: Uint8Array,
  intermediateCert: Uint8Array,
  privateKeyPkcs8: Uint8Array,
  now = new Date(),
): Promise<Uint8Array> {
  const sha256 = sequence(oid("2.16.840.1.101.3.4.2.1"), NULL);
  const utcTime = now.toISOString().replace(/[-:T]/g, "").slice(2, 14) + "Z";
  const attribute = (type: string, value: Uint8Array) => sequence(oid(type), set(value));
  // DER requires SET OF members in encoded order.
  const attributes = [
    attribute("1.2.840.113549.1.9.3", oid("1.2.840.113549.1.7.1")),
    attribute("1.2.840.113549.1.9.5", tlv(0x17, encoder.encode(utcTime))),
    attribute("1.2.840.113549.1.9.4", octets(await digest("SHA-256", content))),
  ].sort((a, b) => {
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
    return a.length - b.length;
  });

  const key = await crypto.subtle.importKey(
    "pkcs8", privateKeyPkcs8 as BufferSource, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, set(...attributes) as BufferSource),
  );

  const signerInfo = sequence(
    integer(1),
    issuerAndSerial(signerCert),
    sha256,
    tlv(0xa0, ...attributes),
    sequence(oid("1.2.840.113549.1.1.1"), NULL),
    octets(signature),
  );
  const signedData = sequence(
    integer(1),
    set(sha256),
    sequence(oid("1.2.840.113549.1.7.1")),
    tlv(0xa0, signerCert, intermediateCert),
    set(signerInfo),
  );
  return sequence(oid("1.2.840.113549.1.7.2"), tlv(0xa0, signedData));
}

// ---- ZIP (stored, no compression) ----
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function record(fields: [number, 2 | 4][]): Uint8Array {
  const out = new Uint8Array(fields.reduce((n, [, size]) => n + size, 0));
  const view = new DataView(out.buffer);
  let offset = 0;
  for (const [value, size] of fields) {
    if (size === 2) view.setUint16(offset, value, true);
    else view.setUint32(offset, value, true);
    offset += size;
  }
  return out;
}

export function zip(files: Record<string, Uint8Array>): Uint8Array {
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, data] of Object.entries(files)) {
    const fileName = encoder.encode(name);
    const common: [number, 2 | 4][] = [
      [20, 2], [0, 2], [0, 2], [0, 2], [0x21, 2], // version, flags, stored, time, date 1980-01-01
      [crc32(data), 4], [data.length, 4], [data.length, 4], [fileName.length, 2], [0, 2],
    ];
    const header = concat([record([[0x04034b50, 4], ...common]), fileName, data]);
    central.push(concat([
      record([[0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]),
      fileName,
    ]));
    local.push(header);
    offset += header.length;
  }
  const directory = concat(central);
  const count = central.length;
  return concat([
    ...local,
    directory,
    record([[0x06054b50, 4], [0, 2], [0, 2], [count, 2], [count, 2], [directory.length, 4], [offset, 4], [0, 2]]),
  ]);
}

export async function buildPkpass(
  files: Record<string, Uint8Array>,
  certs: { signer: string; intermediate: string; privateKey: string },
): Promise<Uint8Array> {
  const manifest: Record<string, string> = {};
  for (const [name, data] of Object.entries(files)) {
    manifest[name] = Array.from(await digest("SHA-1", data), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  const manifestBytes = encoder.encode(JSON.stringify(manifest));
  const signature = await signDetached(
    manifestBytes, pemToDer(certs.signer), pemToDer(certs.intermediate), pemToDer(certs.privateKey),
  );
  return zip({ ...files, "manifest.json": manifestBytes, signature });
}
