import { FailedReason } from './symbols';
import {
  isEquals,
  validateTypes,
  isContainsEquals,
  isCrossedEquals,
  valueToString,
  typesToString,
} from './utils';
import { addTool } from './value';

type Constructor<T = any> = new (...args: any[]) => T;

declare module './value' {
  interface TestingValue<T = any> {
    mustBeEquals<E = T>(
      description: string,
      compareValue:
        E | ((actual: T) => [actualMapped: any, expectedMapped: any]),
      symbols?: symbol[]
    ): this;

    mustBeContainsEquals<E = Partial<T>>(
      description: string,
      compareValue:
        E | ((actual: T) => [actualMapped: any, expectedMapped: any]),
      symbols?: symbol[]
    ): this;

    mustBeCrossedEquals<E = Partial<T>>(
      description: string,
      compareValue:
        E | ((actual: T) => [actualMapped: any, expectedMapped: any]),
      symbols?: symbol[]
    ): this;

    mustBeTypeof(
      description: string,
      types: unknown[] | ((actual: T) => [actualMapped: any, types: unknown[]]),
      isStrictFields?: boolean
    ): this;

    mustBeFasterThan(description: string, milliseconds: number): this;

    mustBeCatched(
      description: string,
      message?: string | RegExp,
      errorClass?: Constructor<Error>,
      type?: string
    ): this;
  }
}

addTool(
  'mustBeEquals',
  function (compareValue: any, symbols?: symbol[]) {
    if (this.error) {
      return {
        reason: FailedReason.initValueError,
        result: false,
        error: this.error,
      };
    }
    const [val, expected] =
      typeof compareValue === 'function'
        ? compareValue(this.value)
        : [this.value, compareValue];

    return {
      compareValue: expected,
      value: val,
      result: isEquals(val, expected, symbols),
    };
  },
  (res, desc) => {
    if (res.reason === FailedReason.initValueError) {
      return {
        shortDescription: desc || 'Ошибка при вычислении значения',
        fullDescription: res.error?.message || '',
      };
    }
    return {
      shortDescription:
        desc ||
        `${valueToString(res.value)} ${res.result ? '==' : '!='} ${valueToString(res.compareValue)}`,
      fullDescription: `Получено: ${valueToString(res.value)} | Ожидалось: ${valueToString(res.compareValue)}`,
    };
  }
);

addTool(
  'mustBeContainsEquals',
  function (compareValue: any, symbols?: symbol[]) {
    if (this.error) {
      return {
        reason: FailedReason.initValueError,
        result: false,
        error: this.error,
      };
    }
    const [val, expected] =
      typeof compareValue === 'function'
        ? compareValue(this.value)
        : [this.value, compareValue];

    return {
      compareValue: expected,
      value: val,
      result: isContainsEquals(val, expected, symbols),
    };
  },
  (res, desc) => {
    if (res.reason === FailedReason.initValueError) {
      return {
        shortDescription: desc || 'Ошибка при вычислении значения',
        fullDescription: res.error?.message || '',
      };
    }
    return {
      shortDescription:
        desc ||
        (res.result ? 'Содержит ожидаемые поля' : 'Не содержит ожидаемые поля'),
      fullDescription: `Объект: ${valueToString(res.value)} | Ожидалось включение: ${valueToString(res.compareValue)}`,
    };
  }
);

addTool(
  'mustBeCrossedEquals',
  function (compareValue: any, symbols?: symbol[]) {
    if (this.error) {
      return {
        reason: FailedReason.initValueError,
        result: false,
        error: this.error,
      };
    }
    const [val, expected] =
      typeof compareValue === 'function'
        ? compareValue(this.value)
        : [this.value, compareValue];

    return {
      compareValue: expected,
      value: val,
      result: isCrossedEquals(val, expected, symbols),
    };
  },
  (res, desc) => {
    if (res.reason === FailedReason.initValueError) {
      return {
        shortDescription: desc || 'Ошибка при вычислении значения',
        fullDescription: res.error?.message || '',
      };
    }
    return {
      shortDescription:
        desc ||
        (res.result ? 'Общие поля совпадают' : 'Расхождение в общих полях'),
      fullDescription: `Объект: ${valueToString(res.value)} | Образец: ${valueToString(res.compareValue)}`,
    };
  }
);

addTool(
  'mustBeTypeof',
  function (types: any, isStrictFields?: boolean) {
    if (this.error) {
      return {
        reason: FailedReason.initValueError,
        result: false,
        error: this.error,
      };
    }
    const [val, targetTypes] =
      typeof types === 'function' ? types(this.value) : [this.value, types];

    return {
      types: targetTypes,
      value: val,
      result: validateTypes(val, targetTypes, isStrictFields),
    };
  },
  (res, desc) => {
    if (res.reason === FailedReason.initValueError) {
      return {
        shortDescription: desc || 'Ошибка при вычислении значения',
        fullDescription: res.error?.message || '',
      };
    }
    return {
      shortDescription:
        desc ||
        `Тип ${res.result ? 'соответствует' : 'не соответствует'} ${typesToString(res.types)}`,
      fullDescription: `Значение: ${valueToString(res.value)} | Ожидаемые типы: ${typesToString(res.types)}`,
    };
  }
);

addTool(
  'mustBeFasterThan',
  function (milliseconds: number) {
    if (this.error) {
      return {
        reason: FailedReason.initValueError,
        result: false,
        error: this.error,
      };
    }
    const elapsed = (this.finishTime ?? Date.now()) - this.startTime;
    return {
      recommendedTime: milliseconds,
      elapsedTime: elapsed,
      result: elapsed <= milliseconds,
    };
  },
  (res, desc) => ({
    shortDescription:
      desc || `${res.elapsedTime}ms / лимит ${res.recommendedTime}ms`,
    fullDescription: `Выполнено за ${res.elapsedTime}ms (лимит: ${res.recommendedTime}ms)`,
  })
);

addTool(
  'mustBeCatched',
  function (
    message?: string | RegExp,
    errorClass?: Constructor<Error>,
    type?: string
  ) {
    if (this.error) {
      this.initedErrorIgnore();
      const messageIsValid = message
        ? message instanceof RegExp
          ? message.test(this.error.message)
          : this.error.message === message
        : true;

      return {
        error: this.error,
        result:
          messageIsValid &&
          (errorClass ? this.error instanceof errorClass : true) &&
          (type ? this.error.name === type : true),
      };
    }
    return { result: false };
  },
  (res, desc) => ({
    shortDescription:
      desc ||
      (res.result
        ? `Поймана ошибка: ${res.error?.name}`
        : 'Ожидаемая ошибка не была выброшена'),
    fullDescription: res.error
      ? `${res.error.name}: ${res.error.message}`
      : 'Исключение не возникло',
  })
);
