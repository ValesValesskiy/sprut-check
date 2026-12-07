import { TestReportItem } from './runner';
import { Operations } from './symbols';
import './tools';
import {
  TestingValue,
  ToolResults,
  TestValue,
  TestValueName,
  toolResultDescription,
  TestValueToJSON,
  ToolResultRecord,
} from './value';

export interface EventConfig {
  timeout?: number;
  noLogs?: boolean;
}

export interface EventControls {
  mustBeFasterThan(milliseconds: number): EventControls;
  mustBeSlowerThan(milliseconds: number): EventControls;
  mustBeEarlierThan(milliseconds: number): EventControls;
  mustBeLaterThan(milliseconds: number): EventControls;
}

export interface EventEnv<TResult = any, TData = any> {
  happend: (withResult?: TResult, data?: TData) => void;
  inEvent: (fn: () => void) => void;
  eventTesting: EventControls;
  chainData?: any;
  value: ValueFn;
}

export interface EventChain {
  event: <TResult = any, TData = any>(
    name: string,
    description: string,
    eventAction: (env: EventEnv<TResult, TData>) => void,
    config?: EventConfig
  ) => EventChain;
}

export interface EventHandlerEnv<TData = any> {
  eventData: TData;
  eventTesting: EventControls;
  value: ValueFn;
  inAction: (fn: () => void) => void;
}

export type ValueFn = <T>(
  name: string,
  value: () => T,
  testing?: (tv: TestingValue<T>) => void,
  testValueToJSON?: (val: T) => any
) => T;

export interface TestTools {
  value: ValueFn;
  event: <TResult = any, TData = any>(
    name: string,
    description: string,
    eventAction: (env: EventEnv<TResult, TData>) => void,
    config?: EventConfig
  ) => EventChain;
  when: <TData = any>(
    eventName: string,
    eventHandler: (env: EventHandlerEnv<TData>) => void
  ) => void;
  allEvents: (
    eventNames: string[],
    callback: (dataMap: Record<string, any>) => void
  ) => void;
  firstEvent: (
    eventNames: string[],
    callback: (winner: { eventName: string; eventData: any }) => void
  ) => void;
}
interface EventRecord {
  name: string;
  description: string;
  results: any[];
  handlers: any[];
  noLogs?: boolean;
  testingValues: TestingValue[];
  chainEvents: EventRecord[];
  startTime?: number;
  happendTime?: number;
  withResult?: any;
  data?: any;
  isTimeout?: boolean;
  errorTime?: number;
  error?: any;
}

interface TestRunInfo {
  results: ToolResultRecord[];
  testName: string;
  events: EventRecord[];
  testingValues: TestingValue[];
  startTime: number;
  finishTime?: number;
  error?: any;
  fileName: string;
  testIndex: number;
  testEnded: () => boolean;
}

export interface ResolvedValue {
  name: string;
  value: unknown;
  results: Array<
    ToolResultRecord & {
      shortDescription: string;
      fullDescription: string;
    }
  >;
}

export interface ResolvedEvent extends Omit<
  EventRecord,
  'testingValues' | 'chainEvents'
> {
  testingValues: ResolvedValue[];
  chainEvents: ResolvedEvent[];
}

const RUNTIME_KEY = Symbol.for('sprut-check.runtime');

interface SprutRuntime {
  tests: Array<() => TestRunInfo>;
  testInfo: TestRunInfo[];
  currentFileName: string;
  globalTestIndex: number;
}

const runtime: SprutRuntime = ((globalThis as any)[RUNTIME_KEY] ??= {
  tests: [],
  testInfo: [],
  currentFileName: '',
  globalTestIndex: 0,
});

export function setCurrentTestFile(fileName: string): void {
  runtime.currentFileName = fileName;
}

function isEventEnded(e: EventRecord): boolean {
  const selfDone = Boolean(e.happendTime || e.isTimeout || e.error);
  if (!selfDone) return false;
  return e.chainEvents.every(isEventEnded);
}

