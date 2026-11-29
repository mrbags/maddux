import "server-only";

export function describe(err: unknown): string {
  if (err instanceof Error) return `${err.name}: ${err.message}`;
  return String(err);
}

/**
 * Stream newline-delimited JSON events. `run` sends events as work progresses;
 * an uncaught error becomes a final { type: "error" } event.
 */
export function ndjson<E extends { type: string }>(
  run: (send: (e: E) => void) => Promise<void>,
  onError: (message: string) => E,
): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (e: E) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
        } catch {
          closed = true;
        }
      };
      try {
        await run(send);
      } catch (err) {
        console.error("[maddux] stream error:", describe(err));
        send(onError("Something went wrong."));
      } finally {
        closed = true;
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

/** The owner's edit token, sent by the editor in a header so it never lands in a URL the server logs. */
export function editTokenOf(req: Request): string | null {
  return req.headers.get("x-edit-token");
}

/** The workspace's secret token, sent by the browser in a header for the same reason. */
export function workspaceTokenOf(req: Request): string | null {
  return req.headers.get("x-workspace-token");
}
