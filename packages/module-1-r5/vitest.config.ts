import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// R1 (v0.11.4): `compromise` resolves to the vendored bundle, not the
// npm package, so the suite runs in a clean clone with no registry
// access. The vendored file is byte-identical to the locked npm build
// (compromise 14.14.4, SHA-256 104c3a47e772d3d40b672f7935114b1b71fbce7a0a4a90cb76e29b164e49ba2a,
// 351,120 bytes) — results are unchanged. package.json keeps the
// dependency as the source of truth for the version.
const HERE = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      compromise: path.resolve(HERE, '../../vendor/compromise-14.14.4.js'),
    },
  },
});
