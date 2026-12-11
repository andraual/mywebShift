const test = require('node:test');
const assert = require('node:assert/strict');

const Store = require('../src/nfse/emission-store.js');

const grupo = {
    competencia: '2026-11',
    unidadeChave: 'id:u1',
    unidadeId: 'u1',
    unidadeNome: 'Hospital Central',
    local: 'Hospital Central',
    valorCentavos: 120000,
    horas: 12,
    quantidadePlantoes: 1,
    origemCanonica: '2026-11|id:u1|p1:2026-11-02:12:120000',
    tomador: { documento: '11222333000181', nome: 'Hospital Central Ltda', email: 'fiscal@central.test' },
    avisos: []
};

const config = {
    ambiente: 'homologacao',
    prestador: { cnpj: '11222333000181', razaoSocial: 'Clínica Exemplo', im: '123' },
    servico: {
        cTribNac: '040101',
        cTribMun: '001',
        cNBS: '123012200',
        cIndOp: '100301',
        cClassTrib: '000001',
        descricao: 'Serviços médicos'
    }
};

test('gera id determinístico para impedir duplicidade', async () => {
    const a = await Store.criarId('uid1', grupo.competencia, grupo.unidadeChave, grupo.valorCentavos, grupo.origemCanonica);
    const b = await Store.criarId('uid1', grupo.competencia, grupo.unidadeChave, grupo.valorCentavos, grupo.origemCanonica);
    const c = await Store.criarId('uid1', grupo.competencia, grupo.unidadeChave, 999, grupo.origemCanonica);
    assert.equal(a, b);
    assert.notEqual(a, c);
    assert.match(a, /^nfse_[a-f0-9]{40}$/);
});

test('monta registro com snapshot mínimo e status válido', () => {
    const registro = Store.montarRegistro('uid1', grupo, {
        emissaoId: 'nfse_abc',
        status: 'conferido',
        config: config,
        conferencia: {
            valorCentavos: 120000,
            metodo: 'texto',
            confianca: 0.95,
            hashSha256: 'hash',
            nomeArquivo: 'fatura.pdf'
        }
    });

    assert.equal(registro.uid, 'uid1');
    assert.equal(registro.emissaoId, 'nfse_abc');
    assert.equal(registro.status, 'conferido');
    assert.equal(registro.faturamento.valorCentavos, 120000);
    assert.equal(registro.tomador.documento, '11222333000181');
    assert.equal(registro.conferenciaPdf.metodo, 'texto');
    assert.equal(registro.prestador.ambiente, 'homologacao');
});

test('mantém emitida e indeterminada imutáveis', () => {
    assert.equal(Store.podeAtualizar('rascunho'), true);
    assert.equal(Store.podeAtualizar('conferido'), true);
    assert.equal(Store.podeAtualizar('emitida'), false);
    assert.equal(Store.podeAtualizar('indeterminado'), false);
    assert.equal(Store.statusLabel('preenchido_aguardando_autorizacao'), 'Preenchido — aguardando autorização');
    assert.equal(Store.statusLabel('emitida'), 'Emitida');
});
