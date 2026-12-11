/**
 * Real build script for MyShift NFS-e extension content script.
 * Uses esbuild (see esbuild.config.js) to produce a single IIFE bundle.
 */
const { build } = require('./esbuild.config.js');

build().catch((err) => {
  console.error('Erro ao gerar bundle:', err && err.message ? err.message : err);
  process.exit(1);
});
