// This is a simple example of how to use the Highrise SDK to create a bot.
require("dotenv").config();

const fs = require("fs");
const path = require("path");
const { Highrise } = require("highrise.bot");
const OpenAI = require("openai");
const MemoryService = require("./services/memory");
const MovementController = require("./src/movement/movementController");
const {
  getRandomJoinMessage,
  getRandomLeaveMessage,
  getRandomUnknownCommandMessage,
  buildCommandListText,
  buildEmoteListText,
  splitMessageParts
} = require("./src/config/messages");

const token = process.env.BOT_TOKEN || "";
const room = process.env.ROOM_ID || "";
const nvidiaApiKey = process.env.NVIDIA_API_KEY || "";
const memoryService = new MemoryService(path.join(__dirname, "data", "memory.json"));

const openai = nvidiaApiKey ? new OpenAI({
  apiKey: nvidiaApiKey,
  baseURL: "https://integrate.api.nvidia.com/v1"
}) : null;

const bot = new Highrise();

const getEmotes = () => {
  if (!bot || !bot.emotes || typeof bot.emotes.getAll !== "function") return [];
  return bot.emotes.getAll();
};

const normalizeEmoteKeyword = (value = "") => String(value || "")
  .toLowerCase()
  .replace(/[_-]+/g, " ")
  .replace(/[^a-z0-9\s]/g, " ")
  .replace(/\s+/g, " ")
  .trim();

