import { Operations } from './symbols';

export const ToolResults = Symbol.for('sprut-check.toolResults');
export const TestValue = Symbol('.sprut-check.fortestValue');
export const TestValueName = Symbol.for('sprut-check.testValueName');
export const TestValueToJSON = Symbol.for('sprut-check.testValueToJSON');

export interface ToolExecutionContext<T = any> {
  value: T;
  startTime: number;
  finishTime?: number;
  error?: any;
  result: boolean;
  initedErrorIgnore: () => void;
}

export interface ToolResultRecord {
  startTime: number;
  finishTime?: number;
  operation: string;
  toolName?: string;
  description?: string;
  value?: any;
  error?: any;
  result: boolean;
  ignore?: boolean;
  toolResult?: any;
}

type ToolDescriptionFn = (
  toolResult: any,
  description?: string
) => { shortDescription?: string; fullDescription?: string } | undefined;

const TOOLS_DICT_KEY = Symbol.for('sprut-check.tools-dict');

const toolResultDescriptionDict: Record<string, ToolDescriptionFn | undefined> =
  ((globalThis as any)[TOOLS_DICT_KEY] ??= {});

// Интерфейс расширяется через declaration merging в tools.ts (или пользователем для кастомных тулзов)
export interface TestingValue<T = any> {
  [TestValueName]: string;
  [TestValueToJSON]?: (val: T) => any;
  [ToolResults]: ToolResultRecord[];
  [TestValue]: T;
  initedErrorIgnore(): void;
}

export class TestingValue<T = any> {
  constructor(
    name: string,
    value: () => T,
    testing?: (tv: TestingValue<T>) => void,
    testValueToJSON?: (val: T) => any
  ) {
    this[TestValueName] = name;
    this[TestValueToJSON] = testValueToJSON;
    this[ToolResults] = [];

    const valueInitResult: ToolResultRecord = {
      startTime: Date.now(),
      operation: Operations.initValue,
      result: false,
    };

    try {
      this[TestValue] = value();
      valueInitResult.value = this[TestValue];
      valueInitResult.finishTime = Date.now();
      valueInitResult.result = true;
    } catch (error) {
      valueInitResult.finishTime = Date.now();
      valueInitResult.error = error;
      valueInitResult.result = false;
    }
    this[ToolResults].push(valueInitResult);

    if (typeof testing === 'function') {
      const execValueTestResult: ToolResultRecord = {
        startTime: Date.now(),
        operation: Operations.execTestProcess,
        result: false,
      };

      try {
        testing(this);
        execValueTestResult.finishTime = Date.now();
        execValueTestResult.result = true;
      } catch (error) {
        execValueTestResult.finishTime = Date.now();
        execValueTestResult.error = error;
        execValueTestResult.result = false;
      }

      this[ToolResults].push(execValueTestResult);
    }
  }

  initedErrorIgnore(): void {
    this[ToolResults][0].ignore = true;
  }
}

function fillData<T>(testingValue: TestingValue<T>): ToolExecutionContext<T> {
  const initRecord = testingValue[ToolResults][0];
  return {
    value: testingValue[TestValue],
    startTime: initRecord.startTime,
    finishTime: initRecord.finishTime,
    error: initRecord.error,
    result: initRecord.result,
    initedErrorIgnore: () => testingValue.initedErrorIgnore(),
  };
}

export function addTool<TArgs extends any[]>(
  toolName: string,
  fn: (this: ToolExecutionContext, ...args: TArgs) => any,
  resultDescriptionFn?: ToolDescriptionFn
): void {
  toolResultDescriptionDict[toolName] = resultDescriptionFn;

  (TestingValue.prototype as any)[toolName] = function (
    this: TestingValue,
    description: string,
    ...args: TArgs
  ) {
    const result: ToolResultRecord = {
      toolName,
      description,
      operation: Operations.execValueTest,
      startTime: Date.now(),
      result: false,
    };

    const valueData = fillData(this);
    result.toolResult = fn.apply(valueData, args);
    result.finishTime = Date.now();
    result.result = result.toolResult.result;

    this[ToolResults].push(result);

    return this;
  };
}

export function toolResultDescription(result: ToolResultRecord) {
  if (result.toolName) {
    return toolResultDescriptionDict[result.toolName]?.(
      result.toolResult,
      result.description
    );
  }
}
