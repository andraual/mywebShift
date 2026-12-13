const test = require('node:test');
const assert = require('node:assert/strict');

require('../src/fiscal/catalog.js');
require('../src/fiscal/config.js');
require('../src/fiscal/validators.js');
require('../src/fiscal/dps.js');

const { FiscalCatalog, FiscalConfig, FiscalValidators, FiscalDps } = globalThis;
const BackendDps = require('../functions/src/dps.js');

const DH_EMI = new Date('2026-11-01T12:00:00-03:00');

function configValida() {
    const config = FiscalConfig.configuracaoPadrao();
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

test('valida CNPJ e CPF', () => {
    assert.equal(FiscalValidators.validarCnpj('11.222.333/0001-81'), true);
    assert.equal(FiscalValidators.validarCnpj('11.222.333/0001-80'), false);
    assert.equal(FiscalValidators.validarCpf('529.982.247-25'), true);
    assert.equal(FiscalValidators.validarCpf('111.111.111-11'), false);
});

test('valida códigos fiscais básicos', () => {
    assert.equal(FiscalValidators.validarCep('01001-000'), true);
    assert.equal(FiscalValidators.validarCep('0100100'), false);
    assert.equal(FiscalValidators.validarCodigoIbge('3550308'), true);
    assert.equal(FiscalValidators.validarCodigoIbge('0000000'), false);
    assert.equal(FiscalValidators.validarAliquota('5.00'), true);
    assert.equal(FiscalValidators.validarAliquota('12.00'), false);
});

test('configuração completa é válida em homologação', () => {
    const resultado = FiscalValidators.validarConfig(configValida());
    assert.deepEqual(resultado.erros, []);
    assert.equal(resultado.valido, true);
});

test('dados do prestador são válidos sem alíquota, códigos ou parâmetros de serviço', () => {
    const config = configValida();
    config.servico.aliquota = '';
    config.servico.cTribNac = '';
    config.servico.cTribMun = '';
    config.servico.cNBS = '';
    config.servico.cIndOp = '';
    config.servico.cClassTrib = '';
    config.servico.descricao = '';
    config.prestador.regTrib = { opSimpNac: '', regApTribSN: '', regEspTrib: '' };

    const prestador = FiscalValidators.validarPrestador(config);
    assert.equal(prestador.valido, true);
    assert.deepEqual(prestador.erros, []);

    const completa = FiscalValidators.validarConfig(config);
    assert.equal(completa.valido, false, 'A validação fiscal completa continua exigindo o serviço');
});

test('produção exige confirmação explícita', () => {
    const config = configValida();
    config.ambiente = 'producao';
    let resultado = FiscalValidators.validarConfig(config);
    assert.equal(resultado.valido, false);
    assert.ok(resultado.erros.some((erro) => erro.includes('confirmação explícita')));

    config.producaoConfirmada = true;
    resultado = FiscalValidators.validarConfig(config);
    assert.equal(resultado.valido, true);
});

test('identificador da DPS tem 45 caracteres e composição correta', () => {
    const id = FiscalDps.montarIdDps({
        codigoMunicipio: '3550308',
        inscricaoFederal: '11222333000181',
        serie: '1',
        numero: '1'
    });
    assert.equal(id.length, 45);
    assert.equal(id, 'DPS355030821122233300018100001000000000000001');
});

test('prévia XML contém os grupos obrigatórios e não contém assinatura', () => {
    const xml = FiscalDps.gerarXmlDps({
        config: configValida(),
        dataCompetencia: '2026-11-01',
        valorServico: '100.00',
        dhEmi: new Date('2026-11-01T12:00:00-03:00'),
        tomador: {
            documento: '52998224725',
            nome: 'Paciente Exemplo'
        }
    });

    assert.match(xml, new RegExp('xmlns="' + FiscalCatalog.NAMESPACE_NFSE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"'));
    assert.match(xml, /<DPS[^>]*versao="1\.01"/);
    assert.match(xml, /<infDPS Id="DPS355030821122233300018100001000000000000001">/);
    assert.match(xml, /<tpAmb>2<\/tpAmb>/);
    assert.match(xml, /<cTribNac>040101<\/cTribNac>/);
    assert.match(xml, /<cTribMun>001<\/cTribMun>/);
    assert.match(xml, /<cNBS>123012200<\/cNBS>/);
    assert.match(xml, /<vServ>100\.00<\/vServ>/);
    assert.match(xml, /<pAliq>5\.00<\/pAliq>/);
    assert.match(xml, /<indTotTrib>0<\/indTotTrib>/);
    assert.match(xml, /<IBSCBS><finNFSe>0<\/finNFSe><cIndOp>100301<\/cIndOp><indDest>0<\/indDest>/);
    assert.match(xml, /<gIBSCBS><CST>000<\/CST><cClassTrib>000001<\/cClassTrib><\/gIBSCBS>/);
    assert.ok(!xml.includes('<gIBSCBS/>'), 'gIBSCBS não pode ser vazio');
    assert.ok(xml.indexOf('<xDescServ>') < xml.indexOf('<cNBS>'), 'xDescServ antes de cNBS');
    assert.ok(!xml.includes('<Signature'));
    assert.ok(!xml.includes('ds:Signature'));
});

test('emissão rejeita tomador incompleto e valor inválido', () => {
    const resultado = FiscalValidators.validarEmissao(configValida(), {
        dataCompetencia: '2026-11-01',
        valorServico: '0',
        tomador: { documento: '52998224725' }
    });
    assert.equal(resultado.valido, false);
    assert.ok(resultado.erros.some((erro) => erro.includes('Valor do serviço')));
    assert.ok(resultado.erros.some((erro) => erro.includes('Nome do tomador')));
});

test('default de cTribMun é 001 (config e catálogo)', () => {
    assert.equal(FiscalConfig.configuracaoPadrao().servico.cTribMun, '001');
    assert.equal(FiscalCatalog.SERVICO_PADRAO.cTribMun, '001');
});

test('configuração explícita de cTribMun é preservada (não sobrescrita pelo default)', () => {
    const config = configValida();
    config.servico.cTribMun = '097';
    const xml = FiscalDps.gerarXmlDps({
        config: config,
        dataCompetencia: '2026-11-01',
        valorServico: '100.00',
        dhEmi: new Date('2026-11-01T12:00:00-03:00')
    });
    assert.match(xml, /<cTribMun>097<\/cTribMun>/);
    assert.ok(!xml.includes('<cTribMun>001</cTribMun>'));
});

test('prestador com tpEmit=1 omite xNome/end/fone/email sem afetar o tomador', () => {
    const config = configValida();
    const xml = FiscalDps.gerarXmlDps({
        config: config,
        dataCompetencia: '2026-11-01',
        valorServico: '100.00',
        dhEmi: new Date('2026-11-01T12:00:00-03:00'),
        tomador: { documento: '52998224725', nome: 'Paciente Exemplo' }
    });
    assert.match(xml, /<tpEmit>1<\/tpEmit>/);
    assert.ok(xml.includes('<prest>'));
    assert.ok(xml.includes('<CNPJ>11222333000181</CNPJ>'));
    assert.ok(!xml.includes('<xNome>Clínica Exemplo Ltda</xNome>'), 'prestador não deve emitir xNome');
    assert.ok(!xml.includes('<end>'), 'prestador não deve emitir endereço');
    assert.ok(!xml.includes('<fone>11999999999</fone>'), 'prestador não deve emitir fone');
    assert.ok(!xml.includes('<email>fiscal@exemplo.com.br</email>'), 'prestador não deve emitir email');
    assert.ok(xml.includes('<xNome>Paciente Exemplo</xNome>'), 'dados do tomador devem permanecer');
    assert.ok(xml.includes('<toma>'));
});

test('cstExigeGibscbs só reconhece o CST 000 (SVRS)', () => {
    assert.equal(FiscalValidators.cstExigeGibscbs('000'), true);
    assert.equal(FiscalValidators.cstExigeGibscbs('200'), false);
    assert.equal(FiscalValidators.cstExigeGibscbs(''), false);
});

test('validarConfig recusa cClassTrib com CST não confirmado', () => {
    const config = configValida();
    config.servico.cClassTrib = '200001';
    const resultado = FiscalValidators.validarConfig(config);
    assert.equal(resultado.valido, false);
    assert.ok(resultado.erros.some((erro) => erro.includes('CST 200')));
});

test('validarConfig exige cNBS quando o grupo IBS/CBS é emitido', () => {
    const config = configValida();
    config.servico.cNBS = '';
    const resultado = FiscalValidators.validarConfig(config);
    assert.equal(resultado.valido, false);
    assert.ok(resultado.erros.some((erro) => erro.includes('E0322')));
});

test('prévia XML sempre emite gIBSCBS (XSD oficial) envolvendo CST/cClassTrib', () => {
    const comCst000 = FiscalDps.gerarXmlDps({
        config: configValida(),
        dataCompetencia: '2026-11-01',
        valorServico: '100.00',
        dhEmi: new Date('2026-11-01T12:00:00-03:00')
    });
    assert.ok(comCst000.includes('<gIBSCBS><CST>000</CST><cClassTrib>000001</cClassTrib></gIBSCBS>'));

    const configCst200 = configValida();
    configCst200.servico.cClassTrib = '200001';
    const cst200 = FiscalDps.gerarXmlDps({
        config: configCst200,
        dataCompetencia: '2026-11-01',
        valorServico: '100.00',
        dhEmi: new Date('2026-11-01T12:00:00-03:00')
    });
    assert.ok(cst200.includes('<gIBSCBS><CST>200</CST><cClassTrib>200001</cClassTrib></gIBSCBS>'));
    assert.ok(!cst200.includes('<gIBSCBS/>'));
});

test('tribFed (PIS/COFINS) é opt-in na prévia XML', () => {
    const semTribFed = FiscalDps.gerarXmlDps({
        config: configValida(),
        dataCompetencia: '2026-11-01',
        valorServico: '100.00',
        dhEmi: new Date('2026-11-01T12:00:00-03:00')
    });
    assert.ok(!semTribFed.includes('<tribFed>'));

    const config = configValida();
    config.servico.tribFedPisCofins = '08';
    const comTribFed = FiscalDps.gerarXmlDps({
        config: config,
        dataCompetencia: '2026-11-01',
        valorServico: '100.00',
        dhEmi: new Date('2026-11-01T12:00:00-03:00')
    });
    assert.ok(comTribFed.includes('<tribFed><piscofins><CST>08</CST></piscofins></tribFed>'));
    const posTribMun = comTribFed.indexOf('<tribMun>');
    const posTribFed = comTribFed.indexOf('<tribFed>');
    const posTotTrib = comTribFed.indexOf('<totTrib>');
    assert.ok(posTribMun < posTribFed && posTribFed < posTotTrib);
});

test('validarConfig recusa CST de PIS/COFINS inválido', () => {
    const config = configValida();
    config.servico.tribFedPisCofins = '8';
    const resultado = FiscalValidators.validarConfig(config);
    assert.equal(resultado.valido, false);
    assert.ok(resultado.erros.some((erro) => erro.includes('PIS/COFINS')));
});

function dadosBackend(servicoExtra) {
    return {
        serie: '1',
        numeroDps: '1',
        dataCompetencia: '2026-11-01',
        valorServico: '100.00',
        prestador: {
            cnpj: '11222333000181',
            endereco: { codigoMunicipio: '3550308', cep: '01001000' },
            regTrib: { opSimpNac: '1', regEspTrib: '0' }
        },
        servico: Object.assign({
            cTribNac: '040101',
            cTribMun: '001',
            cNBS: '123012200',
            cIndOp: '100301',
            cClassTrib: '000001',
            descricao: 'Serviço',
            tribISSQN: '1',
            tpRetISSQN: '1'
        }, servicoExtra || {})
    };
}

test('preview frontend normaliza dígitos e coincide com o backend (pontuação/espaços)', () => {
    const config = configValida();
    config.servico.cTribMun = ' 0 0 1 ';
    config.servico.cNBS = '123.012.200';
    config.prestador.endereco.codigoMunicipio = '35.503.08';

    const front = FiscalDps.gerarXmlDps({
        config: config,
        dataCompetencia: '2026-11-01',
        valorServico: '100.00',
        dhEmi: DH_EMI
    });

    const back = BackendDps.gerarXmlDps(dadosBackend({
        cTribMun: ' 0 0 1 ',
        cNBS: '123.012.200'
    }), { dhEmi: DH_EMI }).xml;

    [front, back].forEach((xml) => {
        assert.match(xml, /<cNBS>123012200<\/cNBS>/);
        assert.match(xml, /<cTribMun>001<\/cTribMun>/);
        assert.match(xml, /<cTribNac>040101<\/cTribNac>/);
        assert.match(xml, /<cLocEmi>3550308<\/cLocEmi>/);
        assert.match(xml, /<cLocPrestacao>3550308<\/cLocPrestacao>/);
    });
});

test('preview frontend preserva zeros à esquerda', () => {
    const config = configValida();
    config.servico.cTribMun = '001';
    config.servico.cNBS = '000123400';

    const xml = FiscalDps.gerarXmlDps({
        config: config,
        dataCompetencia: '2026-11-01',
        valorServico: '100.00',
        dhEmi: DH_EMI
    });

    assert.match(xml, /<cTribMun>001<\/cTribMun>/);
    assert.match(xml, /<cNBS>000123400<\/cNBS>/);
});

test('preview frontend remove caracteres não numéricos e omite opcional vazio/ausente', () => {
    const comLetras = configValida();
    comLetras.servico.cNBS = 'ABC123';
    const xmlLetras = FiscalDps.gerarXmlDps({
        config: comLetras,
        dataCompetencia: '2026-11-01',
        valorServico: '100.00',
        dhEmi: DH_EMI
    });
    assert.match(xmlLetras, /<cNBS>123<\/cNBS>/);

    const vazio = configValida();
    vazio.servico.cNBS = '';
    const xmlVazio = FiscalDps.gerarXmlDps({
        config: vazio,
        dataCompetencia: '2026-11-01',
        valorServico: '100.00',
        dhEmi: DH_EMI
    });
    assert.ok(!xmlVazio.includes('<cNBS>'));

    const ausente = configValida();
    delete ausente.servico.cNBS;
    const xmlAusente = FiscalDps.gerarXmlDps({
        config: ausente,
        dataCompetencia: '2026-11-01',
        valorServico: '100.00',
        dhEmi: DH_EMI
    });
    assert.ok(!xmlAusente.includes('<cNBS>'));
});

function configEquivalente() {
    const config = FiscalConfig.configuracaoPadrao();
    config.ambiente = 'homologacao';
    config.serie = '1';
    config.proximoNumeroDps = '1';
    config.prestador.cnpj = '11222333000181';
    config.prestador.im = '';
    config.prestador.endereco = { codigoMunicipio: '3550308', cep: '01001000' };
    config.prestador.regTrib = { opSimpNac: '1', regEspTrib: '0' };
    config.servico = {
        cTribNac: '040101',
        cTribMun: '001',
        cNBS: '123012200',
        cIndOp: '100301',
        cClassTrib: '000001',
        descricao: 'Serviço',
        aliquota: '',
        tribISSQN: '1',
        tpRetISSQN: '1'
    };
    return config;
}

function normalizarXmlComparacao(xml) {
    return xml
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/\s+/g, '')
        .trim();
}

test('Teste E — prévia frontend e builder backend produzem XML equivalente', () => {
    const tomador = { documento: '52998224725', nome: 'Paciente Exemplo', email: 'p@e.com' };
    const front = FiscalDps.gerarXmlDps({
        config: configEquivalente(),
        serie: '1',
        numeroDps: '1',
        dataCompetencia: '2026-11-01',
        valorServico: '100.00',
        dhEmi: DH_EMI,
        tomador: tomador
    });
    const back = BackendDps.gerarXmlDps(Object.assign(dadosBackend(), {
        serie: '1',
        numeroDps: '1',
        dataCompetencia: '2026-11-01',
        valorServico: '100.00',
        tomador: tomador
    }), { dhEmi: DH_EMI }).xml;

    assert.equal(normalizarXmlComparacao(front), normalizarXmlComparacao(back));
});
