'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const BRIDGE_PATH = path.join(__dirname, '..', 'src', 'nfse', 'extension-bridge.js');
const SERVICE_WORKER_PATH = path.join(__dirname, '..', 'mywebshift-nfse-extension', 'service-worker.js');

function criarJanela() {
    const listeners = {};
    const janela = {
        location: { origin: 'https://mywebshift.web.app' },
        enviadas: [],
        addEventListener: function (tipo, funcao) {
            if (!listeners[tipo]) listeners[tipo] = [];
            listeners[tipo].push(funcao);
        },
        removeEventListener: function (tipo, funcao) {
            listeners[tipo] = (listeners[tipo] || []).filter(function (item) { return item !== funcao; });
        },
        postMessage: function (mensagem, origem) {
            janela.enviadas.push({ mensagem: mensagem, origem: origem });
        },
        despachar: function (evento) {
            (listeners.message || []).slice().forEach(function (funcao) { funcao(evento); });
        }
    };
    return janela;
}

function envelopeValido() {
    return {
        versao: 1,
        competencia: '2026-12',
        prestador: { documento: '11222333000181', nome: 'Clínica Exemplo' },
        tomador: { documento: '11222333000181', nome: 'Hospital Central' },
        servico: { cTribNac: '040101' },
        valores: { servicoCentavos: 120000 },
        bloqueioEmissaoReal: true
    };
}

function carregarPonte(janela) {
    global.window = janela;
    delete global.NfseExtensionBridge;
    delete require.cache[require.resolve(BRIDGE_PATH)];
    return require(BRIDGE_PATH);
}

test('ponte da página envia MWS_NFSE_EMISSION_REQUEST e resolve a resposta da extensão', async () => {
    const janela = criarJanela();
    const ponte = carregarPonte(janela);
    const promessa = ponte.prepararEmissao(envelopeValido(), { timeoutMs: 500 });

    assert.equal(janela.enviadas.length, 1);
    const requisicao = janela.enviadas[0].mensagem;
    assert.equal(requisicao.type, 'MWS_NFSE_EMISSION_REQUEST');
    assert.equal(requisicao.dados.competencia, '2026-12');
    assert.equal(requisicao.dados.bloqueioEmissaoReal, true);

    janela.despachar({
        source: janela,
        origin: 'https://mywebshift.web.app',
        data: {
            type: 'MWS_NFSE_EMISSION_RESPONSE',
            requestId: requisicao.requestId,
            ok: true,
            status: 'aguardando_emissor'
        }
    });

    const resposta = await promessa;
    assert.equal(resposta.ok, true);
    assert.equal(resposta.status, 'aguardando_emissor');
});

test('ponte rejeita envelope sem bloqueio de emissão real', async () => {
    const janela = criarJanela();
    const ponte = carregarPonte(janela);
    const dados = envelopeValido();
    dados.bloqueioEmissaoReal = false;

    await assert.rejects(ponte.prepararEmissao(dados), function (erro) {
        return erro.codigo === 'emissao_nao_bloqueada';
    });
    assert.equal(janela.enviadas.length, 0);
});

test('ponte informa extensão indisponível quando não há resposta', async () => {
    const janela = criarJanela();
    const ponte = carregarPonte(janela);

    await assert.rejects(
        ponte.prepararEmissao(envelopeValido(), { timeoutMs: 10 }),
        function (erro) { return erro.codigo === 'extensao_indisponivel'; }
    );
});

test('service worker valida o envelope e aceita apenas URLs https do Emissor', function () {
    delete global.chrome;
    delete require.cache[require.resolve(SERVICE_WORKER_PATH)];
    const sw = require(SERVICE_WORKER_PATH);

    assert.equal(sw.validarDadosEmissao(envelopeValido()).ok, true);
    assert.equal(sw.validarDadosEmissao(Object.assign(envelopeValido(), { bloqueioEmissaoReal: false })).ok, false);
    assert.equal(sw.validarDadosEmissao(Object.assign(envelopeValido(), { tomador: {} })).ok, false);
    assert.equal(sw.validarDadosEmissao(Object.assign(envelopeValido(), { competencia: '' })).ok, false);

    assert.equal(sw.ehUrlEmissor('https://www.nfse.gov.br/emissor/'), true);
    assert.equal(sw.ehUrlEmissor('https://sefin.nfse.gov.br/emissor/'), true);
    assert.equal(sw.ehUrlEmissor('https://producaorestrita.nfse.gov.br/emissor/'), true);
    assert.equal(sw.ehUrlEmissor('http://www.nfse.gov.br/emissor/'), false);
    assert.equal(sw.ehUrlEmissor('https://nfse.gov.br.evil.test/'), false);
});

function instalarChromeFake(opcoes) {
    const o = opcoes || {};
    const armazenamento = {};
    global.chrome = {
        runtime: { id: 'extensao-teste', lastError: null },
        tabs: {
            query: function (filtro, callback) { callback(o.abas || []); },
            sendMessage: function (abaId, mensagem, callback) {
                if (o.semContentScript) {
                    global.chrome.runtime.lastError = { message: 'Could not establish connection. Receiving end does not exist.' };
                    callback();
                    global.chrome.runtime.lastError = null;
                    return;
                }
                callback(o.resposta || { ok: true, status: 'concluido', preenchidos: ['cnpj'] });
            }
        },
        storage: {
            local: {
                set: function (dados, callback) {
                    Object.assign(armazenamento, dados);
                    if (callback) callback();
                },
                get: function (chaves, callback) {
                    const resultado = {};
                    (chaves || []).forEach(function (chave) { resultado[chave] = armazenamento[chave]; });
                    callback(resultado);
                }
            }
        }
    };
    return armazenamento;
}

test('service worker armazena a emissão pendente e preenche a aba do Emissor quando disponível', async function () {
    instalarChromeFake({ abas: [{ id: 7, url: 'https://www.nfse.gov.br/emissor/' }] });
    delete require.cache[require.resolve(SERVICE_WORKER_PATH)];
    const sw = require(SERVICE_WORKER_PATH);

    const resultado = await sw.prepararEmissao(envelopeValido(), 'req-1');
    assert.equal(resultado.ok, true);
    assert.equal(resultado.status, 'preenchido');
    assert.equal(resultado.preenchidos[0], 'cnpj');
    assert.ok(global.chrome.storage);
});

test('service worker guarda os dados quando o Emissor ainda não está aberto', async function () {
    instalarChromeFake({ abas: [{ id: 1, url: 'https://mywebshift.web.app/' }] });
    delete require.cache[require.resolve(SERVICE_WORKER_PATH)];
    const sw = require(SERVICE_WORKER_PATH);

    const resultado = await sw.prepararEmissao(envelopeValido(), 'req-2');
    assert.equal(resultado.ok, true);
    assert.equal(resultado.status, 'aguardando_emissor');
    assert.equal(resultado.pendente, true);
});
