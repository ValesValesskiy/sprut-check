import { exec } from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import * as path from 'path';
import { fileURLToPath } from 'url';

export interface ViewerOptions {
  port?: number;
  openBrowser?: boolean;
  viewerTemplatePath?: string;
  viewerTemplateCode?: string;
  saveHtmlResultTo?: string | boolean;
  saveJsonResultTo?: string | boolean;
}

function getDefaultViewerHtmlPath(): string {
  const currentDir =
    typeof __dirname !== 'undefined'
      ? __dirname
      : path.dirname(fileURLToPath(import.meta.url));

  return path.resolve(currentDir, './testViewer.html');
}

let emptyVariantCount = 0;

function resolveOutputPath(
  target: string | true,
  variant: string,
  ext: 'html' | 'json'
): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const suffix = variant ? variant : `empty-variant-${emptyVariantCount++}`;
  const autoName = `sprut-check-${stamp}-${suffix}.${ext}`;

  if (target === true) {
    return path.resolve(process.cwd(), 'sprut-check-reports', autoName);
  }

  const resolved = path.resolve(process.cwd(), target);
  if (!path.extname(resolved)) {
    return path.join(resolved, autoName);
  }
  return resolved;
}

export function webContent(
  tests: unknown[],
  options: ViewerOptions = {}
): void {
  const {
    port: initialPort = 3001,
    openBrowser = true,
    saveHtmlResultTo,
    saveJsonResultTo,
    viewerTemplateCode,
    viewerTemplatePath,
  } = options;

  const serialized = JSON.stringify(tests);

  if (saveJsonResultTo) {
    const jsonOut = resolveOutputPath(saveJsonResultTo, '', 'json');

    fs.mkdirSync(path.dirname(jsonOut), { recursive: true });
    fs.writeFileSync(jsonOut, serialized, 'utf8');
  }

  const htmlPath = viewerTemplatePath
    ? path.resolve(process.cwd(), viewerTemplatePath)
    : getDefaultViewerHtmlPath();

  const testView: string[] = [];

  if (openBrowser || saveHtmlResultTo) {
    if (!fs.existsSync(htmlPath)) {
      throw new Error(`[sprut-check] Не найден шаблон отчёта: ${htmlPath}`);
    } else {
      testView.push(fs.readFileSync(htmlPath, 'utf8'));
    }

    if (viewerTemplateCode) {
      testView.push(viewerTemplateCode);
    }
  }
  // Коллбэк-функция в replace защищает от спецсимволов ($&, $') внутри стектрейсов и строк
  const finalHtml = testView.map((template) =>
    template.replace(/'@content'/g, () => serialized)
  );

  if (saveHtmlResultTo) {
    const htmlOutDir = resolveOutputPath(saveHtmlResultTo, '', 'html');

    fs.mkdirSync(path.dirname(htmlOutDir), { recursive: true });

    for (let view in finalHtml) {
      const htmlOut = resolveOutputPath(
        saveHtmlResultTo,
        view.toString(),
        'html'
      );

      fs.writeFileSync(htmlOut, finalHtml[view], 'utf8');
    }
  }

  if (!openBrowser) {
    return;
  }

  let resCount = 0;

  const server = http.createServer((req, res) => {
    const idx = Number((req.url ?? '/0').substring(1));
    const targetView = !Number.isNaN(idx) ? finalHtml[idx] : undefined;

    if (!targetView) {
      res.statusCode = 404;
      res.end();
      return;
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(targetView);
    resCount++;

    req.on('end', () => {
      setTimeout(() => {
        if (resCount >= finalHtml.length) {
          server.closeAllConnections();
          server.close();
        }
      }, 1000);
    });
  });

  let port = initialPort;

  const startListen = (p: number) => {
    server.listen(p, () => {
      if (openBrowser) {
        for (let view in finalHtml) {
          const url = `http://localhost:${p}/${view}`;
          const cmd =
            process.platform === 'win32'
              ? `start "" ${url}`
              : process.platform === 'darwin'
                ? `open ${url}`
                : `xdg-open ${url}`;
          exec(cmd);
        }
      }
    });
  };

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (
      err.code === 'EADDRINUSE' ||
      /address already in use/.test(err.message)
    ) {
      port++;
      startListen(port);
    } else {
      console.error('[sprut-testing] Ошибка сервера отчётов:', err);
    }
  });

  startListen(port);
}
