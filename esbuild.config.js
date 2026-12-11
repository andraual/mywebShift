/** esbuild configuration for MyShift NFS-e extension content script bundle */
const esbuild = require('esbuild');

const config = {
  entryPoints: ['mywebshift-nfse-extension/content.js'],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  outfile: 'mywebshift-nfse-extension/content.bundle.js',
  sourcemap: false,
  minify: false,
  charset: 'utf8',
  target: ['chrome109', 'firefox109'],
  legalComments: 'none',
  logLevel: 'info',
};

async function build() {
  await esbuild.build(config);
  console.log('Bundle gerado com sucesso: mywebshift-nfse-extension/content.bundle.js');
}

if (require.main === module) {
  build().catch((err) => {
    console.error('Erro ao gerar bundle:', err && err.message ? err.message : err);
    process.exit(1);
  });
}

module.exports = { config, build };
