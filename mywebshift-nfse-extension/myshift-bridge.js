// MyShift NFS-e - Bridge content script (runs on MyShift web app pages)
// Responsabilidade: atender solicitações da extensão e obter configuração fiscal
// do contexto da página MyShift (mesma origem), sem expor dados a terceiros.

(function () {
  'use strict';

  const ORIGEM_ESPERADA = window.location.origin;
  const ORIGEM_POST = ORIGEM_ESPERADA && ORIGEM_ESPERADA !== 'null' ? ORIGEM_ESPERADA : '*';
  const TIMEOUT_MS = 5000;
  const TIPO_EMISSAO_REQUEST = 'MWS_NFSE_EMISSION_REQUEST';
  const TIPO_EMISSAO_RESPONSE = 'MWS_NFSE_EMISSION_RESPONSE';

  function gerarRequestId() {
    return 'mws-' + Date.now() + '-' + Math.random().toString(16).slice(2);
  }

  function solicitarConfigAoMyShift() {
    return new Promise((resolve) => {
      const requestId = gerarRequestId();
      let concluido = false;

      const finalizar = (resultado) => {
        if (concluido) return;
        concluido = true;
        window.removeEventListener('message', onMessage);
        clearTimeout(timer);
        resolve(resultado);
      };

      const onMessage = (event) => {
        const data = event && event.data;
        if (!data || data.type !== 'MWS_FISCAL_CONFIG_RESPONSE') return;
        if (event.source !== window) return;
        if (event.origin !== ORIGEM_ESPERADA) return;
        if (data.requestId !== requestId) return;

        if (data.ok && data.configuracao && typeof data.configuracao === 'object') {
          finalizar({
            ok: true,
            uid: data.uid || null,
            configuracao: data.configuracao,
            origem: event.origin
          });
          return;
        }

        finalizar({
          ok: false,
          erro: data.erro || 'Configuração fiscal não disponível no MyShift.',
          uid: data.uid || null,
          origem: event.origin
        });
      };

      const timer = setTimeout(() => {
        finalizar({
          ok: false,
          erro: 'Timeout ao solicitar configuração fiscal ao MyShift. Verifique se o MyShift está aberto e logado.'
        });
      }, TIMEOUT_MS);

      window.addEventListener('message', onMessage);

      try {
        window.postMessage({
          type: 'MWS_FISCAL_CONFIG_REQUEST',
          requestId: requestId,
          origem: ORIGEM_ESPERADA
        }, ORIGEM_ESPERADA);
      } catch (e) {
        finalizar({ ok: false, erro: 'Falha ao solicitar configuração fiscal ao MyShift.' });
      }
    });
  }

  function responderEmissao(requestId, resultado) {
    try {
      window.postMessage(Object.assign({
        type: TIPO_EMISSAO_RESPONSE,
        requestId: requestId
      }, resultado || { ok: false, codigo: 'erro_interno', erro: 'Resposta inválida da extensão.' }), ORIGEM_POST);
    } catch (erro) {
      // A página pode ter sido fechada durante a operação.
    }
  }

  function atenderPedidoDeEmissao(event) {
    const data = event && event.data;
    if (!data || data.type !== TIPO_EMISSAO_REQUEST) return;
    if (event.source !== window) return;
    if (event.origin !== ORIGEM_ESPERADA) return;

    const requestId = data.requestId;
    if (typeof requestId !== 'string' || !requestId) return;

    if (!data.dados || typeof data.dados !== 'object') {
      responderEmissao(requestId, {
        ok: false,
        codigo: 'dados_invalidos',
        erro: 'Os dados da emissão não foram preparados.'
      });
      return;
    }

    try {
      chrome.runtime.sendMessage({
        action: 'myshift:preparar-emissao',
        requestId: requestId,
        dados: data.dados
      }, (resposta) => {
        if (chrome.runtime.lastError) {
          responderEmissao(requestId, {
            ok: false,
            codigo: 'extensao_indisponivel',
            erro: chrome.runtime.lastError.message || 'A extensão não respondeu.'
          });
          return;
        }
        if (!resposta || typeof resposta !== 'object') {
          responderEmissao(requestId, {
            ok: false,
            codigo: 'resposta_invalida',
            erro: 'A extensão retornou uma resposta inválida.'
          });
          return;
        }
        responderEmissao(requestId, resposta);
      });
    } catch (erro) {
      responderEmissao(requestId, {
        ok: false,
        codigo: 'extensao_indisponivel',
        erro: 'Não foi possível contatar a extensão MyShift NFS-e.'
      });
    }
  }

  window.addEventListener('message', atenderPedidoDeEmissao);

  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (!request || request.action !== 'myshift:obter-config-fiscal') {
      return false;
    }

    // Responde apenas quando chamado pela própria extensão (mensagens runtime vêm da extensão).
    // sender.id é verificado implicitamente pelo runtime; reforçamos checagem básica.
    if (!sender || (sender.id && sender.id !== chrome.runtime.id)) {
      sendResponse({ ok: false, erro: 'Origem da solicitação não autorizada.' });
      return false;
    }

    solicitarConfigAoMyShift().then((resultado) => {
      sendResponse(resultado);
    }).catch((err) => {
      sendResponse({ ok: false, erro: err && err.message ? err.message : 'Erro ao obter configuração fiscal.' });
    });

    return true; // resposta assíncrona
  });
})();
