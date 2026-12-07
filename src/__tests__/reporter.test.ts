/**
 * GhostRender – Tests: reporter
 */

import { reportUnnecessaryRender } from '../reporter';

describe('reportUnnecessaryRender', () => {
  let groupCollapsedSpy: jest.SpyInstance;
  let groupEndSpy: jest.SpyInstance;
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    groupCollapsedSpy = jest.spyOn(console, 'groupCollapsed').mockImplementation(() => {});
    groupEndSpy = jest.spyOn(console, 'groupEnd').mockImplementation(() => {});
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('logs empty-delta warning when no props or state changed', () => {
    reportUnnecessaryRender('EmptyDeltaComp', {}, 3);

    expect(groupCollapsedSpy).toHaveBeenCalledTimes(1);
    expect(groupCollapsedSpy).toHaveBeenCalledWith(
      '%c GhostRender %c Unnecessary re-render detected in %c<%s>%c (render #%d)',
      expect.any(String),
      expect.any(String),
      expect.any(String),
      'EmptyDeltaComp',
      expect.any(String),
      3
    );

    expect(logSpy).toHaveBeenCalledWith(
      '%cNo prop or state values changed. This render was completely unnecessary.',
      expect.any(String)
    );
    expect(logSpy).toHaveBeenCalledWith(
      '%cConsider wrapping this component in React.memo() or checking parent render triggers.',
      expect.any(String)
    );
    expect(logSpy).toHaveBeenCalledWith(
      '%cComponent:%c',
      expect.any(String),
      expect.any(String),
      'EmptyDeltaComp'
    );
    expect(groupEndSpy).toHaveBeenCalledTimes(1);
  });

  it('logs changed references and formats all value types safely without format-string injection', () => {
    function namedFn() {}
    const anonFn = (() => () => {})();
    Object.defineProperty(anonFn, 'name', { value: '' });

    const longObj = { text: 'a'.repeat(90) };
    const largeArr = Array.from({ length: 51 }, (_, i) => i);
    const toJsonUndefined = { toJSON: () => undefined };
    const circularObj: Record<string, unknown> = {};
    circularObj.self = circularObj;

    reportUnnecessaryRender(
      'Delta%cComp',
      {
        nil: { prev: null, next: undefined },
        fns: { prev: namedFn, next: anonFn },
        objs: { prev: { a: 1 }, next: longObj },
        arr: { prev: largeArr, next: toJsonUndefined },
        'circular%c': { prev: circularObj, next: 42 },
      },
      5
    );

    expect(groupCollapsedSpy).toHaveBeenCalledTimes(1);
    expect(groupCollapsedSpy.mock.calls[0][0]).not.toContain('Delta%cComp');
    expect(groupCollapsedSpy.mock.calls[0][4]).toBe('Delta%cComp');

    expect(logSpy).toHaveBeenCalledWith(
      '%cChanged references (same values — consider memoisation):',
      expect.any(String)
    );

    const formattedRows = logSpy.mock.calls.map((call) => call.join(' '));
    expect(formattedRows.some((m) => m.includes('nil') && m.includes('null') && m.includes('undefined'))).toBe(true);
    expect(formattedRows.some((m) => m.includes('fns') && m.includes('[Function: namedFn]') && m.includes('[Function: anonymous]'))).toBe(true);
    expect(formattedRows.some((m) => m.includes('objs') && m.includes('{"a":1}') && m.includes('...'))).toBe(true);
    expect(formattedRows.some((m) => m.includes('arr') && m.includes('[Array(51)]') && m.includes('[object Object]'))).toBe(true);
    expect(formattedRows.some((m) => m.includes('circular%c') && m.includes('[object Object]') && m.includes('42'))).toBe(true);
    expect(groupEndSpy).toHaveBeenCalledTimes(1);
  });
});
