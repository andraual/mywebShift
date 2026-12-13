// MyShift NFS-e - Content Script
// Injeção e interação com as páginas do Emissor Nacional (NFS-e).
//
// Este script é injetado nas páginas do Emissor Nacional (https://**.nfse.gov.br/* e
// https://**.sefin.nfse.gov.br/*) e é responsável por:
// 1. Receber configuração fiscal do MyShift via mensagem da popup
// 2. Mapear e preencher automaticamente os campos da DPS
// 3. Validar dados antes da inserção
// 4. Capturar o resultado do preenchimento para retorno ao MyShift
//
import * as validators from "./nfse/validators.js";
import { FieldIdentifiers, encontrarCampo, obterCamposFormulario } from "./nfse/identifiers.js";

// ============================================================
// CONFIGURAÇÕES E ESTADO INTERNO
// ============================================================

// Nome do módulo para mensagens de log
const MODULO = "content-script";

// Estado interno da injeção
const estado = {
  configuracaoFiscal: null,
  dadosEmissao: null,
  camposPreenchidos: new Map(),
  camposNaoEncontrados: new Map(),
  iniecaoAtiva: false,
};

// ============================================================
// RECEBIMENTO DE MENSAGENS DA POPUP OU DO BACKGROUND
// ============================================================

// Escuta mensagens do popup ou do background service worker
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  try {
    if (message.from === "popup" && message.type === "preencher-nfse") {
      // Usuário clicou na popup para iniciar preenchimento
      // Retornar true para indicar que responderemos de forma assíncrona
      // Apenas uma resposta será enviada ao final do processamento

      // Processar preenchimento da DPS e enviar resultado final quando concluir
      processarPreenchimentoNFS(message.dados).then(resultado => {
        // Enviar resposta FINAL única ao processamento concluído
        try {
          sendResponse({
            status: resultado.sucesso ? "concluido" : "interrompido",
            mensagem: resultado.mensagem || "Preenchimento concluído",
            preenchidos: resultado?.preenchidos || [],
            naoEncontrados: resultado?.naoEncontrados || [],
            falhas: resultado?.falhas || []
          });
        } catch (e) {
          // Ignorar erro se a janela já tiver sido fechada ou a resposta já tiver sido enviada
        }
      }).catch(erro => {
        try {
          sendResponse({
            status: "erro",
            mensagem: erro?.message || "Erro desconhecido durante o preenchimento",
            preenchidos: [],
            naoEncontrados: [],
            falhas: [erro.message || "Erro desconhecido"]
          });
        } catch (e) {
          // Ignorar erro se a janela já tiver sido fechada
        }
      });

      // IMPORTANTE: retornar true para indicar que we'll send a response async
      // NUNCA chame sendResponse duas vezes na mesma mensagem
      return true;
    }

    if (message.action === "myshift:preencher-emissao") {
      // O service worker encaminha o envelope preparado pelo MyShift. O content
      // script apenas preenche campos; nunca clica em transmitir nem confirma.
      processarPreenchimentoNFS(message.dados).then(resultado => {
        try {
          sendResponse({
            ok: Boolean(resultado.sucesso),
            status: resultado.sucesso ? "concluido" : "interrompido",
            mensagem: resultado.mensagem || "Preenchimento concluído",
            preenchidos: resultado.preenchidos || [],
            naoEncontrados: resultado.naoEncontrados || [],
            falhas: resultado.falhas || []
          });
        } catch (e) {
          // Ignorar erro se a janela já tiver sido fechada.
        }
      }).catch(erro => {
        try {
          sendResponse({
            ok: false,
            status: "erro",
            mensagem: erro?.message || "Erro desconhecido durante o preenchimento",
            preenchidos: [],
            naoEncontrados: [],
            falhas: [erro?.message || "Erro desconhecido"]
          });
        } catch (e) {
          // Ignorar erro se a janela já tiver sido fechada.
        }
      });
      return true;
    }

    if (message.from === "popup" && message.type === "verificar-campos") {
      // Solicitação para verificar quais campos foram preenchidos
      // Responder uma única vez e retornar false (resposta síncrona)
      const resultado = verificarStatusCampos();
      sendResponse({
        status: "verificado",
        camposPreenchidos: resultado?.camposPreenchidos || [],
        naoEncontrados: resultado?.naoEncontrados || []
      });
      return false;
    }

    if (message.from === "background" && message.type === "atualizar-config") {
      // Atualizar configuração a partir do background
      estado.configuracaoFiscal = message.configuracao;
      console.log(`${MODULO}: Configuração fiscal atualizada`);
      // Responder uma única vez e retornar false (resposta síncrona)
      sendResponse({ status: "atualizado" });
      return false;
    }
  } catch (erro) {
    console.error(`${MODULO}: Erro ao processar mensagem`, erro);
    // Tentar enviar erro de resposta mesmo em caso de exceção
    try {
      sendResponse({ status: "erro", mensagem: erro.message });
    } catch (e) {
      // Ignorar erro se a janela já tiver sido fechada ou a resposta já tiver sido enviada
    }
    return false;
  }
  // IMPORTANTE: retornar false quando não houver resposta necessária
  return false;
});

