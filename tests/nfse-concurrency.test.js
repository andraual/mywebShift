'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { criarDocumentoFake } = require('./helpers/fake-dom');

const UI_PATH = path.join(__dirname, '..', 'src/nfse', 'ui.js');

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
    for (let i = 0; i < 12; i += 1) {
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
        salvas: [],
        envelopes: [],
        bridgeChamadas: 0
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
        listar: async function () { return ambiente.salvas.slice(); },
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
        validarTomador: function () { return []; },
        // Resultado válido: estes testes avaliam concorrência, não a validação fiscal.
        validar: function () { return { valido: true, erros: [], avisos: [] }; },
        montarPayloadAgente: function (config, grupoSelecionado) {
            return {
                versao: 1,
                competencia: grupoSelecionado.competencia,
                prestador: { documento: config.prestador.cnpj, nome: config.prestador.razaoSocial },
                tomador: grupoSelecionado.tomador,
                servico: config.servico,
                valores: { servicoCentavos: grupoSelecionado.valorCentavos }
            };
        }
    };
    global.NfseEmissionStore = ambiente.store;
    global.FiscalConfig = {
        carregar: function () { return ambiente.estado.configAtual; }
    };
    global.FiscalValidators = {
        validarPrestador: function () { return { valido: true, erros: [], avisos: [] }; }
    };
    global.NfseExtensionBridge = {
        prepararEmissao: async function (dados) {
            ambiente.bridgeChamadas += 1;
            ambiente.envelopes.push(dados);
            return {
                ok: true,
                status: 'preenchido',
                preenchidos: ['cnpj', 'razaoSocial'],
                naoEncontrados: [],
                falhas: []
            };
        }
    };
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

test('Emitir nota envia o envelope calculado e deixa a confirmação manual', async () => {
    const ambiente = await carregarAmbiente(criarAmbiente());
    ambiente.dom.getElementById('nfseEmitirNota').click();
    await aguardar();

    assert.equal(ambiente.bridgeChamadas, 1);
    assert.equal(ambiente.envelopes.length, 1);
    const envelope = ambiente.envelopes[0];
    assert.equal(envelope.emissaoId, 'nfse_teste');
    assert.equal(envelope.competencia, '2026-12');
    assert.equal(envelope.unidade.nome, 'Hospital Central');
    assert.equal(envelope.resumo.valorCentavos, 120000);
    assert.equal(envelope.valores.servicoCentavos, 120000);
    assert.equal(envelope.bloqueioEmissaoReal, true);
    assert.equal(envelope.origem, 'myshift');

    assert.deepEqual(ambiente.salvas.map(function (registro) { return registro.status; }), [
        'preenchendo',
        'preenchido_aguardando_autorizacao'
    ]);
    assert.equal(ambiente.salvas.some(function (registro) { return registro.status === 'emitida'; }), false);
    assert.match(ambiente.dom.getElementById('nfseMensagens').textContent, /confirme manualmente/i);
    assert.equal(ambiente.dom.getElementById('nfseEmitirNota').textContent, 'Emitir nota');
});

test('sem extensão disponível, Emitir nota orienta e não salva como emitida', async () => {
    const ambiente = await carregarAmbiente(criarAmbiente());
    global.NfseExtensionBridge = null;
    ambiente.dom.getElementById('nfseEmitirNota').click();
    await aguardar();

    assert.equal(ambiente.bridgeChamadas, 0);
    assert.equal(ambiente.salvas.length, 0);
    assert.match(ambiente.dom.getElementById('nfseMensagens').textContent, /Extensão MyShift NFS-e não encontrada/i);
    assert.equal(ambiente.dom.getElementById('nfseEmitirNota').disabled, false);
});

test('falha da extensão é registrada como necessita intervenção, nunca como emitida', async () => {
    const ambiente = await carregarAmbiente(criarAmbiente());
    global.NfseExtensionBridge = {
        prepararEmissao: async function () {
            const erro = new Error('O Emissor Nacional não está aberto.');
            erro.codigo = 'emissor_indisponivel';
            throw erro;
        }
    };
    ambiente.dom.getElementById('nfseEmitirNota').click();
    await aguardar();

    assert.deepEqual(ambiente.salvas.map(function (registro) { return registro.status; }), [
        'preenchendo',
        'necessita_intervencao'
    ]);
    assert.equal(ambiente.salvas.some(function (registro) { return registro.status === 'emitida'; }), false);
    assert.match(ambiente.dom.getElementById('nfseMensagens').textContent, /Emissor Nacional não está aberto/i);
});

test('resposta atrasada é descartada após mudança de configuração', async () => {
    const ambiente = await carregarAmbiente(criarAmbiente());
    const resposta = diferido();
    global.NfseExtensionBridge = {
        prepararEmissao: function () {
            ambiente.bridgeChamadas += 1;
            return resposta.promise;
        }
    };

    ambiente.dom.getElementById('nfseEmitirNota').click();
    await aguardar();
    assert.equal(ambiente.salvas.length, 1, 'A preparação iniciada deve ser registrada');

    ambiente.estado.configAtual = ambiente.configB;
    ambiente.api.atualizarConfiguracao();
    resposta.resolve({ ok: true, status: 'preenchido', preenchidos: ['antigo'] });
    await aguardar();

    assert.equal(ambiente.salvas.length, 1, 'Resposta antiga não pode gerar novo histórico');
    assert.equal(ambiente.salvas[0].status, 'preenchendo');
    assert.equal(ambiente.dom.getElementById('nfseMensagens').textContent, '');
});

test('duas chamadas simultâneas não duplicam o handoff', async () => {
    const ambiente = await carregarAmbiente(criarAmbiente());
    const resposta = diferido();
    global.NfseExtensionBridge = {
        prepararEmissao: function () {
            ambiente.bridgeChamadas += 1;
            return resposta.promise;
        }
    };

    ambiente.dom.getElementById('nfseEmitirNota').click();
    await aguardar();
    const segunda = await ambiente.api.emitirNota();
    await aguardar();

    assert.equal(segunda, false);
    assert.equal(ambiente.bridgeChamadas, 1);

    resposta.resolve({ ok: true, status: 'preenchido', preenchidos: ['cnpj'] });
    await aguardar();
    assert.equal(ambiente.salvas.length, 2);
    assert.equal(ambiente.salvas[1].status, 'preenchido_aguardando_autorizacao');
});

test('NfseUI informa quando a carga autenticada terminou', async () => {
    const ambiente = criarAmbiente();
    assert.equal(ambiente.api.estaCarregada(), false);
    await carregarAmbiente(ambiente);
    assert.equal(ambiente.api.estaCarregada(), true);
});

test('histórico lê a chave numeroNFS-e sem interpretar subtração', async () => {
    const ambiente = await carregarAmbiente(criarAmbiente());
    ambiente.store.listar = async function () {
        return [{
            competencia: '2026-12',
            faturamento: { unidadeNome: 'Hospital Central', valorCentavos: 120000 },
            nfse: { 'numeroNFS-e': '999' },
            status: 'emitida',
            atualizadoEm: new Date('2026-12-12T12:00:00-03:00')
        }];
    };

    await ambiente.api.carregar();

    const historico = ambiente.dom.getElementById('nfseHistorico').textContent;
    assert.match(historico, /NFS-e: 999/);
    assert.match(historico, /Hospital Central/);
});
