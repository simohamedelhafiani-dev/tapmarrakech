const key = (userId: string) => `tapmarrakech:selected-establishment:${userId}`;

/** The establishment chosen in the header or dashboard if still accessible, else the first one. */
export function selectedEstablishmentId(userId: string | undefined, rows: ReadonlyArray<{ id: string }>): string {
  let stored: string | null = null;
  try {
    stored = userId ? window.localStorage.getItem(key(userId)) : null;
  } catch {
    stored = null;
  }
  return rows.find((row) => row.id === stored)?.id ?? rows[0]?.id ?? '';
}

export function storeSelectedEstablishmentId(userId: string, establishmentId: string): void {
  try {
    window.localStorage.setItem(key(userId), establishmentId);
  } catch {
    // Storage blocked: the choice cannot be remembered.
  }
}