/**
 * Verifica o status dos campos preenchidos.
 * @returns {object} objeto com status dos campos
 */
function verificarStatusCampos() {
  const campos = obterCamposFormulario();
  const resultado = {
    camposPreenchidos: [],
    naoEncontrados: []
  };

  if (!campos) {
    return resultado;
  }

  for (const [nomeCampo, elemento] of campos) {
    if (!elemento) {
      resultado.naoEncontrados.push(nomeCampo);
      continue;
    }

    const valor = elemento.value || elemento.textContent || elemento.innerText || "";
    if (valor && valor.trim().length > 0) {
      resultado.camposPreenchidos.push(nomeCampo);
    } else {
      resultado.naoEncontrados.push(nomeCampo);
    }
  }

  return resultado;
}


function obterConfiguracaoFiscal() {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ action: "obter-configuracao-fiscal" }, (resposta) => {
        if (chrome.runtime.lastError) {
          const msg = chrome.runtime.lastError.message || "Erro de comunicação com a extensão.";
          resolve({ ok: false, erro: msg });
          return;
        }
        if (!resposta || typeof resposta !== "object") {
          resolve({ ok: false, erro: "Resposta inválida ao obter configuração fiscal." });
          return;
        }
        if (!resposta.ok || !resposta.configuracao) {
          resolve({ ok: false, erro: resposta.erro || "Configuração fiscal não disponível no MyShift." });
          return;
        }
        const validacao = validators.validarConfiguracaoFiscalMinima(resposta.configuracao);
        if (!validacao.valido) {
          resolve({ ok: false, erro: validacao.erro });
          return;
        }
        resolve({ ok: true, configuracao: resposta.configuracao, uid: resposta.uid || null });
      });
    } catch (e) {
      resolve({ ok: false, erro: "Falha ao solicitar configuração fiscal: " + (e && e.message ? e.message : "erro desconhecido") });
    }
  });
}

function obterEmissaoPendente() {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage({ action: "myshift:obter-emissao-pendente" }, (resposta) => {
        if (chrome.runtime.lastError) {
          resolve(null);
          return;
        }
        if (resposta && resposta.ok && resposta.pendente && resposta.pendente.dados) {
          resolve(resposta.pendente.dados);
          return;
        }
        resolve(null);
      });
    } catch (erro) {
      resolve(null);
    }
  });
}

function extrairEnvelopeEmissao(dados) {
  const candidatos = [dados, dados && dados.dados, dados && dados.payload];
  for (const candidato of candidatos) {
    if (!candidato || typeof candidato !== "object" || Array.isArray(candidato)) continue;
    if (candidato.bloqueioEmissaoReal !== true) continue;
    if (!candidato.prestador && !candidato.tomador) continue;
    return candidato;
  }
  return null;
}

async function resolverDadosEmissao(dados) {
  const direto = extrairEnvelopeEmissao(dados);
  if (direto) return direto;
  return extrairEnvelopeEmissao(await obterEmissaoPendente());
}

function configuracaoDeEnvelope(envelope) {
  const prestador = envelope.prestador || {};
  const endereco = prestador.endereco || {};
  const regTrib = prestador.regTrib || {};
  const servico = envelope.servico || {};
  return {
    versao: envelope.versao || 1,
    ambiente: envelope.ambiente || "",
    serie: envelope.serie || "",
    proximoNumeroDps: envelope.numeroDps || "",
    prestador: {
      tipoInscricao: prestador.tipoInscricao || "",
      cnpj: prestador.documento || prestador.cnpj || "",
      im: prestador.inscricaoMunicipal || prestador.im || "",
      razaoSocial: prestador.nome || prestador.razaoSocial || "",
      email: prestador.email || "",
      telefone: prestador.telefone || "",
      endereco: {
        logradouro: endereco.logradouro || "",
        numero: endereco.numero || "",
        complemento: endereco.complemento || "",
        bairro: endereco.bairro || "",
        codigoMunicipio: endereco.codigoMunicipio || "",
        uf: endereco.uf || "",
        cep: endereco.cep || ""
      },
      regTrib: {
        opSimpNac: regTrib.opSimpNac || "",
        regApTribSN: regTrib.regApTribSN || "",
        regEspTrib: regTrib.regEspTrib || ""
      }
    },
    servico: {
      cTribNac: servico.cTribNac || "",
      cTribMun: servico.cTribMun || "",
      cNBS: servico.cNBS || "",
      cIndOp: servico.cIndOp || "",
      cClassTrib: servico.cClassTrib || "",
      descricao: servico.descricao || "",
      aliquota: servico.aliquota || "",
      tribISSQN: servico.tribISSQN || "",
      tpRetISSQN: servico.tpRetISSQN || "",
      localPrestacao: servico.localPrestacao || ""
    },
    tomador: {
      documento: envelope.tomador?.documento || "",
      nome: envelope.tomador?.nome || "",
      email: envelope.tomador?.email || ""
    }
  };
}