export function test(testName: string, testing: (t: TestTools) => void): void {
  const capturedFileName = runtime.currentFileName;
  const capturedIndex = runtime.globalTestIndex++;

  const results: ToolResultRecord[] = [];
  const testingValues: TestingValue[] = [];
  const events: EventRecord[] = [];
  const eventHandlers: Record<
    string,
    Array<(env: EventHandlerEnv) => void>
  > = {};

  const testAction = (): TestRunInfo => {
    const info: TestRunInfo = {
      results,
      testName,
      events,
      testingValues,
      startTime: Date.now(),
      testEnded: () => events.every(isEventEnded),
      fileName: capturedFileName,
      testIndex: capturedIndex,
    };

    const testInitResult: ToolResultRecord = {
      startTime: Date.now(),
      operation: Operations.testInit,
      result: false,
    };

    try {
      testing({ value, event, when, allEvents, firstEvent });
      testInitResult.finishTime = Date.now();
      testInitResult.result = true;
    } catch (error) {
      testInitResult.finishTime = Date.now();
      testInitResult.result = false;
      testInitResult.error = error;
      info.error = error;
    }

    results.push(testInitResult);

    return info;
  };

  runtime.tests.push(testAction);

  function value<T>(
    name: string,
    valFn: () => T,
    testingFn?: (tv: TestingValue<T>) => void,
    testValueToJSON?: (val: T) => any
  ): T {
    const testObject = new TestingValue(
      name,
      valFn,
      testingFn,
      testValueToJSON
    );
    testingValues.push(testObject);
    return testObject[TestValue];
  }
  function createEvent(
    parentChain: EventRecord[] | undefined,
    name: string,
    description: string,
    eventAction: (env: EventEnv) => void,
    config: EventConfig = {},
    chainData?: any
  ): EventChain {
    const { timeout, noLogs } = config;
    const eventObj: EventRecord = {
      name,
      description,
      results: [],
      handlers: [],
      noLogs,
      testingValues: [],
      chainEvents: [],
    };

    (parentChain || events).push(eventObj);

    const eventTesting: EventControls = {
      mustBeFasterThan(milliseconds: number) {
        eventObj.results.push({
          recommendedTime: milliseconds,
          operation: 'execEventTest',
          toolName: Operations.eventFasterThan,
        });
        return eventTesting;
      },
      mustBeSlowerThan(milliseconds: number) {
        eventObj.results.push({
          recommendedTime: milliseconds,
          operation: 'execEventTest',
          toolName: Operations.eventSlowerThan,
        });
        return eventTesting;
      },
      mustBeEarlierThan(milliseconds: number) {
        eventObj.results.push({
          recommendedTime: milliseconds,
          operation: 'execEventTest',
          toolName: Operations.eventEarlierThan,
        });
        return eventTesting;
      },
      mustBeLaterThan(milliseconds: number) {
        eventObj.results.push({
          recommendedTime: milliseconds,
          operation: 'execEventTest',
          toolName: Operations.eventLaterThan,
        });
        return eventTesting;
      },
    };

    function eventValue<T>(
      valName: string,
      valFn: () => T,
      testingFn?: (tv: TestingValue<T>) => void,
      testValueToJSON?: (val: T) => any
    ): T {
      const testObject = new TestingValue(
        valName,
        valFn,
        testingFn,
        testValueToJSON
      );
      eventObj.testingValues.push(testObject);
      return testObject[TestValue];
    }

    const pendingNextEvents: Array<() => void> = [];

    try {
      eventObj.startTime = Date.now();
      eventAction({
        happend: (withResult?: any, data?: any) => {
          setTimeout(() => {
            if (!eventObj.happendTime && !eventObj.error) {
              eventObj.happendTime = Date.now();
              eventObj.withResult = withResult;
              eventObj.data = data;

              eventHandlers[name]?.forEach((handler) => {
                const handlerObject: any = {
                  startTime: Date.now(),
                  results: [],
                  testingValues: [],
                };

                function handlerValue<T>(
                  valName: string,
                  valFn: () => T,
                  testingFn?: (tv: TestingValue<T>) => void,
                  testValueToJSON?: (val: T) => any
                ): T {
                  const testObject = new TestingValue(
                    valName,
                    valFn,
                    testingFn,
                    testValueToJSON
                  );
                  handlerObject.testingValues.push(testObject);
                  return testObject[TestValue];
                }

                try {
                  handler({
                    eventData: eventObj.data,
                    eventTesting,
                    value: handlerValue,
                    inAction: (fn: () => void) => fn(),
                  });

                  handlerObject.finishTime = Date.now();
                  handlerObject.result = true;
                } catch (error) {
                  handlerObject.finishTime = Date.now();
                  handlerObject.result = false;
                  handlerObject.error = error;
                }

                eventObj.handlers.push(handlerObject);
              });

              const nextEv = pendingNextEvents.shift();
              if (nextEv) nextEv();
            }
          });
        },
        inEvent: (fn: () => void) => fn(),
        eventTesting,
        chainData,
        value: eventValue,
      });

      if (timeout) {
        setTimeout(() => {
          if (!eventObj.happendTime && !eventObj.error) {
            eventObj.isTimeout = true;
            eventObj.errorTime = Date.now();
            eventObj.error = { message: 'event timeout failed', name: 'Error' };
          }
        }, timeout);
      }
    } catch (error) {
      eventObj.errorTime = Date.now();
      eventObj.error = error;
    }

    return {
      event(nextName, nextDesc, nextActions, nextConfig) {
        pendingNextEvents.push(() =>
          createEvent(
            eventObj.chainEvents,
            nextName,
            nextDesc,
            nextActions,
            nextConfig,
            eventObj.data
          )
        );
        return this;
      },
    };
  }

  function event<TResult = any, TData = any>(
    name: string,
    description: string,
    eventAction: (env: EventEnv<TResult, TData>) => void,
    config?: EventConfig
  ): EventChain {
    return createEvent(undefined, name, description, eventAction, config);
  }

  function when<TData = any>(
    eventName: string,
    eventHandler: (env: EventHandlerEnv<TData>) => void
  ): void {
    if (!eventHandlers[eventName]) {
      eventHandlers[eventName] = [];
    }
    eventHandlers[eventName].push(eventHandler);
  }

  function allEvents(
    eventNames: string[],
    callback: (dataMap: Record<string, any>) => void
  ): void {
    const completed = new Set<string>();
    const dataMap: Record<string, any> = {};
    const startTime = Date.now();

    for (const evName of eventNames) {
      when(evName, ({ eventData }) => {
        if (completed.has(evName)) return;
        completed.add(evName);
        dataMap[evName] = eventData;

        if (completed.size === eventNames.length) {
          results.push({
            startTime,
            finishTime: Date.now(),
            operation: Operations.allEventsCheckpoint,
            description: `allEvents: [${eventNames.join(', ')}]`,
            result: true,
          });
          callback(dataMap);
        }
      });
    }
  }

  function firstEvent(
    eventNames: string[],
    callback: (winner: { eventName: string; eventData: any }) => void
  ): void {
    let resolved = false;
    const startTime = Date.now();

    for (const evName of eventNames) {
      when(evName, ({ eventData }) => {
        if (resolved) return;
        resolved = true;
        results.push({
          startTime,
          finishTime: Date.now(),
          operation: Operations.firstEventCheckpoint,
          description: `firstEvent (${evName}) из [${eventNames.join(', ')}]`,
          result: true,
        });
        callback({ eventName: evName, eventData });
      });
    }
  }
}

