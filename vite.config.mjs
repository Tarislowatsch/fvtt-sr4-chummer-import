import { defineConfig, loadEnv } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(root, 'dist');

/**
 * @param {string} src
 * @param {string} dest
 * @param {Array<{ path: string, code: string }>} [failures]
 * @returns {void}
 */
function copyDir(src, dest, failures) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath, failures);
      continue;
    }
    try {
      fs.copyFileSync(srcPath, destPath);
    } catch (err) {
      if (!failures) throw err;
      failures.push({ path: srcPath, code: err.code });
    }
  }
}

/**
 * @param {string} dest
 * @param {string} src
 * @param {Array<{ path: string, code: string }>} failures
 * @returns {void}
 */
function removeStale(dest, src, failures) {
  if (!fs.existsSync(dest)) return;
  for (const entry of fs.readdirSync(dest, { withFileTypes: true })) {
    const destPath = path.join(dest, entry.name);
    const srcPath = path.join(src, entry.name);
    if (entry.isDirectory() && fs.existsSync(srcPath)) {
      removeStale(destPath, srcPath, failures);
      continue;
    }
    if (fs.existsSync(srcPath)) continue;
    try {
      fs.rmSync(destPath, { recursive: true, force: true });
    } catch (err) {
      failures.push({ path: destPath, code: err.code });
    }
  }
}

/**
 * @returns {import('vite').Plugin}
 */
function copyStaticPlugin() {
  return {
    name: 'copy-static',
    closeBundle() {
      copyDir(path.join(root, 'lang'), path.join(outDir, 'lang'));
      copyDir(path.join(root, 'templates'), path.join(outDir, 'templates'));
      copyDir(path.join(root, 'styles'), path.join(outDir, 'styles'));
      fs.copyFileSync(
        path.join(root, 'module.json'),
        path.join(outDir, 'module.json')
      );
    },
  };
}

/**
 * @param {string | undefined} modulesDir
 * @returns {import('vite').Plugin | null}
 */
function foundryDeployPlugin(modulesDir) {
  if (!modulesDir) return null;
  return {
    name: 'foundry-deploy',
    closeBundle() {
      const failures = [];
      const target = path.join(modulesDir, 'sr4-chummer-import');
      copyDir(outDir, target, failures);
      removeStale(target, outDir, failures);
      if (failures.length === 0) {
        console.log('[foundry-deploy] deployed to Foundry');
        return;
      }
      console.warn(
        `[foundry-deploy] deployed with ${failures.length} skipped file(s) — Foundry is probably running:`
      );
      for (const failure of failures) {
        console.warn(`  ${failure.code}: ${failure.path}`);
      }
    },
  };
}

export const aliases = {
  '@module': path.join(root, 'src'),
  '@importer': path.join(root, 'src/importer'),
  '@ui': path.join(root, 'src/ui'),
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, '');
  return {
    build: {
      outDir,
      emptyOutDir: true,
      sourcemap: true,
      rolldownOptions: {
        input: { main: path.join(root, 'src/index.js') },
        output: { entryFileNames: 'sr4-chummer-import.js' },
      },
    },
    resolve: { alias: aliases },
    plugins: [
      copyStaticPlugin(),
      foundryDeployPlugin(env.FOUNDRY_MODULES_PATH),
    ],
  };
});
