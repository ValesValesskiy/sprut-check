import * as esbuild from 'esbuild';
import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';
import { exec } from 'child_process';
import { tests, testInfo, run } from './core'; // Ваша логика из JS-файла

export class TestRunner {
  private esbuildContext: esbuild.BuildContext | null = null;
  private port: number = 3001;

  // Метод, через который пользователь или ваша либа регистрирует файлы тестов
  async configureAndRun(testFiles: string[], customConfig?: esbuild.BuildOptions) {
    
    // 1. Создаем ОДИН контекст esbuild. Он держит кэш в памяти между сборками!
    this.esbuildContext = await esbuild.context({
      entryPoints: testFiles,
      bundle: true,
      write: false, // ВАЖНО: сборка идет в RAM (быстрее, кэш работает идеально)
      platform: 'node',
      format: 'cjs',
      sourcemap: 'inline',
      ...customConfig // Позволяем пользователю переопределить конфиг (например, добавить плагины)
    });

    // 2. Запускаем сборку
    const result = await this.esbuildContext.rebuild();

    // 3. Выполняем код тестов, которые esbuild собрал в память
    result.outputFiles?.forEach(file => {
      const testCode = file.text;
      
      // Выполняем код. В процессе выполнения файлы вызовут вашу функцию test()
      // и наполнят глобальный массив `tests`
      new Function('require', 'module', 'exports', '__dirname', testCode)(
        require, { exports: {} }, {}, path.dirname(file.path)
      );
    });

    // 4. Запускаем ваш реактивный движок тестов (проверка таймаутов, событий)
    run();

    // 5. Поднимаем ваш HTTP сервер и отдаем HTML
    this.startServer();
  }

  private startServer() {
    const htmlTemplate = fs.readFileSync(path.resolve(__dirname, './testViewer.html'), 'utf-8');
    
    const server = http.createServer((req, res) => {
      // Подставляем результаты тестов, которые собрал метод run() в testInfo
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end(htmlTemplate.replace(/'@content'/g, JSON.stringify(testInfo)));
      
      req.on('end', () => {
        setTimeout(() => {
          server.closeAllConnections();
          server.close();
        }, 1000);
      });
    });

    const listen = (p: number) => {
      server.listen(p, () => exec(`start chrome http://localhost:${p}`));
    };

    server.on('error', (err: any) => {
      if (/address already in use/.test(err.message)) {
        this.port++;
        listen(this.port);
      }
    });

    listen(this.port);
  }
}


















const customCodePlugin = (userTransformFunc) => ({
  name: 'user-custom-code-transformer',
  setup(build) {
    // Перехватываем чтение файлов тестов
    build.onLoad({ filter: /\.test\.(ts|js)$/ }, async (args) => {
      const sourceCode = await fs.promises.readFile(args.path, 'utf8');
      
      // Вызываем функцию разработчика
      const transformedCode = await userTransformFunc(args.path, sourceCode);
      
      return {
        contents: transformedCode,
        loader: 'ts', // или 'js', говорим esbuild как это парсить дальше
      };
    });
  },
});


















const customPathPlugin = (userPathFunc) => ({
  name: 'user-custom-path-transformer',
  setup(build) {
    build.onResolve({ filter: /\.test\.(ts|js)$/ }, async (args) => {
      // Разработчик берет исходный путь, где-то у себя билдит 
      // и отдает нам путь к уже скомпилированному временному файлу
      const compiledFilePath = await userPathFunc(args.path);
      
      return {
        path: compiledFilePath, // esbuild пойдет читать уже этот готовый файл
      };
    });
  },
});













async function configureAndRun(config: {
  testFiles: string[],
  transformer?: {
    type: 'code' | 'path' | 'bundle',
    exec: Function
  }
}) {
  const plugins = [];

  if (config.transformer?.type === 'code') {
    plugins.push(customCodePlugin(config.transformer.exec));
  } else if (config.transformer?.type === 'path') {
    plugins.push(customPathPlugin(config.transformer.exec));
  }

  const ctx = await esbuild.context({
    entryPoints: config.testFiles,
    bundle: true,
    write: false, // для нас всегда в память
    plugins: plugins,
    // ... остальные дефолтные настройки
  });

  const result = await ctx.rebuild();
  // Дальше запуск тестов в VM...
}






