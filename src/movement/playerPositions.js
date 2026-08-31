const playerPositions = new Map();

function snapshotPlayerPosition(user, position) {
  if (!user || !user.id) return null;
  if (!position) return null;

  if ("x" in position && "y" in position && "z" in position) {
    const snapshot = {
      userId: user.id,
      username: user.username || "",
      x: Number(position.x),
      y: Number(position.y),
      z: Number(position.z),
      facing: position.facing || "FrontRight",
      updatedAt: Date.now()
    };

    playerPositions.set(user.id, snapshot);
    return snapshot;
  }

  playerPositions.set(user.id, {
    userId: user.id,
    username: user.username || "",
    hasPhysicalPosition: false,
    entity_id: position.entity_id || null,
    anchor_ix: position.anchor_ix ?? null,
    updatedAt: Date.now()
  });

  return playerPositions.get(user.id);
}

function getPlayerPosition(userId) {
  return playerPositions.get(userId) || null;
}

function removePlayerPosition(userId) {
  return playerPositions.delete(userId);
}

function getKnownPlayers() {
  return Array.from(playerPositions.values());
}

module.exports = {
  playerPositions,
  snapshotPlayerPosition,
  getPlayerPosition,
  removePlayerPosition,
  getKnownPlayers
};
