// MyShift NFS-e - Field Validators
// Validadores específicos para campos do Emissor Nacional (NFS-e).
//
// Estes validadores garantem que os dados injetados nos campos do Emissor
// Nacional estejam em conformidade com o esperado, antes da conferência
// humana. Eles reutilizam a lógica já existente em src/fiscal/validators.js
// quando possível, adicionando validações específicas da interface.
//
// Todas as validações são "soft" - elas avisam o usuário, mas não impedem
// o preenchimento. A decisão final sempre é do usuário após conferência visual.
//

// Mapeia os códigos de tributação conhecidos para validação rápida
const CATALOGO_CODIGOS = {
  cTribNac: {
    medicina: "040101",
    odontologia: "040301",
    laboratorio: "040201",
  },
  cNBS: {
    medicosEspecializados: "123012200",
    consultas: "123012201",
  },
};

/**
 * Valida um CNPJ no formato aceito pelo Emissor Nacional.
 * O Emissor aceita CNPJ com ou máscara, mas internamente trata como dígitos.
 * @param {string} cnpj - CNPJ a validar (pode vir com máscara)
 * @returns {object} { valido: boolean, mensagem?: string }
 */
function validarCNPJEmissor(cnpj) {
  const digitos = (cnpj || "").replace(/\D/g, "");
  if (digitos.length !== 14) {
    return { valido: false, mensagem: "CNPJ deve ter 14 dígitos." };
  }

  // Verificação simples de dígitos verificadores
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

/**
 * Valida um CPF no formato aceito pelo Emissor Nacional.
 * @param {string} cpf - CPF a validar (pode vir com máscara)
 * @returns {object} { valido: boolean, mensagem?: string }
 */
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

/**
 * Valida se o código de tributação nacional tem 6 dígitos.
 * @param {string} cTribNac - Código de tributação nacional
 * @returns {object} { valido: boolean, mensagem?: string }
 */
function validarCTribNac(cTribNac) {
  const cod = (cTribNac || "").replace(/\D/g, "");
  if (cod.length !== 6) {
    return {
      valido: false,
      mensagem: `cTribNac deve ter 6 dígitos (tem ${cod.length}).`,
    };
  }
  // Código da medicina
  if (cod !== "040101" && cod !== "040301" && cod !== "040201") {
    return {
      valido: true,
      aviso: `Código ${cod} não está na lista conhecida. Confira se está correto para o seu município.`,
    };
  }
  return { valido: true };
}

/**
 * Valida se o código NBS tem 9 dígitos.
 * @param {string} cNBS - Código NBS
 * @returns {object} { valido: boolean, mensagem?: string }
 */
function validarCNBS(cNBS) {
  const cod = (cNBS || "").replace(/\D/g, "");
  if (cod.length !== 9) {
    return {
      valido: false,
      mensagem: `cNBS deve ter 9 dígitos (tem ${cod.length}).`,
    };
  }
  // Código conhecido: 123012200 (medicos especializados)
  if (cod !== "123012200" && cod !== "123012201") {
    return {
      valido: true,
      aviso: `Código NBS ${cod} não é o padrão (123012200). Confira se está correto.`,
    };
  }
  return { valido: true };
}

/**
 * Valida a alíquota do ISSQN (deve estar entre 0 e 9.99).
 * @param {string} aliquota - Alíquota a validar
 * @returns {object} { valido: boolean, mensagem?: string }
 */
function validarAliquotaEmissor(aliquota) {
  const valor = Number(String(aliquota || "").replace(",", "."));
  if (isNaN(valor)) {
    return { valido: false, mensagem: "Alíquota deve ser um número." };
  }
  if (valor < 0 || valor > 9.99) {
    return {
      valido: false,
      mensagem: "Alíquota deve estar entre 0 e 9,99.",
    };
  }
  return { valido: true };
}

/**
 * Valida a tributação do ISSQN (deve ser 1, 2, 3 ou 4).
 * @param {string} tribISSQN - Tributação do ISSQN
 * @returns {object} { valido: boolean, mensagem?: string }
 */
function validarTribISSQNEmissor(tribISSQN) {
  const cod = String(tribISSQN || "").trim();
  const valoresValidos = ["1", "2", "3", "4"];
  if (!valoresValidos.includes(cod)) {
    return {
      valido: false,
      mensagem: `Tributação do ISSQN deve ser uma de: ${valoresValidos.join(
        ", "
      )}.`,
    };
  }
  return { valido: true };
}

/**
 * Valida o Código IBGE do município (7 dígitos).
 * @param {string} codigoIbge - Código IBGE
 * @returns {object} { valido: boolean, mensagem?: string }
 */
function validarCodigoIbgeEmissor(codigoIbge) {
  const cod = (codigoIbge || "").replace(/\D/g, "");
  if (cod.length !== 7) {
    return {
      valido: false,
      mensagem: `Código IBGE deve ter 7 dígitos (tem ${cod.length}).`,
    };
  }
  // Código de exemplo: 3550308 (São Paulo SP)
  // Não validamos se é um IBGE real, apenas o formato
  return { valido: true };
}

/**
 * Formata um CNPJ para o formato esperado pelo Emissor Nacional (apenas dígitos).
 * @param {string} cnpj - CNPJ (com ou sem máscara)
 * @returns {string} CNPJ com apenas dígitos (14 caracteres) ou string vazia
 */
function formatarCNPJParaEmissor(cnpj) {
  const digitos = (cnpj || "").replace(/\D/g, "");
  return digitos.length === 14 ? digitos : "";
}

/**
 * Formata um CPF para o formato esperado pelo Emissor Nacional (apenas dígitos).
 * @param {string} cpf - CPF (com ou sem máscara)
 * @returns {string} CPF com apenas dígitos (11 caracteres) ou string vazia
 */
function formatarCPFParaEmissor(cpf) {
  const digitos = (cpf || "").replace(/\D/g, "");
  return digitos.length === 11 ? digitos : "";
}

/**
 * Formata um código IBGE para 7 dígitos.
 * @param {string} codigoIbge - Código IBGE
 * @returns {string} Código IBGE com 7 dígitos ou string vazia
 */
function formatarCodigoIbgeParaEmissor(codigoIbge) {
  const digitos = (codigoIbge || "").replace(/\D/g, "");
  return digitos.length === 7 ? digitos : "";
}

/**
 * Formata a descrição do serviço (limite de 1000 caracteres).
 * @param {string} descricao - Descrição do serviço
 * @returns {string} Descrição truncada se necessária
 */
function formatarDescricaoServico(descricao) {
  const texto = String(descricao || "").trim();
  if (texto.length <= 1000) return texto;
  return texto.substring(0, 997) + "...";
}

/**
 * Formata um número de telefone para o formato do Emissor Nacional.
 * Aceita números com ou sem máscara (dígitos e símbolos).
 * @param {string} telefone - Telefone a ser formatado
 * @returns {string} Telefone formatado com 10 ou 11 dígitos, ou string vazia se inválido
 */
function formatarTelefone(telefone) {
  if (!telefone) return "";
  const digitos = telefone.replace(/\D/g, "");
  if (digitos.length === 10) {
    // Fixar DDD e número: (XX) XXXX-XXXX
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6, 10)}`;
  } else if (digitos.length === 11) {
    // Fixar DDD e número: (XX) 9XXXX-XXXX
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7, 11)}`;
  }
  return "";
}

