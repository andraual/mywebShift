// MyShift NFS-e - Service Worker (Manifest V3)
// Gerencia o ciclo de vida da extensão e ponte de configuração fiscal.

const MWS_ORIGENS_PERMITIDAS = [
  'https://www.myshift.com.br/',
  'https://mywebshift.web.app/',
  'https://mywebshift.firebaseapp.com/'
];

function ehOrigemMyShift(url) {
  if (typeof url !== 'string') return false;
  return MWS_ORIGENS_PERMITIDAS.some((origem) => url.startsWith(origem));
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
  module.exports = { ehOrigemMyShift, MWS_ORIGENS_PERMITIDAS };
}
