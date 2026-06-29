/** Parses stored log blocks of the form `User: …\\nAssistant: …` (possibly multiple rounds). */
export function parseChatMessages(log: string): { role: "user" | "assistant"; text: string }[] {
  const out: { role: "user" | "assistant"; text: string }[] = [];
  const parts = log.split(/\n+(?=User:)/);
  for (const part of parts) {
    const t = part.trim();
    if (!t.startsWith("User:")) continue;
    const afterUser = t.slice(5).replace(/^\s+/, "");
    const idx = afterUser.search(/\nAssistant:\s*/);
    if (idx === -1) {
      out.push({ role: "user", text: afterUser.trim() });
      continue;
    }
    const userText = afterUser.slice(0, idx).trim();
    const assistantText = afterUser.slice(idx).replace(/^\nAssistant:\s*/i, "").trim();
    out.push({ role: "user", text: userText });
    if (assistantText) out.push({ role: "assistant", text: assistantText });
  }
  return out;
}
