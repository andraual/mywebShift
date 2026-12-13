'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { criarDocumentoFake } = require('./helpers/fake-dom');

const RAIZ = path.join(__dirname, '..');
const UI_PATH = path.join(RAIZ, 'src/nfse/ui.js');

function montarArmazenamento(inicial) {
    const dados = new Map(Object.entries(inicial || {}));
    return {
        dados: dados,
        getItem: function (chave) { return dados.has(chave) ? dados.get(chave) : null; },
        setItem: function (chave, valor) { dados.set(chave, String(valor)); },
        removeItem: function (chave) { dados.delete(chave); }
    };
}

async function aguardar() {
    for (let i = 0; i < 12; i += 1) {
        await new Promise(function (resolve) { setImmediate(resolve); });
    }
}

function configValida() {
    if (!global.FiscalConfig) prepararModulos();
    const config = global.FiscalConfig.configuracaoPadrao();
    config.prestador.cnpj = '11222333000181';
    config.prestador.im = '123456';
    config.prestador.razaoSocial = 'Clínica Exemplo Ltda';
    config.prestador.email = 'fiscal@exemplo.com.br';
    config.prestador.telefone = '11999999999';
    config.prestador.endereco = {
        logradouro: 'Rua Exemplo',
        numero: '100',
        complemento: 'Sala 1',
        bairro: 'Centro',
        codigoMunicipio: '3550308',
        uf: 'SP',
        cep: '01001000'
    };
    config.servico.aliquota = '5.00';
    return config;
}

// Documento de plantão e unidade para o Firestore fake.
const UNIDADE = {
    id: 'unidade-1',
    nome: 'Hospital Central',
    tomador: {
        documento: '11222333000181',
        nome: 'Hospital Central Ltda',
        email: 'fiscal@central.test'
    }
};

const PLANTAO = {
    id: 'p1',
    userId: 'uid-teste',
    data: '2026-12-02',
    local: 'Hospital Central',
    unidadeId: 'unidade-1',
    tempoPlantao: 12,
    valorHora: 100,
    valorTotal: 1200
};

function firestoreFake() {
    function snapshot(docs) {
        return { docs: docs.map(function (item) { return { id: item.id, data: function () { return item; } }; }) };
    }
    return {
        collection: function (nome) {
            if (nome === 'users') {
                return {
                    doc: function () {
                        return {
                            collection: function () {
                                return { get: async function () { return snapshot([UNIDADE]); } };
                            }
                        };
                    }
                };
            }
            return {
                where: function () {
                    return { get: async function () { return snapshot([PLANTAO]); } };
                }
            };
        },
        FieldValue: { serverTimestamp: function () { return { __timestamp: true }; } }
    };
}

function prepararModulos() {
    // Limpa caches para recarregar módulos com estado limpo.
    [
        'src/fiscal/catalog.js',
        'src/fiscal/config.js',
        'src/fiscal/validators.js',
        'src/fiscal/dps.js',
        'src/nfse/money.js',
        'src/nfse/billing.js',
        'src/nfse/emission-store.js',
        'src/nfse/dps-payload.js'
    ].forEach(function (rel) {
        const caminho = path.join(RAIZ, rel);
        delete require.cache[require.resolve(caminho)];
        require(caminho);
    });

    // Garante explicitamente que o validador fiscal esteja disponível, mesmo
    // se o cache de `dps-payload.js` tiver sido limpo/recarregado.
    const payloadPath = path.join(RAIZ, 'src/nfse/dps-payload.js');
    delete require.cache[require.resolve(payloadPath)];
    require(payloadPath);
    if (typeof global.NfsePayload.validar !== 'function') {
        throw new Error('prepararModulos: NfsePayload.validar indisponível');
    }
}

function criarAmbiente(opcoes) {
    const o = opcoes || {};
    prepararModulos();

    const dom = criarDocumentoFake();
    global.document = dom;
    global.window = globalThis;

    // Config fiscal persistida por UID 'local' (sem firebase inicialmente).
    const config = o.config || configValida();
    global.localStorage = montarArmazenamento({
        'mywebshift:fiscal:config:uid-teste': JSON.stringify(config)
    });

    const salvas = [];
    const envelopes = [];
    let bridgeChamadas = 0;

    global.NfseExtensionBridge = {
        prepararEmissao: async function (dados) {
            bridgeChamadas += 1;
            envelopes.push(dados);
            return { ok: true, status: 'preenchido', preenchidos: ['cnpj'], naoEncontrados: [], falhas: [] };
        }
    };

    // Espiona a persistência do histórico sem alterar a lógica real.
    const store = global.NfseEmissionStore;
    const salvarRascunhoOriginal = store.salvarRascunho;
    store.salvarRascunho = async function (db, uid, registro, deps) {
        salvas.push(registro);
        return registro;
    };
    store.listar = async function () { return salvas.slice(); };

    global.firebase = {
        auth: function () {
            return { currentUser: { uid: 'uid-teste' }, onAuthStateChanged: function () {} };
        },
        firestore: firestoreFake
    };
    global.Utils = { escaparHtml: function (valor) { return String(valor == null ? '' : valor); } };

    delete global.NfseUI;
    delete require.cache[require.resolve(UI_PATH)];
    require(UI_PATH);

    return {
        api: global.NfseUI,
        dom: dom,
        salvas: salvas,
        envelopes: envelopes,
        get bridgeChamadas() { return bridgeChamadas; },
        config: config,
        restaurarStore: function () {
            store.salvarRascunho = salvarRascunhoOriginal;
        }
    };
}

