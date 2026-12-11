// MyShift NFS-e - Error Handling Module
// Tratamento de erros e mensagens de feedback para a extensão.
//
// Este módulo padroniza como os erros são capturados, categorizados e
// apresentados ao usuário, seguindo as restrições de segurança da etapa:
// - Não armazenar credenciais
// - Não automatizar CAPTCHA
// - Exigir conferência humana
// - Não emitir automaticamente
//
//
export class ExtensaoErro extends Error {
  constructor(codigo, mensagem, detalhes = {}) {
    super(mensagem);
    this.name = "ExtensaoErro";
    this.codigo = codigo;
    this.detalhes = detalhes;
    this.timestamp = new Date().toISOString();
  }
}

/** Códigos de erro padronizados */
export const CodigoErro = {
  // Erros de interface/seletor
  CAMPO_NAO_ENCONTRADO: "FIELD_NOT_FOUND",
  SELETOR_INVALIDO: "INVALID_SELECTOR",
  PAGINA_NAO_IDENTIFICADA: "PAGE_NOT_IDENTIFIED",

  // Erros de dados
  DADOS_INVALIDOS: "INVALID_DATA",
  DADOS_INCOMPLETOS: "INCOMPLETE_DATA",

  // Erros de comunicação
  COMUNICACAO_FALHOU: "COMMUNICATION_FAILED",
  TIMEOUT_EXPIRADO: "TIMEOUT_EXPIRED",

  // Erros de segurança/segurança
  AUTENTICACAO_NECESSARIA: "AUTH_NEEDED",
  SESSAO_EXPIRADA: "SESSION_EXPIRED",

  // Erros de operação
  EMISSAO_BLOQUEADA: "EMISSION_BLOCKED",
  CONFERENCIA_OBRIGATORIA: "MANUAL_CONFIRMATION_REQUIRED",
};

/**
 * Cria um objeto de erro padronizado para o módulo de NFS-e.
 * @param {string} codigo - Código do erro (CodigoErro)
 * @param {string} mensagem - Mensagem descritiva
 * @param {object} [contexto] - Contexto adicional (campo, valor, etc.)
 * @returns {ExtensaoErro} Erro estruturado
 */
export function criarErro(codigo, mensagem, contexto) {
  return new ExtensaoErro(codigo, mensagem, contexto);
}

/**
 * Verifica se um erro requer intervenção humana.
 * @param {ExtensaoErro} erro - Erro a ser verificado
 * @returns {boolean} true se requere conferência manual
 */
export function requerConferenciaManual(erro) {
  if (!erro) return false;
  const codigosQueExigem = [
    CodigoErro.CAMPO_NAO_ENCONTRADO,
    CodigoErro.DADOS_INCOMPLETOS,
    CodigoErro.AUTENTICACAO_NECESSARIA,
    CodigoErro.SESSAO_EXPIRADA,
    CodigoErro.CONFERENCIA_OBRIGATORIA,
  ];
  return codigosQueExige.includes(erro.codigo);
}

/**
 * Verifica se um erro bloqueia a emissão automática.
 * @param {ExtensaoErro} erro - Erro a ser verificado
 * @returns {boolean} true se bloqueia emissão automática
 */
export function bloqueiaEmissaoAutomatica(erro) {
  if (!erro) return true;
  const codigosBloqueio = [
    CodigoErro.CONFERENCIA_OBRIGATORIA,
    CodigoErro.EMISSAO_BLOQUEADA,
    CodigoErro.SESSAO_EXPIRADA,
  ];
  return codigosBloqueio.includes(erro.codigo);
}

/**
 * Formata um erro para exibição ao usuário.
 * Retorna um objeto com mensagem amigável e ação sugerida.
 * @param {ExtensaoErro} erro - Erro a formatar
 * @returns {object} { mensagem: string, acao: string, tipo: "erro" | "aviso" | "ok" }
 */