export function run(
  finishCallback?: (reports: TestReportItem[]) => void
): void {
  runtime.testInfo = [];
  const queue = runtime.tests.splice(0, runtime.tests.length);
  queue.forEach((t) => runtime.testInfo.push(t()));
  waitingTests(finishCallback);
}

function waitingTests(finishCallback?: (reports: any[]) => void): void {
  let finished = true;

  for (const info of runtime.testInfo) {
    const ended = info.testEnded();
    finished = finished && ended;

    if (ended && !info.finishTime) {
      info.finishTime = Date.now();
    }
  }

  if (!finished) {
    setTimeout(() => waitingTests(finishCallback));
  } else {
    const reports = resolveAndLogTests();
    if (typeof finishCallback === 'function') {
      finishCallback(reports);
    }
  }
}

export function runSync(
  finishCallback?: (reports: TestReportItem[]) => void
): void {
  runtime.testInfo = [];
  const queue = runtime.tests.splice(0, runtime.tests.length);

  const runNext = () => {
    const nextAction = queue.shift();
    if (!nextAction) {
      const reports = resolveAndLogTests();
      finishCallback?.(reports);
      return;
    }

    const currentInfo = nextAction();
    runtime.testInfo.push(currentInfo);

    const waitCurrent = () => {
      if (currentInfo.testEnded()) {
        currentInfo.finishTime = Date.now();
        runNext();
      } else {
        setTimeout(waitCurrent);
      }
    };

    waitCurrent();
  };

  runNext();
}

