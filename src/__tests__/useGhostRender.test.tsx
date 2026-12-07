/**
 * GhostRender – Tests: useGhostRender hook
 */

import * as React from 'react';
import { renderHook, act } from '@testing-library/react';
import { useGhostRender } from '../useGhostRender';
import { useGhostRender as useGhostRenderFromIndex } from '../index';

// Spy on the reporter so we don't pollute test output
jest.mock('../reporter', () => ({
  reportUnnecessaryRender: jest.fn(),
}));

import { reportUnnecessaryRender } from '../reporter';
const mockReport = reportUnnecessaryRender as jest.MockedFunction<typeof reportUnnecessaryRender>;

describe('useGhostRender (dev mode)', () => {
  beforeEach(() => {
    mockReport.mockClear();
    // Patch NODE_ENV to 'development' for this test run
    Object.defineProperty(process.env, 'NODE_ENV', {
      value: 'development',
      writable: true,
    });
  });

  it('does not warn on first render', () => {
    renderHook(() =>
      useGhostRender({ componentName: 'TestComp', props: { title: 'hello' } })
    );
    expect(mockReport).not.toHaveBeenCalled();
  });

  it('increments renderCount on each render', () => {
    const { result, rerender } = renderHook(
      ({ title }: { title: string }) =>
        useGhostRender({ componentName: 'TestComp', props: { title } }),
      { initialProps: { title: 'hello' } }
    );
    expect(result.current.renderCount).toBe(1);

    rerender({ title: 'world' });
    expect(result.current.renderCount).toBe(2);
  });

  it('does NOT flag a render as unnecessary when props change', () => {
    const { rerender } = renderHook(
      ({ count }: { count: number }) =>
        useGhostRender({ componentName: 'TestComp', props: { count } }),
      { initialProps: { count: 0 } }
    );

    rerender({ count: 1 }); // prop changed — should NOT warn
    expect(mockReport).not.toHaveBeenCalled();
  });

  it('flags a render as unnecessary when props are identical', () => {
    const { rerender } = renderHook(
      ({ count }: { count: number }) =>
        useGhostRender({ componentName: 'TestComp', props: { count } }),
      { initialProps: { count: 42 } }
    );

    rerender({ count: 42 }); // same props — SHOULD warn
    expect(mockReport).toHaveBeenCalledTimes(1);
    expect(mockReport).toHaveBeenCalledWith('TestComp', {}, 2);
  });

  it('increments unnecessaryRenderCount for each unnecessary render', () => {
    const { result, rerender } = renderHook(
      ({ n }: { n: number }) =>
        useGhostRender({ componentName: 'TestComp', props: { n } }),
      { initialProps: { n: 5 } }
    );

    rerender({ n: 5 });
    rerender({ n: 5 });
    expect(result.current.unnecessaryRenderCount).toBe(2);
  });

  it('calls onUnnecessaryRender callback when provided', () => {
    const cb = jest.fn();
    const { rerender } = renderHook(
      ({ x }: { x: number }) =>
        useGhostRender({
          componentName: 'CB_Comp',
          props: { x },
          onUnnecessaryRender: cb,
          silent: true,
        }),
      { initialProps: { x: 1 } }
    );

    rerender({ x: 1 });
    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb).toHaveBeenCalledWith('CB_Comp', {});
  });

  it('respects the silent flag — suppresses reportUnnecessaryRender', () => {
    const { rerender } = renderHook(
      ({ v }: { v: string }) =>
        useGhostRender({ componentName: 'SilentComp', props: { v }, silent: true }),
      { initialProps: { v: 'same' } }
    );

    rerender({ v: 'same' });
    expect(mockReport).not.toHaveBeenCalled();
  });

  it('tracks state changes and omits props when only state is provided', () => {
    const { result, rerender } = renderHook(
      ({ count }: { count: number }) =>
        useGhostRender({ componentName: 'StateOnlyComp', state: { count } }),
      { initialProps: { count: 1 } }
    );

    rerender({ count: 2 });
    expect(result.current.unnecessaryRenderCount).toBe(0);
    expect(mockReport).not.toHaveBeenCalled();

    rerender({ count: 2 });
    expect(result.current.unnecessaryRenderCount).toBe(1);
    expect(mockReport).toHaveBeenCalledWith('StateOnlyComp', {}, 3);
  });

  it('works when neither props nor state are provided and via index export', () => {
    const { result, rerender } = renderHook(() =>
      useGhostRenderFromIndex({ componentName: 'BareComp' })
    );

    expect(result.current).toEqual({ renderCount: 1, unnecessaryRenderCount: 0 });
    rerender();
    expect(result.current).toEqual({ renderCount: 2, unnecessaryRenderCount: 1 });
    expect(mockReport).toHaveBeenCalledWith('BareComp', {}, 2);
  });

  it('flags structurally equal reference changes with a non-empty delta', () => {
    const cb = jest.fn();
    const { result, rerender } = renderHook(
      ({ style }: { style: { color: string } }) =>
        useGhostRender({
          componentName: 'RefComp',
          props: { style },
          onUnnecessaryRender: cb,
        }),
      { initialProps: { style: { color: 'red' } } }
    );

    const nextStyle = { color: 'red' };
    rerender({ style: nextStyle });

    expect(result.current.unnecessaryRenderCount).toBe(1);
    expect(mockReport).toHaveBeenCalledWith(
      'RefComp',
      { style: { prev: { color: 'red' }, next: nextStyle } },
      2
    );
    expect(cb).toHaveBeenCalledWith('RefComp', {
      style: { prev: { color: 'red' }, next: nextStyle },
    });
  });

  it('does not falsely flag initial mount in React.StrictMode', () => {
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <React.StrictMode>{children}</React.StrictMode>
    );

    const { result, rerender } = renderHook(
      ({ count }: { count: number }) =>
        useGhostRender({ componentName: 'StrictComp', props: { count } }),
      { initialProps: { count: 1 }, wrapper }
    );

    expect(result.current).toEqual({ renderCount: 1, unnecessaryRenderCount: 0 });
    expect(mockReport).not.toHaveBeenCalled();

    rerender({ count: 1 });
    expect(result.current).toEqual({ renderCount: 2, unnecessaryRenderCount: 1 });
    expect(mockReport).toHaveBeenCalledTimes(1);
  });
});