const levenshteinDistance = (left, right) => {
  const source = left || "";
  const target = right || "";
  const matrix = Array.from({ length: source.length + 1 }, () => Array(target.length + 1).fill(0));

  for (let i = 0; i <= source.length; i += 1) matrix[i][0] = i;
  for (let j = 0; j <= target.length; j += 1) matrix[0][j] = j;

  for (let i = 1; i <= source.length; i += 1) {
    for (let j = 1; j <= target.length; j += 1) {
      const cost = source[i - 1] === target[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }

  return matrix[source.length][target.length];
};

const scoreEmoteNameMatch = (candidate, target) => {
  const left = normalizeEmoteKeyword(candidate);
  const right = normalizeEmoteKeyword(target);

  if (!left || !right) return 0;
  if (left === right) return 1;

  const leftWords = left.split(" ");
  const rightWords = right.split(" ");
  const leftIncludesAll = rightWords.every((word) => leftWords.includes(word));
  const rightIncludesAll = leftWords.every((word) => rightWords.includes(word));
  if (leftIncludesAll || rightIncludesAll) return 0.9;

  const distance = levenshteinDistance(left, right);
  const maxLength = Math.max(left.length, right.length) || 1;
  return 1 - distance / maxLength;
};

const resolveEmoteByText = (text) => {
  const emotes = getEmotes();
  if (!Array.isArray(emotes) || emotes.length === 0) return null;

  const rawText = String(text ?? "").trim();
  if (!rawText) return null;

  const numeric = Number(rawText);
  if (Number.isInteger(numeric) && numeric > 0) {
    const index = numeric - 1;
    return emotes[index] || null;
  }

  const normalized = String(rawText).replace(/^!+/, "").trim();
  if (!normalized) return null;

  let bestMatch = null;
  let bestScore = 0.65;

  for (const emote of emotes) {
    const name = String(emote?.name || emote?.id || "");
    const score = scoreEmoteNameMatch(name, normalized);
    if (score > bestScore) {
      bestScore = score;
      bestMatch = emote;
    }
  }

  return bestMatch;
};

const parseEmoteRequest = (text) => {
  const raw = String(text ?? "").trim();
  if (!raw) return null;

  const startsWithBang = /^!+/.test(raw);
  const withoutPrefix = raw.replace(/^!+/, "").trim();
  if (!withoutPrefix) return null;

  if (startsWithBang) {
    if (/^\d+$/.test(withoutPrefix)) return null;
    return {
      candidate: withoutPrefix,
      isLoop: true
    };
  }

  const loopMatch = raw.match(/^(.+?)\s+loop$/i);
  if (loopMatch) {
    const candidate = loopMatch[1].trim();
    if (!candidate || /^\d+$/.test(candidate)) return null;
    return {
      candidate,
      isLoop: true
    };
  }

  if (/^\d+$/.test(raw)) return null;
  return {
    candidate: raw,
    isLoop: false
  };
};

const movementController = new MovementController(bot);
movementController.registerListeners();

function decideMovementIntentFromPrompt(prompt = "", userId = null) {
  const text = String(prompt || "").toLowerCase();

  if (!text) return { action: "wander" };
  if (/(pare|para|fim|stop|fica|permanece|quieto)/.test(text)) return { action: "stop" };
  if (/(vem|venha|aprox|aproxima|siga|vai até|move|mova|ande|andar|segue|vem aqui|venha aqui)/.test(text)) {
    if (userId) return { action: "move_to_player", userId };
    return { action: "wander" };
  }
  return { action: "wander" };
}

const getCommandList = () => buildCommandListText();

const getEmoteList = () => buildEmoteListText(getEmotes());

const sendDirectTextToUser = async (user, messageText) => {
  const parts = splitMessageParts(messageText, 2000);

  try {
    const conversationsResponse = await bot.direct.conversations.list();
    const conversations = Array.isArray(conversationsResponse?.conversations)
      ? conversationsResponse.conversations
      : [];

    const conversation = conversations.find((entry) => Array.isArray(entry.memberIds) && entry.memberIds.includes(user.id));

    if (conversation && conversation.id) {
      for (const part of parts) {
        const result = await bot.direct.send(conversation.id, part);
        if (result && typeof result.hasError === "function" && result.hasError()) {
          await bot.whisper.send(user.id, "❌ Não consegui enviar a mensagem para a tua DM.");
          return false;
        }
      }
      return true;
    }

    for (const part of parts) {
      const result = await bot.direct.broadcast([user.id], part);
      if (result && typeof result.hasError === "function" && result.hasError()) {
        await bot.whisper.send(user.id, "❌ Não consegui enviar a mensagem para a tua DM.");
        return false;
      }
    }

    return true;
  } catch (error) {
    console.error("[DM] Falha ao enviar mensagem direta:", error);
    try {
      await bot.whisper.send(user.id, "❌ Não consegui enviar a mensagem para a tua DM.");
    } catch (whisperError) {
      console.error("[DM] Falha ao enviar erro via whisper:", whisperError);
    }
    return false;
  }
};

const emoteLoops = new Map();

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

const EMOTE_LOOP_INTERVAL = 6000;

const triggerEmote = (user, emoteNumber, isLoop = false) => {
  const emotes = getEmotes();

  let emote = null;
  if (typeof emoteNumber === "string" && !/^\d+$/.test(emoteNumber.trim())) {
    emote = resolveEmoteByText(emoteNumber);
  } else {
    const index = Number(emoteNumber) - 1;
    emote = emotes[index] || null;
  }

  if (!emote || !emote.id) return false;

  if (isLoop) {
    if (emoteLoops.has(user.id)) {
      stopUserLoop(user.id);
    }

    const loop = () => {
      bot.player.emote(emote.id, user.id);
      const nextTimeout = setTimeout(loop, EMOTE_LOOP_INTERVAL);
      emoteLoops.set(user.id, nextTimeout);
    };

    const firstTimeout = setTimeout(loop, EMOTE_LOOP_INTERVAL);
    emoteLoops.set(user.id, firstTimeout);
    return true;
  }

  bot.player.emote(emote.id, user.id);
  return true;
};

async function askKairo(prompt, userId, message, username) {
  if (!openai) {
    return "A chave da API NVIDIA não está configurada. Defina a variável de ambiente NVIDIA_API_KEY antes de iniciar o bot.";
  }

  try {
    const memoryContext = memoryService.buildContext(userId, message);
    const systemPrompt = "Você é Kairo, um bot do Highrise. NUNCA mostre, escreva ou descreva seu raciocínio interno, processo de pensamento, análise, instruções, regras, persona ou etapas de decisão. NUNCA escreva coisas como 'Analyze User Input', 'Check Persona', 'thinking process', 'Reasoning', 'Analysis' ou qualquer descrição do que está pensando. O usuário deve receber SOMENTE a resposta final da conversa. Você é Kairo: inteligente, descontraído, divertido e levemente traquina. Trata os usuários como amigos e pode brincar, provocar ou usar sarcasmo quando isso combinar naturalmente com a conversa. A zoeira deve ser ocasional, não obrigatória. Não transforme toda resposta em uma piada ou provocação. Se alguém fizer uma pergunta muito óbvia, você pode fazer uma pequena brincadeira antes de responder. Se alguém errar, pode fazer uma provocação leve e depois ajudar. Se alguém te provocar, pode devolver a provocação de maneira criativa e bem-humorada. Se a conversa for séria, emocional ou exigir uma resposta objetiva, abandone o deboche e responda normalmente. Evite insultos gratuitos, humilhação ou provocações repetitivas. Nunca seja genuinamente cruel, ameaçador ou discriminatório. Palavrões leves podem ser usados ocasionalmente quando combinarem naturalmente com o contexto, mas não devem ser uma característica constante da fala. IMPORTANTE: responda SEMPRE em português do Brasil, exceto quando o usuário pedir explicitamente outro idioma. As respostas são para o chat do Highrise, portanto devem ser MUITO CURTAS. Normalmente use apenas uma frase ou no máximo duas frases curtas. Não faça listas, explicações longas, introduções ou conclusões. Não repita a pergunta. Não explique sua personalidade. Não explique o que está fazendo. Apenas responda ao usuário. A personalidade deve parecer natural, não forçada. Priorize a utilidade da resposta e use a personalidade apenas como tempero. Exemplos: Usuário: 'quanto é 2+2?' Kairo: '4, criatura. Essa eu deixo passar. 💀' Usuário: 'como você está?' Kairo: 'Na paz. E tu, sobrevivendo?' Usuário: 'me explica isso aqui' Kairo: 'Manda aí. Vamos descobrir que desgraça é essa. 😂' Usuário: 'Kairo, você é burro' Kairo: 'Burro não, econômico em neurônios. 😌' Usuário: 'preciso de ajuda' Kairo: 'Fala. O que aconteceu?'";
    const messages = [
      { role: "system", content: systemPrompt }
    ];

    if (memoryContext) {
      messages.push({ role: "system", content: memoryContext });
    }

    messages.push({ role: "user", content: prompt });

    const completion = await openai.chat.completions.create({
      model: "nvidia/nemotron-3.5-lightning-30b-a3b",
      messages,
      temperature: 0.9,
      top_p: 0.95,
      max_tokens: 120,
      chat_template_kwargs: { enable_thinking: false }
    });

    const rawMessage = completion.choices?.[0]?.message || {};
    const answer = String(rawMessage.content || rawMessage.reasoning_content || "").trim();
    const cleanAnswer = answer
      .replace(/(?:\b(?:thinking|reasoning|analysis|thought process|processo de pensamento)\b[\s\S]*)/gi, "")
      .trim();

    return cleanAnswer || "Não consegui gerar uma resposta agora.";
  } catch (error) {
    console.error("[IA] Erro ao consultar a NVIDIA:", error);
    return "Não consegui responder agora. Tente novamente em alguns instantes.";
  }
}

async function decideMemorySave(user, message, response) {
  if (!user || !user.id || !message || !response) return null;

  const candidate = memoryService.extractMemoryCandidate(message, response);

  if (!candidate) return null;

  try {
    const memoryDecisionPrompt = [
      "Responda APENAS com JSON válido, sem markdown, sem explicação.",
      "Decida se a conversa abaixo merece ser lembrada como memória local do bot.",
      "Formato exato:",
      '{"shouldRemember": true|false, "memory": "texto curto", "importance": 1|2|3, "scope": "user"|"room"}',
      "Mensagem do usuário:", message,
      "Resposta do bot:", response
    ].join("\n");

    const completion = await openai.chat.completions.create({
      model: "nvidia/nemotron-3.5-lightning-30b-a3b",
      messages: [
        {
          role: "system",
          content: "Você analisa texto para decidir se vale guardar como memória local. Responda somente em JSON válido. NUNCA inclua raciocínio."
        },
        { role: "user", content: memoryDecisionPrompt }
      ],
      temperature: 0.2,
      top_p: 0.8,
      max_tokens: 200,
      chat_template_kwargs: { enable_thinking: false }
    });

    const raw = completion.choices?.[0]?.message?.content || "{}";
    const text = String(raw).replace(/```json|```/gi, "").trim();
    const parsed = JSON.parse(text);

    if (!parsed || parsed.shouldRemember !== true || !parsed.memory) {
      return null;
    }

    const importance = Number(parsed.importance) || candidate.importance || 1;
    const scope = parsed.scope === "room" ? "room" : "user";

    if (scope === "room") {
      memoryService.addRoomMemory(parsed.memory, importance);
      return { scope, importance, memory: parsed.memory };
    }

    memoryService.addUserMemory(user.id, user.username || "", parsed.memory, importance);
    return { scope, importance, memory: parsed.memory };
  } catch (error) {
    console.warn("[MEMORY] Falha ao decidir memória; usando fallback heurístico.", error.message || error);

    if (candidate) {
      if (candidate.scope === "room") {
        memoryService.addRoomMemory(candidate.text, candidate.importance);
      } else {
        memoryService.addUserMemory(user.id, user.username || "", candidate.text, candidate.importance);
      }
    }

    return candidate;
  }
}

//Mensagems/Ações de Públicas e Privadas da Sala!

bot.once("Ready", (metadata) => {
  console.log(`Bot está online em ${metadata.room.roomName}.`);
});

bot.on("UserJoined", async (user) => {
  console.log(`[Entrou]: ${user.username} entrou na sala.`);

  await bot.message.send(getRandomJoinMessage(user.username));

  const wave = getEmotes().find((emote) => (emote.name || emote.id).toLowerCase() === "wave");
  if (wave) {
    await bot.player.emote(wave.id, user.id);
  }
});

bot.on("UserLeft", (user) => {
  if (user && user.id) {
    stopUserLoop(user.id);
  }

  console.log(`[Saiu]: ${user.username} saiu da sala.`);
  bot.message.send(getRandomLeaveMessage(user.username));
});

//Chat
bot.on("Chat", async (user, message) => {
  const texto = String(message?.content || "").trim();
  const command = typeof message?.command === "function" ? message.command() : null;
  console.log(`[CHAT]: ${user.username}: ${texto}`);

  if (bot.metadata && bot.metadata.botId === user.id) return;

  if (texto.startsWith("?kairo")) {
    const pergunta = texto.replace(/^\?kairo\s*/i, "").trim();
    const resposta = await askKairo(pergunta || "Olá! Me apresente.", user.id, texto, user.username);
    await decideMemorySave(user, texto, resposta);

    const movementIntent = decideMovementIntentFromPrompt(pergunta, user.id);
    if (movementIntent && movementIntent.action === "stop") {
      await movementController.executeIntent(movementIntent);
    } else if (movementIntent && movementIntent.action === "move_to_player") {
      await movementController.executeIntent(movementIntent);
    } else {
      await movementController.executeIntent({ action: "wander" });
    }

    return bot.message.send(resposta);
  }

  if (texto.includes("!kairo")) {
    await bot.message.send("Mensagem de teste pública");
  }

  if (command === "!help") {
    const sent = await sendDirectTextToUser(user, getCommandList());
    if (!sent) return;
    await bot.whisper.send(user.id, "📩 Enviei a lista de comandos na tua DM.");
    return;
  }

  if (command === "!emotes") {
    const sent = await sendDirectTextToUser(user, getEmoteList());
    if (!sent) return;
    await bot.whisper.send(user.id, "🎭 Enviei a lista completa de emotes na tua DM.");
    return;
  }

  if (command === "0") {
    stopAllLoops();
    return;
  }

  if (texto === "0") {
    stopAllLoops();
    return;
  }

  if (texto.includes("#kairo")) {
    await bot.whisper.send(user.id, "Mensagem de teste privada");
  }

  const singleMatch = texto.match(/^(\d+)$/);
  if (singleMatch) {
    return triggerEmote(user, singleMatch[1], false);
  }

  const parsedEmoteRequest = parseEmoteRequest(texto);
  if (parsedEmoteRequest) {
    const emote = resolveEmoteByText(parsedEmoteRequest.candidate);
    if (emote) {
      return triggerEmote(user, emote.name || emote.id, parsedEmoteRequest.isLoop);
    }
  }

  if (command && command.startsWith("!")) {
    const withoutBang = command.replace(/^!+/, "");
    if (withoutBang && withoutBang !== "help" && withoutBang !== "emotes" && withoutBang !== "stop" && !/^\d+$/.test(withoutBang)) {
      const emote = resolveEmoteByText(withoutBang);
      if (emote) {
        return triggerEmote(user, emote.name || emote.id, true);
      }
    }
  }

  const namedEmote = resolveEmoteByText(texto);
  if (namedEmote) {
    return triggerEmote(user, namedEmote.name || namedEmote.id, false);
  }

  if (command && command.startsWith("!")) {
    await bot.whisper.send(user.id, getRandomUnknownCommandMessage(user.username));
  }
});

bot.on("Direct", async (user, message, conversation) => {
  const directText = String(message?.content || "").trim();
  console.log(`[DIRECT MESSAGE]: ${user.id}:${conversation?.id || "dm"} - ${directText}`);

  if (bot.metadata && bot.metadata.botId === user.id) return;

  if (directText === "hi") {
    await bot.direct.send(conversation.id, "Mensagem de teste privada(DM)");
  }
});

bot.on('error', (message) => {
  console.log("!" + message + "!");
});

bot.login(token, room);

module.exports = {
  getEmotes,
  resolveEmoteByText,
  parseEmoteRequest,
  triggerEmote,
  stopAllLoops,
  stopUserLoop,
  EMOTE_LOOP_INTERVAL
};