/**
 * Processa o fluxo de preenchimento da DPS no Emissor Nacional.
 * @param {object} dados - Envelope preparado pelo MyShift ou solicitação da popup
 * @returns {Promise<object>} Promessa com resultado do preenchimento
 */
async function processarPreenchimentoNFS(dados) {
  try {
    console.log(`${MODULO}: Iniciando preenchimento da DPS`);

    // 1. Preferir o envelope calculado pelo MyShift. Se a popup for usada
    // antes de a página enviar, recuperar os dados pendentes do service worker.
    const envelope = await resolverDadosEmissao(dados);
    let configuracao;
    if (envelope) {
      configuracao = configuracaoDeEnvelope(envelope);
      estado.dadosEmissao = envelope;
    } else {
      // Compatibilidade com o fluxo antigo: buscar a configuração fiscal.
      const resultadoConfig = await obterConfiguracaoFiscal();
      if (!resultadoConfig.ok || !resultadoConfig.configuracao) {
        throw new Error(
          resultadoConfig.erro ||
          "Configuração fiscal não disponível. Abra o MyShift, faça login e use Emitir nota antes de preencher."
        );
      }
      configuracao = resultadoConfig.configuracao;
      estado.dadosEmissao = null;
    }

    estado.configuracaoFiscal = configuracao;
    estado.iniecaoAtiva = true;

    // 2. Injetar estilos de reset básicos
    injetarEstilos();

    // 3. Verificar se estamos na página correta do Emissor Nacional
    if (!confirmarPaginaEmissor()) {
      throw new Error("Não foi possível identificar a página do Emissor Nacional. Verifique se está na página correta de emissão da NFS-e.");
    }

    // 4. Mapear campos do formulário
    const campos = obterCamposFormulario();

    // 5. Preencher campos automáticos (retorna array de nomes de campos preenchidos)
    const camposPreenchidos = await preencherCamposAutomaticos(campos);

    // 6. Validar campos preenchidos
    const validacao = validarCamposObrigatorios(campos);

    // 7. Exibir status ao usuário
    exibirStatusPreenchimento(validacao, campos);

    // 8. Opcional: capturar screenshot para confirmação
    // await capturarScreenshot();

    console.log(`${MODULO}: Preenchimento automático concluído`);
    console.log(`${MODULO}: ${validacao.completos} campos preenchidos, ${validacao.vacios} vazios`);

    // Retornar resultado estruturado
    return {
      sucesso: validacao.valido,
      mensagem: validacao.valido ? "Preenchimento automático concluído" : "Preenchimento concluído com avisos",
      preenchidos: camposPreenchidos, // Array de nomes de campos preenchidos
      naoEncontrados: validacao.vacios,
      falhas: validacao.avisos
    };
  } catch (erro) {
    console.error(`${MODULO}: Erro durante o preenchimento`, erro);
    throw erro;
  }
}

/**
 * Confirma se a página atual é do Emissor Nacional.
 * @returns {boolean} verdadeiro se for a página correta
 */
function confirmarPaginaEmissor() {
  const urlAtual = window.location.href;

  const padroesEmissor = [
    "nfse.gov.br",
    "sefin.nfse.gov.br",
    "producaorestrita.nfse.gov.br"
  ];

  const urlEhEmissor = padroesEmissor.some((padrao) =>
    urlAtual.includes(padrao)
  );

  if (!urlEhEmissor) {
    throw new Error(
      "Não foi possível identificar a página do Emissor Nacional. Verifique se está na página correta de emissão da NFS-e (nfse.gov.br ou sefin.nfse.gov.br)."
    );
  }

  return true;
}

/**
 * Injeta os estilos CSS básicos para garantir que os seletores funcionem.
 */