describe('useGhostRender (environment detection & production no-op)', () => {
  const originalEnv = process.env;
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    Object.defineProperty(process, 'env', {
      value: originalEnv,
      writable: true,
      configurable: true,
    });
    Object.defineProperty(process.env, 'NODE_ENV', {
      value: originalNodeEnv,
      writable: true,
      configurable: true,
    });
    jest.resetModules();
  });

  function loadIsolatedHook(): typeof useGhostRender {
    let hook!: typeof useGhostRender;
    jest.isolateModules(() => {
      jest.doMock('react', () => React);
      ({ useGhostRender: hook } = require('../useGhostRender'));
    });
    return hook;
  }

  it('acts as a complete no-op when NODE_ENV is production', () => {
    Object.defineProperty(process.env, 'NODE_ENV', {
      value: 'production',
      writable: true,
      configurable: true,
    });

    const prodHook = loadIsolatedHook();

    const cb = jest.fn();
    const { result, rerender } = renderHook(() =>
      prodHook({ componentName: 'ProdComp', props: { a: 1 }, onUnnecessaryRender: cb })
    );

    expect(result.current).toEqual({ renderCount: 0, unnecessaryRenderCount: 0 });
    rerender();
    expect(result.current).toEqual({ renderCount: 0, unnecessaryRenderCount: 0 });
    expect(cb).not.toHaveBeenCalled();
  });

  it('defaults to dev mode when NODE_ENV is unset, and fails closed when process.env is unavailable', () => {
    Object.defineProperty(process.env, 'NODE_ENV', {
      value: undefined,
      writable: true,
      configurable: true,
    });

    const fallbackHook = loadIsolatedHook();
    const { result } = renderHook(() =>
      fallbackHook({ componentName: 'FallbackComp', props: { a: 1 } })
    );
    expect(result.current.renderCount).toBe(1);

    Object.defineProperty(process, 'env', {
      value: undefined,
      writable: true,
      configurable: true,
    });
    const noEnvHook = loadIsolatedHook();
    const { result: res2 } = renderHook(() =>
      noEnvHook({ componentName: 'NoEnvComp', props: { a: 1 } })
    );
    expect(res2.current).toEqual({ renderCount: 0, unnecessaryRenderCount: 0 });
  });
});
