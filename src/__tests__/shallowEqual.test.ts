/**
 * GhostRender – Tests: shallowEqual & computeDelta
 */

import { shallowEqual, computeDelta, structurallyEqual } from '../shallowEqual';

describe('shallowEqual', () => {
  it('returns true for identical primitive values', () => {
    expect(shallowEqual({ a: 1, b: 'hello', c: true }, { a: 1, b: 'hello', c: true })).toBe(true);
  });

  it('returns false when a value changes', () => {
    expect(shallowEqual({ a: 1 }, { a: 2 })).toBe(false);
  });

  it('returns false when keys are added', () => {
    expect(shallowEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
  });

  it('returns false when keys are removed', () => {
    expect(shallowEqual({ a: 1, b: 2 }, { a: 1 })).toBe(false);
  });

  it('returns false when key count is equal but key names differ', () => {
    expect(shallowEqual({ a: 1 }, { b: 1 })).toBe(false);
  });

  it('treats NaN as equal (Object.is semantics)', () => {
    expect(shallowEqual({ a: NaN }, { a: NaN })).toBe(true);
  });

  it('returns false for different object references', () => {
    const obj1 = { x: 1 };
    const obj2 = { x: 1 };
    // Different references — not same value even if structurally equal
    expect(shallowEqual({ nested: obj1 }, { nested: obj2 })).toBe(false);
  });

  it('returns true when both are empty', () => {
    expect(shallowEqual({}, {})).toBe(true);
  });
});

describe('computeDelta', () => {
  it('returns an empty delta for equal objects', () => {
    expect(computeDelta({ a: 1 }, { a: 1 })).toEqual({});
  });

  it('captures changed primitive values', () => {
    const delta = computeDelta({ a: 1, b: 2 }, { a: 1, b: 99 });
    expect(delta).toEqual({ b: { prev: 2, next: 99 } });
  });

  it('captures added keys', () => {
    const delta = computeDelta({ a: 1 }, { a: 1, b: 2 });
    expect(delta).toEqual({ b: { prev: undefined, next: 2 } });
  });

  it('captures removed keys', () => {
    const delta = computeDelta({ a: 1, b: 2 }, { a: 1 });
    expect(delta).toEqual({ b: { prev: 2, next: undefined } });
  });

  it('safely defines __proto__ as an own property in delta', () => {
    const prev = JSON.parse('{"__proto__":{"a":1}}');
    const next = JSON.parse('{"__proto__":{"a":2}}');
    const delta = computeDelta(prev, next);
    expect(Object.prototype.hasOwnProperty.call(delta, '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(delta)).toBe(Object.prototype);
  });
});

describe('structurallyEqual', () => {
  it('handles primitives and Object.is semantics', () => {
    expect(structurallyEqual(1, 1)).toBe(true);
    expect(structurallyEqual(NaN, NaN)).toBe(true);
    expect(structurallyEqual(1, 2)).toBe(false);
    expect(structurallyEqual(null, {})).toBe(false);
    expect(structurallyEqual({}, null)).toBe(false);
    expect(structurallyEqual('a', {})).toBe(false);
  });

  it('compares functions by name and source body', () => {
    const makeHandler = () => function handleClick() { return 1; };
    const f1 = makeHandler();
    const f2 = makeHandler();
    const f3 = function handleClick() { return 2; };
    const f4 = function otherHandler() { return 1; };
    const anon1 = () => 1;
    const anon2 = () => 2;
    expect(structurallyEqual(f1, f2)).toBe(true);
    expect(structurallyEqual(f1, f3)).toBe(false);
    expect(structurallyEqual(f1, f4)).toBe(false);
    expect(structurallyEqual(anon1, anon2)).toBe(false);
  });

  it('compares arrays recursively', () => {
    expect(structurallyEqual([1, { a: 2 }], [1, { a: 2 }])).toBe(true);
    expect(structurallyEqual([1, 2], [1])).toBe(false);
    expect(structurallyEqual([1, 2], { 0: 1, 1: 2 })).toBe(false);
  });

  it('compares plain objects and null-prototype objects', () => {
    const nullProtoA = Object.assign(Object.create(null), { x: 1 });
    const nullProtoB = Object.assign(Object.create(null), { x: 1 });
    expect(structurallyEqual(nullProtoA, nullProtoB)).toBe(true);
    expect(structurallyEqual({ a: 1, b: { c: 2 } }, { a: 1, b: { c: 2 } })).toBe(true);
    expect(structurallyEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(structurallyEqual({ a: 1 }, { b: 1 })).toBe(false);
    expect(structurallyEqual({ a: 1 }, { a: 2 })).toBe(false);
  });

  it('returns false for non-plain objects with different references', () => {
    expect(structurallyEqual(new Date(0), new Date(0))).toBe(false);
    expect(structurallyEqual(/abc/, /abc/)).toBe(false);
  });

  it('handles circular references without infinite recursion', () => {
    const a: Record<string, unknown> = { x: 1 };
    a.self = a;
    const b: Record<string, unknown> = { x: 1 };
    b.self = b;
    expect(structurallyEqual(a, b)).toBe(true);
  });

  it('stops recursion beyond max structural depth', () => {
    let deepA: Record<string, unknown> = { leaf: 1 };
    let deepB: Record<string, unknown> = { leaf: 1 };
    for (let i = 0; i < 12; i++) {
      deepA = { child: deepA };
      deepB = { child: deepB };
    }
    expect(structurallyEqual(deepA, deepB)).toBe(false);
  });
});
