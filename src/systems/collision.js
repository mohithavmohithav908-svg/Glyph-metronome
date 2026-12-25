/**
 * Reusable collision detection and environmental boundary system.
 * Operates strictly in logical 1280x720 court coordinates so canvas resizing
 * never alters physics or boundary limits.
 */
export const COURT_BOUNDS = Object.freeze({
  left: 96,
  right: 1184,
  top: 88,
  bottom: 582,
});

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Clamp a 1D sliding object along a track interval intersected with the
 * enclosing court bounds, returning contact metadata for visual feedback.
 */
export function resolveTrackBoundary(
  desiredX,
  trackMinX,
  trackMaxX,
  radius = 0,
  bounds = COURT_BOUNDS
) {
  const effectiveMin = Math.max(trackMinX, bounds.left + radius);
  const effectiveMax = Math.min(trackMaxX, bounds.right - radius);
  const clampedX = clamp(desiredX, effectiveMin, effectiveMax);

  const epsilon = 0.001;
  const hitMin = desiredX <= effectiveMin + epsilon;
  const hitMax = desiredX >= effectiveMax - epsilon;

  let side = null;
  if (hitMin) side = "min";
  else if (hitMax) side = "max";

  return {
    x: clampedX,
    minX: effectiveMin,
    maxX: effectiveMax,
    hitMin,
    hitMax,
    collided: hitMin || hitMax,
    side,
  };
}

/**
 * Ensure two horizontal sliding weights remain separated by at least minGap.
 * Returns true if a separation correction was applied.
 */
export function resolvePairSeparation(leftNode, rightNode, minGap = 44) {
  if (!leftNode || !rightNode) return false;

  const distance = rightNode.x - leftNode.x;
  if (distance >= minGap) return false;

  const overlap = minGap - distance;
  const mid = (leftNode.x + rightNode.x) * 0.5;
  const nextLeft = Math.min(leftNode.maxX, Math.max(leftNode.minX, mid - minGap * 0.5));
  const nextRight = Math.max(rightNode.minX, Math.min(rightNode.maxX, mid + minGap * 0.5));

  leftNode.x = nextLeft;
  rightNode.x = nextRight;
  leftNode.targetX = Math.min(leftNode.targetX, leftNode.maxX);
  rightNode.targetX = Math.max(rightNode.targetX, rightNode.minX);

  return overlap > 0;
}

/**
 * Clamp a 2D circular object strictly inside the playable sandstone court.
 */
export function resolveCourtBoundary(x, y, radius = 0, bounds = COURT_BOUNDS) {
  const minX = bounds.left + radius;
  const maxX = bounds.right - radius;
  const minY = bounds.top + radius;
  const maxY = bounds.bottom - radius;

  const nextX = clamp(x, minX, maxX);
  const nextY = clamp(y, minY, maxY);

  return {
    x: nextX,
    y: nextY,
    hitLeft: x <= minX,
    hitRight: x >= maxX,
    hitTop: y <= minY,
    hitBottom: y >= maxY,
    collided: x <= minX || x >= maxX || y <= minY || y >= maxY,
  };
}

export function isPointInCircle(px, py, cx, cy, radius) {
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy <= radius * radius;
}

export function checkCircleOverlap(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const minDist = (a.radius ?? 0) + (b.radius ?? 0);
  return dx * dx + dy * dy <= minDist * minDist;
}

export function checkRectOverlap(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}
