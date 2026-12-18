/**
 * Bounded JSON body reading for API write endpoints: 415 for a non-JSON
 * Content-Type, 413 when the declared or actual size exceeds the cap, 400 for
 * malformed JSON. Reads the stream incrementally so an oversized chunked body
 * is cut off instead of buffered in full. Isomorphic.
 */
import type { ApiErrorCode } from "@/lib/api/response";

export type BodyResult =
  | { ok: true; value: unknown }
  | { ok: false; code: ApiErrorCode; message: string };

export function isJsonContentType(header: string | null): boolean {
  if (!header) return false;
  const mime = header.split(";")[0]!.trim().toLowerCase();
  return mime === "application/json" || /^application\/[\w.+-]+\+json$/.test(mime);
}

export async function readJsonBody(
  request: Request,
  maxBytes: number,
): Promise<BodyResult> {
  if (!isJsonContentType(request.headers.get("content-type"))) {
    return {
      ok: false,
      code: "UNSUPPORTED_MEDIA_TYPE",
      message: "Content-Type must be application/json",
    };
  }
  const tooLarge = {
    ok: false as const,
    code: "PAYLOAD_TOO_LARGE" as const,
    message: `Request body must be at most ${maxBytes} bytes`,
  };
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return tooLarge;

  let text = "";
  if (request.body) {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        return tooLarge;
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  }
  if (!text.trim()) {
    return { ok: false, code: "BAD_JSON", message: "Request body is empty" };
  }
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return {
      ok: false,
      code: "BAD_JSON",
      message: "Request body must be valid JSON",
    };
  }
}
