const joinMessages = [
  "👋 Bem-vindo, {username}!",
  "👀 Olha só quem apareceu... {username}.",
  "😏 {username} decidiu aparecer.",
  "✨ Bem-vindo à sala, {username}."
];

const leaveMessages = [
  "👋 Até mais, {username}.",
  "🚪 {username} saiu da sala.",
  "👀 E lá se vai {username}...",
  "😏 {username} decidiu nos abandonar."
];

const unknownCommandMessages = [
  "❌ Comando desconhecido.\n\n💡 Use !help para ver os comandos disponíveis.",
  "❌ Esse comando não existe.\n\n💡 Tenta !help para ver o que eu posso fazer.",
  "❌ Não conheço esse comando.\n\n💡 Use !help para conferir os comandos."
];

const randomFrom = (items = []) => {
  if (!Array.isArray(items) || items.length === 0) return "";
  return items[Math.floor(Math.random() * items.length)];
};

const formatUsername = (username) => {
  const value = String(username || "").trim();
  return value || "jogador";
};

const replaceUsername = (template, username) =>
  String(template || "").replace(/\{username\}/g, formatUsername(username));

const getRandomJoinMessage = (username) => replaceUsername(randomFrom(joinMessages), username);
const getRandomLeaveMessage = (username) => replaceUsername(randomFrom(leaveMessages), username);
const getRandomUnknownCommandMessage = (username) => {
  const base = randomFrom(unknownCommandMessages);
  if (!base) return "❌ Comando desconhecido.\n\n💡 Use !help para ver os comandos disponíveis.";
  return replaceUsername(base, username);
};

const splitMessageParts = (message = "", maxLength = 2000) => {
  const text = String(message ?? "");
  if (!text) return [""];
  if (text.length <= maxLength) return [text];

  const parts = [];
  for (let index = 0; index < text.length; index += maxLength) {
    parts.push(text.slice(index, index + maxLength));
  }
  return parts;
};

const buildCommandListText = () => [
"━━━━━━━━━━━━━━━━━━━━━━",
"🤖 KAIRO • CENTRAL DE AJUDA",
"━━━━━━━━━━━━━━━━━━━━━━",
"",

"🧠 IA",
"━━━━━━━━━━━━━━━━━━━━━━",
"",
"❯ ?kairo, [seu texto]",
"  💬 Pergunte algo para a IA.",
"",

"📚 INFORMAÇÕES",
"━━━━━━━━━━━━━━━━━━━━━━",
"",
"❯ !help",
"  📖 Mostra esta lista de comandos.",
"",
"❯ !emotes",
"  🎭 Envia a lista completa de emotes.",
"",

"🎭 CONTROLO DE EMOTES",
"━━━━━━━━━━━━━━━━━━━━━━",
"",
"❯ <nome-do-emote>",
"  ▶️ Executa o emote uma vez.",
"",
"❯ <nome-do-emote> loop",
"  🔁 Executa o emote continuamente.",
"",
"❯ <numero>",
"  🔢 Executa o emote correspondente uma vez.",
"",
"❯ !<nome-do-emote>",
"  🔁 Executa o emote continuamente.",
"",
"❯ 0",
"  ⏹️ Para o emote e todos os loops ativos.",
"",

"━━━━━━━━━━━━━━━━━━━━━━",
"💡 Use !emotes para consultar",
"   todos os emotes disponíveis.",
"━━━━━━━━━━━━━━━━━━━━━━"

].join("\n");


const buildEmoteListText = (emotes = []) => {
  const safeEmotes = Array.isArray(emotes) ? emotes : [];
  const lines = [
    "━━━━━━━━━━━━━━━━━━━━",
    "🎭 KAIRO • LISTA DE EMOTES",
    "━━━━━━━━━━━━━━━━━━━━",
    ""
  ];

  if (safeEmotes.length === 0) {
    lines.push("Nenhum emote disponível no momento.");
  } else {
    safeEmotes.forEach((emote, index) => {
      const name = String(emote?.name || emote?.id || `Emote ${index + 1}`);
      lines.push(`${index + 1}. ${name}`);
    });
  }

  lines.push(
    "",
    "━━━━━━━━━━━━━━━━━━━━",
    "",
    "💡 Consulte esta mensagem sempre que quiser ver os emotes disponíveis."
  );

  return lines.join("\n");
};

module.exports = {
  joinMessages,
  leaveMessages,
  unknownCommandMessages,
  randomFrom,
  getRandomJoinMessage,
  getRandomLeaveMessage,
  getRandomUnknownCommandMessage,
  splitMessageParts,
  buildCommandListText,
  buildEmoteListText
};
