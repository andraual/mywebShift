(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));

  // mywebshift-nfse-extension/nfse/validators.js
  var require_validators = __commonJS({
    "mywebshift-nfse-extension/nfse/validators.js"(exports, module2) {
      function validarCNPJEmissor(cnpj) {
        const digitos = (cnpj || "").replace(/\D/g, "");
        if (digitos.length !== 14) {
          return { valido: false, mensagem: "CNPJ deve ter 14 dígitos." };
        }
        const pesos1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
        const pesos2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
        function calcularDigito(base, pesos) {
          let soma = 0;
          for (let i = 0; i < pesos.length; i++) {
            soma += Number(base[i]) * pesos[i];
          }
          const resto = soma % 11;
          return resto < 2 ? 0 : 11 - resto;
        }
        const d1 = calcularDigito(digitos.substring(0, 12), pesos1);
        if (d1 !== Number(digitos[12])) {
          return { valido: false, mensagem: "CNPJ inválido (dígito verificador 1)." };
        }
        const d2 = calcularDigito(digitos.substring(0, 13), pesos2);
        if (d2 !== Number(digitos[13])) {
          return { valido: false, mensagem: "CNPJ inválido (dígito verificador 2)." };
        }
        return { valido: true };
      }
      function validarCPFEmissor(cpf) {
        const digitos = (cpf || "").replace(/\D/g, "");
        if (digitos.length !== 11) {
          return { valido: false, mensagem: "CPF deve ter 11 dígitos." };
        }
        function calcularDigito(base, pesos) {
          let soma = 0;
          for (let i = 0; i < pesos.length; i++) {
            soma += Number(base[i]) * pesos[i];
          }
          const resto = soma % 11;
          return resto < 2 ? 0 : 11 - resto;
        }
        const pesos1 = [10, 9, 8, 7, 6, 5, 4, 3, 2];
        const pesos2 = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
        const d1 = calcularDigito(digitos.substring(0, 9), pesos1);
        if (d1 !== Number(digitos[9])) {
          return { valido: false, mensagem: "CPF inválido (dígito verificador 1)." };
        }
        const d2 = calcularDigito(digitos.substring(0, 10), pesos2);
        if (d2 !== Number(digitos[10])) {
          return { valido: false, mensagem: "CPF inválido (dígito verificador 2)." };
        }
        return { valido: true };
      }
      function validarCTribNac2(cTribNac) {
        const cod = (cTribNac || "").replace(/\D/g, "");
        if (cod.length !== 6) {
          return {
            valido: false,
            mensagem: `cTribNac deve ter 6 dígitos (tem ${cod.length}).`
          };
        }
        if (cod !== "040101" && cod !== "040301" && cod !== "040201") {
          return {
            valido: true,
            aviso: `Código ${cod} não está na lista conhecida. Confira se está correto para o seu município.`
          };
        }
        return { valido: true };
      }
      function validarCNBS2(cNBS) {
        const cod = (cNBS || "").replace(/\D/g, "");
        if (cod.length !== 9) {
          return {
            valido: false,
            mensagem: `cNBS deve ter 9 dígitos (tem ${cod.length}).`
          };
        }
        if (cod !== "123012200" && cod !== "123012201") {
          return {
            valido: true,
            aviso: `Código NBS ${cod} não é o padrão (123012200). Confira se está correto.`
          };
        }
        return { valido: true };
      }
      function validarAliquotaEmissor2(aliquota) {
        const valor = Number(String(aliquota || "").replace(",", "."));
        if (isNaN(valor)) {
          return { valido: false, mensagem: "Alíquota deve ser um número." };
        }
        if (valor < 0 || valor > 9.99) {
          return {
            valido: false,
            mensagem: "Alíquota deve estar entre 0 e 9,99."
          };
        }
        return { valido: true };
      }
      function validarTribISSQNEmissor2(tribISSQN) {
        const cod = String(tribISSQN || "").trim();
        const valoresValidos = ["1", "2", "3", "4"];
        if (!valoresValidos.includes(cod)) {
          return {
            valido: false,
            mensagem: `Tributação do ISSQN deve ser uma de: ${valoresValidos.join(
              ", "
            )}.`
          };
        }
        return { valido: true };
      }
      function validarCodigoIbgeEmissor(codigoIbge) {
        const cod = (codigoIbge || "").replace(/\D/g, "");
        if (cod.length !== 7) {
          return {
            valido: false,
            mensagem: `Código IBGE deve ter 7 dígitos (tem ${cod.length}).`
          };
        }
        return { valido: true };
      }
      function formatarCNPJParaEmissor2(cnpj) {
        const digitos = (cnpj || "").replace(/\D/g, "");
        return digitos.length === 14 ? digitos : "";
      }
      function formatarCPFParaEmissor2(cpf) {
        const digitos = (cpf || "").replace(/\D/g, "");
        return digitos.length === 11 ? digitos : "";
      }
      function formatarCodigoIbgeParaEmissor2(codigoIbge) {
        const digitos = (codigoIbge || "").replace(/\D/g, "");
        return digitos.length === 7 ? digitos : "";
      }
      function formatarDescricaoServico2(descricao) {
        const texto = String(descricao || "").trim();
        if (texto.length <= 1e3) return texto;
        return texto.substring(0, 997) + "...";
      }
      function formatarTelefone2(telefone) {
        if (!telefone) return "";
        const digitos = telefone.replace(/\D/g, "");
        if (digitos.length === 10) {
          return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6, 10)}`;
        } else if (digitos.length === 11) {
          return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7, 11)}`;
        }
        return "";
      }
      function validarCamposObrigatorios2(campos) {
        const avisos = [];
        let completos = 0;
        let vacios = 0;
        for (const [campo, elemento] of campos) {
          if (!elemento) {
            vacios++;
            avisos.push(`Campo ${campo} não encontrado na página.`);
            continue;
          }
          const valor = elemento.value || elemento.textContent || elemento.innerText || "";
          if (valor && valor.trim().length > 0) {
            completos++;
          } else {
            vacios++;
            const avisosCampo = {
              cnpj: "CNPJ do prestador não preenchido.",
              razaoSocial: "Razão social do prestador não preenchida.",
              cTribNac: "Código nacional de tributação não informado.",
              cNBS: "Código NBS não informado.",
              descricao: "Descrição do serviço não informada.",
              aliquota: "Alíquota do ISSQN não informada.",
              codigoMunicipio: "Código IBGE do município não informado.",
              uf: "UF do prestador não selecionada.",
              serie: "Série da DPS não informada.",
              numeroDps: "Número da DPS não informado."
            };
            if (avisosCampo[campo]) {
              avisos.push(avisosCampo[campo]);
            } else {
              avisos.push(`Campo ${campo} está vazio.`);
            }
          }
        }
        return {
          completos,
          vacios,
          avisos,
          valido: vacios === 0
        };
      }
      function validarConfiguracaoFiscalMinima2(config) {
        if (!config || typeof config !== "object") {
          return { valido: false, erro: "Configuração fiscal ausente." };
        }
        const prestador = config.prestador && typeof config.prestador === "object" ? config.prestador : null;
        const servico = config.servico && typeof config.servico === "object" ? config.servico : null;
        if (!prestador || !servico) {
          return { valido: false, erro: "Configuração fiscal incompleta (blocos prestador/serviço ausentes)." };
        }
        const faltantes = [];
        if (!String(prestador.cnpj || "").replace(/\D/g, "")) faltantes.push("CNPJ do prestador");
        if (!String(prestador.razaoSocial || "").trim()) faltantes.push("Razão social");
        const codigoMunicipio = prestador.endereco && prestador.endereco.codigoMunicipio;
        if (!String(codigoMunicipio || "").replace(/\D/g, "")) faltantes.push("Código do município do prestador");
        if (!String(servico.cTribNac || "").trim()) faltantes.push("cTribNac");
        if (!String(servico.cNBS || "").trim()) faltantes.push("NBS");
        if (faltantes.length > 0) {
          return { valido: false, faltantes, erro: "Configuração fiscal incompleta. Preencha no MyShift: " + faltantes.join(", ") + "." };
        }
        return { valido: true, faltantes: [] };
      }
      if (typeof module2 !== "undefined" && module2.exports) {
        module2.exports = {
          validarCNPJEmissor,
          validarCPFEmissor,
          validarCTribNac: validarCTribNac2,
          validarCNBS: validarCNBS2,
          validarAliquotaEmissor: validarAliquotaEmissor2,
          validarTribISSQNEmissor: validarTribISSQNEmissor2,
          validarCodigoIbgeEmissor,
          formatarCNPJParaEmissor: formatarCNPJParaEmissor2,
          formatarCPFParaEmissor: formatarCPFParaEmissor2,
          formatarCodigoIbgeParaEmissor: formatarCodigoIbgeParaEmissor2,
          formatarDescricaoServico: formatarDescricaoServico2,
          formatarTelefone: formatarTelefone2,
          validarCamposObrigatorios: validarCamposObrigatorios2,
          validarConfiguracaoFiscalMinima: validarConfiguracaoFiscalMinima2
        };
      }
    }
  });

  // mywebshift-nfse-extension/content.js
  var validators = __toESM(require_validators());

  // mywebshift-nfse-extension/nfse/identifiers.js
  var FieldIdentifiers = {
    // Dados do Prestador (Emitter)
    prestador: {
      cnpj: "input[name='prestadorCNPJ'], input[id*='cnpj'], input[placeholder*='CNPJ']",
      razaoSocial: "input[name='prestadorRazaoSocial'], input[id*='razao'], input[placeholder*='Razão Social']",
      nomeFantasia: "input[name='prestadorNomeFantasia'], input[id*='fantasia'], input[placeholder*='Nome Fantasia']",
      email: "input[name='prestadorEmail'], input[id*='email'], input[placeholder*='E-mail']",
      telefone: "input[name='prestadorTelefone'], input[id*='telefone'], input[placeholder*='Telefone']",
      inscricaoMunicipal: "input[name='prestadorIM'], input[id*='im'], input[placeholder*='Inscrição Municipal']",
      logradouro: "input[name='prestadorLogradouro'], input[id*='logradouro'], input[placeholder*='Logradouro']",
      numero: "input[name='prestadorNumero'], input[id*='numero'], input[placeholder*='Número']",
      complemento: "input[name='prestadorComplemento'], input[id*='complemento'], input[placeholder*='Complemento']",
      bairro: "input[name='prestadorBairro'], input[id*='bairro'], input[placeholder*='Bairro']",
      codigoMunicipio: "input[name='prestadorCodigoMunicipio'], input[id*='ibge'], input[placeholder*='Código Município']",
      uf: "select[name='prestadorUF'], select[id*='uf'], select[title*='UF']"
    },
    // Dados do Serviço
    servico: {
      cTribNac: "input[name='servicoCTribNac'], input[id*='ctribnac'], input[placeholder*='Cód. Tributação Nacional']",
      cTribMun: "input[name='servicoCTribMun'], input[id*='ctribm'], input[placeholder*='Cód. Tributação Municipal']",
      cNBS: "input[name='servicoCNBS'], input[id*='cNBS'], input[placeholder*='NBS']",
      cIndOp: "input[name='servicoCIndOp'], input[id*='cIndOp'], input[placeholder*='Ind. Operação']",
      cClassTrib: "input[name='servicoCClassTrib'], input[id*='cClassTrib'], input[placeholder*='CClassTrib']",
      descricao: "textarea[name='servicoDescricao'], textarea[id*='desc'], textarea[placeholder*='Descrição']",
      aliquota: "input[name='servicoAliquota'], input[id*='aliquota'], input[placeholder*='Alíquota']",
      tribISSQN: "select[name='servicoTribISSQN'], select[id*='tribIss'], select[title*='Trib. ISS']",
      tpRetISSQN: "select[name='servicoTPRetISSQN'], select[id*='retIss'], select[title*='Retenção ISS']",
      localPrestacao: "input[name='servicoLocalPrestacao'], input[id*='localPrest'], input[placeholder*='Local Prestação']"
    },
    // Dados do Tomador
    tomador: {
      documento: "input[name='tomadorDocumento'], input[id*='tomadorDoc'], input[placeholder*='CPF/CNPJ']",
      nome: "input[name='tomadorNome'], input[id*='tomadorNome'], input[placeholder*='Nome']",
      email: "input[name='tomadorEmail'], input[id*='tomadorEmail'], input[placeholder*='E-mail']"
    },
    // Campos de numeração e ambiente
    metadata: {
      serie: "input[name='serie'], input[id*='serie'], input[placeholder*='Série']",
      numeroDps: "input[name='numeroDps'], input[id*='numeroDPS'], input[placeholder*='Número DPS']",
      ambiente: "select[name='ambiente'], select[id*='ambiente'], select[title*='Ambiente']",
      tpEmit: "input[name='tpEmit'], input[id*='tpEmit'], input[value*='1'][type='radio']"
    },
    // Botões de ação
    acoes: {
      gerarPrevia: "button[onclick*='gerarPrevia'], button[title*='Pré-visualizar'], button:contains('Gerar DPS')",
      emitir: "button[onclick*='emitir'], button[title*='Emitir'], button:contains('Emitir NFS-e')",
      confirmar: "button.confirm, button:contains('Confirmar'), button:contains('OK')"
    },
    // Mensagens de erro/sucesso
    mensagens: {
      erro: ".erro, .error, .nfse-erro, [class*='erro']",
      sucesso: ".sucesso, .success, .nfse-sucesso, [class*='sucesso']"
    },
    // Container principal da DPS
    containerDPS: "#dps-container, .dps-form, #formDPS, [id*='DPS']"
    // Observação: seletores baseados em atributos data-* são preferenciais
    // e mais estáveis a mudanças de interface:
    // data-field="cnpj", data-field="razao-social", etc.
  };
  function encontrarCampo(campo, doc = document) {
    const seletor = FieldIdentifiers[campo];
    if (!seletor) return null;
    let seletores = [];
    if (typeof seletor === "string") {
      seletores = [seletor];
    } else if (seletor && Array.isArray(seletor.fallback)) {
      seletores = seletor.fallback;
    } else if (seletor && typeof seletor === "object") {
      const principal = Object.values(seletor)[0];
      if (Array.isArray(principal)) {
        seletores = principal;
      } else {
        seletores = [principal];
      }
    }
    for (const sel of seletores) {
      const el = doc.querySelector(sel);
      if (el) return el;
    }
    return null;
  }
  function obterCamposFormulario() {
    const campos = /* @__PURE__ */ new Map();
    const identificadores = FieldIdentifiers;
    const categorias = {
      ...identificadores.prestador,
      ...identificadores.servico,
      ...identificadores.tomador,
      ...identificadores.metadata
    };
    for (const [campo, seletores] of Object.entries(categorias)) {
      if (Array.isArray(seletores)) {
        for (const sel of seletores) {
          const el = document.querySelector(sel);
          if (el) {
            campos.set(campo, el);
            break;
          }
        }
      }
    }
    return campos;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { FieldIdentifiers, encontrarCampo, obterCamposFormulario };
  }

  // mywebshift-nfse-extension/content.js
  var MODULO = "content-script";
  var estado = {
    configuracaoFiscal: null,
    dadosEmissao: null,
    camposPreenchidos: /* @__PURE__ */ new Map(),
    camposNaoEncontrados: /* @__PURE__ */ new Map(),
    iniecaoAtiva: false
  };
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    try {
      if (message.from === "popup" && message.type === "preencher-nfse") {
        processarPreenchimentoNFS(message.dados).then((resultado) => {
          try {
            sendResponse({
              status: resultado.sucesso ? "concluido" : "interrompido",
              mensagem: resultado.mensagem || "Preenchimento concluído",
              preenchidos: resultado?.preenchidos || [],
              naoEncontrados: resultado?.naoEncontrados || [],
              falhas: resultado?.falhas || []
            });
          } catch (e) {
          }
        }).catch((erro) => {
          try {
            sendResponse({
              status: "erro",
              mensagem: erro?.message || "Erro desconhecido durante o preenchimento",
              preenchidos: [],
              naoEncontrados: [],
              falhas: [erro.message || "Erro desconhecido"]
            });
          } catch (e) {
          }
        });
        return true;
      }
      if (message.action === "myshift:preencher-emissao") {
        processarPreenchimentoNFS(message.dados).then((resultado) => {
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
          }
        }).catch((erro) => {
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
          }
        });
        return true;
      }
      if (message.from === "popup" && message.type === "verificar-campos") {
        const resultado = verificarStatusCampos();
        sendResponse({
          status: "verificado",
          camposPreenchidos: resultado?.camposPreenchidos || [],
          naoEncontrados: resultado?.naoEncontrados || []
        });
        return false;
      }
      if (message.from === "background" && message.type === "atualizar-config") {
        estado.configuracaoFiscal = message.configuracao;
        console.log(`${MODULO}: Configuração fiscal atualizada`);
        sendResponse({ status: "atualizado" });
        return false;
      }
    } catch (erro) {
      console.error(`${MODULO}: Erro ao processar mensagem`, erro);
      try {
        sendResponse({ status: "erro", mensagem: erro.message });
      } catch (e) {
      }
      return false;
    }
    return false;
  });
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
  async function processarPreenchimentoNFS(dados) {
    try {
      console.log(`${MODULO}: Iniciando preenchimento da DPS`);
      const envelope = await resolverDadosEmissao(dados);
      let configuracao;
      if (envelope) {
        configuracao = configuracaoDeEnvelope(envelope);
        estado.dadosEmissao = envelope;
      } else {
        const resultadoConfig = await obterConfiguracaoFiscal();
        if (!resultadoConfig.ok || !resultadoConfig.configuracao) {
          throw new Error(
            resultadoConfig.erro || "Configuração fiscal não disponível. Abra o MyShift, faça login e use Emitir nota antes de preencher."
          );
        }
        configuracao = resultadoConfig.configuracao;
        estado.dadosEmissao = null;
      }
      estado.configuracaoFiscal = configuracao;
      estado.iniecaoAtiva = true;
      injetarEstilos();
      if (!confirmarPaginaEmissor()) {
        throw new Error("Não foi possível identificar a página do Emissor Nacional. Verifique se está na página correta de emissão da NFS-e.");
      }
      const campos = obterCamposFormulario();
      const camposPreenchidos = await preencherCamposAutomaticos(campos);
      const validacao = validarCamposObrigatorios(campos);
      exibirStatusPreenchimento(validacao, campos);
      console.log(`${MODULO}: Preenchimento automático concluído`);
      console.log(`${MODULO}: ${validacao.completos} campos preenchidos, ${validacao.vacios} vazios`);
      return {
        sucesso: validacao.valido,
        mensagem: validacao.valido ? "Preenchimento automático concluído" : "Preenchimento concluído com avisos",
        preenchidos: camposPreenchidos,
        // Array de nomes de campos preenchidos
        naoEncontrados: validacao.vacios,
        falhas: validacao.avisos
      };
    } catch (erro) {
      console.error(`${MODULO}: Erro durante o preenchimento`, erro);
      throw erro;
    }
  }
  function confirmarPaginaEmissor() {
    const urlAtual = window.location.href;
    const padroesEmissor = [
      "nfse.gov.br",
      "sefin.nfse.gov.br",
      "producaorestrita.nfse.gov.br"
    ];
    const urlEhEmissor = padroesEmissor.some(
      (padrao) => urlAtual.includes(padrao)
    );
    if (!urlEhEmissor) {
      throw new Error(
        "Não foi possível identificar a página do Emissor Nacional. Verifique se está na página correta de emissão da NFS-e (nfse.gov.br ou sefin.nfse.gov.br)."
      );
    }
    return true;
  }
  function injetarEstilos() {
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
  async function preencherCamposAutomaticos(campos) {
    if (!estado.configuracaoFiscal) {
      console.warn(`${MODULO}: Nenhuma configuração fiscal disponível`);
      return [];
    }
    const cfg = estado.configuracaoFiscal;
    const camposPreenchidos = [];
    const preenchimentos = [];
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
      uf: "uf"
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
      localPrestacao: "localPrestacao"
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
          valor = validators.validarTribISSQNEmissor(cfg.servico?.tribISSQN).valido ? String(cfg.servico?.tribISSQN).trim() : "";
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
    const metadataPrefixos = {
      serie: "serie",
      numeroDps: "numeroDps",
      ambiente: "ambiente"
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
          valor = cfg.ambiente === "producao" ? "1" : cfg.ambiente === "homologacao" ? "2" : "";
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
    if (cfg.tomador && cfg.tomador.documento) {
      const tomadorPrefixos = {
        documento: "documento",
        nome: "nome",
        email: "email"
      };
      for (const [campoDOM, nomeCampo] of Object.entries(tomadorPrefixos)) {
        const el = campos.get(nomeCampo);
        if (!el) continue;
        let valor = "";
        switch (nomeCampo) {
          case "documento": {
            const digitos = String(cfg.tomador.documento || "").replace(/\D/g, "");
            valor = digitos.length === 14 ? validators.formatarCNPJParaEmissor(digitos) : validators.formatarCPFParaEmissor(digitos);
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
    return camposPreenchidos;
  }
})();
