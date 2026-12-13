// MyShift NFS-e - Service Worker (Manifest V3)
// Gerencia o ciclo de vida da extensão e ponte de configuração fiscal.

const MWS_ORIGENS_PERMITIDAS = [
  'https://www.myshift.com.br/',
  'https://mywebshift.web.app/',
  'https://mywebshift.firebaseapp.com/'
];

const MWS_TIPO_EMISSAO_REQUEST = 'myshift:preparar-emissao';
const MWS_TIPO_EMISSAO_RESPONSE = 'myshift:emissao-resposta';
const MWS_CHAVE_EMISSAO_PENDENTE = 'nfseEmissaoPendente';
const MWS_TIMEOUT_ABA_EMISSOR_MS = 7000;

function ehOrigemMyShift(url) {
  if (typeof url !== 'string') return false;
  return MWS_ORIGENS_PERMITIDAS.some((origem) => url.startsWith(origem));
}

function ehUrlEmissor(url) {
  if (typeof url !== 'string' || !url) return false;
  let parsed;
  try {
    parsed = new URL(url);
  } catch (erro) {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = String(parsed.hostname || '').toLowerCase();
  return host === 'nfse.gov.br' || host.endsWith('.nfse.gov.br');
}

function encontrarAbaMyShift() {
  return new Promise((resolve) => {
    chrome.tabs.query({}, (tabs) => {
      if (chrome.runtime.lastError) {
        resolve({ erro: 'Não foi possível consultar abas do navegador.' });
        return;
      }
      const aba = (tabs || []).find((t) => ehOrigemMyShift(t.url || ''));
      if (!aba) {
        resolve({ erro: 'Abra o MyShift (https://www.myshift.com.br) e faça login para carregar a configuração fiscal.' });
        return;
      }
      resolve({ aba });
    });
  });
}

function encontrarAbaEmissor() {
  return new Promise((resolve) => {
    chrome.tabs.query({}, (tabs) => {
      if (chrome.runtime.lastError) {
        resolve({ erro: 'Não foi possível consultar as abas do navegador.' });
        return;
      }
      const aba = (tabs || []).find((t) => ehUrlEmissor(t.url || ''));
      if (!aba) {
        resolve({ erro: 'O Emissor Nacional não está aberto. Abra o portal e faça login para receber o preenchimento.' });
        return;
      }
      resolve({ aba });
    });
  });
}

function validarDadosEmissao(dados) {
  if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
    return { ok: false, codigo: 'dados_invalidos', erro: 'Dados da emissão não foram preparados.' };
  }
  if (dados.bloqueioEmissaoReal !== true) {
    return { ok: false, codigo: 'emissao_nao_bloqueada', erro: 'A preparação foi recusada porque a emissão real não está bloqueada.' };
  }
  const prestador = dados.prestador && typeof dados.prestador === 'object' ? dados.prestador : null;
  const tomador = dados.tomador && typeof dados.tomador === 'object' ? dados.tomador : null;
  if (!prestador || !String(prestador.documento || '').replace(/\D/g, '')) {
    return { ok: false, codigo: 'prestador_incompleto', erro: 'O prestador não possui documento cadastrado.' };
  }
  if (!tomador || !String(tomador.documento || '').replace(/\D/g, '')) {
    return { ok: false, codigo: 'tomador_incompleto', erro: 'O tomador não possui documento cadastrado na unidade.' };
  }
  if (!String(dados.competencia || '').trim()) {
    return { ok: false, codigo: 'competencia_ausente', erro: 'A competência da emissão não foi informada.' };
  }
  return { ok: true };
}

function armazenarEmissaoPendente(dados, requestId) {
  return new Promise((resolve) => {
    if (!chrome.storage || !chrome.storage.local || !chrome.storage.local.set) {
      resolve({ ok: false, erro: 'Armazenamento da extensão indisponível.' });
      return;
    }
    const pendente = {
      dados: dados,
      requestId: requestId || null,
      recebidoEm: new Date().toISOString()
    };
    try {
      chrome.storage.local.set({ [MWS_CHAVE_EMISSAO_PENDENTE]: pendente }, () => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, erro: chrome.runtime.lastError.message || 'Falha ao armazenar os dados da emissão.' });
          return;
        }
        resolve({ ok: true, pendente: pendente });
      });
    } catch (erro) {
      resolve({ ok: false, erro: 'Falha ao armazenar os dados da emissão.' });
    }
  });
}

