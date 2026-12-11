const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");

test("content.js não chama garantirConfiguracaoFiscal inexistente", () => {
  const src = fs.readFileSync("mywebshift-nfse-extension/content.js", "utf8");
  assert.equal(src.includes("garantirConfiguracaoFiscal"), false);
  assert.match(src, /obterConfiguracaoFiscal\(\)/);
  assert.match(src, /obter-configuracao-fiscal/);
});

test("content.js valida config mínima antes de preencher", () => {
  const src = fs.readFileSync("mywebshift-nfse-extension/content.js", "utf8");
  assert.match(src, /validarConfiguracaoFiscalMinima/);
  assert.match(src, /Configuração fiscal incompleta|Configuração fiscal não disponível/);
});

test("ui.js registra listener de auth apenas após Firebase inicializado e expõe sincronização", () => {
  const src = fs.readFileSync("src/fiscal/ui.js", "utf8");
  assert.match(src, /firebase\.apps && global\.firebase\.apps\.length > 0/);
  assert.match(src, /sincronizarAutenticacao/);
  assert.match(src, /MWS_FISCAL_CONFIG_REQUEST/);
  assert.match(src, /MWS_FISCAL_CONFIG_RESPONSE/);
  assert.match(src, /event\.source !== global/);
  assert.match(src, /event\.origin !== origemEsperada/);
});

test("ui.js usa uid autenticado e não retorna config sem chave salva", () => {
  const src = fs.readFileSync("src/fiscal/ui.js", "utf8");
  assert.match(src, /obterUidAutenticado/);
  assert.match(src, /mywebshift:fiscal:config:/);
  assert.match(src, /configSalva = !!global\.localStorage\.getItem\(chave\)/);
  assert.match(src, /Configuração fiscal não encontrada no MyShift/);
});

test("popup não depende de window.myShiftFiscalConfig", () => {
  const src = fs.readFileSync("mywebshift-nfse-extension/popup.js", "utf8");
  assert.equal(src.includes("myShiftFiscalConfig"), false);
  assert.match(src, /chrome\.tabs\.sendMessage/);
});

test("manifest inclui ponte MyShift apenas para origens conhecidas", () => {
  const manifest = JSON.parse(fs.readFileSync("mywebshift-nfse-extension/manifest.json", "utf8"));
  const matches = manifest.content_scripts.flatMap((cs) => cs.matches || []);
  assert.ok(matches.includes("https://www.myshift.com.br/*"));
  assert.ok(matches.includes("https://mywebshift.web.app/*"));
  assert.ok(matches.includes("https://mywebshift.firebaseapp.com/*"));
  assert.ok(!matches.includes("https://myshift.com.br/*")); // sem evidência de uso
  assert.ok(!matches.includes("<all_urls>"));
  assert.ok(!matches.includes("https://*/*"));
});
