const test = require("node:test");
const assert = require("node:assert/strict");

const validators = require("../mywebshift-nfse-extension/nfse/validators.js");

test("formatarTelefone formata telefone com 10 dígitos (DDD + 8)", () => {
  assert.equal(validators.formatarTelefone("1134567890"), "(11) 3456-7890");
  assert.equal(validators.formatarTelefone("(11) 3456-7890"), "(11) 3456-7890");
});

test("formatarTelefone formata telefone com 11 dígitos (DDD + 9)", () => {
  assert.equal(validators.formatarTelefone("11987654321"), "(11) 98765-4321");
  assert.equal(validators.formatarTelefone("(11) 98765-4321"), "(11) 98765-4321");
});

test("formatarTelefone retorna vazio para entrada inválida ou vazia", () => {
  assert.equal(validators.formatarTelefone(""), "");
  assert.equal(validators.formatarTelefone(null), "");
  assert.equal(validators.formatarTelefone(undefined), "");
  assert.equal(validators.formatarTelefone("123"), "");
});

test("formatadores do Emissor não inventam zeros para documentos incompletos", () => {
  assert.equal(validators.formatarCNPJParaEmissor("11.222.333/0001-81"), "11222333000181");
  assert.equal(validators.formatarCNPJParaEmissor("123"), "");
  assert.equal(validators.formatarCNPJParaEmissor(""), "");
  assert.equal(validators.formatarCPFParaEmissor("529.982.247-25"), "52998224725");
  assert.equal(validators.formatarCPFParaEmissor("123"), "");
  assert.equal(validators.formatarCodigoIbgeParaEmissor("3550308"), "3550308");
  assert.equal(validators.formatarCodigoIbgeParaEmissor("355"), "");
});
