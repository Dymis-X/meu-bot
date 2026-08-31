const movementConfig = require("./movementConfig");
const { movementState, setMovementState } = require("./movementState");
const { snapshotPlayerPosition, getPlayerPosition, removePlayerPosition } = require("./playerPositions");

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function randomBetween(min, max) {
  return Math.random() * (max - min) + min;
}

class MovementController {
  constructor(bot, config = movementConfig) {
    this.bot = bot;
    this.config = config;
    this.wanderTimer = null;
    this.lastMoveAt = 0;
    this.isListening = false;
  }

  registerListeners() {
    if (!this.bot || typeof this.bot.on !== "function" || this.isListening) return this;

    this.bot.on("Movement", (user, position) => {
      if (user && user.id) {
        snapshotPlayerPosition(user, position);
      }
    });

    this.bot.on("UserLeft", (user) => {
      if (user && user.id) {
        removePlayerPosition(user.id);
      }
    });

    this.bot.on("Ready", () => {
      this.scheduleWander();
    });

    this.isListening = true;
    return this;
  }

  canMove() {
    return Date.now() - this.lastMoveAt >= this.config.movementCooldown;
  }

  sanitizeNumber(value, fallback = 0) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return num;
  }

  normalizeFacing(facing) {
    const validFacing = ["FrontRight", "FrontLeft", "BackRight", "BackLeft"];
    const normalized = typeof facing === "string" ? facing.trim() : "";
    return validFacing.includes(normalized) ? normalized : "FrontRight";
  }

  buildNearbyTarget(target) {
    if (!target || typeof target !== "object") return null;

    const targetX = this.sanitizeNumber(target.x, 0);
    const targetY = this.sanitizeNumber(target.y, 0);
    const targetZ = this.sanitizeNumber(target.z, 0);
    const facing = this.normalizeFacing(target.facing);

    const facingOffsets = {
      FrontRight: { x: 0.7, y: 0.7 },
      FrontLeft: { x: -0.7, y: 0.7 },
      BackRight: { x: 0.7, y: -0.7 },
      BackLeft: { x: -0.7, y: -0.7 }
    };

    const offset = facingOffsets[facing] || { x: 0.7, y: 0.7 };
    const nextX = clamp(targetX + offset.x, this.config.minX, this.config.maxX);
    const nextY = clamp(targetY + offset.y, this.config.minY, this.config.maxY);
    const nextZ = clamp(targetZ, this.config.minZ, this.config.maxZ);

    return {
      x: nextX,
      y: nextY,
      z: nextZ,
      facing
    };
  }

  isSocketReady() {
    return !this.bot || typeof this.bot.isWebSocketOpen !== "function" || this.bot.isWebSocketOpen();
  }

  scheduleWander(delay = null) {
    if (!this.bot || !this.bot.player || typeof this.bot.player.walk !== "function") return null;

    if (this.wanderTimer) clearTimeout(this.wanderTimer);

    const nextDelay = delay ?? Math.floor(randomBetween(this.config.wanderIntervalMin, this.config.wanderIntervalMax));
    this.wanderTimer = setTimeout(() => {
      this.wander();
    }, nextDelay);

    return this.wanderTimer;
  }

  async wander() {
    if (!this.bot || !this.bot.player || typeof this.bot.player.walk !== "function") return null;
    if (!this.isSocketReady()) return null;
    if (!this.canMove()) {
      this.scheduleWander();
      return null;
    }

    const x = clamp(randomBetween(this.config.minX, this.config.maxX), this.config.minX, this.config.maxX);
    const y = clamp(randomBetween(this.config.minY, this.config.maxY), this.config.minY, this.config.maxY);
    const z = clamp(randomBetween(this.config.minZ, this.config.maxZ), this.config.minZ, this.config.maxZ);
    const facingOptions = ["FrontRight", "FrontLeft", "BackRight", "BackLeft"];
    const facing = facingOptions[Math.floor(Math.random() * facingOptions.length)];

    this.lastMoveAt = Date.now();
    setMovementState({
      isMoving: true,
      currentIntent: "wander",
      currentTarget: { x, y, z, facing },
      lastAction: "wander",
      lastMoveAt: this.lastMoveAt,
      lastWanderAt: this.lastMoveAt
    });

    try {
      await this.bot.player.walk(x, y, z, facing);
      this.scheduleWander();
      return { action: "wander", x, y, z, facing };
    } catch (error) {
      console.warn("[MOVEMENT] Falha ao caminhar aleatoriamente:", error.message || error);
      this.scheduleWander();
      return null;
    }
  }

  async executeIntent(intent) {
    if (!this.isSocketReady()) return null;

    if (!intent || typeof intent !== "object") {
      return this.wander();
    }

    if (intent.action === "stop") {
      setMovementState({
        isMoving: false,
        currentIntent: "stop",
        currentTarget: null,
        lastAction: "stop"
      });
      return { action: "stop" };
    }

    if (intent.action === "move_to_player" && intent.userId) {
      const cachedTarget = getPlayerPosition(intent.userId);
      const roomTarget = this.bot && this.bot.room && this.bot.room.cache && typeof this.bot.room.cache.position === "function"
        ? this.bot.room.cache.position(intent.userId)
        : null;
      const target = cachedTarget || roomTarget || null;

      const safeTarget = target && typeof target.x === "number" ? this.buildNearbyTarget(target) : null;
      if (!safeTarget) {
        return this.wander();
      }

      const { x: targetX, y: targetY, z: targetZ, facing } = safeTarget;

      this.lastMoveAt = Date.now();
      setMovementState({
        isMoving: true,
        currentIntent: "move_to_player",
        currentTarget: { userId: intent.userId, x: targetX, y: targetY, z: targetZ, facing },
        lastAction: "move_to_player",
        lastMoveAt: this.lastMoveAt
      });

      try {
        await this.bot.player.walk(targetX, targetY, targetZ, facing);
        return { action: "move_to_player", userId: intent.userId, x: targetX, y: targetY, z: targetZ, facing };
      } catch (error) {
        console.warn("[MOVEMENT] Falha ao seguir player:", error.message || error);
        return null;
      }
    }

    return this.wander();
  }

  decideIntentFromAI(rawIntent) {
    if (!rawIntent || typeof rawIntent !== "object") {
      return { action: "wander" };
    }

    if (rawIntent.action === "stop") {
      return { action: "stop" };
    }

    if (rawIntent.action === "move_to_player" && rawIntent.userId) {
      return { action: "move_to_player", userId: rawIntent.userId };
    }

    return { action: "wander" };
  }
}

module.exports = MovementController;