export function formatarParaUsuario(erro) {
  const tipo = erro.codigo === CodigoErro.CONFERENCIA_OBRIGATORIA ? "aviso" : "erro";

  const mensagensUsuario = {
    [CodigoErro.CAMPO_NAO_ENCONTRADO]: {
      mensagem:
        "Campo não encontrado na página do Emissor Nacional. Verifique se a interface mudou.",
      acao: "Verificar seletores e ajustar manualmente.",
    },
    [CodigoErro.DADOS_INCOMPLETOS]: {
      mensagem:
        "Dados incompletos. Alguns campos obrigatórios não foram preenchidos.",
      acao: "Preencher campos faltantes e conferir na página do Emissor.",
    },
    [CodigoErro.DADOS_INVALIDOS]: {
      mensagem: "Dados inválidos. Verifique os valores preenchidos.",
      acao: "Corrigir valores e tentar novamente.",
    },
    [CodigoErro.PAGINA_NAO_IDENTIFICADA]: {
      mensagem:
        "Não foi possível identificar a página do Emissor Nacional. Verifique a URL.",
      acao: "Confirmar se está na página correta de emissão da NFS-e.",
    },
    [CodigoErro.AUTENTICACAO_NECESSARIA]: {
      mensagem:
        "Sessão expirada ou é necessário fazer login no GOV.BR.",
      aca: "Realizar login no Emissor Nacional e tentar novamente.",
    },
    [CodigoErro.SESSAO_EXPIRADA]: {
      mensagem: "Sessão do agente expirou. Reinicie o preenchimento.",
      acao: "Refazer o login no agente Chromium.",
    },
    [CodigoErro.CONFERENCIA_OBRIGATORIA]: {
      mensagem:
        "É necessária conferência humana antes da emissão. Verifique todos os campos.",
      acao: "Revisar visualmente todos os preenchimentos na página do Emissor.",
    },
    [CodigoErro.COMUNICACAO_FALHOU]: {
      mensagem: "Erro de comunicação entre extensão e aplicação.",
      acao: "Tentar novamente ou recarregar a página.",
    },
    [CodigoErro.TIMEOUT_EXPIRADO]: {
      mensagem: "Operação demorou muito tempo. Tente novamente.",
      acao: "Verificar conexão e tentar novamente.",
    },
    [CodigoErro.SELETOR_INVALIDO]: {
      mensagem: "Seletor de campo inválido. A interface pode ter mudado.",
      acao: "Atualizar os seletores CSS no módulo identifiers.js.",
    },
  };

  const base = mensagensUsuario[codigo] || {
    mensagem: mensagem || "Ocorreu um erro desconhecido.",
    acao: "Contate suporte ou verifique a logs técnicas.",
  };

  return {
    mensagem: base.mensagem,
    acao: base.acao,
    tipo,
  };
}

/**
 * Trata um erro que ocorreu durante o preenchimento da DPS.
 * Esta função classifica o erro e retorna um status para o fluxo de controle.
 * @param {Error|ExtensaoErro} erro - Erro capturado
 * @returns {object} { tipo: string, mensagem: string, requerConferencia: boolean, bloqueiaEmissao: boolean }
 */
export function tratarErroPreenchimento(erro) {
  const extensaoErro = erro instanceof ExtensaoErro ? erro : new ExtensaoErro(
    CodigoErro.COMUNICACAO_FALHOU,
    erro.message || "Erro desconhecido.",
    { original: erro }
  );

  const requerConfer = requerConferenciaManual(extensaoErro);
  const bloqueia = bloqueiaEmissaoAutomatica(extensaoErro);

  return {
    tipo: extensaoErro.codigo,
    mensagem: extensaoErro.message,
    requerConferenciaManual: requerConfer,
    bloqueiaEmissaoAutomatica: bloqueia,
    detalhes: extensaoErro.detalhes,
  };
}

/**
 * Registra um erro no console com formatação padronizada.
 * Apenas registra, não armazena dados sensíveis.
 * @param {ExtensaoErro} erro - Erro a registrar
 * @param {string} contexto - Contexto onde o erro ocorreu (ex: "preencherCampo", "injeçãoDOM")
 */
export function registrarErro(erro, contexto) {
  const formatted = formatarParaUsuario(erro);
  const meta = {
    codigo: erro.codigo,
    contexto,
    timestamp: erro.timestamp,
    // Não incluir detalhes que possam conter dados sensíveis
    safeDetails: erro.codigo !== CodigoErro.DADOS_INVALIDOS ? erro.detalhes : null,
  };

  console.error(
    `[MyShift NFS-e] ${formatted.tipo.toUpperCase()}: ${formatted.mensagem}`,
    { ...meta, acao: formatted.acao }
  );

  return formatted;
}

// Esconder classe para uso interno ou testes
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    ExtensaoErro,
    CodigoErro,
    criarErro,
    requerConferenciaManual,
    bloqueiaEmissaoAutomatica,
    formatarParaUsuario,
    tratarErroPreenchimento,
    registrarErro,
  };
}