function injetarEstilos() {
  // Remove estilos conflitantes da página alvo e garante z-index alto
  const estilo = document.createElement("style");
  estilo.textContent = `
    /* Reset de margens e padding para garantir posição fixa */
    *,
    *::before,
    *::after {
      box-sizing: border-box !important;
    }

    /* Garantir que nossa overlay tenha alta prioridade */
    #mywebshift-nfse-overlay {
      z-index: 2147483647 !important;
      position: fixed !important;
      top: 0 !important;
      left: 0 !important;
      width: 100% !important;
      height: 100% !important;
      background: rgba(255, 255, 255, 0.9) !important;
      display: none !important;
    }

    /* Mensagem de status */
    #mywebshift-nfse-status {
      position: fixed;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      background: #2c3e50;
      color: white;
      padding: 10px 20px;
      border-radius: 5px;
      font-family: sans-serif;
      font-size: 13px;
      z-index: 2147483647;
      display: none;
    }

    /* Indicador de campo preenchido */
    .nfse-campo-preenchido {
      border: 2px solid #27ae60 !important;
      box-shadow: 0 0 0 1px #27ae60 !important;
    }

    /* Indicador de campo não encontrado */
    .nfse-campo-nao-encontrado {
      border: 2px solid #e74c3c !important;
      box-shadow: 0 0 0 1px #e74c3c !important;
    }
  `;
  document.head.appendChild(estilo);
}

/**
 * Preenche os campos do formulário automaticamente baseados na configuração fiscal.
 * @param {Map} campos - Mapa campo -> elemento DOM
 * @returns {Promise<void>}
 */
