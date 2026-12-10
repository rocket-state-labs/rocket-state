/**
 * A number that moves toward a target the way a weight on a spring does: it
 * speeds up, may pass the target, and settles. Unlike a timed transition it has
 * a speed of its own, so a new target (or a push) carries on from wherever it is.
 */
export interface Spring {
  value: number;
  velocity: number;
  target: number;
  /** How hard it is pulled toward the target. Higher is quicker. */
  stiffness: number;
  /** How much its speed is held back. Lower lets it pass the target and come back. */
  damping: number;
}

export function createSpring(value: number, stiffness: number, damping: number): Spring {
  return { value, velocity: 0, target: value, stiffness, damping };
}

/** Moves the spring on by a short time. Call it in steps of a few milliseconds at most. */
export function stepSpring(spring: Spring, seconds: number): void {
  const pull = (spring.target - spring.value) * spring.stiffness;
  const drag = spring.velocity * spring.damping;
  spring.velocity += (pull - drag) * seconds;
  spring.value += spring.velocity * seconds;
}

/** `true` once it is on its target and no longer moving, near enough that no eye could tell. */
export function isSpringAtRest(spring: Spring): boolean {
  return Math.abs(spring.target - spring.value) < 0.0005 && Math.abs(spring.velocity) < 0.005;
}
