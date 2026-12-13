'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { criarDocumentoFake } = require('./helpers/fake-dom');

const UI_PATH = path.join(__dirname, '..', 'src/nfse/ui.js');

function diferido() {
    let resolver;
    let rejeitar;
    const promise = new Promise(function (resolve, reject) {
        resolver = resolve;
        rejeitar = reject;
    });
    return { promise, resolve: resolver, reject: rejeitar };
}

async function aguardar() {
    for (let i = 0; i < 8; i += 1) {
        await new Promise((resolve) => setImmediate(resolve));
    }
}

function criarGrupo() {
    return {
        chave: 'id:unidade-1|2026-12',
        competencia: '2026-12',
        unidadeChave: 'id:unidade-1',
        unidadeId: 'unidade-1',
        unidadeNome: 'Hospital Central',
        local: 'Hospital Central',
        valorCentavos: 120000,
        horas: 12,
        quantidadePlantoes: 1,
        origemCanonica: '2026-12|id:unidade-1|p1:2026-12-02:12:120000',
        tomador: {
            documento: '11222333000181',
            nome: 'Hospital Central Ltda',
            email: 'fiscal@central.test'
        },
        avisos: []
    };
}

function criarConfig(ambiente) {
    return {
        versao: 1,
        ambiente: ambiente || 'homologacao',
        serie: '1',
        proximoNumeroDps: 1,
        prestador: {
            tipoInscricao: 'CNPJ',
            cnpj: '11222333000181',
            im: '123',
            razaoSocial: 'Clínica Exemplo',
            nomeFantasia: 'Clínica Exemplo'
        },
        servico: {
            cTribNac: '040101',
            cTribMun: '001',
            cNBS: '123012200',
            cIndOp: '100301',
            cClassTrib: '000001',
            descricao: 'Serviços médicos'
        }
    };
}

function criarAmbiente() {
    const dom = criarDocumentoFake();
    const grupo = criarGrupo();
    const configA = criarConfig('homologacao');
    const configB = criarConfig('producao');
    const ambiente = {
        dom,
        grupo,
        configA,
        configB,
        estado: { configAtual: configA },
        salvas: []
    };

    ambiente.client = {
        URL_PADRAO: 'http://127.0.0.1:8765',
        obterBaseUrl() { return this.URL_PADRAO; },
        configurar() {},
        saude: async function () { return { ok: true }; },
        analisarPdf: async function () {
            return {
                ok: true,
                valorCentavos: grupo.valorCentavos,
                tomadorDocumento: grupo.tomador.documento,
                competencia: grupo.competencia,
                metodo: 'texto',
                confianca: 0.98,
                hashSha256: 'hash-pdf',
                nomeArquivo: 'nota.pdf',
                candidatos: [],
                avisos: []
            };
        },
        preencherDps: async function () {
            return { ok: true, preenchidos: ['padrao'], naoEncontrados: [], falhas: [] };
        },
        verificarPreenchimento: async function () {
            return { ok: true, campos: [] };
        },
        capturarPreenchimento: async function () {
            return { imagemBase64: 'captura-padrao', mimeType: 'image/png' };
        }
    };

    ambiente.store = {
        criarId: async function () { return 'nfse_teste'; },
        montarRegistro: function (uid, grupoRegistro, extras) {
            return Object.assign({ uid: uid, grupo: grupoRegistro }, extras || {});
        },
        salvarRascunho: async function (db, uid, registro) {
            ambiente.salvas.push(registro);
            return registro;
        },
        listar: async function () { return []; },
        statusLabel: function (status) { return status; }
    };

    global.NfseMoney = {
        iguais: function (a, b) { return Number(a) === Number(b); },
        formatarBR: function (valor) { return String(valor); },
        formatarDocumento: function (valor) { return String(valor); },
        mascararDocumento: function (valor) { return String(valor); }
    };
    global.NfseBilling = {
        agruparFaturamento: function () { return [grupo]; },
        competenciasDosGrupos: function () { return [grupo.competencia]; },
        gruposDaCompetencia: function () { return [grupo]; },
        buscarGrupo: function (grupos, chave) {
            return grupos.find(function (item) { return item.chave === chave; }) || null;
        }
    };
    global.NfsePayload = {
        validar: function () { return { valido: true, erros: [], avisos: [] }; },
        montarPreview: function () {
            return { valido: true, xml: '<DPS>teste</DPS>', erros: [], avisos: [] };
        },
        montarPayloadAgente: function () { return { versao: 'payload-teste' }; }
    };
    global.NfseEmissionStore = ambiente.store;
    global.NfseAgentClient = ambiente.client;
    global.FiscalConfig = {
        carregar: function () { return ambiente.estado.configAtual; }
    };
    global.FiscalValidators = {};
    global.Utils = {
        escaparHtml: function (valor) { return String(valor == null ? '' : valor); }
    };
    global.firebase = {
        auth: function () {
            return {
                currentUser: { uid: 'uid-teste' },
                onAuthStateChanged: function () {}
            };
        },
        firestore: function () {
            return {
                collection: function (nome) {
                    if (nome === 'users') {
                        return {
                            doc: function () {
                                return {
                                    collection: function () {
                                        return { get: async function () { return { docs: [] }; } };
                                    }
                                };
                            }
                        };
                    }
                    return {
                        where: function () {
                            return { get: async function () { return { docs: [] }; } };
                        }
                    };
                },
                FieldValue: {
                    serverTimestamp: function () { return { __timestamp: true }; }
                }
            };
        }
    };

    global.document = dom;
    global.window = globalThis;
    delete global.NfseUI;
    delete require.cache[require.resolve(UI_PATH)];
    require(UI_PATH);
    ambiente.api = global.NfseUI;
    return ambiente;
}

