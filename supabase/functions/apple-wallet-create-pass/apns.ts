// Minimal HTTP/2 client for Apple's push service, over a TLS connection opened with the pass
// certificate (Wallet updates must be pushed with the certificate that signed the pass).
// The push is empty: it only tells the phone to fetch the pass again.

export type Conn = {
  read(buffer: Uint8Array): Promise<number | null>;
  write(data: Uint8Array): Promise<number>;
};
export type PushResult = { token: string; ok: boolean; gone: boolean; reason: string };

const DATA = 0, HEADERS = 1, RST_STREAM = 3, SETTINGS = 4, PING = 6, GOAWAY = 7;
const END_STREAM = 1, ACK = 1, END_HEADERS = 4;
const encoder = new TextEncoder();

function frame(type: number, flags: number, stream: number, payload: Uint8Array = new Uint8Array()): Uint8Array {
  const out = new Uint8Array(9 + payload.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, payload.length << 8);
  out[3] = type;
  out[4] = flags;
  view.setUint32(5, stream);
  out.set(payload, 9);
  return out;
}

// HPACK without indexing or Huffman coding; every string here is shorter than 127 bytes.
function headerBlock(host: string, topic: string, token: string): Uint8Array {
  const text = (value: string) => {
    const bytes = encoder.encode(value);
    if (bytes.length >= 127) throw new Error("header too long");
    return [bytes.length, ...bytes];
  };
  return new Uint8Array([
    0x83, 0x87, // :method POST, :scheme https
    0x04, ...text(`/3/device/${token}`), // :path
    0x01, ...text(host), // :authority
    0x00, ...text("apns-topic"), ...text(topic),
  ]);
}

async function writeAll(conn: Conn, data: Uint8Array) {
  for (let sent = 0; sent < data.length;) sent += await conn.write(data.subarray(sent));
}

/** Sends one push per token on the same connection. The caller opens, times out and closes it. */
export async function sendPushes(conn: Conn, host: string, topic: string, tokens: string[]): Promise<PushResult[]> {
  const results = new Map<number, PushResult & { done: boolean; status: boolean }>();
  const parts = [encoder.encode("PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n"), frame(SETTINGS, 0, 0)];
  tokens.filter((token) => /^[0-9a-f]{32,100}$/i.test(token)).forEach((token, i) => {
    const stream = 2 * i + 1;
    results.set(stream, { token, ok: false, gone: false, reason: "no answer", done: false, status: false });
    parts.push(frame(HEADERS, END_HEADERS, stream, headerBlock(host, topic, token)));
    parts.push(frame(DATA, END_STREAM, stream, encoder.encode("{}")));
  });
  for (const part of parts) await writeAll(conn, part);

  let pending: Uint8Array = new Uint8Array();
  const chunk = new Uint8Array(16384);
  while ([...results.values()].some((r) => !r.done)) {
    const size = await conn.read(chunk).catch(() => null);
    if (size === null) break;
    const joined = new Uint8Array(pending.length + size);
    joined.set(pending);
    joined.set(chunk.subarray(0, size), pending.length);
    pending = joined;
    while (pending.length >= 9) {
      const view = new DataView(pending.buffer, pending.byteOffset);
      const length = view.getUint32(0) >>> 8;
      if (pending.length < 9 + length) break;
      const type = pending[3], flags = pending[4], stream = view.getUint32(5) & 0x7fffffff;
      const payload = pending.slice(9, 9 + length);
      pending = pending.slice(9 + length);
      const result = results.get(stream);
      if (type === SETTINGS && !(flags & ACK)) await writeAll(conn, frame(SETTINGS, ACK, 0));
      else if (type === PING && !(flags & ACK)) await writeAll(conn, frame(PING, ACK, 0, payload));
      else if (type === GOAWAY) return finish();
      else if (!result) continue;
      else if (type === HEADERS) {
        let at = (flags & 0x08 ? 1 : 0) + (flags & 0x20 ? 5 : 0); // padding, priority
        while ((payload[at] & 0xe0) === 0x20) at++; // table size update
        result.status = payload[at] === 0x88; // :status 200
        if (!result.status) result.reason = "refused";
      } else if (type === DATA && !result.status) {
        // Errors carry a JSON reason, e.g. {"reason":"Unregistered"}.
        const reason = /"reason"\s*:\s*"(\w+)"/.exec(new TextDecoder().decode(payload))?.[1];
        if (reason) result.reason = reason;
      } else if (type === RST_STREAM) {
        result.done = true;
      }
      if (result && (type === HEADERS || type === DATA) && flags & END_STREAM) result.done = true;
    }
  }
  return finish();

  function finish(): PushResult[] {
    return [...results.values()].map(({ token, status, done, reason }) => ({
      token,
      ok: status && done,
      gone: reason === "Unregistered" || reason === "BadDeviceToken",
      reason: status && done ? "" : reason,
    }));
  }
}