/**
 * Verifica se todos os campos obrigatórios têm conteúdo mínimo.
 * Esta é uma validação "soft" - não bloqueia, apenas avisa.
 * @param {Map<string, Element>} campos - Mapa campo -> elemento do DOM
 * @returns {object} { completos: number, vacios: number, avisos: string[] }
 */
function validarCamposObrigatorios(campos) {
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
      // Avisos específicos por campo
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
        numeroDps: "Número da DPS não informado.",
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
    valido: vacios === 0,
  };
}

/**
 * Valida estrutura mínima da configuração fiscal recebida da ponte.
 * Não inventa valores; apenas verifica presença de campos obrigatórios.
 * @param {object} config
 * @returns {{valido:boolean, erro?:string, faltantes?:string[]}}
 */
function validarConfiguracaoFiscalMinima(config) {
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

// Export for Node.js testing and module usage
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    validarCNPJEmissor,
    validarCPFEmissor,
    validarCTribNac,
    validarCNBS,
    validarAliquotaEmissor,
    validarTribISSQNEmissor,
    validarCodigoIbgeEmissor,
    formatarCNPJParaEmissor,
    formatarCPFParaEmissor,
    formatarCodigoIbgeParaEmissor,
    formatarDescricaoServico,
    formatarTelefone,
    validarCamposObrigatorios,
    validarConfiguracaoFiscalMinima,
  };
}
