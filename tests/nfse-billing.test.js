const test = require('node:test');
const assert = require('node:assert/strict');

require('../src/nfse/money.js');
const Billing = require('../src/nfse/billing.js');

const unidades = [
    {
        id: 'u1',
        nome: 'Hospital Central',
        ativo: true,
        tomador: { documento: '11222333000181', nome: 'Hospital Central Ltda', email: 'fiscal@central.test' }
    },
    {
        id: 'u2',
        nome: 'Clínica Norte',
        ativo: true,
        tomador: { documento: '52998224725', nome: 'Clínica Norte' }
    }
];

const plantoes = [
    { id: 'p1', data: '2026-11-02', local: 'Hospital Central', tempoPlantao: 12, valorHora: 100, valorTotal: 1200 },
    { id: 'p2', data: '2026-11-03', local: 'Hospital Central', tempoPlantao: 6, valorHora: 100, valorTotal: 600 },
    { id: 'p3', data: '2026-11-10', local: 'Clínica Norte', tempoPlantao: 8, valorHora: 125, valorTotal: null },
    { id: 'p4', data: '2026-12-01', local: 'Hospital Central', tempoPlantao: 12, valorHora: 100, valorTotal: 1200 },
    { id: 'p5', data: 'inválida', local: 'Hospital Central', tempoPlantao: 12, valorHora: 100, valorTotal: 1200 }
];

test('agrupa faturamento por competência e unidade', () => {
    const grupos = Billing.agruparFaturamento(plantoes, unidades);

    assert.equal(grupos.length, 3);
    const novembro = grupos.filter((g) => g.competencia === '2026-11');
    assert.equal(novembro.length, 2);

    const central = novembro.find((g) => g.unidadeId === 'u1');
    assert.equal(central.valorCentavos, 180000);
    assert.equal(central.horas, 18);
    assert.equal(central.quantidadePlantoes, 2);
    assert.equal(central.unidadeNome, 'Hospital Central');
    assert.equal(central.tomador.documento, '11222333000181');

    const norte = novembro.find((g) => g.unidadeId === 'u2');
    assert.equal(norte.valorCentavos, 100000);
    assert.equal(norte.horas, 8);
    assert.equal(norte.quantidadePlantoes, 1);
});

test('mantém competência separada e usa fallback por nome quando falta unidadeId', () => {
    const grupos = Billing.agruparFaturamento(plantoes, unidades);
    const dezembro = grupos.find((g) => g.competencia === '2026-12');
    assert.equal(dezembro.unidadeId, 'u1');
    assert.equal(dezembro.valorCentavos, 120000);
});

test('gera assinatura canônica estável para idempotência', () => {
    const primeira = Billing.agruparFaturamento(plantoes, unidades);
    const segunda = Billing.agruparFaturamento(plantoes.slice().reverse(), unidades);
    const a = primeira.find((g) => g.competencia === '2026-11' && g.unidadeId === 'u1');
    const b = segunda.find((g) => g.competencia === '2026-11' && g.unidadeId === 'u1');
    assert.equal(a.origemCanonica, b.origemCanonica);
});

test('lista competências e recupera grupo selecionado', () => {
    const grupos = Billing.agruparFaturamento(plantoes, unidades);
    assert.deepEqual(Billing.competenciasDosGrupos(grupos), ['2026-12', '2026-11']);
    const grupo = grupos[0];
    assert.equal(Billing.buscarGrupo(grupos, grupo.chave), grupo);
    assert.equal(Billing.buscarGrupo(grupos, 'inexistente'), null);
});
