'use strict';

// Testes do combobox de competência da tela NFS-e.
// Usa a fixture compartilhada (tests/helpers/nfse-ui-fixture.js) e a data
// real do ambiente: a competência padrão é sempre o mês anterior ao atual.

const test = require('node:test');
const assert = require('node:assert/strict');

const {
    criarAmbiente,
    criarGrupo,
    competenciaAnteriorReal
} = require('./helpers/nfse-ui-fixture.js');

function grupoDe(competencia) {
    const base = criarGrupo();
    return Object.assign({}, base, {
        chave: 'id:unidade-1|' + competencia,
        competencia: competencia,
        origemCanonica: competencia + '|id:unidade-1|p1:' + competencia + '-02:12:120000'
    });
}

function opcoesDoSelect(select) {
    return select.children.map(function (opcao) { return opcao.value; });
}

function trocarCompetencia(dom, competencia) {
    const select = dom.getElementById('nfseCompetencia');
    select.value = competencia;
    select.dispatch({ type: 'change', target: select });
}

test('seleção inicial é o mês anterior ao atual', async () => {
    const anterior = competenciaAnteriorReal();
    const ambiente = criarAmbiente({ grupos: [grupoDe(anterior)] });
    await ambiente.api.carregar();

    const select = ambiente.dom.getElementById('nfseCompetencia');
    assert.equal(select.value, anterior);
    assert.equal(select.disabled, false, 'combobox deve permanecer habilitado');
    assert.deepEqual(opcoesDoSelect(select), [anterior], 'lista não deve ser restrita ao padrão');
});

test('mês anterior sem registros aparece como opção padrão', async () => {
    const anterior = competenciaAnteriorReal();
    // Dados antigos, sem nenhuma competência próxima do mês anterior.
    const ambiente = criarAmbiente({ grupos: [grupoDe('2024-01'), grupoDe('2024-02')] });
    await ambiente.api.carregar();

    const select = ambiente.dom.getElementById('nfseCompetencia');
    assert.equal(select.value, anterior, 'deve selecionar o mês anterior mesmo sem registros');
    assert.equal(select.disabled, false);

    const opcoes = opcoesDoSelect(select);
    assert.ok(opcoes.indexOf(anterior) !== -1, 'mês padrão deve estar listado');
    assert.ok(opcoes.indexOf('2024-01') !== -1, 'competências existentes devem permanecer');
    assert.ok(opcoes.indexOf('2024-02') !== -1);

    // Sem registros na competência padrão, a tela trata normalmente.
    const unidades = ambiente.dom.getElementById('nfseUnidade');
    assert.equal(unidades.disabled, true);
    assert.match(unidades.textContent, /Nenhuma unidade nesta competência/i);
});

test('virada do ano: janeiro/2027 -> dezembro/2026', () => {
    assert.equal(competenciaAnteriorReal(new Date(2027, 0, 15)), '2026-12');
});

test('virada do ano: dezembro/2026 -> novembro/2026', () => {
    assert.equal(competenciaAnteriorReal(new Date(2026, 11, 13)), '2026-11');
});

test('virada do ano: março/2027 -> fevereiro/2027', () => {
    assert.equal(competenciaAnteriorReal(new Date(2027, 2, 10)), '2027-02');
});

test('usuário pode trocar livremente a competência', async () => {
    const anterior = competenciaAnteriorReal();
    // Inclui a competência padrão para que o valor inicial seja o mês anterior,
    // independentemente da data real em que o teste executa.
    const ambiente = criarAmbiente({ grupos: [grupoDe('2026-09'), grupoDe('2026-10'), grupoDe(anterior)] });
    await ambiente.api.carregar();

    const select = ambiente.dom.getElementById('nfseCompetencia');
    assert.equal(select.value, anterior, 'inicial deve ser o mês anterior quando presente');

    trocarCompetencia(ambiente.dom, '2026-09');

    assert.equal(select.value, '2026-09');
    assert.equal(select.disabled, false);
    const opcoes = opcoesDoSelect(select);
    ['2026-09', '2026-10', anterior].forEach(function (valor) {
        assert.ok(opcoes.indexOf(valor) !== -1, 'opção ' + valor + ' deve permanecer disponível');
    });
});

test('escolha manual é preservada ao atualizar os dados', async () => {
    const grupos = [grupoDe('2026-09'), grupoDe('2026-10'), grupoDe('2026-11')];
    const ambiente = criarAmbiente({ grupos: grupos });
    await ambiente.api.carregar();

    trocarCompetencia(ambiente.dom, '2026-09');
    assert.equal(ambiente.dom.getElementById('nfseCompetencia').value, '2026-09');

    // Simula clique em "Atualizar dados" (recarrega preservando a seleção).
    await ambiente.api.carregar();

    assert.equal(
        ambiente.dom.getElementById('nfseCompetencia').value,
        '2026-09',
        'a escolha manual deve ser mantida após atualizar'
    );
});

test('fallback ao mês anterior quando a competência anterior não existe mais', async () => {
    const anterior = competenciaAnteriorReal();
    const grupos = [grupoDe(anterior), grupoDe('2026-09'), grupoDe('2026-08')];
    const ambiente = criarAmbiente({ grupos: grupos });
    await ambiente.api.carregar();

    trocarCompetencia(ambiente.dom, '2026-09');
    assert.equal(ambiente.dom.getElementById('nfseCompetencia').value, '2026-09');

    // Após "Atualizar dados", 2026-09 deixa de existir nos dados.
    const restantes = grupos.filter(function (item) { return item.competencia !== '2026-09'; });
    grupos.length = 0;
    Array.prototype.push.apply(grupos, restantes);
    await ambiente.api.carregar();

    assert.equal(
        ambiente.dom.getElementById('nfseCompetencia').value,
        anterior,
        'seleção inexistente cai para o mês anterior'
    );
});
