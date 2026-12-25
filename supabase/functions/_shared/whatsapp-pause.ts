// Small module of its own so that sending a message does not pull in the whole assistant.

// deno-lint-ignore no-explicit-any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;
const HUMAN_PAUSE_HOURS = 12;

/** Pauses the assistant on a conversation because a team member answered by hand. */
export async function pauseAiForHuman(db: Db, conversationId: string) {
  const until = new Date(Date.now() + HUMAN_PAUSE_HOURS * 3600_000).toISOString();
  await db.from('whatsapp_conversations').update({ ai_paused_until: until, updated_at: new Date().toISOString() }).eq('id', conversationId);
  await db.from('whatsapp_conversations').update({ status: 'open' }).eq('id', conversationId).eq('status', 'waiting_human');
  await db.from('whatsapp_ai_drafts').update({ status: 'superseded', updated_at: new Date().toISOString() }).eq('conversation_id', conversationId).eq('status', 'pending');
}
