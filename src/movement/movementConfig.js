const movementConfig = {
  wanderIntervalMin: 15000,
  wanderIntervalMax: 30000,
  movementCooldown: 1200,
  playerStopDistance: 1.2,
  positionTimeout: 60000,
  maxWanderAttempts: 10,
  defaultFacing: "FrontRight",
  wanderRadius: 3,
  minX: -10,
  maxX: 10,
  minY: -10,
  maxY: 10,
  minZ: -5,
  maxZ: 5
};

module.exports = movementConfig;