function resolveEvent(
  eventObj: EventRecord,
  testStartTime: number,
  onResult: (ok: boolean) => void
): any {
  const result: any = { ...eventObj };

  result.testingValues = eventObj.testingValues.map(handleTestingValue);
  result.testingValues.forEach((v: any) =>
    v.results.forEach((r: any) => {
      if (!r.ignore) onResult(r.result);
    })
  );

  eventObj.results.forEach((r: any) => {
    if (r.result === undefined && eventObj.happendTime && eventObj.startTime) {
      if (r.toolName === Operations.eventFasterThan) {
        r.progressTime = eventObj.happendTime - eventObj.startTime;
        r.result = r.progressTime <= r.recommendedTime;
      } else if (r.toolName === Operations.eventSlowerThan) {
        r.progressTime = eventObj.happendTime - eventObj.startTime;
        r.result = r.progressTime >= r.recommendedTime;
      } else if (r.toolName === Operations.eventEarlierThan) {
        r.progressTime = eventObj.happendTime - testStartTime;
        r.result = r.progressTime <= r.recommendedTime;
      } else if (r.toolName === Operations.eventLaterThan) {
        r.progressTime = eventObj.happendTime - testStartTime;
        r.result = r.progressTime >= r.recommendedTime;
      }
    }
    onResult(r.result);
  });

  if (eventObj.error || eventObj.isTimeout) onResult(false);

  result.handlers = eventObj.handlers.map((handler: any) => {
    const hRes: any = { ...handler };
    hRes.testingValues = handler.testingValues.map(handleTestingValue);
    hRes.testingValues.forEach((v: any) =>
      v.results.forEach((r: any) => {
        if (!r.ignore) onResult(r.result);
      })
    );
    handler.results.forEach((r: any) => onResult(r.result));
    if (handler.error) onResult(false);
    return hRes;
  });

  result.chainEvents = eventObj.chainEvents.map((ce) =>
    resolveEvent(ce, testStartTime, onResult)
  );

  return result;
}

function resolveAndLogTests(): TestReportItem[] {
  return runtime.testInfo.map((t): TestReportItem => {
    const {
      testIndex,
      fileName,
      testingValues,
      events,
      results,
      startTime,
      finishTime,
      error,
      testName,
    } = t;

    let succesed = true;
    const track = (ok: boolean) => {
      succesed = succesed && Boolean(ok);
    };

    const resolvedValues = testingValues.map(handleTestingValue);
    resolvedValues.forEach((v) =>
      v.results.forEach((r) => {
        if (!r.ignore) track(r.result);
      })
    );
    t.results.forEach((r) => {
      if (!r.ignore) track(r.result);
    });

    const resolvedEvents = events.map((ev) =>
      resolveEvent(ev, startTime, track)
    );

    return {
      testIndex,
      fileName,
      startTime,
      finishTime,
      error,
      testName,
      results,
      testingValues: resolvedValues,
      events: resolvedEvents,
      result: succesed,
    };
  });
}
export interface ResolvedValueItem extends ToolResultRecord {
  shortDescription: string;
  fullDescription: string;
}

function handleTestingValue(testingValue: TestingValue): ResolvedValue {
  const results: ResolvedValueItem[] = [];

  testingValue[ToolResults].forEach((res) => {
    const desc = toolResultDescription(res) || {};
    results.push({
      ...res,
      shortDescription: desc.shortDescription || '',
      fullDescription: desc.fullDescription || '',
    });
  });

  return {
    name: testingValue[TestValueName],
    value: testingValue[TestValueToJSON]
      ? testingValue[TestValueToJSON]!(testingValue[TestValue])
      : testingValue[TestValue],
    results,
  };
}

export { webContent } from './webContent';
export { runTestSuite, DEFAULT_WRAPPER_TEMPLATE } from './runner';
export type { SuiteRunnerConfig, TestReportItem } from './runner';

export { addTool } from './value';
export {
  isEquals,
  isContainsEquals,
  isCrossedEquals,
  validateTypes,
} from './utils';
