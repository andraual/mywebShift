'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
    criarGrupo,
    criarAmbiente,
    carregarAmbiente
} = require('./helpers/nfse-ui-fixture.js');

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


test('Emitir nota envia o envelope calculado e deixa a confirmação manual', async () => {
    const ambiente = await carregarAmbiente(criarAmbiente());
    // A competência padrão é o mês anterior; seleciona explicitamente o grupo
    // de 2026-12 para testar a emissão desse faturamento.
    const select = ambiente.dom.getElementById('nfseCompetencia');
    select.value = '2026-12';
    select.dispatch({ type: 'change', target: select });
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
