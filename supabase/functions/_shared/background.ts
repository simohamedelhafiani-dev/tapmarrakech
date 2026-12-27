declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined;

/**
 * For calls made by the database (pg_net): answers 202 at once and does the work afterwards.
 * pg_net sends nothing new until every call of its current batch has answered, so one slow
 * answer would delay the Wallet card updates queued behind it.
 */
export function answerNow(name: string, work: () => Promise<Response>): Response | Promise<Response> {
  if (typeof EdgeRuntime === "undefined") return work();
  EdgeRuntime.waitUntil(work().then(
    async (result) => console.log(name, "done", result.status, (await result.text()).slice(0, 600)),
    (error) => console.error(name, "failed", String(error?.message ?? error)),
  ));
  return new Response('{"accepted":true}', { status: 202, headers: { "Content-Type": "application/json" } });
}
