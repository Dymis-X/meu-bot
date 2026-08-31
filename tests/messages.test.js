const assert = require("node:assert/strict");

const {
  joinMessages,
  leaveMessages,
  randomFrom,
  buildCommandListText,
  buildEmoteListText,
  splitMessageParts,
} = require("../src/config/messages");
const { normalizeEmoteName, resolveEmoteInput } = require("../src/bot/emotes");

assert.ok(Array.isArray(joinMessages) && joinMessages.length > 0, "joinMessages deve existir");
assert.ok(Array.isArray(leaveMessages) && leaveMessages.length > 0, "leaveMessages deve existir");
assert.ok(typeof randomFrom === "function", "randomFrom deve existir");
assert.ok(buildCommandListText().includes("!help"), "help deve listar !help");
assert.ok(buildEmoteListText([{ name: "Kiss" }, { name: "Laughing" }]).includes("1. Kiss"), "lista de emotes deve numerar corretamente");
assert.ok(splitMessageParts("a".repeat(2500), 2000).length > 1, "texto longo deve ser dividido em partes");

const sampleEmotes = [
  { id: "emote-kiss", name: "Kiss" },
  { id: "dance-macarena", name: "Macarena Dance" },
  { id: "dance-tiktok8", name: "TikTok Dance 8" }
];

assert.equal(normalizeEmoteName("Macarena Dance"), "macarena dance", "nome deve normalizar espaços e maiúsculas");
assert.equal(resolveEmoteInput("2", sampleEmotes)?.id, "dance-macarena", "número deve apontar para o emote correto");
assert.equal(resolveEmoteInput("Macarena Dance", sampleEmotes)?.id, "dance-macarena", "nome natural deve encontrar o emote");
assert.equal(resolveEmoteInput("!Macarena Dance", sampleEmotes)?.id, "dance-macarena", "prefixo ! deve ser aceito");

console.log("OK: mensagens centralizadas, busca por nome e emotes validada");
