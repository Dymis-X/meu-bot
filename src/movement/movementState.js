const movementState = {
  isMoving: false,
  currentIntent: "stay",
  lastMoveAt: 0,
  lastWanderAt: 0,
  currentTarget: null,
  activeTimer: null,
  lastAction: "stay"
};

function setMovementState(patch) {
  Object.assign(movementState, patch);
  return movementState;
}

function resetMovementState() {
  movementState.isMoving = false;
  movementState.currentIntent = "stay";
  movementState.currentTarget = null;
  movementState.lastAction = "stay";
  if (movementState.activeTimer) {
    clearTimeout(movementState.activeTimer);
    movementState.activeTimer = null;
  }
}

module.exports = {
  movementState,
  setMovementState,
  resetMovementState
};
