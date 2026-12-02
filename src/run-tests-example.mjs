import * as esbuild from 'esbuild';
import { runTestSuite } from 'sprut-testing';

await runTestSuite({
  rootDir: './src', // найдёт все *.test.ts (или передай files: ['./src/state.test.ts'])
  buildFile: async (filePath) => {
    const res = await esbuild.build({
      entryPoints: [filePath],
      bundle: true,
      write: false,
      platform: 'node',
      format: 'cjs',
    });
    return res.outputFiles[0].text;
  },
  onComplete: (reports) => {
    for (const r of reports) {
      console.log(
        `${r.result ? '✅' : '❌'} [${r.testIndex}] (${r.fileName}) ${r.testName}`
      );
    }
  },
});
