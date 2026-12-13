const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
const ui = fs.readFileSync(path.join(raiz, 'src/nfse/ui.js'), 'utf8');
const unidades = fs.readFileSync(path.join(raiz, 'unidades.js'), 'utf8');
const regras = fs.readFileSync(path.join(raiz, 'firestore.rules'), 'utf8');
const fiscalConfig = fs.readFileSync(path.join(raiz, 'src/fiscal/config.js'), 'utf8');

function idsReferenciados(fonte) {
    const encontrados = new Set();
    const padrao = /(?:porId|bind)\('([^']+)'/g;
    let achado;
    while ((achado = padrao.exec(fonte))) encontrados.add(achado[1]);
    return Array.from(encontrados);
}

test('todos os IDs usados pela interface NFS-e existem no HTML', () => {
    idsReferenciados(ui).forEach((id) => {
        assert.ok(html.includes('id="' + id + '"'), 'ID ausente no index.html: ' + id);
    });
});

test('módulos NFS-e carregam antes da interface e da inicialização do app', () => {
    const ordem = [
        'src/nfse/money.js',
        'src/nfse/billing.js',
        'src/nfse/dps-payload.js',
        'src/nfse/emission-store.js',
        'src/nfse/agent-client.js',
        'src/nfse/extension-bridge.js',
        'src/nfse/ui.js',
        'firebase-config.js',
        'app.js',
        'unidades.js'
    ];
    let anterior = -1;
    ordem.forEach((arquivo) => {
        const posicao = html.indexOf('src="' + arquivo + '"');
        assert.ok(posicao >= 0, 'Script ausente: ' + arquivo);
        assert.ok(posicao > anterior, 'Ordem de scripts inválida em: ' + arquivo);
        anterior = posicao;
    });
});

test('modal de unidade expõe os campos do tomador e a lista persistida', () => {
    ['unidadeTomadorDocumento', 'unidadeTomadorNome', 'unidadeTomadorEmail'].forEach((id) => {
        assert.ok(html.includes('id="' + id + '"'), 'Campo do tomador ausente: ' + id);
    });
    assert.match(unidades, /unidadeData\.tomador\s*=\s*\{/);
    assert.match(unidades, /FieldValue\.delete\(\)/);
});

test('HTML usa o mesmo cTribMun padrão da configuração fiscal central', () => {
    const padrao = /cTribMun:\s*'(\d{3})'/.exec(fiscalConfig);
    const campo = /id="fiscalCTribMun"[^>]*value="(\d{3})"/.exec(html);
    assert.ok(padrao, 'Default de cTribMun não encontrado em src/fiscal/config.js');
    assert.ok(campo, 'Campo fiscalCTribMun não encontrado no index.html');
    assert.equal(campo[1], padrao[1]);
});

test('histórico NFS-e tem regra própria e não permite exclusão', () => {
    assert.match(regras, /match \/users\/\{uid\}\/nfse_emissoes\/\{emissaoId\}/);
    assert.match(regras, /statusNfseValido/);
    assert.match(regras, /allow delete: if false/);
});
