// MyShift NFS-e - Field Identifiers
// Mapeamento de seletores CSS para os campos do Emissor Nacional (NFS-e).
//
// IMPORTANTE: Estes seletores foram definidos baseando-no a estrutura conhecida
// da DPS NFS-e versão 1.01 e inspeção preliminar da interface do Emissor Nacional.
// Eles devem ser validados e ajustados após inspeção real da página.
//
// Cada seletor deve ser test contra a página real antes de ser usado em produção.
// Caso a interface do Emissor Nacional mude, basta atualizar este arquivo.
//
// Formato: { campo: "seletorCSS" }
// Ou para campos dinâmicos: { campo: { fallback: ["seletor1", "seletor2"], required: true } }
//
export const FieldIdentifiers = {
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
    uf: "select[name='prestadorUF'], select[id*='uf'], select[title*='UF']",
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
    localPrestacao: "input[name='servicoLocalPrestacao'], input[id*='localPrest'], input[placeholder*='Local Prestação']",
  },

  // Dados do Tomador
  tomador: {
    documento: "input[name='tomadorDocumento'], input[id*='tomadorDoc'], input[placeholder*='CPF/CNPJ']",
    nome: "input[name='tomadorNome'], input[id*='tomadorNome'], input[placeholder*='Nome']",
    email: "input[name='tomadorEmail'], input[id*='tomadorEmail'], input[placeholder*='E-mail']",
  },

  // Campos de numeração e ambiente
  metadata: {
    serie: "input[name='serie'], input[id*='serie'], input[placeholder*='Série']",
    numeroDps: "input[name='numeroDps'], input[id*='numeroDPS'], input[placeholder*='Número DPS']",
    ambiente: "select[name='ambiente'], select[id*='ambiente'], select[title*='Ambiente']",
    tpEmit: "input[name='tpEmit'], input[id*='tpEmit'], input[value*='1'][type='radio']",
  },

  // Botões de ação
  acoes: {
    gerarPrevia: "button[onclick*='gerarPrevia'], button[title*='Pré-visualizar'], button:contains('Gerar DPS')",
    emitir: "button[onclick*='emitir'], button[title*='Emitir'], button:contains('Emitir NFS-e')",
    confirmar: "button.confirm, button:contains('Confirmar'), button:contains('OK')",
  },

  // Mensagens de erro/sucesso
  mensagens: {
    erro: ".erro, .error, .nfse-erro, [class*='erro']",
    sucesso: ".sucesso, .success, .nfse-sucesso, [class*='sucesso']",
  },

  // Container principal da DPS
  containerDPS: "#dps-container, .dps-form, #formDPS, [id*='DPS']",

  // Observação: seletores baseados em atributos data-* são preferenciais
  // e mais estáveis a mudanças de interface:
  // data-field="cnpj", data-field="razao-social", etc.
};

/**
 * Tenta encontrar um elemento usando múltiplos seletores (fallback).
 * @param {string} campo - Nome do campo
 * @param {HTMLDocument} doc - Documento onde buscar (padrão: document)
 * @returns {HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement|null}
 */
export function encontrarCampo(campo, doc = document) {
  const seletor = FieldIdentifiers[campo];
  if (!seletor) return null;

  let seletores = [];

  // Se for string única
  if (typeof seletor === "string") {
    seletores = [seletor];
  }
  // Se for objeto com fallbacks
  else if (seletor && Array.isArray(seletor.fallback)) {
    seletores = seletor.fallback;
  }
  // Se for objeto com seletor principal
  else if (seletor && typeof seletor === "object") {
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

/**
 * Obtém todos os campos da DPS como elementos de formulário.
 * @returns {Map<string, Element>} Mapa de campo -> elemento
 */
export function obterCamposFormulario() {
  const campos = new Map();
  const identificadores = FieldIdentifiers;

  // Coleta todos os campos conhecidos
  const categorias = {
    ...identificadores.prestador,
    ...identificadores.servico,
    ...identificadores.tomador,
    ...identificadores.metadata,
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

// Export for Node.js testing if needed
if (typeof module !== "undefined" && module.exports) {
  module.exports = { FieldIdentifiers, encontrarCampo, obterCamposFormulario };
}