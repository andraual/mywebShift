const test = require('node:test');
const assert = require('node:assert/strict');

const Money = require('../src/nfse/money.js');

test('converte valores brasileiros e internacionais para centavos', () => {
    assert.equal(Money.parseCentavos('R$ 6.300,00'), 630000);
    assert.equal(Money.parseCentavos('6.300,00'), 630000);
    assert.equal(Money.parseCentavos('6300,00'), 630000);
    assert.equal(Money.parseCentavos('6300.00'), 630000);
    assert.equal(Money.parseCentavos('6,300.00'), 630000);
    assert.equal(Money.parseCentavos('6.300'), 630000);
    assert.equal(Money.parseCentavos('6,300'), 630000);
    assert.equal(Money.parseCentavos('0,50'), 50);
    assert.equal(Money.parseCentavos('0.50'), 50);
    assert.equal(Money.parseCentavos('100'), 10000);
    assert.equal(Money.parseCentavos(100), 10000);
});

test('rejeita formatos monetários ambíguos ou inválidos', () => {
    assert.equal(Money.parseCentavos(''), null);
    assert.equal(Money.parseCentavos('abc'), null);
    assert.equal(Money.parseCentavos('0.005'), null);
    assert.equal(Money.parseCentavos('1.2345'), null);
    assert.equal(Money.parseCentavos('1,23,45'), null);
});

test('formata centavos e documentos sem expor lógica fiscal', () => {
    assert.equal(Money.formatarDecimal(630000), '6300.00');
    assert.equal(Money.formatarBR(630000), 'R$ 6.300,00');
    assert.equal(Money.formatarDocumento('11222333000181'), '11.222.333/0001-81');
    assert.equal(Money.formatarDocumento('52998224725'), '529.982.247-25');
    assert.equal(Money.mascararDocumento('11222333000181'), '**.***.***/****-81');
});