async function carregarAmbiente(ambiente) {
    await ambiente.api.carregar();
    return ambiente;
}

async function prepararConferencia(ambiente) {
    const pdf = ambiente.dom.getElementById('nfsePdf');
    pdf.files = [{ name: 'nota.pdf', size: 10 }];
    ambiente.dom.getElementById('nfseAnalisarPdf').click();
    await aguardar();
    assert.equal(ambiente.api.gerarPrevia(), true);
    return ambiente;
}

async function prepararPreenchimento(ambiente) {
    ambiente.client.preencherDps = async function () {
        return { ok: true, preenchidos: ['inicial'], naoEncontrados: [], falhas: [] };
    };
    ambiente.dom.getElementById('nfsePreencher').click();
    await aguardar();
    assert.equal(ambiente.salvas.length, 1);
    return ambiente;
}

test('atualizarConfiguracao limpa captura, mensagens e derivados', async () => {
    const ambiente = await carregarAmbiente(criarAmbiente());
    await prepararConferencia(ambiente);
    await prepararPreenchimento(ambiente);

    ambiente.dom.getElementById('nfseCapturar').click();
    await aguardar();
    assert.match(ambiente.dom.getElementById('nfseCaptura').src, /^data:image\/png;base64,/);
    assert.equal(ambiente.dom.getElementById('nfseCapturaWrap').style.display, 'block');
    assert.match(ambiente.dom.getElementById('nfseMensagens').textContent, /Captura gerada/);

    ambiente.estado.configAtual = ambiente.configB;
    ambiente.api.atualizarConfiguracao();

    assert.equal(ambiente.dom.getElementById('nfseCaptura').src, '');
    assert.equal(ambiente.dom.getElementById('nfseCapturaWrap').style.display, 'none');
    assert.equal(ambiente.dom.getElementById('nfseMensagens').textContent, '');
    assert.equal(ambiente.dom.getElementById('nfseVerificar').disabled, true);
    assert.equal(ambiente.dom.getElementById('nfseCapturar').disabled, true);
    assert.equal(ambiente.dom.getElementById('nfsePreencher').disabled, true);
});

test('resultado antigo de preenchimento é descartado após mudança de configuração', async () => {
    const ambiente = await carregarAmbiente(criarAmbiente());
    await prepararConferencia(ambiente);

    const resposta = diferido();
    ambiente.client.preencherDps = function () { return resposta.promise; };
    ambiente.dom.getElementById('nfsePreencher').click();
    await aguardar();

    ambiente.estado.configAtual = ambiente.configB;
    ambiente.api.atualizarConfiguracao();

    resposta.resolve({ ok: true, preenchidos: ['antigo'], naoEncontrados: [], falhas: [] });
    await aguardar();

    assert.equal(ambiente.salvas.length, 0, 'Resultado antigo não pode gerar histórico');
    assert.equal(ambiente.dom.getElementById('nfseVerificar').disabled, true);
    assert.equal(ambiente.dom.getElementById('nfseCapturar').disabled, true);
    assert.equal(ambiente.dom.getElementById('nfseMensagens').textContent, '');
});