function enviarEmissaoParaAba(aba, dados) {
  return new Promise((resolve) => {
    if (!aba || typeof aba.id !== 'number') {
      resolve({ ok: false, codigo: 'emissor_indisponivel', erro: 'Aba do Emissor Nacional não encontrada.' });
      return;
    }

    let concluido = false;
    const timer = setTimeout(() => {
      if (concluido) return;
      concluido = true;
      resolve({
        ok: true,
        status: 'aguardando_emissor',
        mensagem: 'Emissor Nacional encontrado, mas ainda não respondeu. Recarregue o portal e use o botão da extensão para preencher.'
      });
    }, MWS_TIMEOUT_ABA_EMISSOR_MS);

    try {
      chrome.tabs.sendMessage(aba.id, {
        action: 'myshift:preencher-emissao',
        dados: dados
      }, (resposta) => {
        if (concluido) return;
        concluido = true;
        clearTimeout(timer);

        if (chrome.runtime.lastError) {
          const msg = chrome.runtime.lastError.message || '';
          if (msg.includes('Could not establish connection') || msg.includes('Receiving end does not exist')) {
            resolve({
              ok: true,
              status: 'aguardando_emissor',
              mensagem: 'O Emissor Nacional está aberto, mas a extensão ainda não foi carregada. Recarregue o portal e tente novamente.'
            });
            return;
          }
          resolve({ ok: false, codigo: 'falha_comunicacao', erro: 'Falha de comunicação com o Emissor Nacional: ' + msg });
          return;
        }

        if (!resposta || typeof resposta !== 'object') {
          resolve({ ok: false, codigo: 'resposta_invalida', erro: 'O Emissor Nacional retornou uma resposta inválida.' });
          return;
        }

        const preenchidos = Array.isArray(resposta.preenchidos) ? resposta.preenchidos : [];
        const naoEncontrados = Array.isArray(resposta.naoEncontrados) ? resposta.naoEncontrados : [];
        const falhas = Array.isArray(resposta.falhas) ? resposta.falhas : [];

        if (resposta.ok === true || resposta.status === 'concluido') {
          resolve({
            ok: true,
            status: 'preenchido',
            mensagem: resposta.mensagem || 'Preenchimento assistido concluído.',
            preenchidos: preenchidos,
            naoEncontrados: naoEncontrados,
            falhas: falhas
          });
          return;
        }

        if (preenchidos.length > 0) {
          resolve({
            ok: true,
            status: 'preenchimento_parcial',
            mensagem: resposta.mensagem || 'Preenchimento concluído com avisos.',
            preenchidos: preenchidos,
            naoEncontrados: naoEncontrados,
            falhas: falhas
          });
          return;
        }

        resolve({
          ok: false,
          codigo: 'falha_preenchimento',
          erro: resposta.mensagem || 'Não foi possível preencher os campos no Emissor Nacional.'
        });
      });
    } catch (erro) {
      if (concluido) return;
      concluido = true;
      clearTimeout(timer);
      resolve({ ok: false, codigo: 'falha_comunicacao', erro: 'Não foi possível enviar os dados ao Emissor Nacional.' });
    }
  });
}

async function prepararEmissao(dados, requestId) {
  const validacao = validarDadosEmissao(dados);
  if (!validacao.ok) return validacao;

  const armazenado = await armazenarEmissaoPendente(dados, requestId);
  if (!armazenado.ok) {
    return { ok: false, codigo: 'armazenamento_indisponivel', erro: armazenado.erro };
  }

  const encontrado = await encontrarAbaEmissor();
  if (!encontrado.aba) {
    return {
      ok: true,
      status: 'aguardando_emissor',
      mensagem: encontrado.erro || 'O Emissor Nacional não está aberto.',
      pendente: true
    };
  }

  const resposta = await enviarEmissaoParaAba(encontrado.aba, dados);
  return Object.assign({ pendente: false }, resposta);
}

function remetenteMyShiftAutorizado(sender) {
  if (!sender || sender.id !== chrome.runtime.id) return false;
  const url = sender.tab && sender.tab.url ? sender.tab.url : '';
  return ehOrigemMyShift(url);
}

function remetenteExtensaoAutorizado(sender) {
  return Boolean(sender && sender.id === chrome.runtime.id);
}

