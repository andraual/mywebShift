const test = require('node:test');
const assert = require('node:assert/strict');

require('../src/fiscal/catalog.js');
require('../src/fiscal/config.js');
require('../src/fiscal/validators.js');
require('../src/fiscal/dps.js');
require('../src/nfse/money.js');
const Billing = require('../src/nfse/billing.js');
const Payload = require('../src/nfse/dps-payload.js');

function configValida() {
    const config = globalThis.FiscalConfig.configuracaoPadrao();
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

function grupoComTomador() {
    const unidades = [{
        id: 'u1',
        nome: 'Hospital Central',
        tomador: { documento: '11222333000181', nome: 'Hospital Central Ltda', email: 'fiscal@central.test' }
    }];
    return Billing.agruparFaturamento([
        { id: 'p1', data: '2026-11-02', local: 'Hospital Central', tempoPlantao: 12, valorHora: 100, valorTotal: 1200 }
    ], unidades)[0];
}

test('valida faturamento completo e monta payload para o agente', () => {
    const config = configValida();
    const grupo = grupoComTomador();
    const resultado = Payload.validar(config, grupo);
    assert.equal(resultado.valido, true, resultado.erros.join('\n'));

    const payload = Payload.montarPayloadAgente(config, grupo, {
        pdfInfo: { valorCentavos: 120000, metodo: 'texto', confianca: 0.95, hashSha256: 'abc' }
    });

    assert.equal(payload.competencia, '2026-11');
    assert.equal(payload.dataCompetencia, '2026-11-01');
    assert.equal(payload.valores.servicoCentavos, 120000);
    assert.equal(payload.valores.servicoDecimal, '1200.00');
    assert.equal(payload.tomador.documento, '11222333000181');
    assert.equal(payload.prestador.documento, '11222333000181');
    assert.equal(payload.servico.cTribNac, '040101');
    assert.equal(payload.conferencia.hashPdf, 'abc');
    assert.equal(payload.bloqueioEmissaoReal, true);
});

test('bloqueia tomador ausente ou inválido', () => {
    const config = configValida();
    const grupo = grupoComTomador();
    grupo.tomador = null;

    let resultado = Payload.validar(config, grupo);
    assert.equal(resultado.valido, false);
    assert.ok(resultado.erros.some((erro) => erro.includes('CPF/CNPJ')));

    grupo.tomador = { documento: '11111111111', nome: 'Inválido' };
    resultado = Payload.validar(config, grupo);
    assert.equal(resultado.valido, false);
    assert.ok(resultado.erros.some((erro) => erro.includes('inválido')));
});

test('prévia local usa o motor fiscal existente e não assina', () => {
    const config = configValida();
    const grupo = grupoComTomador();
    const preview = Payload.montarPreview(config, grupo);
    assert.equal(preview.valido, true, preview.erros.join('\n'));
    assert.match(preview.xml, /<DPS[^>]*versao="1\.01"/);
    assert.match(preview.xml, /<vServ>1200\.00<\/vServ>/);
    assert.match(preview.xml, /<CNPJ>11222333000181<\/CNPJ>/);
    assert.ok(!preview.xml.includes('<Signature'));
});
