import CJSON from 'sprut-circular-json';

type AnyRecord = {
  [key: string]: unknown;
  [key: number]: unknown;
  [key: symbol]: unknown;
};

export function valueToString(type: unknown): string {
  if (typeof type === 'function') {
    const isNotClass =
      !type.prototype ||
      type.prototype.constructor === Object ||
      type.prototype.constructor === Function;

    return `${(isNotClass ? '' : 'class ') + type.prototype.constructor.name + (isNotClass ? '' : ' {}')}`;
  } else if (typeof type === 'object' && type !== null) {
    return `${CJSON.stringify(type)}`;
  } else if (type === 'number' || typeof type === 'number') {
    if (Number.isNaN(type)) return 'NaN';
    return `${type}`;
  } else if (type === 'string' || typeof type === 'string') {
    return `"${type}"`;
  } else if (type === undefined) {
    return 'undefined';
  } else if (type === null) {
    return 'null';
  } else {
    return String(type);
  }
}

export function typesToString(types: unknown[] = []): string {
  const result: string[] = [];

  types.forEach((type) => {
    let value = valueToString(type);

    if (typeof type === 'object' && type !== null) {
      value = `<${value}>`;
    }

    result.push(value);
  });

  return `( ${result.join(' | ')} )`;
}

export function validateTypes(
  value: unknown,
  types: unknown[],
  isStrictFields?: boolean
): boolean {
  for (const type of types) {
    if (
      (typeof type === 'function' && value instanceof (type as Function)) ||
      typeof value === type ||
      (typeof type === 'object' &&
        type !== null &&
        typeof value === 'object' &&
        value !== null &&
        isContainsProps(
          value as AnyRecord,
          type as AnyRecord,
          isStrictFields
        )) ||
      ((typeof type !== 'object' || type === null) && value === type)
    ) {
      return true;
    }
  }

  return false;
}

function isContainsProps(
  value: AnyRecord,
  type: AnyRecord,
  isStrictFields?: boolean
): boolean {
  if (
    isStrictFields &&
    Object.keys(value).length !== Object.keys(type).length
  ) {
    return false;
  }

  for (const prop in type) {
    if (!(
      prop in value && validateTypes(value[prop], [type[prop]], isStrictFields)
    )) {
      return false;
    }
  }

  return true;
}

export function isEquals(
  o_1: unknown,
  o_2: unknown,
  symbols?: symbol[]
): boolean {
  if (Object.is(o_1, o_2)) {
    return true;
  }

  if (Array.isArray(o_1) && Array.isArray(o_2)) {
    if (o_1.length !== o_2.length) {
      return false;
    }

    for (let i = 0; i < o_1.length; i++) {
      if (!isEquals(o_1[i], o_2[i], symbols)) {
        return false;
      }
    }

    return isEqualsSymbols(
      o_1 as unknown as AnyRecord,
      o_2 as unknown as AnyRecord,
      symbols
    );
  }

  if (
    typeof o_1 === 'object' &&
    o_1 !== null &&
    typeof o_2 === 'object' &&
    o_2 !== null
  ) {
    const rec1 = o_1 as AnyRecord;
    const rec2 = o_2 as AnyRecord;

    if (Object.keys(rec1).length !== Object.keys(rec2).length) {
      return false;
    }

    for (const prop in rec1) {
      if (!isEquals(rec1[prop], rec2[prop], symbols)) {
        return false;
      }
    }

    return isEqualsSymbols(rec1, rec2, symbols);
  }

  return false;
}

function isEqualsSymbols(
  o_1: AnyRecord,
  o_2: AnyRecord,
  symbols: symbol[] = []
): boolean {
  for (const s of symbols) {
    if (s in o_1 !== s in o_2) {
      return false;
    }
    if (s in o_1 && !isEquals(o_1[s], o_2[s], symbols)) {
      return false;
    }
  }

  return true;
}

export function isContainsEquals(
  o_1: unknown,
  o_2: unknown,
  symbols?: symbol[]
): boolean {
  if (Object.is(o_1, o_2)) {
    return true;
  }

  if (Array.isArray(o_1) && Array.isArray(o_2)) {
    if (o_1.length < o_2.length) {
      return false;
    }

    for (let i = 0; i < o_2.length; i++) {
      if (!isContainsEquals(o_1[i], o_2[i], symbols)) {
        return false;
      }
    }

    return isContainsSymbols(
      o_1 as unknown as AnyRecord,
      o_2 as unknown as AnyRecord,
      symbols
    );
  }

  if (
    typeof o_1 === 'object' &&
    o_1 !== null &&
    typeof o_2 === 'object' &&
    o_2 !== null
  ) {
    const rec1 = o_1 as AnyRecord;
    const rec2 = o_2 as AnyRecord;

    if (Object.keys(rec1).length < Object.keys(rec2).length) {
      return false;
    }

    for (const prop in rec2) {
      if (!isContainsEquals(rec1[prop], rec2[prop], symbols)) {
        return false;
      }
    }

    return isContainsSymbols(rec1, rec2, symbols);
  }

  return false;
}

function isContainsSymbols(
  o_1: AnyRecord,
  o_2: AnyRecord,
  symbols: symbol[] = []
): boolean {
  for (const s of symbols) {
    if (s in o_1 && s in o_2) {
      if (!isContainsEquals(o_1[s], o_2[s], symbols)) {
        return false;
      }
    } else if (s in o_2 && !(s in o_1)) {
      return false;
    }
  }

  return true;
}

export function isCrossedEquals(
  o_1: unknown,
  o_2: unknown,
  symbols?: symbol[]
): boolean {
  if (Object.is(o_1, o_2)) {
    return true;
  }

  if (Array.isArray(o_1) && Array.isArray(o_2)) {
    for (let i = 0; i < o_2.length; i++) {
      if (i in o_1 && i in o_2) {
        if (!isCrossedEquals(o_1[i], o_2[i], symbols)) {
          return false;
        }
      }
    }

    return isCrossedSymbols(
      o_1 as unknown as AnyRecord,
      o_2 as unknown as AnyRecord,
      symbols
    );
  }

  if (
    typeof o_1 === 'object' &&
    o_1 !== null &&
    typeof o_2 === 'object' &&
    o_2 !== null
  ) {
    const rec1 = o_1 as AnyRecord;
    const rec2 = o_2 as AnyRecord;

    for (const prop in rec2) {
      if (prop in rec1 && prop in rec2) {
        if (!isCrossedEquals(rec1[prop], rec2[prop], symbols)) {
          return false;
        }
      }
    }

    return isCrossedSymbols(rec1, rec2, symbols);
  }

  return false;
}

function isCrossedSymbols(
  o_1: AnyRecord,
  o_2: AnyRecord,
  symbols: symbol[] = []
): boolean {
  for (const s of symbols) {
    if (s in o_1 && s in o_2) {
      if (!isCrossedEquals(o_1[s], o_2[s], symbols)) {
        return false;
      }
    }
  }

  return true;
}