async function preencherCamposAutomaticos(campos) {
  if (!estado.configuracaoFiscal) {
    console.warn(`${MODULO}: Nenhuma configuração fiscal disponível`);
    return [];
  }

  const cfg = estado.configuracaoFiscal;
  const camposPreenchidos = []; // Array de nomes de campos preenchidos (para resposta ao popup)
  const preenchimentos = []; // Array de strings "campo: valor" (para log)

  // 1. Dados do Prestador (Emitter)
  const prestadorPrefixos = {
    cnpj: "cnpj",
    razaoSocial: "razaoSocial",
    email: "email",
    telefone: "telefone",
    inscricaoMunicipal: "im",
    logradouro: "logradouro",
    numero: "numero",
    complemento: "complemento",
    bairro: "bairro",
    codigoMunicipio: "codigoMunicipio",
    uf: "uf",
  };

  for (const [campoDOM, nomeCampo] of Object.entries(prestadorPrefixos)) {
    const el = campos.get(nomeCampo);
    if (!el) continue;

    let valor = "";

    switch (nomeCampo) {
      case "cnpj":
        valor = validators.formatarCNPJParaEmissor(
          cfg.prestador?.documento || cfg.prestador?.cnpj || ""
        );
        break;
      case "razaoSocial":
        valor = cfg.prestador?.razaoSocial || "";
        break;
      case "email":
        valor = cfg.prestador?.email || "";
        break;
      case "telefone":
        valor = validators.formatarTelefone(cfg.prestador?.telefone) || "";
        break;
      case "im":
        valor = cfg.prestador?.im || "";
        break;
      case "logradouro":
        valor = cfg.prestador?.endereco?.logradouro || "";
        break;
      case "numero":
        valor = cfg.prestador?.endereco?.numero || "";
        break;
      case "complemento":
        valor = cfg.prestador?.endereco?.complemento || "";
        break;
      case "bairro":
        valor = cfg.prestador?.endereco?.bairro || "";
        break;
      case "codigoMunicipio":
        valor = validators.formatarCodigoIbgeParaEmissor(
          cfg.prestador?.endereco?.codigoMunicipio
        );
        break;
      case "uf":
        valor = (cfg.prestador?.endereco?.uf || "").toUpperCase();
        break;
    }

    if (valor) {
      if (el.tagName === "SELECT") {
        el.value = valor;
        el.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        el.value = valor;
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }
      camposPreenchidos.push(nomeCampo);
      preenchimentos.push(`${nomeCampo}: ${valor}`);
    }
  }

  // 2. Dados do Serviço
  const servicoPrefixos = {
    cTribNac: "cTribNac",
    cTribMun: "cTribMun",
    cNBS: "cNBS",
    cIndOp: "cIndOp",
    cClassTrib: "cClassTrib",
    descricao: "descricaoServico",
    aliquota: "aliquota",
    tribISSQN: "tribISSQN",
    tpRetISSQN: "tpRetISSQN",
    localPrestacao: "localPrestacao",
  };

  for (const [campoDOM, nomeCampo] of Object.entries(servicoPrefixos)) {
    const el = campos.get(nomeCampo);
    if (!el) continue;

    let valor = "";

    switch (nomeCampo) {
      case "cTribNac": {
        const codigo = String(cfg.servico?.cTribNac || "").replace(/\D/g, "");
        valor = validators.validarCTribNac(codigo).valido ? codigo : "";
        break;
      }
      case "cTribMun":
        valor = String(cfg.servico?.cTribMun || "").replace(/\D/g, "");
        break;
      case "cNBS": {
        const codigo = String(cfg.servico?.cNBS || "").replace(/\D/g, "");
        valor = validators.validarCNBS(codigo).valido ? codigo : "";
        break;
      }
      case "cIndOp":
        valor = String(cfg.servico?.cIndOp || "").replace(/\D/g, "");
        break;
      case "cClassTrib":
        valor = String(cfg.servico?.cClassTrib || "").replace(/\D/g, "");
        break;
      case "descricaoServico":
        valor = validators.formatarDescricaoServico(cfg.servico?.descricao || "");
        break;
      case "aliquota": {
        const aliquota = String(cfg.servico?.aliquota || "").trim();
        const validacao = validators.validarAliquotaEmissor(aliquota);
        valor = aliquota && validacao.valido ? aliquota.replace(",", ".") : "";
        break;
      }
      case "tribISSQN":
        valor = validators.validarTribISSQNEmissor(cfg.servico?.tribISSQN).valido
          ? String(cfg.servico?.tribISSQN).trim()
          : "";
        break;
      case "tpRetISSQN":
        valor = String(cfg.servico?.tpRetISSQN || "").trim();
        break;
      case "localPrestacao":
        valor = String(cfg.servico?.localPrestacao || "").replace(/\D/g, "");
        break;
    }

    if (valor !== "") {
      if (el.tagName === "SELECT") {
        el.value = valor;
        el.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        el.value = valor;
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }
      camposPreenchidos.push(nomeCampo);
      preenchimentos.push(`${nomeCampo}: ${valor}`);
    }
  }

  // 3. Metadados (série, número DPS, ambiente)
  const metadataPrefixos = {
    serie: "serie",
    numeroDps: "numeroDps",
    ambiente: "ambiente",
  };

  for (const [campoDOM, nomeCampo] of Object.entries(metadataPrefixos)) {
    const el = campos.get(nomeCampo);
    if (!el) continue;

    let valor = "";

    switch (nomeCampo) {
      case "serie":
        valor = String(cfg.serie || "").trim();
        break;
      case "numeroDps":
        valor = String(cfg.proximoNumeroDps || cfg.numeroDps || "").trim();
        break;
      case "ambiente":
        valor = cfg.ambiente === "producao" ? "1" : (cfg.ambiente === "homologacao" ? "2" : "");
        break;
    }

    if (valor !== "") {
      if (el.tagName === "SELECT") {
        el.value = valor;
        el.dispatchEvent(new Event("change", { bubbles: true }));
      } else {
        el.value = valor;
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }
      camposPreenchidos.push(nomeCampo);
      preenchimentos.push(`${nomeCampo}: ${valor}`);
    }
  }

  // 4. Dados do Tomador (se houver)
  if (cfg.tomador && cfg.tomador.documento) {
    const tomadorPrefixos = {
      documento: "documento",
      nome: "nome",
      email: "email",
    };

    for (const [campoDOM, nomeCampo] of Object.entries(tomadorPrefixos)) {
      const el = campos.get(nomeCampo);
      if (!el) continue;

      let valor = "";

      switch (nomeCampo) {
        case "documento": {
          const digitos = String(cfg.tomador.documento || "").replace(/\D/g, "");
          valor = digitos.length === 14
            ? validators.formatarCNPJParaEmissor(digitos)
            : validators.formatarCPFParaEmissor(digitos);
          break;
        }
        case "nome":
          valor = cfg.tomador.nome || "";
          break;
        case "email":
          valor = cfg.tomador.email || "";
          break;
      }

      if (valor) {
        if (el.tagName === "SELECT") {
          el.value = valor;
          el.dispatchEvent(new Event("change", { bubbles: true }));
        } else {
          el.value = valor;
          el.dispatchEvent(new Event("input", { bubbles: true }));
        }
        camposPreenchidos.push(nomeCampo);
        preenchimentos.push(`${nomeCampo}: ${valor}`);
      }
    }
  }

  console.log(`${MODULO}: ${preenchimentos.length} campos preenchidos automaticamente`);
  return camposPreenchidos; // Retorna array de nomes de campos preenchidos
}
