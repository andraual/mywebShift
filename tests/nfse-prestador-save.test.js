'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { criarDocumentoFake } = require('./helpers/fake-dom');

const RAIZ = path.join(__dirname, '..');
const CHAVE = 'mywebshift:fiscal:config:local';

function montarArmazenamento() {
    const dados = new Map();
    return {
        dados,
        getItem: function (chave) { return dados.has(chave) ? dados.get(chave) : null; },
        setItem: function (chave, valor) { dados.set(chave, String(valor)); },
        removeItem: function (chave) { dados.delete(chave); }
    };
}

function prepararUi() {
    const dom = criarDocumentoFake();
    const armazenamento = montarArmazenamento();
    global.document = dom;
    global.window = globalThis;
    global.localStorage = armazenamento;
    if (!global.addEventListener) global.addEventListener = function () {};
    delete global.firebase;

    [
        'src/fiscal/catalog.js',
        'src/fiscal/config.js',
        'src/fiscal/validators.js',
        'src/fiscal/ui.js'
    ].forEach(function (arquivo) {
        const caminho = path.join(RAIZ, arquivo);
        delete require.cache[require.resolve(caminho)];
        require(caminho);
    });

    const preencher = function (id, valor) {
        dom.getElementById(id).value = valor;
    };
    preencher('fiscalCnpj', '11222333000181');
    preencher('fiscalIm', '123456');
    preencher('fiscalRazaoSocial', 'Clínica Exemplo Ltda');
    preencher('fiscalNomeFantasia', 'Clínica Exemplo');
    preencher('fiscalEmail', 'fiscal@exemplo.com.br');
    preencher('fiscalTelefone', '11999999999');
    preencher('fiscalLogradouro', 'Rua Exemplo');
    preencher('fiscalNumero', '100');
    preencher('fiscalComplemento', 'Sala 1');
    preencher('fiscalBairro', 'Centro');
    preencher('fiscalMunicipio', '3550308');
    preencher('fiscalUf', 'SP');
    preencher('fiscalCep', '01001000');

    // O cadastro do prestador não exige os parâmetros de serviço/emissão.
    preencher('fiscalAliquota', '');
    preencher('fiscalCTribNac', '');
    preencher('fiscalCTribMun', '');
    preencher('fiscalCNBS', '');
    preencher('fiscalCIndOp', '');
    preencher('fiscalCClassTrib', '');
    preencher('fiscalDescricaoServico', '');
    preencher('fiscalOpSimpNac', '');
    preencher('fiscalRegApTribSN', '');
    preencher('fiscalRegEspTrib', '');

    return { dom, armazenamento, ui: global.FiscalUI };
}

test('salvar prestador não exige alíquota, códigos ou parâmetros de serviço', () => {
    const ambiente = prepararUi();
    const salvo = ambiente.ui.salvar();

    assert.ok(salvo, 'Dados cadastrais válidos devem ser salvos');
    assert.match(ambiente.dom.getElementById('fiscalResultado').textContent, /salvos neste navegador/i);
    const persistido = JSON.parse(ambiente.armazenamento.getItem(CHAVE));
    assert.equal(persistido.prestador.cnpj, '11222333000181');
    assert.equal(persistido.prestador.razaoSocial, 'Clínica Exemplo Ltda');
    assert.equal(persistido.prestador.endereco.codigoMunicipio, '3550308');
    assert.equal(persistido.servico.aliquota, '');
    assert.equal(persistido.servico.cTribNac, '');
    assert.equal(persistido.servico.cNBS, '');
    assert.equal(persistido.servico.cIndOp, '');
    assert.equal(persistido.servico.cClassTrib, '');
});

test('salvar prestador ainda bloqueia dados cadastrais inválidos', () => {
    const ambiente = prepararUi();
    assert.ok(ambiente.ui.salvar());
    const anterior = ambiente.armazenamento.getItem(CHAVE);

    ambiente.dom.getElementById('fiscalCnpj').value = '11.111.111/1111-11';
    const salvo = ambiente.ui.salvar();

    assert.equal(salvo, null);
    assert.equal(ambiente.armazenamento.getItem(CHAVE), anterior);
    assert.match(ambiente.dom.getElementById('fiscalResultado').textContent, /CNPJ do prestador inválido/i);
});
