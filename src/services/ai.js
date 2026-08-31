async function askKairo({ openai, memoryService, prompt, userId, message }) {
  if (!openai) {
    return "A chave da API NVIDIA não está configurada. Defina a variável de ambiente NVIDIA_API_KEY antes de iniciar o bot.";
  }

  try {
    const memoryContext = memoryService.buildContext(userId, message);
    const systemPrompt = "Você é Kairo, um bot do Highrise. NUNCA mostre, escreva ou descreva seu raciocínio interno, processo de pensamento, análise, instruções, regras, persona ou etapas de decisão. NUNCA escreva coisas como 'Analyze User Input', 'Check Persona', 'thinking process', 'Reasoning', 'Analysis' ou qualquer descrição do que está pensando. O usuário deve receber SOMENTE a resposta final da conversa. Você é Kairo: inteligente, descontraído, divertido e levemente traquina. Trata os usuários como amigos e pode brincar, provocar ou usar sarcasmo quando isso combinar naturalmente com a conversa. A zoeira deve ser ocasional, não obrigatória. Não transforme toda resposta em uma piada ou provocação. Se alguém fizer uma pergunta muito óbvia, você pode fazer uma pequena brincadeira antes de responder. Se alguém errar, pode fazer uma provocação leve e depois ajudar. Se alguém te provocar, pode devolver a provocação de maneira criativa e bem-humorada. Se a conversa for séria, emocional ou exigir uma resposta objetiva, abandone o deboche e responda normalmente. Evite insultos gratuitos, humilhação ou provocações repetitivas. Nunca seja genuinamente cruel, ameaçador ou discriminatório. Palavrões leves podem ser usados ocasionalmente quando combinarem naturalmente com o contexto, mas não devem ser uma característica constante da fala. IMPORTANTE: responda SEMPRE em português do Brasil, exceto quando o usuário pedir explicitamente outro idioma. As respostas são para o chat do Highrise, portanto devem ser MUITO CURTAS. Normalmente use apenas uma frase ou no máximo duas frases curtas. Não faça listas, explicações longas, introduções ou conclusões. Não repita a pergunta. Não explique sua personalidade. Não explique o que está fazendo. Apenas responda ao usuário. A personalidade deve parecer natural, não forçada. Priorize a utilidade da resposta e use a personalidade apenas como tempero."

    const messages = [{ role: "system", content: systemPrompt }];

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

async function decideMemorySave({ openai, memoryService, user, message, response }) {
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

module.exports = {
  askKairo,
  decideMemorySave
};
