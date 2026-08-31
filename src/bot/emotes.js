const { Emotes } = require("highrise.sdk.dev");

const DEFAULT_EMOTE_DURATION_MS = 3000;
const emoteLoops = new Map();

const getEmoteIntervalMs = (emote) => {
  const duration = Number(emote?.duration);
  if (!Number.isFinite(duration) || duration <= 0) return DEFAULT_EMOTE_DURATION_MS;
  return Math.max(duration * 1000 + 300, 500);
};

const getCommandList = () => [
  "?kairo <pergunta> - Pergunte algo para a IA",
  "!kairo - Mensagem pública de teste",
  "#kairo - Mensagem privada (sussurro)",
  "Digite um número para usar um emote",
  "!<número> - Reproduz o emote em loop",
  "0 - Para todos os loops de emotes",
  "hi - Mensagem de teste em DM"
].join("\n");

const getEmoteList = () => Object.keys(Emotes)
  .map((emoteName, index) => `${index + 1} - ${emoteName}`)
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
  const emotes = Object.keys(Emotes);
  const index = Number(emoteNumber) - 1;
  const emoteName = emotes[index];

  if (!emoteName) return false;

  const emote = Emotes[emoteName];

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
  getEmoteIntervalMs,
  getCommandList,
  getEmoteList,
  stopUserLoop,
  stopAllLoops,
  triggerEmote
};