test('resultado antigo de verificação é descartado após mudança de configuração', async () => {
    const ambiente = await carregarAmbiente(criarAmbiente());
    await prepararConferencia(ambiente);
    await prepararPreenchimento(ambiente);

    const resposta = diferido();
    ambiente.client.verificarPreenchimento = function () { return resposta.promise; };
    ambiente.dom.getElementById('nfseVerificar').click();
    await aguardar();

    ambiente.estado.configAtual = ambiente.configB;
    ambiente.api.atualizarConfiguracao();

    resposta.resolve({ ok: true, campos: [] });
    await aguardar();

    assert.equal(ambiente.salvas.length, 1, 'Verificação antiga não pode gerar novo histórico');
    assert.equal(ambiente.dom.getElementById('nfseVerificar').disabled, true);
    assert.equal(ambiente.dom.getElementById('nfseMensagens').textContent, '');
});

test('duas operações simultâneas de preenchimento preservam apenas a mais recente', async () => {
    const ambiente = await carregarAmbiente(criarAmbiente());
    await prepararConferencia(ambiente);

    const primeira = diferido();
    const segunda = diferido();
    let chamadas = 0;
    ambiente.client.preencherDps = function () {
        chamadas += 1;
        return chamadas === 1 ? primeira.promise : segunda.promise;
    };

    ambiente.dom.getElementById('nfsePreencher').click();
    await aguardar();
    ambiente.dom.getElementById('nfsePreencher').click();
    await aguardar();

    segunda.resolve({ ok: true, preenchidos: ['B'], naoEncontrados: [], falhas: [] });
    await aguardar();
    primeira.resolve({ ok: true, preenchidos: ['A'], naoEncontrados: [], falhas: [] });
    await aguardar();

    assert.equal(ambiente.salvas.length, 1);
    assert.deepEqual(ambiente.salvas[0].preenchimento.preenchidos, ['B']);
});

test('duas operações simultâneas de verificação preservam apenas a mais recente', async () => {
    const ambiente = await carregarAmbiente(criarAmbiente());
    await prepararConferencia(ambiente);
    await prepararPreenchimento(ambiente);

    const primeira = diferido();
    const segunda = diferido();
    let chamadas = 0;
    ambiente.client.verificarPreenchimento = function () {
        chamadas += 1;
        return chamadas === 1 ? primeira.promise : segunda.promise;
    };

    ambiente.dom.getElementById('nfseVerificar').click();
    await aguardar();
    ambiente.dom.getElementById('nfseVerificar').click();
    await aguardar();

    segunda.resolve({ ok: true, campos: [] });
    await aguardar();
    primeira.resolve({ ok: true, campos: [] });
    await aguardar();

    assert.equal(ambiente.salvas.length, 2, 'Somente a verificação mais recente deve salvar');
    assert.equal(ambiente.salvas[1].preenchimento.verificado, true);
});

test('captura antiga é descartada e não vira evidência após mudança de configuração', async () => {
    const ambiente = await carregarAmbiente(criarAmbiente());
    await prepararConferencia(ambiente);
    await prepararPreenchimento(ambiente);

    const resposta = diferido();
    ambiente.client.capturarPreenchimento = function () { return resposta.promise; };
    ambiente.dom.getElementById('nfseCapturar').click();
    await aguardar();

    ambiente.estado.configAtual = ambiente.configB;
    ambiente.api.atualizarConfiguracao();
    resposta.resolve({ imagemBase64: 'captura-antiga', mimeType: 'image/png' });
    await aguardar();

    assert.equal(ambiente.dom.getElementById('nfseCaptura').src, '');
    assert.equal(ambiente.dom.getElementById('nfseCapturaWrap').style.display, 'none');

    const antes = ambiente.salvas.length;
    await ambiente.api.salvarHistorico('conferido');
    await aguardar();

    assert.equal(ambiente.salvas.length, antes + 1);
    assert.equal(ambiente.salvas[antes].evidencia, null);
    assert.equal(ambiente.salvas[antes].preenchimento, null);
});

test('captura da operação atual é registrada como evidência', async () => {
    const ambiente = await carregarAmbiente(criarAmbiente());
    await prepararConferencia(ambiente);
    await prepararPreenchimento(ambiente);

    ambiente.dom.getElementById('nfseCapturar').click();
    await aguardar();
    await ambiente.api.salvarHistorico('conferido');
    await aguardar();

    const registro = ambiente.salvas[ambiente.salvas.length - 1];
    assert.equal(registro.evidencia.capturaGerada, true);
    assert.match(registro.evidencia.capturadaEm, /^\d{4}-\d{2}-\d{2}T/);
});

test('NfseUI informa quando a carga autenticada terminou', async () => {
    const ambiente = criarAmbiente();
    assert.equal(ambiente.api.estaCarregada(), false);
    await carregarAmbiente(ambiente);
    assert.equal(ambiente.api.estaCarregada(), true);
});