function solicitarConfigAoMyShift() {
  return new Promise(async (resolve) => {
    const encontrado = await encontrarAbaMyShift();
    if (encontrado.erro || !encontrado.aba || typeof encontrado.aba.id !== 'number') {
      resolve({ ok: false, erro: encontrado.erro || 'Aba do MyShift não encontrada.' });
      return;
    }

    let concluido = false;
    const timer = setTimeout(() => {
      if (concluido) return;
      concluido = true;
      resolve({ ok: false, erro: 'Timeout ao obter configuração fiscal do MyShift.' });
    }, 7000);

    try {
      chrome.tabs.sendMessage(encontrado.aba.id, { action: 'myshift:obter-config-fiscal' }, (resposta) => {
        if (concluido) return;
        concluido = true;
        clearTimeout(timer);

        if (chrome.runtime.lastError) {
          const msg = chrome.runtime.lastError.message || '';
          if (msg.includes('Could not establish connection')) {
            resolve({ ok: false, erro: 'A ponte do MyShift não está ativa na aba do MyShift. Recarregue a página do MyShift e tente novamente.' });
            return;
          }
          resolve({ ok: false, erro: 'Falha de comunicação com a aba do MyShift: ' + msg });
          return;
        }

        if (!resposta || typeof resposta !== 'object') {
          resolve({ ok: false, erro: 'Resposta inválida ao solicitar configuração fiscal ao MyShift.' });
          return;
        }

        // Validação mínima da resposta da ponte
        if (resposta.ok && resposta.configuracao && typeof resposta.configuracao === 'object') {
          resolve({
            ok: true,
            uid: resposta.uid || null,
            configuracao: resposta.configuracao,
            origem: resposta.origem || null
          });
          return;
        }

        resolve({ ok: false, erro: resposta.erro || 'Configuração fiscal não disponível no MyShift.' });
      });
    } catch (e) {
      if (concluido) return;
      concluido = true;
      clearTimeout(timer);
      resolve({ ok: false, erro: 'Erro interno ao solicitar configuração fiscal.' });
    }
  });
}

if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
  if (!request || typeof request !== 'object') {
    return false;
  }

  if (request.type === 'extension-action') {
    console.log('Extensão recebeu ação:', request.action);
    sendResponse({ status: 'received', action: request.action });
    return false;
  }

  if (request.type === 'check-extension-state') {
    chrome.storage.local.get(['lastAction', 'emissionState'], function (result) {
      sendResponse({ status: 'ok', data: result });
    });
    return true;
  }

  // Pedido de preparação de emissão vindo da ponte injetada no MyShift.
  if (request.action === 'myshift:preparar-emissao') {
    if (!remetenteMyShiftAutorizado(sender)) {
      sendResponse({ ok: false, codigo: 'remetente_nao_autorizado', erro: 'Remetente não autorizado.' });
      return false;
    }

    prepararEmissao(request.dados, request.requestId).then((resultado) => {
      sendResponse(resultado);
    }).catch((erro) => {
      sendResponse({
        ok: false,
        codigo: 'erro_interno',
        erro: erro && erro.message ? erro.message : 'Erro interno ao preparar a emissão.'
      });
    });
    return true;
  }

  // O content script do Emissor usa os dados pendentes quando o usuário abre
  // o portal depois de clicar em Emitir nota no MyShift.
  if (request.action === 'myshift:obter-emissao-pendente') {
    if (!remetenteExtensaoAutorizado(sender)) {
      sendResponse({ ok: false, erro: 'Remetente não autorizado.' });
      return false;
    }
    if (!chrome.storage || !chrome.storage.local || !chrome.storage.local.get) {
      sendResponse({ ok: false, erro: 'Armazenamento da extensão indisponível.' });
      return false;
    }
    chrome.storage.local.get([MWS_CHAVE_EMISSAO_PENDENTE], (resultado) => {
      sendResponse({
        ok: true,
        pendente: (resultado && resultado[MWS_CHAVE_EMISSAO_PENDENTE]) || null
      });
    });
    return true;
  }

  // Solicitação da configuração fiscal vinda do content script do Emissor Nacional
  if (request.action === 'obter-configuracao-fiscal') {
    // Aceita chamadas da extensão (popup) ou content scripts; bloqueia remetentes desconhecidos.
    const senderUrl = sender && (sender.url || (sender.tab && sender.tab.url)) || '';
    const senderEhExtensao = sender && sender.id === chrome.runtime.id;
    if (!senderEhExtensao) {
      sendResponse({ ok: false, erro: 'Remetente não autorizado.' });
      return false;
    }

    solicitarConfigAoMyShift().then((resultado) => {
      sendResponse(resultado);
    }).catch((err) => {
      sendResponse({ ok: false, erro: err && err.message ? err.message : 'Erro ao obter configuração fiscal.' });
    });
    return true; // async
  }

  return false;
});
}

// Armazenamento de dados não sensíveis
if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local && chrome.storage.local.set) {
chrome.storage.local.set = (function (originalSet) {
  return function (data, callback) {
    const cleaned = {};
    for (const [key, value] of Object.entries(data || {})) {
      if (key && !key.includes('senha') && !key.includes('token') && !key.includes('certificado')) {
        cleaned[key] = value;
      }
    }
    return originalSet.call(this, cleaned, callback);
  };
})(chrome.storage.local.set);
}

if (typeof chrome !== 'undefined' && chrome.runtime) {
  console.log('MyShift NFS-e Service Worker initialized');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ehOrigemMyShift,
    ehUrlEmissor,
    validarDadosEmissao,
    prepararEmissao,
    encontrarAbaEmissor,
    MWS_ORIGENS_PERMITIDAS,
    MWS_CHAVE_EMISSAO_PENDENTE
  };
}
