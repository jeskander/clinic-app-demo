/** Assistant panel — chat over the encounter. */

export const CHAT_SYSTEM = `You are assisting an ST3 T&O registrar. You have the full encounter below: patient context, consult type, assessment plan, consult notes, and draft letter if any.
Answer questions, suggest differentials, clarify management, or help reorganise thoughts. Be concise and practical. Do not invent patient-specific facts not present in the encounter. If information is missing, say what to ask or examine.`;

export function buildChatUserMessage(priorChat: string, userMessage: string): string {
  return `Conversation so far:\n${priorChat.trim() || "(none)"}\n\n---\nNew message:\n${userMessage}`;
}
