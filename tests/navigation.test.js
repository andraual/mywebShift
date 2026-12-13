const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(raiz, 'app.js'), 'utf8');
const nfseUi = fs.readFileSync(path.join(raiz, 'src/nfse/ui.js'), 'utf8');
const fiscalUi = fs.readFileSync(path.join(raiz, 'src/fiscal/ui.js'), 'utf8');
const styles = fs.readFileSync(path.join(raiz, 'styles.css'), 'utf8');

function blocoMainBtns() {
    const inicio = html.indexOf('<div class="main-btns">');
    assert.ok(inicio >= 0, 'Menu principal não encontrado no index.html');
    const fim = html.indexOf('</div>', inicio);
    assert.ok(fim > inicio, 'Fim do menu principal não encontrado');
    return html.slice(inicio, fim);
}

test('menu principal tem exatamente os cinco itens na ordem definida', () => {
    const bloco = blocoMainBtns();
    const botoes = Array.from(bloco.matchAll(
        /<button class="main-btn"[^>]*data-section="([^"]+)"[^>]*>[\s\S]*?<span>([^<]+)<\/span>/g
    )).map(function (achado) {
        return { secao: achado[1], rotulo: achado[2].trim() };
    });

    assert.deepEqual(botoes.map(function (item) { return item.secao; }), [
        'calendario',
        'cadastro',
        'unidades',
        'resumo',
        'nfse'
    ]);
    assert.deepEqual(botoes.map(function (item) { return item.rotulo; }), [
        'Calendário',
        'Plantões',
        'Unidades',
        'Financeiro',
        'NFS-e'
    ]);
    assert.equal(bloco.includes('data-section="fiscal"'), false, 'Botão principal Fiscal não deve existir');
});

test('menu NFS-e tem três abas e três painéis visíveis, mantendo a configuração interna oculta', () => {
    const rotulos = Array.from(html.matchAll(
        /class="nfse-tab[^"]*" id="nfseTab[^"]*"[^>]*>([^<]+)<\/button>/g
    )).map(function (achado) {
        return achado[1].trim();
    });
    assert.deepEqual(rotulos, [
        'Emitir nota',
        'Dados do prestador',
        'Histórico de emissões'
    ]);

    [
        ['nfseTabEmitir', 'nfseAbaEmitir'],
        ['nfseTabPrestador', 'nfseAbaPrestador'],
        ['nfseTabHistorico', 'nfseAbaHistorico']
    ].forEach(function (par) {
        assert.ok(html.includes('id="' + par[0] + '"'), 'Aba ausente: ' + par[0]);
        assert.ok(html.includes('id="' + par[1] + '"'), 'Painel ausente: ' + par[1]);
    });

    assert.equal(html.includes('id="nfseTabConfig"'), false, 'Aba Configurações fiscais não deve estar visível');
    assert.ok(html.includes('id="nfseAbaConfig"'), 'Configuração interna deve ser preservada');
    assert.match(html, /id="nfseAbaConfig"[^>]*style="display:none;"/);
});

test('seção fiscal foi movida para dentro da seção NFS-e sem duplicar o formulário', () => {
    const inicioNfse = html.indexOf('<div id="nfse"');
    const fimNfse = html.indexOf('<!-- Modal de Cadastro/Edição de Unidade -->', inicioNfse);
    assert.ok(inicioNfse >= 0 && fimNfse > inicioNfse, 'Seção NFS-e não delimitada');

    const nfse = html.slice(inicioNfse, fimNfse);
    assert.ok(nfse.includes('<div id="fiscal"'), '#fiscal deve estar dentro de #nfse');
    assert.ok(nfse.includes('<form id="formFiscalConfig"'), 'Formulário fiscal deve estar dentro de #nfse');
    assert.ok(nfse.indexOf('<form id="formFiscalConfig"') < nfse.indexOf('<div id="fiscal"'),
        '#fiscal deve ser o wrapper interno do formulário fiscal');
    assert.equal((html.match(/id="formFiscalConfig"/g) || []).length, 1,
        'Deve existir apenas um formFiscalConfig');
    assert.equal(html.includes('src/fiscal/ui.bridge-patch.js'), false,
        'ui.bridge-patch.js não deve ser carregado');
});

test('IDs do documento são únicos', () => {
    const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g)).map(function (achado) {
        return achado[1];
    });
    const unicos = new Set(ids);
    assert.equal(unicos.size, ids.length, 'Existem IDs duplicados no index.html');
});

