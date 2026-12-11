const test = require("node:test");
const assert = require("node:assert/strict");

const communication = require("../mywebshift-nfse-extension/communication.js");
const serviceWorker = require("../mywebshift-nfse-extension/service-worker.js");
const validators = require("../mywebshift-nfse-extension/nfse/validators.js");

test("communication exports mantém API reutilizável", () => {
  assert.equal(typeof communication.sendToMyShift, "function");
  assert.equal(typeof communication.receiveFromMyShift, "function");
  assert.equal(typeof communication.obterConfiguracaoFiscal, "function");
  assert.equal(typeof communication.postMessageSafe, "function");
  assert.equal(typeof communication.postMessageSafe2, "function");
  assert.ok(communication.MessageTypes);
  assert.ok(communication.CommunicationContracts);
});

test("obterConfiguracaoFiscal retorna null quando não há config salva (não fabrica padrão)", async () => {
  const originalChrome = global.chrome;
  const originalWindow = global.window;
  // simula ambiente sem storage/config
  global.chrome = { storage: { local: { get: async () => ({}) } } };
  global.window = { localStorage: { getItem: () => null } };
  try {
    const cfg = await communication.obterConfiguracaoFiscal();
    assert.equal(cfg, null);
  } finally {
    global.chrome = originalChrome;
    global.window = originalWindow;
  }
});

test("obterConfiguracaoFiscal retorna config salva quando existe (sem defaults inventados)", async () => {
  const originalChrome = global.chrome;
  const originalWindow = global.window;
  const salva = { prestador: { cnpj: "12345678000199", razaoSocial: "Clinica X" }, servico: { cTribNac: "040101" } };
  global.chrome = { storage: { local: { get: async (k) => ({ [k]: JSON.stringify(salva) }) } } };
  global.window = { localStorage: { getItem: () => null } };
  try {
    const cfg = await communication.obterConfiguracaoFiscal();
    assert.deepEqual(cfg, salva);
    assert.equal(cfg.prestador.endereco, undefined); // não inventa endereço
  } finally {
    global.chrome = originalChrome;
    global.window = originalWindow;
  }
});

test("service worker restringe origens MyShift permitidas", () => {
  assert.equal(serviceWorker.ehOrigemMyShift("https://www.myshift.com.br/"), true);
  assert.equal(serviceWorker.ehOrigemMyShift("https://www.myshift.com.br/#fiscal"), true);
  assert.equal(serviceWorker.ehOrigemMyShift("https://mywebshift.web.app/"), true);
  assert.equal(serviceWorker.ehOrigemMyShift("https://mywebshift.web.app/fiscal"), true);
  assert.equal(serviceWorker.ehOrigemMyShift("https://mywebshift.firebaseapp.com/"), true);
  // sem www não incluído (não há evidência de uso; evitar ampliar superfície)
  assert.equal(serviceWorker.ehOrigemMyShift("https://myshift.com.br/"), false);
  assert.equal(serviceWorker.ehOrigemMyShift("https://evil.example.com/https://mywebshift.web.app/"), false);
  assert.equal(serviceWorker.ehOrigemMyShift("https://nfse.gov.br/"), false);
  assert.equal(serviceWorker.ehOrigemMyShift(""), false);
});

test("validarConfiguracaoFiscalMinima rejeita config inexistente", () => {
  const r = validators.validarConfiguracaoFiscalMinima(null);
  assert.equal(r.valido, false);
  assert.match(r.erro, /ausente|incompleta/i);
});

test("validarConfiguracaoFiscalMinima rejeita config incompleta sem inventar defaults", () => {
  const r = validators.validarConfiguracaoFiscalMinima({
    prestador: { cnpj: "", razaoSocial: "", endereco: { codigoMunicipio: "" } },
    servico: { cTribNac: "", cNBS: "" }
  });
  assert.equal(r.valido, false);
  assert.ok(Array.isArray(r.faltantes));
  assert.ok(r.faltantes.includes("CNPJ do prestador"));
  assert.ok(r.faltantes.includes("Razão social"));
});

test("validarConfiguracaoFiscalMinima aceita config mínima preenchida", () => {
  const r = validators.validarConfiguracaoFiscalMinima({
    prestador: { cnpj: "12.345.678/0001-99", razaoSocial: "Clinica X", endereco: { codigoMunicipio: "3550308" } },
    servico: { cTribNac: "040101", cNBS: "123012200" }
  });
  assert.equal(r.valido, true);
});
