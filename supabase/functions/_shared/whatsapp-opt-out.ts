/** A customer message that only asks to stop receiving campaigns. */
export const OPT_OUT_PATTERN = /^\s*(stop|arr[eê]t|arr[eê]tez|d[ée]sabonner|unsubscribe|توقف)\s*[.!]*\s*$/i;
export const isOptOut = (body: unknown) => typeof body === "string" && OPT_OUT_PATTERN.test(body);
