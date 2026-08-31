const { Emotes } = require("highrise.sdk.dev");

const DEFAULT_EMOTE_DURATION_MS = 3000;
const emoteLoops = new Map();

const normalizeEmoteName = (value = "") => {
  if (value == null) return "";
  return String(value)
    .trim()
    .replace(/^!+/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase();
};

const getEmoteEntries = () => Object.entries(Emotes);

const resolveEmoteInput = (input, emotesList = getEmoteEntries()) => {
  if (input === null || input === undefined) return null;

  const raw = String(input).trim();
  if (!raw) return null;

  const numericIndex = Number(raw);
  if (Number.isInteger(numericIndex) && numericIndex > 0) {
    const index = numericIndex - 1;
    const entry = emotesList[index];
    if (!entry) return null;

    if (Array.isArray(entry)) {
      return { name: entry[0], id: entry[1]?.id, duration: entry[1]?.duration, raw: entry[1] };
    }

    return {
      name: entry?.name || entry?.id || String(index + 1),
      id: entry?.id,
      duration: entry?.duration,
      raw: entry
    };
  }

  const normalized = normalizeEmoteName(raw);
  if (!normalized) return null;

  const match = emotesList.find((entry) => {
    const key = Array.isArray(entry) ? entry[0] : entry?.name || entry?.id || "";
    return normalizeEmoteName(key) === normalized;
  });

  if (!match) return null;

  if (Array.isArray(match)) {
    return { name: match[0], id: match[1]?.id, duration: match[1]?.duration, raw: match[1] };
  }

  return {
    name: match?.name || match?.id || "",
    id: match?.id,
    duration: match?.duration,
    raw: match
  };
};

const getEmoteIntervalMs = (emote) => {
  const duration = Number(emote?.duration);
  if (!Number.isFinite(duration) || duration <= 0) return DEFAULT_EMOTE_DURATION_MS;
  return Math.max(duration * 1000 + 300, 500);
};

const getCommandList = () => [
  "?kairo <pergunta> - Pergunte algo para a IA",
  "Digite um número para usar um emote",
  "Ou use o nome do emote: Macarena Dance",
  "Ou use !Macarena Dance",
  "!<número> - Reproduz o emote em loop",
  "0 - Para todos os loops de emotes",
].join("\n");

const getEmoteList = () => getEmoteEntries()
  .map(([emoteName], index) => `${index + 1} - ${emoteName}`)
  .join("\n");

const stopUserLoop = (userId) => {
  if (!userId || !emoteLoops.has(userId)) return false;

  clearTimeout(emoteLoops.get(userId));
  emoteLoops.delete(userId);
  return true;
};

const stopAllLoops = () => {
  for (const timer of emoteLoops.values()) {
    clearTimeout(timer);
  }
  emoteLoops.clear();
};

const triggerEmote = (bot, user, emoteNumber, isLoop = false) => {
  const emotes = getEmoteEntries();
  const emote = resolveEmoteInput(emoteNumber, emotes); 

  if (!emote || !emote.id) return false;

  if (emoteLoops.has(user.id)) {
    stopUserLoop(user.id);
  }

  if (isLoop) {
    const loop = () => {
      if (!emoteLoops.has(user.id)) return;
      bot.player.emote(user.id, emote.id);
      const nextDelay = getEmoteIntervalMs(emote);
      const nextTimeout = setTimeout(loop, nextDelay);
      emoteLoops.set(user.id, nextTimeout);
    };

    bot.player.emote(user.id, emote.id);
    const firstDelay = getEmoteIntervalMs(emote);
    const firstTimeout = setTimeout(loop, firstDelay);
    emoteLoops.set(user.id, firstTimeout);
    return true;
  }

  bot.player.emote(user.id, emote.id);
  return true;
};

module.exports = {
  DEFAULT_EMOTE_DURATION_MS,
  normalizeEmoteName,
  resolveEmoteInput,
  getEmoteIntervalMs,
  getCommandList,
  getEmoteList,
  stopUserLoop,
  stopAllLoops,
  triggerEmote
};
