import type * as SprutCheck from '.dist/index';

declare global {
  const test: typeof SprutCheck.test;
  const run: typeof SprutCheck.run;
  const runSync: typeof SprutCheck.runSync;
  const runTestSuite: typeof SprutCheck.runTestSuite;
  const webContent: typeof SprutCheck.webContent;
  const setCurrentTestFile: typeof SprutCheck.setCurrentTestFile;
  const DEFAULT_WRAPPER_TEMPLATE: typeof SprutCheck.DEFAULT_WRAPPER_TEMPLATE;
  const addTool: typeof SprutCheck.addTool;
  const isEquals: typeof SprutCheck.isEquals;
  const isContainsEquals: typeof SprutCheck.isContainsEquals;
  const isCrossedEquals: typeof SprutCheck.isCrossedEquals;
  const validateTypes: typeof SprutCheck.validateTypes;
}

export {};
