const fs = require('fs');
const path = require('path');

const DEFAULT_MEMORY = {
  users: {},
  room: {
    memories: []
  }
};

class MemoryService {
  constructor(filePath) {
    this.filePath = filePath;
    this.ensureStorage();
  }

  ensureStorage() {
    const dir = path.dirname(this.filePath);

    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    if (!fs.existsSync(this.filePath)) {
      fs.writeFileSync(this.filePath, JSON.stringify(DEFAULT_MEMORY, null, 2), 'utf8');
    }
  }

  load() {
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8').trim();

      if (!raw) {
        return JSON.parse(JSON.stringify(DEFAULT_MEMORY));
      }

      const parsed = JSON.parse(raw);

      return {
        users: parsed.users || {},
        room: {
          memories: Array.isArray(parsed.room?.memories) ? parsed.room.memories : []
        }
      };
    } catch (error) {
      console.warn('[MEMORY] JSON inválido ou corrompido. Resetando arquivo de memória.');
      fs.writeFileSync(this.filePath, JSON.stringify(DEFAULT_MEMORY, null, 2), 'utf8');
      return JSON.parse(JSON.stringify(DEFAULT_MEMORY));
    }
  }

  save(data) {
    fs.writeFileSync(this.filePath, JSON.stringify(data, null, 2), 'utf8');
  }

  normalizeText(text) {
    return String(text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  getUserEntry(data, userId, username) {
    const user = data.users[userId] || {
      username: username || '',
      memories: []
    };

    if (username) {
      user.username = username;
    }

    data.users[userId] = user;
    return user;
  }

  isBanalMessage(message) {
    const normalized = this.normalizeText(message);

    const banalPatterns = [
      /^oi+$/,
      /^ol[a|a]?$/,
      /^kkk+$/,
      /^kkkk+$/,
      /^como vai$/,
      /^como vc vai$/,
      /^me ajuda$/,
      /^ajuda$/,
      /^qual e a resposta$/,
      /^qual e a resposta\?$/,
      /^hey$/,
      /^hello$/,
      /^tudo bem$/,
      /^bom dia$/,
      /^boa tarde$/,
      /^boa noite$/,
      /^ok$/,
      /^sim$/,
      /^nao$/,
      /^não$/
    ];

    return banalPatterns.some((pattern) => pattern.test(normalized));
  }

  getImportance(text) {
    const normalized = this.normalizeText(text);

    let importance = 1;

    if (/anivers|nasc|nasci|nome|chamo|gosto de|adoro|odeio|aprendendo|estou aprendendo|vou criar|amanha|amanhã|aposta|perdi|ganhei|trabalho|projeto|python|javascript|programa(cao|ção)|curso|estudo|faculdade|universidade|emprego|familia|namorado|namorada|casado|solteiro|filho|filha|irmao|irma|mae|mãe|pai|cidade|estado|pais/i.test(normalized)) {
      importance = 2;
    }

    if (/anivers|nasc|nasci|nome|gosto de|aprendendo|vou criar|aposta|perdi|ganhei|trabalho|estudo|python|javascript|programa(cao|ção)|empresa|projeto|futuro|tarefa|evento|reuni|casamento|cumpri|aniversario/i.test(normalized)) {
      importance = 3;
    }

    return importance;
  }

  isDuplicateOrNearlyDuplicate(entryText, existing) {
    const newText = this.normalizeText(entryText);

    return existing.some((memory) => {
      const oldText = this.normalizeText(memory.text);
      return oldText === newText || oldText.includes(newText) || newText.includes(oldText);
    });
  }

  addUserMemory(userId, username, text, importance = 1) {
    const data = this.load();
    const user = this.getUserEntry(data, userId, username);

    if (!text || !String(text).trim()) {
      return data;
    }

    const normalizedText = String(text).trim();

    if (this.isBanalMessage(normalizedText)) {
      return data;
    }

    if (this.isDuplicateOrNearlyDuplicate(normalizedText, user.memories)) {
      return data;
    }

    user.memories.push({
      text: normalizedText,
      importance,
      createdAt: new Date().toISOString()
    });

    user.memories = user.memories
      .sort((a, b) => (b.importance || 0) - (a.importance || 0))
      .slice(0, 20);

    this.save(data);
    return data;
  }

  addRoomMemory(text, importance = 1) {
    const data = this.load();

    if (!text || !String(text).trim()) {
      return data;
    }

    const normalizedText = String(text).trim();

    if (this.isBanalMessage(normalizedText)) {
      return data;
    }

    if (this.isDuplicateOrNearlyDuplicate(normalizedText, data.room.memories)) {
      return data;
    }

    data.room.memories.push({
      text: normalizedText,
      importance,
      createdAt: new Date().toISOString()
    });

    data.room.memories = data.room.memories
      .sort((a, b) => (b.importance || 0) - (a.importance || 0))
      .slice(0, 30);

    this.save(data);
    return data;
  }

  extractMemoryCandidate(message, responseText) {
    const combined = `${message || ''} ${responseText || ''}`.trim();

    if (!combined || combined.length < 12 || this.isBanalMessage(combined)) {
      return null;
    }

    const text = combined
      .replace(/\s*\?\s*$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    const normalized = this.normalizeText(text);

    const personalPatterns = [
      /meu nome [eé] /i,
      /me chamo /i,
      /sou /i,
      /gosto de /i,
      /adoro /i,
      /odeio /i,
      /estou aprendendo /i,
      /vou criar /i,
      /meu anivers[áa]rio/i,
      /nasci /i,
      /aprendendo /i,
      /faço /i,
      /trabalho com /i,
      /estudo /i,
      /quero aprender /i,
      /tenho /i
    ];

    const roomPatterns = [
      /aposta/i,
      /perdeu/i,
      /ganhou/i,
      /equipe/i,
      /grupo/i,
      /sala/i,
      /n[óo]s/i,
      /a gente/i,
      /v[áa]m[o|os]/i,
      /fizemos/i,
      /a gente/i
    ];

    const isPersonal = personalPatterns.some((pattern) => pattern.test(text));
    const isRoom = roomPatterns.some((pattern) => pattern.test(text));

    if (!isPersonal && !isRoom) {
      return null;
    }

    const importance = this.getImportance(text);

    return {
      text,
      importance,
      scope: isRoom && !isPersonal ? 'room' : 'user'
    };
  }

  getRelevantMemories(userId, message, limit = 5) {
    const data = this.load();
    const userMemories = (data.users[userId]?.memories || []).slice().sort((a, b) => (b.importance || 0) - (a.importance || 0));
    const roomMemories = (data.room?.memories || []).slice().sort((a, b) => (b.importance || 0) - (a.importance || 0));

    const cleanMessage = this.normalizeText(message);

    const matches = [];

    for (const memory of userMemories) {
      const score = this.calculateMemoryMatch(cleanMessage, memory.text);
      if (score > 0) {
        matches.push({ ...memory, scope: 'user', score });
      }
    }

    for (const memory of roomMemories) {
      const score = this.calculateMemoryMatch(cleanMessage, memory.text);
      if (score > 0) {
        matches.push({ ...memory, scope: 'room', score });
      }
    }

    return matches
      .sort((a, b) => {
        if ((b.importance || 0) !== (a.importance || 0)) {
          return (b.importance || 0) - (a.importance || 0);
        }
        return (b.score || 0) - (a.score || 0);
      })
      .slice(0, limit)
      .map(({ text, importance, scope }) => ({ text, importance, scope }));
  }

  calculateMemoryMatch(message, memoryText) {
    if (!message || !memoryText) return 0;

    const messageNormalized = this.normalizeText(message);
    const memoryNormalized = this.normalizeText(memoryText);
    const messageWords = new Set(messageNormalized.split(' ').filter(Boolean));
    const memoryWords = memoryNormalized.split(' ').filter(Boolean);

    let score = 0;

    for (const word of memoryWords) {
      if (word.length < 3) continue;
      if (messageWords.has(word)) {
        score += 2;
      }
    }

    if (memoryNormalized.includes(messageNormalized)) {
      score += 2;
    }

    return score;
  }

  buildContext(userId, message) {
    const relevant = this.getRelevantMemories(userId, message, 5);

    if (!relevant.length) {
      return '';
    }

    return ['Contexto de memória relevante:', ...relevant.map((memory) => `- [${memory.scope}] ${memory.importance}: ${memory.text}`)].join('\n');
  }
}

module.exports = MemoryService;
