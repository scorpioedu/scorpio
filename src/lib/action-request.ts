import { NextRequest } from "next/server";

// Both public forms and authenticated admin actions share these endpoints. Read
// the incoming stream before any authentication, rate-limit or audit I/O. A
// delayed clone of the original Next.js stream can fail with "unusable".
export async function readActionRequest(incoming: NextRequest) {
  let body = "";
  let action: unknown;
  try {
    body = await incoming.text();
    action = JSON.parse(body)?.action;
  } catch {
    // Preserve malformed input for the usual size and JSON validation.
  }
  const headers = new Headers(incoming.headers);
  headers.delete("content-length");
  return { action, req: new NextRequest(incoming.url, { method: "POST", headers, body }) };
}
