'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { criarDocumentoFake } = require('./helpers/fake-dom');

const TABS_PATH = path.join(__dirname, '..', 'src/nfse', 'tabs.js');

function montarAbas() {
    const dom = criarDocumentoFake();
    const tablist = dom.criar('nfseTabs', 'div');
    tablist.className = 'nfse-tabs';
    tablist.setAttribute('role', 'tablist');
    dom.definirQuery('.nfse-tabs[role="tablist"]', tablist);

    const definicoes = [
        ['nfseTabEmitir', 'nfseAbaEmitir', 'Emitir nota', true],
        ['nfseTabPrestador', 'nfseAbaPrestador', 'Dados do prestador', false],
        ['nfseTabConfig', 'nfseAbaConfig', 'Configurações fiscais', false],
        ['nfseTabHistorico', 'nfseAbaHistorico', 'Histórico de emissões', false]
    ];
    const botoes = [];
    definicoes.forEach(function (definicao) {
        const botao = dom.criar(definicao[0], 'button');
        botao.className = 'nfse-tab' + (definicao[3] ? ' active' : '');
        botao.setAttribute('role', 'tab');
        botao.setAttribute('aria-selected', definicao[3] ? 'true' : 'false');
        botao.setAttribute('tabindex', definicao[3] ? '0' : '-1');
        botao.textContent = definicao[2];
        tablist.appendChild(botao);
        botoes.push(botao);
        dom.criar(definicao[1], 'section');
    });
    dom.criar('fiscal', 'div');
    return { dom, tablist, botoes };
}

function carregarModulo(dom) {
    const chamadas = { fiscal: 0, configuracao: 0 };
    global.document = dom;
    global.window = globalThis;
    global.FiscalUI = {
        sincronizarAutenticacao: function () { chamadas.fiscal += 1; }
    };
    global.NfseUI = {
        atualizarConfiguracao: function () { chamadas.configuracao += 1; }
    };
    delete global.NfseTabs;
    delete require.cache[require.resolve(TABS_PATH)];
    require(TABS_PATH);
    return { abas: global.NfseTabs, chamadas };
}

test('abas NFS-e navegam com setas, Home e End e mantêm Enter/Espaço nativos', () => {
    const montado = montarAbas();
    const modulo = carregarModulo(montado.dom);
    const abas = modulo.abas;
    const botoes = montado.botoes;
    const dom = montado.dom;

    abas.mostrar('emitir');
    assert.equal(dom.getElementById('nfseAbaEmitir').style.display, 'block');
    assert.equal(dom.getElementById('nfseAbaHistorico').style.display, 'none');
    assert.equal(botoes[0].getAttribute('tabindex'), '0');
    assert.equal(botoes[1].getAttribute('tabindex'), '-1');

    botoes[0].focus();
    let evento = montado.tablist.dispatch({ key: 'ArrowRight' });
    assert.equal(evento.defaultPrevented, true);
    assert.equal(dom.activeElement, botoes[1]);
    assert.equal(dom.getElementById('nfseAbaPrestador').style.display, 'block');
    assert.equal(dom.getElementById('nfseAbaEmitir').style.display, 'none');
    assert.equal(botoes[1].getAttribute('aria-selected'), 'true');
    assert.equal(botoes[1].getAttribute('tabindex'), '0');
    assert.equal(botoes[0].getAttribute('aria-selected'), 'false');
    assert.equal(botoes[0].getAttribute('tabindex'), '-1');
    assert.equal(dom.getElementById('fiscal').style.display, 'block');
    assert.equal(modulo.chamadas.fiscal, 1);

    evento = montado.tablist.dispatch({ key: 'ArrowLeft' });
    assert.equal(evento.defaultPrevented, true);
    assert.equal(dom.activeElement, botoes[0]);
    assert.equal(dom.getElementById('fiscal').style.display, 'none');

    botoes[3].focus();
    evento = montado.tablist.dispatch({ key: 'Home' });
    assert.equal(evento.defaultPrevented, true);
    assert.equal(dom.activeElement, botoes[0]);

    botoes[1].focus();
    evento = montado.tablist.dispatch({ key: 'End' });
    assert.equal(evento.defaultPrevented, true);
    assert.equal(dom.activeElement, botoes[3]);
    assert.equal(dom.getElementById('nfseAbaHistorico').style.display, 'block');
    assert.equal(botoes[3].getAttribute('aria-selected'), 'true');

    botoes[0].focus();
    evento = montado.tablist.dispatch({ key: 'Enter' });
    assert.equal(evento.defaultPrevented, false);
    assert.equal(dom.activeElement, botoes[0]);

    evento = montado.tablist.dispatch({ key: ' ' });
    assert.equal(evento.defaultPrevented, false);
    assert.equal(dom.activeElement, botoes[0]);

    // Voltar para Emitir atualiza somente a configuração em memória.
    const antes = modulo.chamadas.configuracao;
    abas.mostrar('emitir');
    assert.equal(modulo.chamadas.configuracao, antes + 1);
});
