// MyShift NFS-e - Communication Module
// Ponte entre a extensão do navegador e a aplicação MyShift webapp

/**
 * Envia uma mensagem para a aplicação MyShift via postMessage.
 * @param {string} type - Tipo de mensagem ('fiscal:config', 'nfse:emission', etc.)
 * @param {object} payload - Dados a serem enviados
 * @returns {Promise<object>} Resposta da aplicação
 */
export async function sendToMyShift(type, payload) {
  return new Promise((resolve, reject) => {
    if (!window.parent || window.parent === window) {
      reject(new Error("Não é possível enviar mensagem: não há janela pai diferente."));
      return;
    }

    const message = {
      from: "mywebshift-nfse-extension",
      type: type,
      timestamp: new Date().toISOString(),
      ...payload
    };

    const targetOrigin = (typeof window !== "undefined" && window.location && window.location.origin && window.location.origin !== "null") ? window.location.origin : "";
    if (!targetOrigin) {
      reject(new Error("Origem de destino desconhecida para postMessage."));
      return;
    }
    window.parent.postMessage(message, targetOrigin);

    // Listen for response - this is a one-shot pattern
    const cleanup = () => {
      window.removeEventListener("message", messageHandler);
    };

    const messageHandler = (event) => {
      // Verify message origin is the extension itself (or specific origin)
      if (event.source !== window.parent) return;
      if (event.data && event.data.from === "mywebshift") {
        cleanup();
        if (event.data.error) {
          reject(new Error(event.data.error));
        } else {
          resolve(event.data);
        }
      }
    };

    window.addEventListener("message", messageHandler);

    // Timeout after 10 seconds
    setTimeout(() => {
      cleanup();
      reject(new Error("Timeout ao comunicar com o MyShift."));
    }, 10000);
  });
}

/**
 * Recebe mensagens da aplicação MyShift.
 * @param {function} callback - Callback chamado com os dados da mensagem
 * @returns {function} Função de limpeza
 */
export function receiveFromMyShift(callback) {
  const messageHandler = (event) => {
    // Verify message is from the extension
    if (event.data && event.data.from === "mywebshift-nfse-extension") {
      callback(event.data);
    }
  };

  window.addEventListener("message", messageHandler);

  // Return cleanup function
  return () => {
    window.removeEventListener("message", messageHandler);
  };
}

/**
 * Contract definitions for extension-to-app communication
 * These define the expected message formats for type safety
 */
export const CommunicationContracts = {
  // Fiscal configuration requests
  GET_FISCAL_CONFIG: "fiscal:getConfig",
  SET_FISCAL_CONFIG: "fiscal:setConfig",

  // NFS-e emission requests
  GET_EMISSION_DATA: "nfse:getEmissionData",
  PREVIEW_DPS: "nfse:previewDPS",
  VERIFY_FILL: "nfse:verifyFill",

  // Status events
  STATE_CHANGED: "extension:stateChanged",
  ERROR_OCCURRED: "extension:errorOccurred"
};

/**
 * Message types that the MyShift web app should handle
 * These are received via postMessage from the extension
 */
export const MessageTypes = {
  // When user clicks the extension popup action
  ACTION_CLICK: "extension-action",

  // Check if extension is properly initialized
  CHECK_STATE: "check-extension-state",

  // Response types from extension
  EXTENSION_READY: "extension-ready",
  EXTENSION_ERROR: "extension-error"
};

/**
 * Helper to post message with origin validation
 */
export function postMessageSafe(message, targetOrigin) {
  const origin = targetOrigin || (typeof window !== "undefined" && window.location ? window.location.origin : "");
  if (!origin || origin === "null") {
    throw new Error("Origem de destino inválida para postMessage.");
  }
  if (window.parent && window.parent !== window) {
    window.parent.postMessage(message, origin);
  }
}

/**
 * Obtém a configuração fiscal atual do MyShift a partir do armazenamento da extensão.
 * Tenta primeiro o chrome.storage.local (disponível em todos os contexts da extensão,
 * incluindo content scripts), depois tenta o window.localStorage (para compatibilidade
 * com páginas que já utilizam esse padrão de armazenamento).
 * Esta função pode ser chamada pelo content script para encaminhar a configuração
 * para a extensão MyShift NFS-e.
 * @returns {Promise<object>} Configuração fiscal do prestador
 */
/**
 * Obtenha a configuração fiscal salva.
 * NÃO fabrica valores padrão para campos fiscais obrigatórios.
 * Retorna null quando não houver configuração salva.
 *
 * Observação: este helper só consegue ler storage no MESMO contexto/origem.
 * Para obter config do MyShift a partir do Emissor Nacional, use a ponte
 * da extensão (background + content script do MyShift).
 *
 * @returns {Promise<object|null>} Configuração fiscal salva ou null
 */
export async function obterConfiguracaoFiscal() {
  // 1) chrome.storage.local (quando disponível no contexto da extensão)
  try {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
      const item = await chrome.storage.local.get("mywebshift:fiscal:config:local");
      if (item && item["mywebshift:fiscal:config:local"]) {
        const parsed = JSON.parse(item["mywebshift:fiscal:config:local"]);
        if (parsed && typeof parsed === "object") return parsed;
      }
      // compatibilidade com chave antiga usada por versões anteriores
      const legacy = await chrome.storage.local.get("fiscalConfig");
      if (legacy && legacy.fiscalConfig && typeof legacy.fiscalConfig === "object") {
        return legacy.fiscalConfig;
      }
    }
  } catch (erro) {
    console.warn("Não foi possível ler configuração do chrome.storage.local:", erro);
  }

  // 2) localStorage (somente quando acessível neste contexto/origem)
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const bruto = window.localStorage.getItem("mywebshift:fiscal:config:local");
      if (bruto) {
        const parsed = JSON.parse(bruto);
        if (parsed && typeof parsed === "object") return parsed;
      }
    }
  } catch (erro) {
    console.warn("Não foi possível ler configuração do localStorage:", erro);
  }

  // Sem configuração salva: não retornar padrão inventado.
  return null;
}

export function postMessageSafe2(message, targetOrigin = "*") {
  if (window.parent && window.parent !== window) {
    window.parent.postMessage(message, targetOrigin);
  }
}

// Initialize communication when script loads
console.log("MyShift NFS-e Communication module loaded");

export default {
  sendToMyShift,
  receiveFromMyShift,
  obterConfiguracaoFiscal,
  CommunicationContracts,
  MessageTypes,
  postMessageSafe,
  postMessageSafe2
};