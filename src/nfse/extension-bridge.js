/**
 * Ponte da página MyShift para a extensão de navegador.
 *
 * O transporte continua sendo o `postMessage` same-origin já usado pela
 * configuração fiscal. A extensão responde pelo bridge `myshift-bridge.js`.
 * Nenhuma emissão é transmitida por este módulo: ele apenas entrega os dados
 * calculados para preenchimento assistido no Emissor Nacional.
 */
(function (global) {
    'use strict';

    const TIPO_REQUISICAO = 'MWS_NFSE_EMISSION_REQUEST';
    const TIPO_RESPOSTA = 'MWS_NFSE_EMISSION_RESPONSE';
    const TIMEOUT_PADRAO_MS = 7000;

    function criarErro(codigo, mensagem) {
        const erro = new Error(mensagem);
        erro.codigo = codigo;
        return erro;
    }

    function origemAtual() {
        try {
            const origem = global.location && global.location.origin;
            return origem && origem !== 'null' ? origem : '';
        } catch (erro) {
            return '';
        }
    }

    function gerarRequestId() {
        return 'mws-emissao-' + Date.now() + '-' + Math.random().toString(16).slice(2);
    }

    function prepararEmissao(dados, opcoes) {
        const o = opcoes || {};
        const timeoutMs = Number(o.timeoutMs) > 0 ? Number(o.timeoutMs) : TIMEOUT_PADRAO_MS;

        return new Promise(function (resolve, reject) {
            if (!dados || typeof dados !== 'object') {
                reject(criarErro('dados_invalidos', 'Dados da emissão não foram preparados.'));
                return;
            }
            if (dados.bloqueioEmissaoReal !== true) {
                reject(criarErro('emissao_nao_bloqueada', 'A preparação foi recusada porque a emissão real não está bloqueada.'));
                return;
            }
            if (typeof global.postMessage !== 'function' || typeof global.addEventListener !== 'function') {
                reject(criarErro('ponte_indisponivel', 'A ponte de comunicação com a extensão não está disponível.'));
                return;
            }

            const requestId = gerarRequestId();
            const origem = origemAtual();
            let concluido = false;

            function limpar() {
                global.removeEventListener('message', aoReceber);
                clearTimeout(timer);
            }

            function finalizarErro(codigo, mensagem) {
                if (concluido) return;
                concluido = true;
                limpar();
                reject(criarErro(codigo, mensagem));
            }

            function aoReceber(event) {
                const resposta = event && event.data;
                if (!resposta || resposta.type !== TIPO_RESPOSTA) return;
                if (event.source !== global) return;
                if (origem && event.origin !== origem) return;
                if (resposta.requestId !== requestId) return;

                if (resposta.ok) {
                    if (concluido) return;
                    concluido = true;
                    limpar();
                    resolve(resposta);
                    return;
                }

                finalizarErro(
                    resposta.codigo || 'falha_extensao',
                    resposta.erro || 'A extensão não conseguiu preparar o preenchimento.'
                );
            }

            const timer = setTimeout(function () {
                finalizarErro(
                    'extensao_indisponivel',
                    'Extensão MyShift NFS-e não encontrada ou desconectada. Ative a extensão, recarregue o MyShift e tente novamente.'
                );
            }, timeoutMs);

            global.addEventListener('message', aoReceber);

            try {
                global.postMessage({
                    type: TIPO_REQUISICAO,
                    requestId: requestId,
                    origem: origem,
                    dados: dados
                }, origem || '*');
            } catch (erro) {
                finalizarErro('ponte_indisponivel', 'Não foi possível enviar os dados para a extensão.');
            }
        });
    }

    const api = {
        TIPO_REQUISICAO,
        TIPO_RESPOSTA,
        prepararEmissao
    };

    global.NfseExtensionBridge = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
