// MyShift NFS-e - Field Filling Module
// Lógica de preenchimento automático dos campos da DPS no Emissor Nacional.
//
// Este módulo contém a lógica principal para preencher os campos da DPS
// baseados nos dados fiscais configurados no MyShift. Ele opera sobre os
// seletores definidos em `identifiers.js` e valida os dados em `validators.js`.
//
// Principais responsabilidades:
// - Preencher campos do prestador (CNPJ, razão social, endereço, contato)
// - Preencher campos do serviço (códigos tributários, descrição, alíquota)
// - Preencher metadados (série, número DPS, ambiente)
// - Preencher dados do tomador (se houver)
// - Dispatchar eventos para atualizar a interface da página
// - Retornar resumo do que foi preenchido e do que ficou pendente
//
import * as validators from "./validators";
import { FieldIdentifiers, encontrarCampo, obterCamposFormulario } from "./identifiers";

/**
 * Preenche os campos da DPS no Emissor Nacional automaticamente.
 * @param {object} options - Opções de preenchimento
 * @param {object} options.configuracao - Configuração fiscal do MyShift
 * @param {object} options.tomador - Dados do tomador (opcional)
 * @returns {object} Resultado do preenchimento
 */
export async function preencherDPS(options) {
  const configuracao = options?.configuracao;
  const tomador = options?.tomador || {};

  if (!configuracao) {
    throw new Error("Configuração fiscal é obrigatória para preencher a DPS.");
  }

  console.log("[nfse/fill] Iniciando preenchimento automático da DPS");

  // 1. Verificar se estamos na página correta
  if (!confirmarPaginaEmissor()) {
    return {
      ok: false,
      motivo: "pagina_nao_identificada",
      preenchidos: [],
      naoEncontrados: [],
      falhas: ["Não foi possível identificar a página do Emissor Nacional"],
    };
  }

  // 2. Mapear campos disponíveis no formulário
  const campos = obterCamposFormulario();

  if (!campos || campos.size === 0) {
    return {
      ok: false,
      motivo: "campos_nao_encontrados",
      preenchidos: [],
      naoEncontrados: [],
      falhas: ["Nenhum campo de formulário encontrado com os seletores atuais."],
    };
  }

  // 3. Preencher campos do prestador (emitter)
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

  const prestadorPreenchidos = [];
  const prestadorNaoEncontrados = [];

  for (const [campoDOM, nomeCampo] of Object.entries(prestadorPrefixos)) {
    const el = campos.get(nomeCampo);
    if (!el) {
      prestadorNaoEncontrados.push(nomeCampo);
      continue;
    }

    let valor = "";

    switch (nomeCampo) {
      case "cnpj":
        valor = validators.formatarCNPJParaEmissor(configuracao.cnpj || "");
        break;
      case "razaoSocial":
        valor = configuracao.prestador?.razaoSocial || "";
        break;
      case "email":
        valor = configuracao.prestador?.email || "";
        break;
      case "telefone":
        valor = validators.formatarTelefone(configuracao.prestador?.telefone) || "";
        break;
      case "inscricaoMunicipal":
        valor = configuracao.prestador?.im || "";
        break;
      case "logradouro":
        valor = configuracao.prestador?.endereco?.logradouro || "";
        break;
      case "numero":
        valor = configuracao.prestador?.endereco?.numero || "";
        break;
      case "complemento":
        valor = configuracao.prestador?.endereco?.complemento || "";
        break;
      case "bairro":
        valor = configuracao.prestador?.endereco?.bairro || "";
        break;
      case "codigoMunicipio":
        valor = validators.formatarCodigoIbgeParaEmissor(
          configuracao.prestador?.endereco?.codigoMunicipio
        );
        break;
      case "uf":
        valor = (configuracao.prestador?.endereco?.uf || "").toUpperCase();
        break;
    }

    if (valor !== "") {
      try {
        if (el.tagName === "SELECT") {
          el.value = valor;
          el.dispatchEvent(new Event("change", { bubbles: true }));
        } else {
          el.value = valor;
          el.dispatchEvent(new Event("input", { bubbles: true }));
        }
        prestadorPreenchidos.push(nomeCampo);
      } catch (erro) {
        console.warn(
          `[nfse/fill] Erro ao preencher ${nomeCampo}:`,
          erro
        );
        prestadorNaoEncontrados.push(nomeCampo);
      }
    }
  }

  // 4. Preencher campos do serviço
  const servicoPrefixos = {
    cTribNac: "cTribNac",
    cTribMun: "cTribMun",
    cNBS: "cNBS",
    descricao: "descricaoServico",
    aliquota: "aliquota",
  };

  const servicoPreenchidos = [];
  const servicoNaoEncontrados = [];

  for (const [campoDOM, nomeCampo] of Object.entries(servicoPrefixos)) {
    const el = campos.get(nomeCampo);
    if (!el) {
      servicoNaoEncontrados.push(nomeCampo);
      continue;
    }

    let valor = "";

    switch (nomeCampo) {
      case "cTribNac":
        const cTribNacValido = validators.validarCTribNac(
          configuracao.servico?.cTribNac || "040101"
        );
        valor = cTribNacValido ? (configuracao.servico?.cTribNac || "040101") : "";
        break;
      case "cTribMun":
        valor = configuracao.servico?.cTribMun || "001";
        break;
      case "cNBS":
        const cNBSValido = validators.validarCNBS(configuracao.servico?.cNBS || "123012200");
        valor = cNBSValido ? (configuracao.servico?.cNBS || "123012200") : "";
        break;
      case "descricaoServico":
        valor = validators.formatarDescricaoServico(
          configuracao.servico?.descricao || "Serviços médicos especializados"
        );
        break;
      case "aliquota":
        valor = validators.validarAliquotaEmissor(configuracao.servico?.aliquota) || "";
        break;
    }

    if (valor !== "") {
      try {
        if (el.tagName === "SELECT") {
          el.value = valor;
          el.dispatchEvent(new Event("change", { bubbles: true }));
        } else {
          el.value = valor;
          el.dispatchEvent(new Event("input", { bubbles: true }));
        }
        servicoPreenchidos.push(nomeCampo);
      } catch (erro) {
        console.warn(
          `[nfse/fill] Erro ao preencher ${nomeCampo}:`,
          erro
        );
        servicoNaoEncontrados.push(nomeCampo);
      }
    }
  }

  // 5. Preencher metadados (série, número DPS, ambiente)
  const metadataPrefixos = {
    serie: "serie",
    numeroDps: "numeroDps",
    ambiente: "ambiente",
  };

  const metadataPreenchidos = [];
  const metadataNaoEncontrados = [];

  for (const [campoDOM, nomeCampo] of Object.entries(metadataPrefixos)) {
    const el = campos.get(nomeCampo);
    if (!el) {
      metadataNaoEncontrados.push(nomeCampo);
      continue;
    }

    let valor = "";

    switch (nomeCampo) {
      case "serie":
        valor = configuracao.serie || "1";
        break;
      case "numeroDps":
        valor = String(configuracao.proximoNumeroDps || 1);
        break;
      case "ambiente":
        valor = configuracao.ambiente === "producao" ? "1" : "2";
        break;
    }

    if (valor !== "") {
      try {
        if (el.tagName === "SELECT") {
          el.value = valor;
          el.dispatchEvent(new Event("change", { bubbles: true }));
        } else {
          el.value = valor;
          el.dispatchEvent(new Event("input", { bubbles: true }));
        }
        metadataPreenchidos.push(nomeCampo);
      } catch (erro) {
        console.warn(
          `[nfse/fill] Erro ao preencher ${nomeCampo}:`,
          erro
        );
        metadataNaoEncontrados.push(nomeCampo);
      }
    }
  }

  // 6. Preencher dados do tomador (se fornecidos)
  const tomadorPreenchidos = [];
  const tomadorNaoEncontrados = [];

  if (tomador.documento) {
    const tomadorPrefixos = {
      documento: "documento",
      nome: "nome",
      email: "email",
    };

    for (const [campoDOM, nomeCampo] of Object.entries(tomadorPrefixos)) {
      const el = campos.get(nomeCampo);
      if (!el) {
        tomadorNaoEncontrados.push(nomeCampo);
        continue;
      }

      let valor = "";

      switch (nomeCampo) {
        case "documento":
          valor = validators.formatarCPFParaEmissor(tomador.documento);
          break;
        case "nome":
          valor = tomador.nome || "";
          break;
        case "email":
          valor = tomador.email || "";
          break;
      }

      if (valor !== "") {
        try {
          if (el.tagName === "SELECT") {
            el.value = valor;
            el.dispatchEvent(new Event("change", { bubbles: true }));
          } else {
            el.value = valor;
            el.dispatchEvent(new Event("input", { bubbles: true }));
          }
          tomadorPreenchidos.push(nomeCampo);
        } catch (erro) {
          console.warn(
            `[nfse/fill] Erro ao preencher ${nomeCampo}:`,
            erro
          );
          tomadorNaoEncontrados.push(nomeCampo);
        }
      }
    }
  }

  // 7. Retornar resumo do preenchimento
  const preenchidos = [
    ...prestadorPreenchidos,
    ...servicoPreenchidos,
    ...metadataPreenchidos,
    ...tomadorPreenchidos,
  ];

  const naoEncontrados = [
    ...prestadorNaoEncontrados,
    ...servicoNaoEncontrados,
    ...metadataNaoEncontrados,
    ...tomadorNaoEncontrados,
  ];

  const falhas = [
    ...prestadorNaoEncontrados.map((n) => `Prestador: ${n}`),
    ...servicoNaoEncontrados.map((n) => `Serviço: ${n}`),
    ...metadataNaoEncontrados.map((n) => `Meta: ${n}`),
    ...tomadorNaoEncontrados.map((n) => `Tomador: ${n}`),
  ];

  const resultado = {
    ok: naoEncontrados.length === 0 && preenchidos.length > 0,
    motivo: naoEncontrados.length > 0 ? "campos_nao_encontrados" : "",
    preenchidos,
    naoEncontrados,
    falhas,
    totalPreenchidos: preenchidos.length,
    totalNaoEncontrados: naoEncontrados.length,
  };

  console.log(
    `[nfse/fill] Preenchimento concluído: ${preenchidos.length} campos preenchidos, ${naoEncontrados.length} não encontrados`
  );

  return resultado;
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

  return padroesEmissor.some((padrao) => urlAtual.includes(padrao));
}