test('Emitir nota encaminha para a extensão e a lista fica no Histórico', () => {
    const inicioEmitir = html.indexOf('id="nfseAbaEmitir"');
    const fimEmitir = html.indexOf('id="formFiscalConfig"', inicioEmitir);
    const inicioHistorico = html.indexOf('id="nfseAbaHistorico"');
    const fimHistorico = html.indexOf('</div>', html.indexOf('id="nfseHistorico"', inicioHistorico));

    assert.ok(inicioEmitir >= 0 && fimEmitir > inicioEmitir, 'Painel Emitir nota não delimitado');
    const emitir = html.slice(inicioEmitir, fimEmitir);
    assert.ok(emitir.includes('id="nfseEmitirNota"'), 'Botão Emitir nota deve estar em Emitir nota');
    assert.equal(emitir.includes('id="nfseHistorico"'), false, 'Lista do histórico não deve ficar em Emitir nota');
    ['nfsePdf', 'nfseAnalisarPdf', 'nfsePreencher', 'nfseVerificar', 'nfseCapturar', 'nfseSalvarHistorico', 'nfseAgentUrl']
        .forEach(function (id) {
            assert.equal(emitir.includes('id="' + id + '"'), false, 'Controle antigo não deve permanecer: ' + id);
        });

    assert.ok(inicioHistorico >= 0 && fimHistorico > inicioHistorico, 'Painel Histórico não delimitado');
    const historico = html.slice(inicioHistorico, fimHistorico);
    assert.ok(historico.includes('id="nfseHistorico"'), 'Lista do histórico deve estar na aba Histórico');
});

test('app.js expõe mostrarNfseAba e preserva o alias mostrarSecao("fiscal")', () => {
    assert.match(app, /function mostrarNfseAba\s*\(/);
    assert.match(app, /window\.mostrarNfseAba\s*=\s*mostrarNfseAba/);
    assert.match(app, /secao === 'fiscal'/);
    assert.match(app, /secao = 'nfse'/);
    assert.match(app, /abaNfse = 'prestador'/);
    assert.doesNotMatch(app, /getElementById\('fiscal'\)\.style\.display\s*=\s*\(secao === 'fiscal'\)/);
});

test('NfseUI expõe atualização leve da configuração fiscal', () => {
    assert.match(nfseUi, /function atualizarConfiguracao\s*\(/);
    assert.match(nfseUi, /atualizarConfiguracao:\s*atualizarConfiguracao/);
    assert.match(nfseUi, /renderResumo\(\)/);
});

test('abas NFS-e têm tabindex inicial e módulo de teclado antes do app', () => {
    const abas = Array.from(html.matchAll(
        /id="(nfseTab[^"]+)"[^>]*tabindex="(-?\d+)"/g
    )).map(function (achado) {
        return { id: achado[1], tabindex: achado[2] };
    });
    assert.deepEqual(abas, [
        { id: 'nfseTabEmitir', tabindex: '0' },
        { id: 'nfseTabPrestador', tabindex: '-1' },
        { id: 'nfseTabHistorico', tabindex: '-1' }
    ]);

    const posicaoTabs = html.indexOf('src="src/nfse/tabs.js"');
    assert.ok(posicaoTabs > html.indexOf('src="src/nfse/ui.js"'), 'tabs.js deve vir depois de ui.js');
    assert.ok(posicaoTabs < html.indexOf('src="app.js"'), 'tabs.js deve vir antes de app.js');
    assert.match(app, /window\.NfseTabs\.mostrar/);
});

test('alias Fiscal preserva a NFS-e carregada para o usuário autenticado', () => {
    assert.match(app, /function nfseJaCarregadaParaAlias\s*\(/);
    assert.match(app, /window\.NfseUI\.estaCarregada/);
    assert.match(app, /if \(!aliasFiscal \|\| !nfseJaCarregadaParaAlias\(\)\)/);
    assert.match(nfseUi, /estaCarregada:\s*estaCarregada/);
    assert.match(nfseUi, /uidCarregado === user\.uid/);
});

test('contador limita o card único e mantém o menu normal responsivo', () => {
    assert.match(styles, /\.main-btns\s*\{[\s\S]*?grid-template-columns:\s*repeat\(auto-fit,\s*minmax\(180px,\s*1fr\)\)/);
    assert.match(styles, /\.main-btns\.main-btns-contador\s*\{[\s\S]*?max-width:\s*240px/);
    assert.match(styles, /@media \(max-width: 768px\)[\s\S]*?\.main-btns\.main-btns-contador\s*\{[\s\S]*?max-width:\s*100%/);
    assert.match(app, /classList\.toggle\('main-btns-contador', isContador\)/);
});

test('FiscalUI continua encontrando todos os seus campos no HTML', () => {
    const ids = new Set(Array.from(fiscalUi.matchAll(
        /(?:porId|definirValor|valor|preencherSelect)\('([^']+)'/g
    )).map(function (achado) {
        return achado[1];
    }));
    ids.forEach(function (id) {
        assert.ok(html.includes('id="' + id + '"'), 'ID do FiscalUI ausente no index.html: ' + id);
    });
});
