(function (global) {
    'use strict';

    const Money = global.NfseMoney || (typeof require === 'function' ? require('./money.js') : null);
    const Billing = global.NfseBilling || (typeof require === 'function' ? require('./billing.js') : null);

    function Validators() {
        return global.FiscalValidators || {};
    }

    function Dps() {
        return global.FiscalDps || {};
    }

    function texto(valor) {
        return String(valor == null ? '' : valor).trim();
    }

    function digitos(valor) {
        return texto(valor).replace(/\D/g, '');
    }

    function documentoValido(documento) {
        const d = digitos(documento);
        const V = Validators();
        if (d.length === 11 && typeof V.validarCpf === 'function') return V.validarCpf(d);
        if (d.length === 14 && typeof V.validarCnpj === 'function') return V.validarCnpj(d);
        return false;
    }

    function validarTomador(tomador) {
        const erros = [];
        const t = tomador || {};
        const documento = digitos(t.documento);
        if (!documento) {
            erros.push('Cadastre o tomador na unidade: CPF/CNPJ é obrigatório para a NFS-e.');
        } else if (!documentoValido(documento)) {
            erros.push('CPF/CNPJ do tomador inválido.');
        }
        if (!texto(t.nome)) {
            erros.push('Cadastre o tomador na unidade: nome/razão social é obrigatório.');
        }
        if (texto(t.email)) {
            const V = Validators();
            if (typeof V.validarEmail === 'function' && !V.validarEmail(t.email)) {
                erros.push('E-mail do tomador inválido.');
            }
        }
        return erros;
    }

    function montarDados(config, grupo, opcoes) {
        const o = opcoes || {};
        if (!grupo) throw new Error('Faturamento não selecionado.');
        const cfg = config || {};
        const competencia = grupo.competencia;
        const data = Billing.dataCompetencia(competencia);
        if (!data) throw new Error('Competência inválida.');

        const endereco = (cfg.prestador && cfg.prestador.endereco) || {};
        const servico = cfg.servico || {};
        const tomador = grupo.tomador || {};

        return {
            dataCompetencia: data,
            valorServico: Money.formatarDecimal(grupo.valorCentavos),
            valorCentavos: grupo.valorCentavos,
            localPrestacao: texto(servico.localPrestacao) || texto(endereco.codigoMunicipio),
            descricaoServico: texto(servico.descricao),
            competencia: competencia,
            serie: texto(o.serie || cfg.serie || '1'),
            numeroDps: texto(o.numeroDps || cfg.proximoNumeroDps || '1'),
            tomador: {
                documento: digitos(tomador.documento),
                nome: texto(tomador.nome),
                email: texto(tomador.email)
            }
        };
    }

    function validar(config, grupo, opcoes) {
        const erros = [];
        const avisos = [];
        const V = Validators();

        if (!grupo) {
            erros.push('Selecione uma competência e uma unidade.');
            return { valido: false, erros: erros, avisos: avisos };
        }
        if (!grupo.valorCentavos || grupo.valorCentavos <= 0) {
            erros.push('O faturamento selecionado não possui valor positivo.');
        }
        if (!grupo.quantidadePlantoes) {
            erros.push('O faturamento selecionado não possui plantões.');
        }

        const errosTomador = validarTomador(grupo.tomador);
        Array.prototype.push.apply(erros, errosTomador);

        if (typeof V.validarConfig === 'function') {
            const resultadoConfig = V.validarConfig(config || {});
            Array.prototype.push.apply(erros, resultadoConfig.erros || []);
            Array.prototype.push.apply(avisos, resultadoConfig.avisos || []);
        }

        let dados = null;
        try {
            dados = montarDados(config, grupo, opcoes);
        } catch (erro) {
            erros.push(erro.message || 'Não foi possível montar os dados da DPS.');
        }

        if (dados && typeof V.validarEmissao === 'function') {
            const resultadoEmissao = V.validarEmissao(config || {}, dados);
            Array.prototype.push.apply(erros, resultadoEmissao.erros || []);
            Array.prototype.push.apply(avisos, resultadoEmissao.avisos || []);
        }

        avisos.push('A numeração da DPS será conferida no Emissor Nacional; o número local é apenas referência.');
        if (grupo.avisos && grupo.avisos.length) {
            Array.prototype.push.apply(avisos, grupo.avisos);
        }

        return { valido: erros.length === 0, erros: erros, avisos: avisos, dados: dados };
    }

    function montarPreview(config, grupo, opcoes) {
        const validacao = validar(config, grupo, opcoes);
        if (!validacao.valido) return { valido: false, erros: validacao.erros, avisos: validacao.avisos, xml: '' };

        try {
            const dados = validacao.dados || montarDados(config, grupo, opcoes);
            const xml = Dps().gerarXmlDps({
                config: config,
                dataCompetencia: dados.dataCompetencia,
                valorServico: dados.valorServico,
                localPrestacao: dados.localPrestacao,
                tomador: dados.tomador,
                descricaoServico: dados.descricaoServico,
                serie: dados.serie,
                numeroDps: dados.numeroDps
            });
            return { valido: true, erros: [], avisos: validacao.avisos, xml: xml, dados: dados };
        } catch (erro) {
            return {
                valido: false,
                erros: [erro.message || 'Erro ao gerar a prévia da DPS.'],
                avisos: validacao.avisos,
                xml: ''
            };
        }
    }

    function montarPayloadAgente(config, grupo, extras) {
        const e = extras || {};
        const dados = montarDados(config, grupo, e);
        const cfg = config || {};
        const prestador = cfg.prestador || {};
        const endereco = prestador.endereco || {};
        const regTrib = prestador.regTrib || {};
        const servico = cfg.servico || {};

        return {
            versao: 1,
            competencia: dados.competencia,
            dataCompetencia: dados.dataCompetencia,
            serie: dados.serie,
            numeroDps: dados.numeroDps,
            ambiente: cfg.ambiente || 'homologacao',
            prestador: {
                tipoInscricao: prestador.tipoInscricao || (digitos(prestador.cnpj).length === 11 ? 'CPF' : 'CNPJ'),
                documento: digitos(prestador.cnpj),
                inscricaoMunicipal: texto(prestador.im),
                nome: texto(prestador.razaoSocial),
                email: texto(prestador.email),
                telefone: digitos(prestador.telefone),
                endereco: {
                    logradouro: texto(endereco.logradouro),
                    numero: texto(endereco.numero),
                    complemento: texto(endereco.complemento),
                    bairro: texto(endereco.bairro),
                    codigoMunicipio: digitos(endereco.codigoMunicipio),
                    uf: texto(endereco.uf).toUpperCase(),
                    cep: digitos(endereco.cep)
                },
                regTrib: {
                    opSimpNac: texto(regTrib.opSimpNac || '1'),
                    regApTribSN: texto(regTrib.regApTribSN),
                    regEspTrib: texto(regTrib.regEspTrib || '0')
                }
            },
            tomador: dados.tomador,
            servico: {
                cTribNac: digitos(servico.cTribNac),
                cTribMun: digitos(servico.cTribMun),
                cNBS: digitos(servico.cNBS),
                cIndOp: digitos(servico.cIndOp),
                cClassTrib: digitos(servico.cClassTrib),
                descricao: dados.descricaoServico,
                aliquota: texto(servico.aliquota),
                tribISSQN: texto(servico.tribISSQN || '1'),
                tpRetISSQN: texto(servico.tpRetISSQN || '1'),
                localPrestacao: dados.localPrestacao
            },
            valores: {
                servicoCentavos: grupo.valorCentavos,
                servicoDecimal: Money.formatarDecimal(grupo.valorCentavos)
            },
            conferencia: {
                valorCentavos: e.pdfInfo ? e.pdfInfo.valorCentavos : null,
                metodo: e.pdfInfo ? e.pdfInfo.metodo : null,
                confianca: e.pdfInfo ? e.pdfInfo.confianca : null,
                hashPdf: e.pdfInfo ? e.pdfInfo.hashSha256 : null
            },
            bloqueioEmissaoReal: true
        };
    }

    const api = {
        digitos,
        documentoValido,
        validarTomador,
        montarDados,
        validar,
        montarPreview,
        montarPayloadAgente
    };

    global.NfsePayload = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
