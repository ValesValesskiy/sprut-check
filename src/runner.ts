import * as fs from 'fs';
import { createRequire } from 'module';
import * as path from 'path';

import * as sprutCheck from './index';
import { webContent, ViewerOptions } from './webContent';

export interface TestReportItem {
  testIndex: number;
  fileName: string;
  testName: string;
  result: boolean;
  startTime: number;
  finishTime?: number;
  error?: any;
  results: any[];
  testingValues: any[];
  events: any[];
}

export interface SuiteRunnerConfig extends ViewerOptions {
  /** Конкретные пути к файлам тестов (если не заданы — сканируется rootDir на *.test.ts / *.test.js) */
  files?: string[];
  /** Корневая директория для поиска тестов (по умолчанию process.cwd()) */
  rootDir?: string;
  /** Функция сборки от разработчика: получает путь к файлу -> возвращает скомпилированный JS-код */
  buildFile: (filePath: string) => Promise<string> | string;
  /** Кастомный шаблон обёртки кода теста с плейсхолдером '@content' и переменными __sprutEnv, __fileName */
  wrapperTemplate?: string;
  /** Колбэк для вывода/обработки итогового списка отчётов */
  onComplete?: (reports: TestReportItem[]) => void;
  /** Запустить тесты синхронно, ожидая каждый поочереди */
  isSync?: boolean;
}

/**
 * Шаблон по умолчанию: переопределяет `test` в локальной области видимости файла сверху,
 * чтобы тесты работали без импортов (через глобальную декларацию),
 * но при этом не ломали файлы, где `test` импортирован явно.
 */
export const DEFAULT_WRAPPER_TEMPLATE = `
var { test, run, runSync, addTool, isEquals, isContainsEquals, isCrossedEquals, validateTypes } = __sprutEnv;
'@content'
`;

function scanTestFiles(dir: string, acc: string[] = []): string[] {
  if (!fs.existsSync(dir)) return acc;

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (
      entry.name === 'node_modules' ||
      entry.name === 'dist' ||
      entry.name.startsWith('.')
    ) {
      continue;
    }

    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanTestFiles(fullPath, acc);
    } else if (entry.isFile() && /\.test\.(ts|js)$/.test(entry.name)) {
      acc.push(fullPath);
    }
  }

  return acc;
}

export async function runTestSuite(
  config: SuiteRunnerConfig
): Promise<TestReportItem[]> {
  const {
    files,
    rootDir: rawRootDir = process.cwd(),
    buildFile,
    wrapperTemplate = DEFAULT_WRAPPER_TEMPLATE,
    saveHtmlResultTo,
    saveJsonResultTo,
    viewerTemplateCode,
    viewerTemplatePath,
    port,
    openBrowser = true,
    onComplete,
  } = config;
  const { test, run, setCurrentTestFile, runSync } = sprutCheck;

  const rootDir = path.resolve(process.cwd(), rawRootDir);

  const targetFiles =
    files && files.length > 0
      ? files.map((f) => path.resolve(rootDir, f))
      : scanTestFiles(rootDir);

  if (targetFiles.length === 0) {
    console.warn(
      '[sprut-testing] Тестовые файлы (*.test.ts / *.test.js) не найдены.'
    );
    return [];
  }

  for (const filePath of targetFiles) {
    const fileName =
      path.relative(rootDir, filePath) || path.basename(filePath);
    setCurrentTestFile(fileName);

    // 1. Отдаём путь найденного файла в функцию сборки разработчика
    const compiledCode = await buildFile(filePath);

    // 2. Подставляем собранный код в шаблон обёртки на место '@content'
    const wrappedCode = wrapperTemplate.replace(
      /'@content'/g,
      () => compiledCode
    );

    // 3. Выполняем подготовленный код файла (он зарегистрирует все test(...) в очередь)
    const fileRequire = createRequire(filePath);
    const mod = { exports: {} };

    const executor = new Function(
      '__sprutEnv',
      '__fileName',
      'require',
      'module',
      'exports',
      '__dirname',
      '__filename',
      wrappedCode
    );

    executor(
      sprutCheck,
      fileName,
      fileRequire,
      mod,
      mod.exports,
      path.dirname(filePath),
      filePath
    );
  }

  setCurrentTestFile('');

  // 4. Запускаем все зарегистрированные тесты и получаем плоский список с fileName и index
  return new Promise((resolve) => {
    (config.isSync ? runSync : run)((reports: TestReportItem[]) => {
      onComplete?.(reports);

      if (openBrowser || saveHtmlResultTo || saveJsonResultTo) {
        webContent(reports, {
          port,
          openBrowser,
          saveHtmlResultTo,
          saveJsonResultTo,
          viewerTemplateCode,
          viewerTemplatePath,
        });
      }

      resolve(reports);
    });
  });
}
