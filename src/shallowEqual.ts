/**
 * GhostRender – Shallow comparison utilities
 * ─────────────────────────────────────────────────
 * Performs a one-level-deep equality check on plain objects
 * and returns a typed delta of the changed keys.
 */

import type { PropsOrState, RenderDelta } from './types';

/**
 * Returns `true` when both values are strictly equal.
 * Treats `NaN === NaN` as equal (same as Object.is).
 */
function sameValue(a: unknown, b: unknown): boolean {
  return Object.is(a, b);
}

/**
 * Performs a shallow comparison of two plain objects.
 * Returns `true` when every key/value pair is identical.
 */
export function shallowEqual(
  prev: PropsOrState,
  next: PropsOrState
): boolean {
  const prevKeys = Object.keys(prev);
  const nextKeys = Object.keys(next);

  if (prevKeys.length !== nextKeys.length) return false;

  for (const key of prevKeys) {
    if (!Object.prototype.hasOwnProperty.call(next, key)) return false;
    if (!sameValue(prev[key], next[key])) return false;
  }

  return true;
}

/**
 * Computes the delta between two prop/state snapshots.
 * Returns an object containing only the keys that changed,
 * with their `{ prev, next }` pair.
 */
export function computeDelta(
  prev: PropsOrState,
  next: PropsOrState
): RenderDelta {
  const delta: RenderDelta = {};

  const allKeys = new Set([...Object.keys(prev), ...Object.keys(next)]);

  for (const key of allKeys) {
    const prevVal = prev[key];
    const nextVal = next[key];
    if (!sameValue(prevVal, nextVal)) {
      Object.defineProperty(delta, key, {
        value: { prev: prevVal, next: nextVal },
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
  }

  return delta;
}

const MAX_STRUCTURAL_DEPTH = 10;

function isPlainObject(val: object): val is Record<string, unknown> {
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

/**
 * Checks whether two values are structurally equivalent despite having
 * different references (e.g. inline objects, arrays, or functions).
 */
export function structurallyEqual(
  a: unknown,
  b: unknown,
  seen: WeakMap<object, WeakSet<object>> = new WeakMap(),
  depth = 0
): boolean {
  if (sameValue(a, b)) return true;

  if (typeof a === 'function' && typeof b === 'function') {
    return (
      a.name === b.name &&
      Function.prototype.toString.call(a) === Function.prototype.toString.call(b)
    );
  }

  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) {
    return false;
  }

  if (depth >= MAX_STRUCTURAL_DEPTH) {
    return false;
  }

  let visitedForA = seen.get(a);
  if (visitedForA?.has(b)) return true;
  if (!visitedForA) {
    visitedForA = new WeakSet();
    seen.set(a, visitedForA);
  }
  visitedForA.add(b);

  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    return a.every((item, idx) => structurallyEqual(item, b[idx], seen, depth + 1));
  }

  if (!isPlainObject(a) || !isPlainObject(b)) {
    return false;
  }

  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;

  return keysA.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(b, key) &&
      structurallyEqual(a[key], b[key], seen, depth + 1)
  );
}
