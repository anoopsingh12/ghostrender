/**
 * GhostRender – useGhostRender hook
 * ─────────────────────────────────────────────────
 * Tracks unnecessary re-renders in development mode.
 * Compiles to a complete no-op in production — zero overhead,
 * zero logs, zero bundle impact.
 *
 * Usage:
 *   import { useGhostRender } from '@anoopsingh12/ghostrender';
 *
 *   function MyComponent(props) {
 *     useGhostRender({ componentName: 'MyComponent', props });
 *     return <div>{props.title}</div>;
 *   }
 */

import { useEffect, useRef } from 'react';
import type { UseGhostRenderOptions, UseGhostRenderResult, PropsOrState, RenderDelta } from './types';
import { shallowEqual, computeDelta, structurallyEqual } from './shallowEqual';
import { reportUnnecessaryRender } from './reporter';

// ── Environment detection ──────────────────────────────────────────────────
//
// Evaluated statically where bundlers replace `process.env.NODE_ENV` with
// `"production"`, enabling dead-code elimination of the dev implementation
// without using `new Function` / `eval` (CSP-safe).

const IS_DEV =
  typeof process !== 'undefined' &&
  Boolean(process.env) &&
  process.env.NODE_ENV !== 'production';

// ── Production no-op ───────────────────────────────────────────────────────

const NOOP_RESULT: UseGhostRenderResult = {
  renderCount: 0,
  unnecessaryRenderCount: 0,
};

/** Production no-op hook — tree-shaken away at build time. */
function useGhostRenderNoop(_options: UseGhostRenderOptions): UseGhostRenderResult {
  return NOOP_RESULT;
}

// ── Development implementation ─────────────────────────────────────────────

function setOwnProp(target: PropsOrState, key: string, value: unknown): void {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}

/** Merges props and state into a single flat snapshot for comparison. */
function buildSnapshot(
  props?: PropsOrState | undefined,
  state?: PropsOrState | undefined
): PropsOrState {
  const snapshot: PropsOrState = {};
  if (props) {
    for (const key of Object.keys(props)) {
      setOwnProp(snapshot, key, props[key]);
    }
  }
  if (state) {
    for (const key of Object.keys(state)) {
      setOwnProp(snapshot, `__state__${key}`, state[key]);
    }
  }
  return snapshot;
}

/**
 * Evaluates whether a re-render is unnecessary and computes the delta.
 * Returns `isUnnecessary: true` when either all values are `Object.is`-equal
 * (empty delta) or only object/function references changed while remaining
 * structurally equivalent (non-empty delta).
 */
function analyzeRender(
  prev: PropsOrState,
  next: PropsOrState
): { isUnnecessary: boolean; delta: RenderDelta } {
  if (shallowEqual(prev, next)) {
    return { isUnnecessary: true, delta: {} };
  }

  const delta = computeDelta(prev, next);
  const deltaEntries = Object.values(delta);
  const isUnnecessary =
    deltaEntries.length > 0 &&
    deltaEntries.every(({ prev: p, next: n }) => structurallyEqual(p, n));

  return { isUnnecessary, delta };
}

/** Development implementation — full tracking logic. */
function useGhostRenderDev(options: UseGhostRenderOptions): UseGhostRenderResult {
  const {
    componentName,
    props,
    state,
    onUnnecessaryRender,
    silent = false,
  } = options;

  // Persistent refs — mutated only in useEffect so render stays pure & StrictMode-safe
  const prevSnapshotRef = useRef<PropsOrState | null>(null);
  const renderCountRef = useRef<number>(0);
  const unnecessaryCountRef = useRef<number>(0);

  const currentRender = renderCountRef.current + 1;
  const currentSnapshot = buildSnapshot(props, state);

  let isUnnecessary = false;
  let delta: RenderDelta = {};

  // Skip comparison on the very first committed render — there is no "previous" yet
  if (prevSnapshotRef.current !== null) {
    const analysis = analyzeRender(prevSnapshotRef.current, currentSnapshot);
    isUnnecessary = analysis.isUnnecessary;
    delta = analysis.delta;
  }

  const nextUnnecessaryCount = unnecessaryCountRef.current + (isUnnecessary ? 1 : 0);

  // Commit ref updates and fire side effects post-commit so React 18 StrictMode
  // double-renders and aborted concurrent renders never produce false positives.
  useEffect(() => {
    renderCountRef.current = currentRender;
    unnecessaryCountRef.current = nextUnnecessaryCount;
    prevSnapshotRef.current = currentSnapshot;

    if (isUnnecessary) {
      if (!silent) {
        reportUnnecessaryRender(componentName, delta, currentRender);
      }

      if (onUnnecessaryRender) {
        onUnnecessaryRender(componentName, delta);
      }
    }
  });

  return {
    renderCount: currentRender,
    unnecessaryRenderCount: nextUnnecessaryCount,
  };
}

// ── Public export ──────────────────────────────────────────────────────────

/**
 * `useGhostRender` — tracks unnecessary component re-renders.
 *
 * Call this at the top of any function component. In production
 * environments (NODE_ENV === 'production') this hook is replaced by a
 * complete no-op and is compiled away by tree-shaking.
 *
 * @example
 * ```tsx
 * function MyComponent(props: { title: string }) {
 *   const { renderCount, unnecessaryRenderCount } = useGhostRender({
 *     componentName: 'MyComponent',
 *     props,
 *   });
 *   return <h1>{props.title}</h1>;
 * }
 * ```
 */
export const useGhostRender: (options: UseGhostRenderOptions) => UseGhostRenderResult =
  IS_DEV ? useGhostRenderDev : useGhostRenderNoop;
