(function (global) {
    'use strict';

    const ABAS = Object.freeze({
        emitir: { painel: 'nfseAbaEmitir', botao: 'nfseTabEmitir' },
        prestador: { painel: 'nfseAbaPrestador', botao: 'nfseTabPrestador' },
        historico: { painel: 'nfseAbaHistorico', botao: 'nfseTabHistorico' }
    });
    const ALIASES = Object.freeze({ config: 'prestador' });
    const ORDEM = Object.keys(ABAS);
    let tecladoIniciado = false;

    function porId(id) {
        return document.getElementById(id);
    }

    function mostrar(aba) {
        const solicitada = ALIASES[aba] || aba;
        const alvo = ABAS[solicitada] ? solicitada : 'emitir';

        ORDEM.forEach(function (chave) {
            const definicao = ABAS[chave];
            const painel = porId(definicao.painel);
            const botao = porId(definicao.botao);
            const ativo = chave === alvo;
            if (painel) painel.style.display = ativo ? 'block' : 'none';
            if (botao) {
                botao.classList.toggle('active', ativo);
                botao.setAttribute('aria-selected', ativo ? 'true' : 'false');
                botao.setAttribute('tabindex', ativo ? '0' : '-1');
            }
        });

        // #fiscal continua sendo o wrapper do FiscalUI e só aparece em Dados do prestador.
        const fiscal = porId('fiscal');
        const abaFiscal = alvo === 'prestador';
        if (fiscal) fiscal.style.display = abaFiscal ? 'block' : 'none';

        // A antiga aba de configurações permanece apenas como área interna oculta,
        // preservando os campos e a compatibilidade com a configuração já salva.
        const configuracaoInterna = porId('nfseAbaConfig');
        if (configuracaoInterna) configuracaoInterna.style.display = 'none';

        // Garante que o FiscalUI esteja sincronizado ao abrir uma aba fiscal.
        if (abaFiscal && global.FiscalUI && typeof global.FiscalUI.sincronizarAutenticacao === 'function') {
            global.FiscalUI.sincronizarAutenticacao();
        }

        // Ao voltar para Emitir nota, relê apenas a configuração salva em memória.
        if (alvo === 'emitir' && global.NfseUI && typeof global.NfseUI.atualizarConfiguracao === 'function') {
            global.NfseUI.atualizarConfiguracao();
        }

        return alvo;
    }

    function focarAba(indice, botoes) {
        const chave = ORDEM[indice];
        const botao = botoes[indice];
        if (!chave || !botao) return;
        mostrar(chave);
        if (typeof botao.focus === 'function') botao.focus();
    }

    function aoTeclar(evento) {
        if (!evento || evento.altKey || evento.ctrlKey || evento.metaKey) return;
        const tablist = evento.currentTarget;
        if (!tablist || typeof tablist.querySelectorAll !== 'function') return;
        const botoes = Array.prototype.slice.call(tablist.querySelectorAll('[role="tab"]'));
        if (!botoes.length) return;
        const indice = botoes.indexOf(document.activeElement);
        if (indice < 0) return;

        let proximo = null;
        if (evento.key === 'ArrowRight') proximo = (indice + 1) % botoes.length;
        else if (evento.key === 'ArrowLeft') proximo = (indice - 1 + botoes.length) % botoes.length;
        else if (evento.key === 'Home') proximo = 0;
        else if (evento.key === 'End') proximo = botoes.length - 1;
        else return; // Enter e Espaço continuam com o comportamento nativo do botão.

        evento.preventDefault();
        focarAba(proximo, botoes);
    }

    function iniciarTeclado() {
        if (tecladoIniciado) return;
        const tablist = document.querySelector('.nfse-tabs[role="tablist"]')
            || document.querySelector('.nfse-tabs');
        if (!tablist) return;
        tecladoIniciado = true;
        tablist.addEventListener('keydown', aoTeclar);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', iniciarTeclado);
    } else {
        iniciarTeclado();
    }

    global.NfseTabs = {
        ABAS: ABAS,
        mostrar: mostrar,
        iniciarTeclado: iniciarTeclado
    };
})(typeof window !== 'undefined' ? window : globalThis);
