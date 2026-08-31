// This is a simple example of how to use the Highrise SDK to create a bot.
const fs = require("fs");
const path = require("path");
const { Highrise, Events, Emotes, Facing, Movements, Users } = require("highrise.sdk.dev");
const OpenAI = require("openai");
const MemoryService = require("./services/memory");
const MovementController = require("./src/movement/movementController");

const token ="98e5a761829ef63a8bf343f91e4ed6d8242d59d1e993a36b7c7f04bc1da15487";
const room = "6a920901203bcba68944c6f1";
const nvidiaApiKey ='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'
const memoryService = new MemoryService(path.join(__dirname, "data", "memory.json"));

const openai = nvidiaApiKey ? new OpenAI({
  apiKey: nvidiaApiKey,
  baseURL: "https://integrate.api.nvidia.com/v1"
}) : null;

const bot = new Highrise({
  Events: [
    Events.Messages,
    Events.Joins,
    Events.Leaves,
    Events.DirectMessages,
    Events.Emotes,
    Events.Movements
  ],
  AutoFetchMessages: true, // Fetches messages on direct message events.
  Cache: true // Caches players in the room.
});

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

const getCommandList = () => {
  return [
    "?kairo <pergunta> - Pergunte algo para a IA",
    "!kairo - Mensagem pública de teste",
    "#kairo - Mensagem privada (sussurro)",
    "Digite um número para usar um emote",
    "!<número> - Reproduz o emote em loop",
    "0 - Para todos os loops de emotes",
    "hi - Mensagem de teste em DM"
  ].join("\n");
};

const getEmoteList = () => {
  return Object.keys(Emotes)
    .map((emoteName, index) => `${index + 1} - ${emoteName}`)
    .join("\n");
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
  const emotes = Object.keys(Emotes);
  const index = Number(emoteNumber) - 1;
  const emoteName = emotes[index];

  if (!emoteName) return false;

  const emote = Emotes[emoteName];

  if (isLoop) {
    if (emoteLoops.has(user.id)) {
      stopUserLoop(user.id);
      return true;
    }

    const loop = () => {
      bot.player.emote(user.id, emote.id);
      const nextTimeout = setTimeout(loop, EMOTE_LOOP_INTERVAL);
      emoteLoops.set(user.id, nextTimeout);
    };

    const firstTimeout = setTimeout(loop, EMOTE_LOOP_INTERVAL);
    emoteLoops.set(user.id, firstTimeout);
    return true;
  }

  bot.player.emote(user.id, emote.id);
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

// Listen for the ready event.
bot.on('ready', (session) => {
  console.log(`Bot está online em ${session.room_info.room_name}.`.cyan);
  
});


bot.on("playerJoin", (user) => {
  console.log(`[Entrou]: ${user.username} entrou na sala.`);

  bot.message.send(`Bem-vindo(a) ${user.username} à sala!`);
  bot.whisper.send(
    user.id,
    `Bem-vindo(a) ${user.username}!\n\nComandos disponíveis:\n${getCommandList()}\n\nEmotes disponíveis:\n${getEmoteList()}`
  );
  bot.player.emote(user.id, Emotes.wave.id);
});

bot.on("playerLeave", (user) => {
  if (user && user.id) {
    stopUserLoop(user.id);
  }

  console.log(`[Saiu]: ${user.username} saiu da sala.`);
  bot.message.send(`${user.username} saiu da sala!`);
});

//Chat
bot.on("chatCreate", async (user, message) => {
  console.log(`[CHAT]: ${user.username}: ${message}`);

  if (bot.id === user.id) return;

  const texto = String(message || "").trim();

  if (texto.startsWith("?kairo")) {
    const pergunta = texto.replace(/^\?kairo\s*/i, "").trim();
    const resposta = await askKairo(pergunta || "Olá! Me apresente.", user.id, texto, user.username);
    await decideMemorySave(user, texto, resposta);

    // KAIRO = cérebro (IA), CORPO = execução física (movimento).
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

  //Menssagem Pública
  if (texto.includes("!kairo")) {
    bot.message.send("Mensagem de teste pública");
  }

  if (texto === "!help") {
    bot.whisper.send(
      user.id,
      `Bem-vindo(a) ${user.username}!\n\nComandos disponíveis:\n${getCommandList()}\n\nEmotes disponíveis:\n${getEmoteList()}`
    );
  }

  if (texto === "0") {
    stopAllLoops();
    return;
  }

  //Menssagem Privada(Sussurro)
  if (texto.includes("#kairo")) {
    bot.whisper.send(user.id, "Mensagem de teste privada");
  }

  //Emotes!
  const loopMatch = texto.match(/^!(\d+)$/);
  const singleMatch = texto.match(/^(\d+)$/);

  if (loopMatch) {
    const emotes = Object.keys(Emotes);
    const emoteIndex = Number(loopMatch[1]) - 1;
    if (!emotes[emoteIndex]) return;
    return triggerEmote(user, loopMatch[1], true);
  }

  if (singleMatch) {
    const emotes = Object.keys(Emotes);
    const emoteIndex = Number(singleMatch[1]) - 1;
    if (!emotes[emoteIndex]) return;
    return triggerEmote(user, singleMatch[1], false);
  }
});

// Menssagem Privada(DM)

bot.on("messageCreate", (user_id, data, message) => {
  console.log(`[DIRECT MESSAGE]: ${user_id}:${data.id} - ${message}`);
  if(bot.id===user_id)return;

  if(message === "hi"){
    bot.direct.send(data.id, "Menssagem de teste privada(DM)");

  }
});



bot.on('error', (message) => {
  console.log("!"+message.red+"!");
});


// Login to the room.
bot.login(token, room);