function selecionarCompetenciaComDados(ambiente) {
    // A competência padrão é o mês anterior; estes testes precisam de uma
    // competência que tenha plantões carregados (2026-12 no fixture).
    const select = ambiente.dom.getElementById('nfseCompetencia');
    if (!select) return;
    const opcoes = (select.children || []).map(function (opcao) { return opcao.value; });
    if (opcoes.indexOf('2026-12') !== -1) {
        select.value = '2026-12';
        select.dispatch({ type: 'change', target: select });
    }
}

test('configuração fiscal inválida impede o handoff e não envia à extensão', async () => {
    const config = configValida();
    // Remove um código fiscal obrigatório (cClassTrib) => validarConfig falha.
    config.servico.cClassTrib = '';
    const ambiente = criarAmbiente({ config: config });
    await ambiente.api.carregar();
    selecionarCompetenciaComDados(ambiente);

    ambiente.dom.getElementById('nfseEmitirNota').click();
    await aguardar();

    assert.equal(ambiente.bridgeChamadas, 0, 'A extensão não deve ser acionada');
    assert.equal(ambiente.envelopes.length, 0);
    assert.equal(ambiente.salvas.length, 0, 'Nenhum histórico deve ser gravado');
    assert.match(ambiente.dom.getElementById('nfseMensagens').textContent, /cClassTrib|classifica/i);
});

test('configuração fiscal válida permite o handoff com emissão real bloqueada', async () => {
    const ambiente = criarAmbiente({ config: configValida() });
    await ambiente.api.carregar();
    selecionarCompetenciaComDados(ambiente);

    ambiente.dom.getElementById('nfseEmitirNota').click();
    await aguardar();

    assert.equal(ambiente.bridgeChamadas, 1);
    assert.equal(ambiente.envelopes.length, 1);
    assert.equal(ambiente.envelopes[0].bloqueioEmissaoReal, true);
    assert.equal(ambiente.envelopes[0].origem, 'myshift');
    assert.deepEqual(ambiente.salvas.map(function (r) { return r.status; }), [
        'preenchendo',
        'preenchido_aguardando_autorizacao'
    ]);
});

test('erro inesperado do validador fiscal impede a preparação da emissão', async () => {
    const ambiente = criarAmbiente({ config: configValida() });
    await ambiente.api.carregar();
    selecionarCompetenciaComDados(ambiente);

    const original = global.NfsePayload.validar;
    global.NfsePayload.validar = function () {
        throw new Error('falha simulada no validador');
    };
    try {
        ambiente.dom.getElementById('nfseEmitirNota').click();
        await aguardar();
    } finally {
        global.NfsePayload.validar = original;
    }

    assert.equal(ambiente.bridgeChamadas, 0, 'Falha do validador não pode liberar a emissão');
    assert.equal(ambiente.salvas.length, 0);
    assert.match(ambiente.dom.getElementById('nfseMensagens').textContent, /validar a configuração fiscal completa/i);
});

test('ausência de Payload.validar bloqueia a emissão com erro impeditivo', async () => {
    const ambiente = criarAmbiente({ config: configValida() });
    await ambiente.api.carregar();
    selecionarCompetenciaComDados(ambiente);

    const original = global.NfsePayload.validar;
    delete global.NfsePayload.validar;
    try {
        ambiente.dom.getElementById('nfseEmitirNota').click();
        await aguardar();
    } finally {
        global.NfsePayload.validar = original;
    }

    assert.equal(ambiente.bridgeChamadas, 0, 'A extensão não deve ser acionada sem validador fiscal');
    assert.equal(ambiente.envelopes.length, 0);
    assert.equal(ambiente.salvas.length, 0, 'Nenhum histórico deve ser gravado sem validador fiscal');
    assert.match(ambiente.dom.getElementById('nfseMensagens').textContent, /[Vv]alidador fiscal indisponível/);
});

test('nenhum histórico é registrado como preenchido quando a validação falha', async () => {
    const config = configValida();
    config.servico.cNBS = ''; // exige cNBS quando IBS/CBS é emitido (E0322)
    const ambiente = criarAmbiente({ config: config });
    await ambiente.api.carregar();
    selecionarCompetenciaComDados(ambiente);

    ambiente.dom.getElementById('nfseEmitirNota').click();
    await aguardar();

    assert.equal(
        ambiente.salvas.some(function (r) { return r.status === 'preenchido_aguardando_autorizacao'; }),
        false
    );
    assert.equal(ambiente.salvas.length, 0);
});

test('valores tributários existentes são preservados e enviados ao payload', async () => {
    const config = configValida();
    config.servico.tribISSQN = '2';
    config.servico.tpRetISSQN = '2';
    const ambiente = criarAmbiente({ config: config });
    await ambiente.api.carregar();
    selecionarCompetenciaComDados(ambiente);

    ambiente.dom.getElementById('nfseEmitirNota').click();
    await aguardar();

    const envelope = ambiente.envelopes[0];
    assert.equal(envelope.servico.tribISSQN, '2');
    assert.equal(envelope.servico.tpRetISSQN, '2');
    assert.equal(global.NfsePayload.montarPayloadAgente(config, {
        competencia: '2026-12',
        valorCentavos: 120000,
        tomador: { documento: '11222333000181', nome: 'Hospital Central Ltda' }
    }).servico.tribISSQN, '2');
});
