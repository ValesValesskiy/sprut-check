/// <reference types="node" />

declare module 'sprut-circular-json' {
  const CJSON: {
    stringify(
      value: unknown,
      replacer?: unknown,
      space?: string | number
    ): string;
    parse<T = unknown>(text: string, reviver?: unknown): T;
  };
  export default CJSON;
}
