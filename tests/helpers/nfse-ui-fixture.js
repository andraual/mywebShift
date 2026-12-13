'use strict';

// Fixture compartilhada da interface NFS-e para testes de UI.
// Monta mocks de DOM/Firebase/Store e carrega src/nfse/ui.js em globalThis.

const path = require('node:path');

const { criarDocumentoFake } = require('./fake-dom');

const UI_PATH = path.join(__dirname, '..', '..', 'src', 'nfse', 'ui.js');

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

function competenciaAnteriorReal(agora) {
    const base = agora || new Date();
    let ano = base.getFullYear();
    let mes = base.getMonth();
    mes -= 1;
    if (mes < 0) { ano -= 1; mes = 11; }
    return ano + '-' + String(mes + 1).padStart(2, '0');
}

function criarAmbiente(opcoes) {
    const o = opcoes || {};
    const dom = criarDocumentoFake();
    // Grupos exibidos no combobox. Por padrão, o grupo de 2026-12 MAIS um
    // grupo na competência do mês anterior (data real), de modo que o combobox
    // selecione o mês anterior e o teste de emissão ainda use `grupo` (2026-12)
    // via a unidade selecionada.
    const gruposBase = o.grupos || [criarGrupo()];
    const grupos = o.grupos ? gruposBase : gruposBase.slice();
    if (!o.grupos) {
        const anterior = competenciaAnteriorReal(o.agora);
        if (!grupos.some(function (item) { return item.competencia === anterior; })) {
            grupos.unshift(Object.assign(criarGrupo(), {
                chave: 'id:unidade-1|' + anterior,
                competencia: anterior,
                origemCanonica: anterior + '|id:unidade-1|p1:' + anterior + '-02:12:120000'
            }));
        }
    }
    const grupo = o.grupos ? grupos[0] : (gruposBase[0]);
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
        agruparFaturamento: function () { return grupos; },
        competenciasDosGrupos: function () {
            return grupos.map(function (item) { return item.competencia; });
        },
        gruposDaCompetencia: function (lista, competencia) {
            return grupos.filter(function (item) { return item.competencia === competencia; });
        },
        buscarGrupo: function (lista, chave) {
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

module.exports = {
    criarGrupo: criarGrupo,
    criarConfig: criarConfig,
    criarAmbiente: criarAmbiente,
    carregarAmbiente: carregarAmbiente,
    competenciaAnteriorReal: competenciaAnteriorReal
};