/**
 * Retorna um resumo formatado do que foi preenchido e do que ficou pendente.
 * @param {object} resultado - Resultado do preenchimento do preencherDPS
 * @returns {string} Resumo formatado para exibição ao usuário
 */
function resumoPreenchimento(resultado) {
  if (!resultado) return "Nenhum resultado de preenchimento disponível.";

  const linhas = [];

  if (resultado.totalPreenchidos > 0) {
    linhas.push(`✅ ${resultado.totalPreenchidos} campo(s) preenchido(s):`);
    resultado.preenchidos.forEach((campo) => {
      linhas.push(`  - ${campo}`);
    });
  }

  if (resultado.totalNaoEncontrados > 0) {
    linhas.push(`⚠️ ${resultado.totalNaoEncontrados} campo(s) não encontrado(s):`);
    resultado.naoEncontrados.forEach((campo) => {
      linhas.push(`  - ${campo}`);
    });
  }

  if (resultado.falhas && resultado.falhas.length > 0) {
    linhas.push(`💥 ${resultado.falhas.length} campo(s) com falha:`);
    resultado.falhas.forEach((falha) => {
      linhas.push(`  - ${falha}`);
    });
  }

  if (resultado.ok) {
    linhas.push("\n🔍 Conferência humana requerida: Revise todos os preenchimentos na página do Emissor Nacional antes de emitir.");
  } else {
    linhas.push("\n⚠️ Não foi possível preencher todos os campos automáticos. Verifique os itens acima e ajuste manualmente.");
  }

  return linhas.join("\n");
}

// ============================================================
// EXPORTS PARA MÓDULO E TESTES
// ============================================================

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    preencherDPS,
    resumoPreenchimento,
    confirmarPaginaEmissor,
    obterCamposFormulario,
    FieldIdentifiers,
  };
}

// Log de inicialização
console.log("[MyShift NFS-e] Fill module loaded - ready for DOM injection");