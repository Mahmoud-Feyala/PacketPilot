import { subscribeLab } from "@/lib/agent/runtime";
import { readEvents } from "@/lib/lab/store";
import { LAB_ID } from "@/lib/lab/schema";
import type { UiEvent } from "@/lib/lab/schema";
import { requireSession } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const unauthorized = requireSession(request);
  if (unauthorized) return unauthorized;
  const { id } = await params;
  if (!LAB_ID.test(id)) {
    return new Response("Invalid lab id.", { status: 400 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      let ready = false;
      const buffer: UiEvent[] = [];

      const send = (event: UiEvent) => {
        if (closed) return;
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };

      const unsubscribe = subscribeLab(id, (event) => {
        if (!ready) {
          buffer.push(event);
          return;
        }
        send(event);
      });

      const heartbeat = setInterval(() => {
        if (!closed) controller.enqueue(encoder.encode(": ping\n\n"));
      }, 15_000);

      const cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      };

      request.signal.addEventListener("abort", cleanup);

      const stored = await readEvents(id);
      for (const event of stored) send(event);
      const last = stored.at(-1)?.seq ?? 0;
      for (const event of buffer) {
        if (event.seq > last) send(event);
      }
      buffer.length = 0;
      ready = true;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
