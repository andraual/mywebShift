(function (global) {
    'use strict';

    const Money = global.NfseMoney || {};
    const Billing = global.NfseBilling || {};
    const Payload = global.NfsePayload || {};
    const Store = global.NfseEmissionStore || {};
    const Config = global.FiscalConfig || {};

    let uidAtual = 'local';
    let uidCarregado = null;
    let inicializado = false;
    let carregando = false;
    let carregado = false;
    let configVersao = 0;
    let contextoVersao = 0;
    const operacoesVersao = { emissao: 0 };

    const estado = {
        unidades: [],
        plantoes: [],
        grupos: [],
        competencia: '',
        grupo: null,
        config: null,
        historico: [],
        historicoErro: null,
        emissao: null,
        avisoHistoricoMostrado: false
    };

    function porId(id) {
        return document.getElementById(id);
    }

    function texto(valor) {
        return String(valor == null ? '' : valor).trim();
    }

    function clonarConfiguracao(config) {
        if (!config) return null;
        try {
            return JSON.parse(JSON.stringify(config));
        } catch (erro) {
            return config;
        }
    }

    function serializarConfiguracao(config) {
        if (!config) return '';
        try {
            return JSON.stringify(config);
        } catch (erro) {
            return '';
        }
    }

    function grupoChaveAtual() {
        return estado.grupo ? estado.grupo.chave : null;
    }

    function criarContextoOperacao(extras) {
        return Object.assign({
            uid: uidAtual,
            configVersao: configVersao,
            contextoVersao: contextoVersao,
            config: clonarConfiguracao(estado.config),
            grupo: estado.grupo,
            grupoChave: grupoChaveAtual()
        }, extras || {});
    }

    // Versão monotônica e referências de grupo/configuração impedem que
    // uma resposta atrasada sobrescreva uma seleção ou configuração mais nova.
    function contextoAindaValido(contexto) {
        if (!contexto) return false;
        if (contexto.uid !== uidAtual) return false;
        if (contexto.configVersao !== configVersao) return false;
        if (contexto.contextoVersao !== contextoVersao) return false;
        if (contexto.grupo !== estado.grupo) return false;
        if (contexto.grupoChave !== grupoChaveAtual()) return false;
        return true;
    }

    function iniciarOperacao(categoria) {
        const chave = operacoesVersao[categoria] !== undefined ? categoria : 'emissao';
        operacoesVersao[chave] += 1;
        return {
            categoria: chave,
            versao: operacoesVersao[chave],
            contexto: criarContextoOperacao()
        };
    }

    function operacaoAindaAtual(operacao) {
        if (!operacao) return false;
        if (operacoesVersao[operacao.categoria] !== operacao.versao) return false;
        return contextoAindaValido(operacao.contexto);
    }

    function invalidarOperacoes() {
        Object.keys(operacoesVersao).forEach(function (categoria) {
            operacoesVersao[categoria] += 1;
        });
    }

    function limparMensagens() {
        mostrarMensagens([]);
    }

    function formatarCompetencia(competencia) {
        const encontrado = /^(\d{4})-(\d{2})$/.exec(texto(competencia));
        return encontrado ? encontrado[2] + '/' + encontrado[1] : texto(competencia);
    }

    function formatarDataHora(valor) {
        if (!valor) return '—';
        try {
            const data = typeof valor.toDate === 'function' ? valor.toDate() : new Date(valor);
            if (!Number.isFinite(data.getTime())) return '—';
            return data.toLocaleString('pt-BR');
        } catch (erro) {
            return '—';
        }
    }

    function limparElemento(elemento) {
        if (elemento) elemento.textContent = '';
    }

    function adicionarParagrafo(container, textoConteudo, classe) {
        if (!container) return null;
        const p = document.createElement('p');
        if (classe) p.className = classe;
        p.textContent = textoConteudo;
        container.appendChild(p);
        return p;
    }

    function adicionarLista(container, itens, classe) {
        if (!container || !itens || !itens.length) return;
        const ul = document.createElement('ul');
        ul.className = 'fiscal-lista';
        itens.forEach(function (item) {
            const li = document.createElement('li');
            li.textContent = item;
            ul.appendChild(li);
        });
        if (classe) ul.classList.add(classe);
        container.appendChild(ul);
    }

    function mostrarMensagens(itens, tipo) {
        if (itens && !Array.isArray(itens) && typeof itens === 'object') {
            // Compatível com { erros, avisos } vindo dos validadores.
            const lista = [];
            const classe = (itens.erros && itens.erros.length) ? 'erro' : ((itens.avisos && itens.avisos.length) ? 'aviso' : tipo);
            Array.prototype.push.apply(lista, itens.erros || []);
            Array.prototype.push.apply(lista, itens.avisos || []);
            mostrarMensagens(lista, classe);
            return;
        }
        const box = porId('nfseMensagens');
        if (!box) return;
        limparElemento(box);
        (itens || []).forEach(function (item) {
            adicionarParagrafo(box, item, tipo === 'erro' ? 'fiscal-erro' : (tipo === 'aviso' ? 'fiscal-aviso' : 'fiscal-ok'));
        });
    }

    function mostrarMensagemErro(erro) {
        const mensagem = erro && erro.message ? erro.message : 'Não foi possível concluir a operação.';
        mostrarMensagens([mensagem], 'erro');
    }

    function tomadorValido() {
        if (!estado.grupo || !estado.grupo.tomador) return false;
        const documento = texto(estado.grupo.tomador.documento).replace(/\D/g, '');
        const nome = texto(estado.grupo.tomador.nome);
        if (!documento || !nome) return false;
        const validadores = global.FiscalValidators || {};
        if (documento.length === 11) return !validadores.validarCpf || validadores.validarCpf(documento);
        if (documento.length === 14) return !validadores.validarCnpj || validadores.validarCnpj(documento);
        return false;
    }

    function adicionarErrosUnicos(destino, novos) {
        if (!Array.isArray(novos)) return;
        const vistos = new Set(destino.map(function (item) { return texto(item); }));
        novos.forEach(function (erro) {
            const mensagem = texto(erro);
            if (mensagem && !vistos.has(mensagem)) {
                vistos.add(mensagem);
                destino.push(mensagem);
            }
        });
    }

    function validarDadosEmissao() {
        const erros = [];
        const grupo = estado.grupo;
        if (!grupo) {
            erros.push('Selecione uma competência e uma unidade com plantões.');
        } else {
            if (!texto(grupo.competencia)) erros.push('A competência selecionada é inválida.');
            if (!texto(grupo.unidadeChave)) erros.push('A unidade selecionada é inválida.');
            if (!Number(grupo.valorCentavos) || Number(grupo.valorCentavos) <= 0) {
                erros.push('O faturamento selecionado não possui valor positivo.');
            }
            if (!Number(grupo.quantidadePlantoes)) {
                erros.push('O faturamento selecionado não possui plantões.');
            }
            if (typeof Payload.validarTomador === 'function') {
                adicionarErrosUnicos(erros, Payload.validarTomador(grupo.tomador));
            } else if (!tomadorValido()) {
                erros.push('Cadastre CPF/CNPJ e nome do tomador na unidade.');
            }
        }

        if (!estado.config) {
            erros.push('Dados do prestador não carregados. Preencha a aba Dados do prestador.');
        } else {
            const validadores = global.FiscalValidators || {};
            if (typeof validadores.validarPrestador === 'function') {
                adicionarErrosUnicos(erros, (validadores.validarPrestador(estado.config) || {}).erros);
            } else if (!estado.config.prestador || !texto(estado.config.prestador.razaoSocial)) {
                erros.push('Dados cadastrais do prestador estão incompletos.');
            }
        }

        // Validação fiscal completa (serviço, códigos, IBS/CBS, emissão).
        // Obrigatória quando há grupo e configuração carregados: sem o validador
        // fiscal disponível, a emissão é bloqueada. Avisos não viram erros e
        // falha inesperada/retorno malformado NUNCA libera a emissão.
        if (grupo && estado.config) {
            if (typeof Payload.validar !== 'function') {
                adicionarErrosUnicos(erros, ['Validador fiscal indisponível: não foi possível validar a configuração fiscal completa. Recarregue o MyShift e tente novamente.']);
            } else {
                try {
                    const fiscal = Payload.validar(estado.config, grupo);
                    // Só considera aprovado quando o resultado é explicitamente válido.
                    if (!fiscal || fiscal.valido !== true) {
                        if (fiscal && Array.isArray(fiscal.erros) && fiscal.erros.length) {
                            adicionarErrosUnicos(erros, fiscal.erros);
                        } else {
                            adicionarErrosUnicos(erros, ['Não foi possível validar a configuração fiscal completa. Revise os dados fiscais e tente novamente.']);
                        }
                    }
                } catch (erro) {
                    console.error('Falha na validação fiscal da NFS-e:', erro);
                    adicionarErrosUnicos(erros, ['Não foi possível validar a configuração fiscal completa. Revise os dados fiscais e tente novamente.']);
                }
            }
        }

        return { ok: erros.length === 0, erros: erros };
    }

    // Monta o envelope entregue à extensão. Reaproveita o payload canônico
    // (NfsePayload.montarPayloadAgente) e acrescenta os campos de contexto
    // exigidos pela extensão. O bloqueio de emissão real permanece ativo.
    function montarDadosEmissao(contexto, emissaoId) {
        const grupo = contexto.grupo;
        const payload = typeof Payload.montarPayloadAgente === 'function'
            ? Payload.montarPayloadAgente(contexto.config, grupo)
            : {};
        return Object.assign({}, payload, {
            emissaoId: emissaoId || null,
            origem: 'myshift',
            bloqueioEmissaoReal: true,
            unidade: {
                chave: grupo.unidadeChave,
                id: grupo.unidadeId || null,
                nome: grupo.unidadeNome || grupo.local || 'Sem unidade'
            },
            resumo: {
                competencia: grupo.competencia,
                valorCentavos: Number(grupo.valorCentavos || 0),
                horas: Number(grupo.horas || 0),
                quantidadePlantoes: Number(grupo.quantidadePlantoes || 0)
            }
        });
    }

    function mensagensResposta(resposta) {
        const r = resposta || {};
        const mensagens = [];
        if (r.preenchidos && r.preenchidos.length) {
            mensagens.push('A extensão preencheu ' + r.preenchidos.length + ' campo(s) no Emissor Nacional.');
        } else {
            mensagens.push('A extensão recebeu os dados para preenchimento.');
        }
        if (r.naoEncontrados && r.naoEncontrados.length) {
            mensagens.push('Campos não encontrados: ' + r.naoEncontrados.join(', ') + '.');
        }
        if (r.falhas && r.falhas.length) {
            mensagens.push('Falhas no preenchimento: ' + r.falhas.join(', ') + '.');
        }
        mensagens.push('Confirme manualmente os campos no Emissor Nacional antes de emitir.');
        return mensagens;
    }

    function resumoPreenchimento() {
        return { ok: false, motivo: 'preparacao_iniciada', verificado: false };
    }

    async function emitirNota() {
        if (estado.emissao && estado.emissao.status === 'preparando') return false;

        const validacao = validarDadosEmissao();
        if (!validacao.ok) {
            mostrarMensagens(validacao.erros, 'erro');
            return false;
        }

        const ponte = global.NfseExtensionBridge;
        if (!ponte || typeof ponte.prepararEmissao !== 'function') {
            mostrarMensagens([
                'Extensão MyShift NFS-e não encontrada. Instale ou ative a extensão, recarregue o MyShift e tente novamente.'
            ], 'erro');
            return false;
        }

        limparMensagens();
        contextoVersao += 1;
        invalidarOperacoes();
        estado.emissao = { status: 'preparando' };
        const operacao = iniciarOperacao('emissao');
        const contexto = operacao.contexto;
        const botao = porId('nfseEmitirNota');
        if (botao) {
            botao.disabled = true;
            botao.textContent = 'Preparando...';
        }
        atualizarBotoes();

        let emissaoId = null;
        try {
            emissaoId = await Store.criarId(
                contexto.uid,
                contexto.grupo.competencia,
                contexto.grupo.unidadeChave,
                contexto.grupo.valorCentavos,
                contexto.grupo.origemCanonica
            );
            if (!operacaoAindaAtual(operacao)) return false;

            const dados = montarDadosEmissao(contexto, emissaoId);
            estado.emissao = { status: 'preparando', dados: dados };

            // Registra a preparação iniciada. O estado nunca é "emitida" sem
            // confirmação real do portal.
            await salvarHistorico('preenchendo', {
                contexto: contexto,
                emissaoId: emissaoId,
                automatico: true,
                preenchimento: { ok: false, motivo: 'preparacao_iniciada', verificado: false }
            });

            const resposta = await ponte.prepararEmissao(dados);
            if (!operacaoAindaAtual(operacao)) return false;

            if (resposta && resposta.ok === false) {
                throw Object.assign(new Error(resposta.erro || 'A extensão não conseguiu preparar o preenchimento.'), {
                    codigo: resposta.codigo || 'falha_extensao'
                });
            }

            estado.emissao = {
                status: 'aguardando_confirmacao',
                resposta: resposta || {},
                dados: dados
            };
            await salvarHistorico('preenchido_aguardando_autorizacao', {
                contexto: contexto,
                emissaoId: emissaoId,
                automatico: true
            });
            mostrarMensagens(mensagensResposta(resposta), 'ok');
            return true;
        } catch (erro) {
            if (!operacaoAindaAtual(operacao)) return false;
            estado.emissao = {
                status: 'falha',
                erro: erro && erro.message ? erro.message : 'Falha ao preparar a emissão.',
                codigo: erro && erro.codigo ? erro.codigo : null
            };
            await salvarHistorico('necessita_intervencao', {
                contexto: contexto,
                emissaoId: emissaoId || undefined,
                automatico: true,
                preenchimento: { ok: false, motivo: erro && erro.codigo ? erro.codigo : 'falha_extensao', verificado: false }
            });
            mostrarMensagemErro(erro);
            return false;
        } finally {
            if (botao) {
                botao.textContent = 'Emitir nota';
            }
            atualizarBotoes();
        }
    }

    function atualizarBotoes() {
        const botao = porId('nfseEmitirNota');
        const preparando = Boolean(estado.emissao && estado.emissao.status === 'preparando');
        if (botao) botao.disabled = preparando || !estado.grupo;
    }

    async function salvarHistorico(status, opcoes) {
        const op = opcoes && typeof opcoes === 'object' ? opcoes : {};
        const contexto = op.contexto || criarContextoOperacao();

        if (!contextoAindaValido(contexto)) {
            return null;
        }

        const grupo = contexto.grupo;
        const config = contexto.config;
        if (!grupo || !config) return null;
        if (!Store.criarId || !Store.montarRegistro || !Store.salvarRascunho) return null;
        if (!global.firebase || !global.firebase.firestore) return null;

        try {
            const emissaoId = op.emissaoId || await Store.criarId(
                contexto.uid,
                grupo.competencia,
                grupo.unidadeChave,
                grupo.valorCentavos,
                grupo.origemCanonica
            );

            if (!contextoAindaValido(contexto)) return null;

            const registro = Store.montarRegistro(contexto.uid, grupo, {
                emissaoId: emissaoId,
                status: status || 'preenchendo',
                config: config,
                conferencia: null,
                preenchimento: Object.prototype.hasOwnProperty.call(op, 'preenchimento')
                    ? op.preenchimento
                    : resumoPreenchimento(),
                evidencia: null,
                avisos: []
            });
            await Store.salvarRascunho(global.firebase.firestore(), contexto.uid, registro, {
                serverTimestamp: function () { return global.firebase.firestore.FieldValue.serverTimestamp(); }
            });
            estado.historicoErro = null;
            await carregarHistorico();
            renderHistorico();
            return registro;
        } catch (erro) {
            if (erro && (erro.code === 'permission-denied' || /permission/i.test(erro.message || ''))) {
                if (!estado.avisoHistoricoMostrado) {
                    estado.avisoHistoricoMostrado = true;
                    if (!op.automatico && !op.silencioso) {
                        mostrarMensagens(['A preparação não foi salva: as regras do Firestore para nfse_emissoes ainda não foram publicadas.'], 'aviso');
                    }
                }
            } else {
                console.error('Erro ao salvar histórico NFS-e:', erro);
                if (!op.silencioso) mostrarMensagemErro(erro);
            }
            return null;
        }
    }

    function renderResumo() {
        const box = porId('nfseResumo');
        if (!box) return;
        limparElemento(box);
        const grupo = estado.grupo;
        if (!grupo) {
            adicionarParagrafo(box, 'Selecione uma competência e uma unidade com plantões para começar.');
            atualizarBotoes();
            return;
        }

        const dados = document.createElement('div');
        dados.className = 'nfse-resumo-grid';
        function item(rotulo, valor) {
            const div = document.createElement('div');
            const forte = document.createElement('strong');
            forte.textContent = rotulo + ': ';
            div.appendChild(forte);
            div.appendChild(document.createTextNode(valor));
            dados.appendChild(div);
        }
        item('Competência', formatarCompetencia(grupo.competencia));
        item('Unidade', grupo.unidadeNome || 'Sem unidade');
        item('Plantões', String(grupo.quantidadePlantoes || 0));
        item('Horas', String(grupo.horas || 0));
        item('Valor no MyShift', Money.formatarBR ? Money.formatarBR(grupo.valorCentavos) : String(grupo.valorCentavos));
        item('Tomador', grupo.tomador && grupo.tomador.nome
            ? grupo.tomador.nome + ' — ' + (Money.formatarDocumento ? Money.formatarDocumento(grupo.tomador.documento) : grupo.tomador.documento)
            : 'Não cadastrado');
        box.appendChild(dados);

        if (grupo.avisos && grupo.avisos.length) adicionarLista(box, grupo.avisos);
        const validacao = validarDadosEmissao();
        if (validacao.ok) {
            adicionarParagrafo(box, 'Dados do faturamento, prestador e tomador prontos para envio à extensão.', 'fiscal-ok');
        } else {
            adicionarParagrafo(box, 'Pendências antes de enviar:', 'fiscal-erro');
            adicionarLista(box, validacao.erros);
        }
        atualizarBotoes();
    }

    function renderHistorico() {
        const box = porId('nfseHistorico');
        if (!box) return;
        limparElemento(box);
        if (estado.historicoErro) {
            adicionarParagrafo(box, estado.historicoErro, 'fiscal-aviso');
            return;
        }
        if (!estado.historico.length) {
            adicionarParagrafo(box, 'Nenhuma emissão preparada neste usuário.');
            return;
        }
        estado.historico.forEach(function (registro) {
            const card = document.createElement('div');
            card.className = 'nfse-historico-item';

            const titulo = document.createElement('div');
            titulo.className = 'nfse-historico-titulo';
            const nome = document.createElement('strong');
            nome.textContent = formatarCompetencia(registro.competencia) + ' — ' + texto(registro.faturamento && registro.faturamento.unidadeNome);
            titulo.appendChild(nome);
            const status = document.createElement('span');
            status.className = 'nfse-badge';
            status.textContent = Store.statusLabel ? Store.statusLabel(registro.status) : texto(registro.status);
            titulo.appendChild(status);
            card.appendChild(titulo);

            const detalhe = document.createElement('div');
            detalhe.className = 'nfse-historico-detalhe';
            const valor = registro.faturamento && registro.faturamento.valorCentavos;
            const nfse = registro.nfse || {};
            const numeroNfse = nfse.numero || nfse.numeroNfse || nfse['numeroNFS-e'] || null;
            const partes = [
                'MyShift: ' + (Money.formatarBR ? Money.formatarBR(valor) : valor)
            ];
            if (numeroNfse) partes.push('NFS-e: ' + numeroNfse);
            partes.push('Atualizado em ' + formatarDataHora(registro.atualizadoEm || registro.criadoEm));
            detalhe.textContent = partes.join(' · ');
            card.appendChild(detalhe);

            box.appendChild(card);
        });
    }

    function preencherSelect(id, itens, rotuloVazio) {
        const select = porId(id);
        if (!select) return;
        select.textContent = '';
        if (!itens.length) {
            const opt = document.createElement('option');
            opt.value = '';
            opt.textContent = rotuloVazio;
            select.appendChild(opt);
            select.disabled = true;
            return;
        }
        select.disabled = false;
        itens.forEach(function (item) {
            const opt = document.createElement('option');
            opt.value = item.valor;
            opt.textContent = item.label;
            select.appendChild(opt);
        });
    }

    /**
     * Competência do mês imediatamente anterior ao atual, na data local do
     * navegador. Retorna "YYYY-MM". Ex.: Fevereiro/2027 -> 2027-01.
     */
    function competenciaAnterior(data) {
        const agora = data instanceof Date && Number.isFinite(data.getTime()) ? data : new Date();
        let ano = agora.getFullYear();
        let mes = agora.getMonth(); // 0-based
        mes -= 1;
        if (mes < 0) {
            ano -= 1;
            mes = 11; // dezembro
        }
        return ano + '-' + String(mes + 1).padStart(2, '0');
    }

    // Mês anterior ao atual ("YYYY-MM"), na data local do navegador.
    const competenciaPadrao = function () { return competenciaAnterior(); };

    // Lista de competências exibida no combobox: mantém todas as competências
    // presentes nos dados e garante a competência padrão (mês anterior) como
    // opção, mesmo sem registros. Não cria registros nem altera dados.
    function competenciasDoSelect(selecionada) {
        const competencias = Billing.competenciasDosGrupos ? Billing.competenciasDosGrupos(estado.grupos) : [];
        const padrao = competenciaPadrao();
        const extras = [];
        [padrao, selecionada].forEach(function (valor) {
            if (texto(valor) && competencias.indexOf(valor) === -1 && extras.indexOf(valor) === -1) {
                extras.push(valor);
            }
        });
        return competencias.concat(extras).sort(function (a, b) { return b.localeCompare(a); });
    }

    // Define a competência do estado/select apenas se ela estiver entre as
    // opções disponíveis; caso contrário usa a competência padrão. A opção
    // padrão sempre existe na lista, então nunca fica sem seleção válida.
    function escolherCompetenciaInicial(selecionada) {
        const opcoes = competenciasDoSelect(selecionada);
        const padrao = competenciaPadrao();
        if (!opcoes.length) {
            estado.competencia = '';
            return;
        }
        const desejada = texto(selecionada) && opcoes.indexOf(selecionada) !== -1 ? selecionada : padrao;
        estado.competencia = desejada;
    }

    function renderCompetencias() {
        // Só preserva a competência atual se ela existe nos dados ou é a padrão;
        // competências removidas não devem reaparecer como opção fantasma.
        const competencias = Billing.competenciasDosGrupos ? Billing.competenciasDosGrupos(estado.grupos) : [];
        const atualValida = texto(estado.competencia) &&
            (competencias.indexOf(estado.competencia) !== -1 || estado.competencia === competenciaPadrao());
        const opcoes = competenciasDoSelect(atualValida ? estado.competencia : null);
        preencherSelect('nfseCompetencia', opcoes.map(function (competencia) {
            return { valor: competencia, label: formatarCompetencia(competencia) };
        }), 'Nenhuma competência com plantões');
        const select = porId('nfseCompetencia');
        escolherCompetenciaInicial(atualValida ? estado.competencia : null);
        if (select && estado.competencia) {
            select.value = estado.competencia;
            select.disabled = false;
        }
        renderUnidadesCompetencia();
    }

    function renderUnidadesCompetencia() {
        const selectComp = porId('nfseCompetencia');
        if (selectComp && selectComp.value) estado.competencia = selectComp.value;
        const grupos = Billing.gruposDaCompetencia ? Billing.gruposDaCompetencia(estado.grupos, estado.competencia) : [];
        preencherSelect('nfseUnidade', grupos.map(function (grupo) {
            return {
                valor: grupo.chave,
                label: grupo.unidadeNome + ' — ' + (Money.formatarBR ? Money.formatarBR(grupo.valorCentavos) : grupo.valorCentavos)
            };
        }), 'Nenhuma unidade nesta competência');
        const selectUnidade = porId('nfseUnidade');
        const chaveAtual = estado.grupo && estado.grupo.chave;
        if (selectUnidade && grupos.length) {
            const existe = grupos.some(function (grupo) { return grupo.chave === chaveAtual; });
            selectUnidade.value = existe ? chaveAtual : grupos[0].chave;
        }
        selecionarGrupo(selectUnidade ? selectUnidade.value : null);
    }

    function selecionarGrupo(chave) {
        contextoVersao += 1;
        invalidarOperacoes();
        estado.grupo = chave && Billing.buscarGrupo ? Billing.buscarGrupo(estado.grupos, chave) : null;
        estado.emissao = null;
        limparMensagens();
        renderResumo();
        atualizarBotoes();
    }

    // Captura competência/unidade antes de limpar o estado para restaurá-las
    // depois que os dados forem recarregados (ex.: "Atualizar dados").
    function salvarSelecaoParaRestaurar() {
        return {
            competencia: estado.competencia,
            grupoChave: estado.grupo ? estado.grupo.chave : null,
            unidadeChave: estado.grupo ? estado.grupo.unidadeChave : null
        };
    }

    // Restaura a seleção somente se a competência e a unidade ainda existirem
    // entre os grupos recarregados. IDs inexistentes são descartados.
    function tentarRestaurarSelecao(salva) {
        if (!salva || !salva.competencia) return false;
        const competencias = Billing.competenciasDosGrupos ? Billing.competenciasDosGrupos(estado.grupos) : [];
        if (competencias.indexOf(salva.competencia) === -1) return false;

        const grupos = Billing.gruposDaCompetencia
            ? Billing.gruposDaCompetencia(estado.grupos, salva.competencia)
            : [];
        if (!grupos.some(function (grupo) { return grupo.chave === salva.grupoChave; })) {
            return false;
        }

        estado.competencia = salva.competencia;
        const selectComp = porId('nfseCompetencia');
        if (selectComp) selectComp.value = salva.competencia;
        renderUnidadesCompetencia();
        const selectUnidade = porId('nfseUnidade');
        if (selectUnidade) selectUnidade.value = salva.grupoChave;
        selecionarGrupo(salva.grupoChave);
        return true;
    }

    /**
     * Seleção inicial/recarregada do combobox de competência:
     *  - preserva a escolha manual anterior se ela ainda existir nos dados;
     *  - caso contrário (ou sem seleção válida), usa o mês anterior.
     *
     * A competência padrão faz parte da lista do combobox mesmo sem registros,
     * portanto sempre há uma seleção válida. A escolha manual continua livre e
     * não há persistência adicional: a seleção vive em memória e é preservada
     * em "Atualizar dados" por `salvarSelecaoParaRestaurar`.
     */
    function selecionarCompetenciaAposCarregar(selecaoAnterior) {
        const restaurada = tentarRestaurarSelecao(selecaoAnterior);
        if (restaurada) return;

        const anterior = selecaoAnterior && selecaoAnterior.competencia;
        const opcoes = competenciasDoSelect(anterior);
        estado.competencia = texto(anterior) && opcoes.indexOf(anterior) !== -1
            ? anterior
            : competenciaPadrao();

        // Reconstrói o combobox com a lista atual (inclui a competência padrão
        // mesmo sem registros e remove competências que deixaram de existir).
        renderCompetencias();
    }

    async function carregarUnidades() {
        const user = global.firebase && global.firebase.auth ? global.firebase.auth().currentUser : null;
        if (!user) {
            estado.unidades = [];
            return;
        }
        const snap = await global.firebase.firestore()
            .collection('users').doc(user.uid).collection('unidades').get();
        estado.unidades = snap.docs.map(function (doc) {
            return Object.assign({ id: doc.id }, doc.data());
        }).filter(function (unidade) { return unidade && unidade.ativo !== false; });
    }

    async function carregarPlantoes() {
        const user = global.firebase && global.firebase.auth ? global.firebase.auth().currentUser : null;
        if (!user) {
            estado.plantoes = [];
            return;
        }
        const snap = await global.firebase.firestore()
            .collection('plantoes').where('userId', '==', user.uid).get();
        estado.plantoes = snap.docs.map(function (doc) {
            return Object.assign({ id: doc.id }, doc.data());
        });
    }

    async function carregarHistorico() {
        const user = global.firebase && global.firebase.auth ? global.firebase.auth().currentUser : null;
        if (!user || !Store.listar) {
            estado.historico = [];
            return;
        }
        try {
            estado.historico = await Store.listar(global.firebase.firestore(), user.uid, 50);
            estado.historicoErro = null;
        } catch (erro) {
            estado.historico = [];
            if (erro && (erro.code === 'permission-denied' || /permission/i.test(erro.message || ''))) {
                estado.historicoErro = 'Histórico indisponível até que as regras do Firestore para nfse_emissoes sejam publicadas.';
            } else {
                estado.historicoErro = 'Não foi possível carregar o histórico de emissões.';
            }
        }
    }

    async function carregar() {
        inicializar();
        if (carregando) return;
        carregando = true;
        carregado = false;
        uidCarregado = null;
        configVersao += 1;
        contextoVersao += 1;
        invalidarOperacoes();
        limparMensagens();

        // Captura a seleção anterior ANTES de limpar o estado.
        const selecaoAnterior = salvarSelecaoParaRestaurar();

        try {
            const user = global.firebase && global.firebase.auth ? global.firebase.auth().currentUser : null;
            if (!user) {
                uidAtual = 'local';
                estado.unidades = [];
                estado.plantoes = [];
                estado.grupos = [];
                estado.grupo = null;
                estado.competencia = '';
                estado.config = null;
                estado.historico = [];
                estado.historicoErro = null;
                estado.emissao = null;
                renderCompetencias();
                renderHistorico();
                return;
            }
            uidAtual = user.uid;
            estado.config = Config.carregar ? Config.carregar(uidAtual) : null;
            estado.grupo = null;
            estado.emissao = null;
            estado.competencia = '';
            await Promise.all([carregarUnidades(), carregarPlantoes(), carregarHistorico()]);
            estado.grupos = Billing.agruparFaturamento ? Billing.agruparFaturamento(estado.plantoes, estado.unidades) : [];

            // Preserva a escolha manual válida ou volta ao mês anterior.
            selecionarCompetenciaAposCarregar(selecaoAnterior);

            renderHistorico();
            const usuarioAtual = global.firebase && global.firebase.auth ? global.firebase.auth().currentUser : null;
            if (usuarioAtual && usuarioAtual.uid === uidAtual) {
                carregado = true;
                uidCarregado = uidAtual;
            }
        } catch (erro) {
            carregado = false;
            uidCarregado = null;
            console.error('Erro ao carregar NFS-e:', erro);
            mostrarMensagemErro(erro);
        } finally {
            carregando = false;
        }
    }

    // ---------------------------------------------------------------------
    // Modal de parâmetros fiscais de emissão
    // ---------------------------------------------------------------------

    function obterUidAutenticado() {
        try {
            const user = global.firebase && global.firebase.auth ? global.firebase.auth().currentUser : null;
            return user && user.uid ? user.uid : 'local';
        } catch (erro) {
            return 'local';
        }
    }

    function escaparHtml(valor) {
        return String(valor == null ? '' : valor)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function opcoesModal(catalogo, selecionado) {
        return (catalogo || []).map(function (opcao) {
            const sel = String(opcao.valor) === String(selecionado) ? ' selected' : '';
            return '<option value="' + escaparHtml(opcao.valor) + '"' + sel + '>' + escaparHtml(opcao.label) + '</option>';
        }).join('');
    }

    /**
     * Valida somente os parâmetros editáveis do modal, sem inventar valores.
     * Campos vazios opcionais são aceitos; campos obrigatórios inválidos bloqueiam.
     */
    function validarParametrosModal(servico, serie, numeroDps) {
        const erros = [];
        if (!/^\d{1,5}$/.test(String(serie || ''))) {
            erros.push('Série da DPS deve ter de 1 a 5 dígitos.');
        }
        const numero = Number(numeroDps);
        if (!Number.isInteger(numero) || numero < 1) {
            erros.push('Próximo número da DPS deve ser um inteiro maior ou igual a 1.');
        }
        if (servico.cTribNac && !/^\d{6}$/.test(String(servico.cTribNac))) {
            erros.push('Código nacional (cTribNac) deve ter 6 dígitos.');
        }
        if (servico.cTribMun && !/^\d{3}$/.test(String(servico.cTribMun))) {
            erros.push('Código municipal (cTribMun) deve ter 3 dígitos.');
        }
        if (servico.cNBS && !/^\d{9}$/.test(String(servico.cNBS))) {
            erros.push('NBS (cNBS) deve ter 9 dígitos.');
        }
        if (servico.cIndOp && !/^\d{6}$/.test(String(servico.cIndOp))) {
            erros.push('Indicador de operação (cIndOp) deve ter 6 dígitos.');
        }
        if (servico.cClassTrib && !/^\d{6}$/.test(String(servico.cClassTrib))) {
            erros.push('Classificação tributária (cClassTrib) deve ter 6 dígitos.');
        }
        if (servico.localPrestacao && !/^\d{7}$/.test(String(servico.localPrestacao))) {
            erros.push('Local da prestação deve ter 7 dígitos (IBGE).');
        }
        const validadores = global.FiscalValidators || {};
        if (typeof validadores.validarAliquota === 'function' && !validadores.validarAliquota(servico.aliquota)) {
            erros.push('Alíquota do ISSQN deve estar entre 0 e 9,99%.');
        }
        return erros;
    }

    function lerCampoModal(id) {
        const el = document.getElementById(id);
        return el ? String(el.value == null ? '' : el.value).trim() : '';
    }

    /**
     * Mostra o painel de parâmetros fiscais de emissão em um modal.
     * Preserva os campos não editados (ex.: prestador, descrição, PIS/COFINS)
     * usando Config.salvar, que mescla sobre o padrão. Campos vazios ficam vazios
     * (sem defaults silenciosos); campos inválidos bloqueiam o salvamento.
     */
    function mostrarPainelParametrosFiscais() {
        const uid = obterUidAutenticado();
        const config = Config.carregar ? Config.carregar(uid) : null;
        const servico = (config && config.servico) ? config.servico : {};
        const catalogo = global.FiscalCatalog || {};

        let modal = document.getElementById('modalParametrosFiscais');
        if (modal) return;

        modal = document.createElement('div');
        modal.id = 'modalParametrosFiscais';
        modal.style.position = 'fixed';
        modal.style.top = '0';
        modal.style.left = '0';
        modal.style.width = '100%';
        modal.style.height = '100%';
        modal.style.background = 'rgba(0,0,0,0.4)';
        modal.style.zIndex = '9999';
        modal.style.display = 'flex';
        modal.style.alignItems = 'center';
        modal.style.justifyContent = 'center';

        const serie = config && config.serie != null ? config.serie : '';
        const numeroDps = config && config.proximoNumeroDps != null ? config.proximoNumeroDps : '';

        modal.innerHTML = `
            <div style="background: white; border-radius: 8px; padding: 24px; max-width: 520px; width: 90%; max-height: 90vh; overflow-y: auto; box-shadow: 0 8px 32px rgba(0,0,0,0.2); font-family: system-ui, sans-serif;">
                <h3 style="margin-top: 0; margin-bottom: 20px;">Parâmetros de Emissão Fiscal</h3>
                <p style="font-size: 12px; color: #666; margin-bottom: 20px; line-height: 1.4;">
                    Estes parâmetros são utilizados pela extensão MyShift NFS-E ao preencher a DPS no Emissor Nacional.
                    Deixe em branco os campos que não devem ser fixados; eles permanecem como estão.
                </p>

                <div style="margin-bottom: 16px;">
                    <label for="fiscalSerieModal" style="display: block; margin-bottom: 4px; font-weight: bold;">Série da DPS:</label>
                    <input type="text" id="fiscalSerieModal" value="${escaparHtml(serie)}" style="width: 100%; padding: 6px; box-sizing: border-box;" inputmode="numeric" maxlength="5">
                </div>

                <div style="margin-bottom: 16px;">
                    <label for="fiscalNumeroDpsModal" style="display: block; margin-bottom: 4px; font-weight: bold;">Próximo número da DPS:</label>
                    <input type="number" id="fiscalNumeroDpsModal" value="${escaparHtml(numeroDps)}" min="1" style="width: 100%; padding: 6px; box-sizing: border-box;">
                </div>

                <div style="margin-bottom: 16px;">
                    <label for="fiscalCTribNacModal" style="display: block; margin-bottom: 4px; font-weight: bold;">Código Nacional (cTribNac):</label>
                    <input type="text" id="fiscalCTribNacModal" value="${escaparHtml(servico.cTribNac || '')}" style="width: 100%; padding: 6px; box-sizing: border-box;" inputmode="numeric" maxlength="6">
                </div>

                <div style="margin-bottom: 16px;">
                    <label for="fiscalCTribMunModal" style="display: block; margin-bottom: 4px; font-weight: bold;">Código Municipal (cTribMun):</label>
                    <input type="text" id="fiscalCTribMunModal" value="${escaparHtml(servico.cTribMun || '')}" style="width: 100%; padding: 6px; box-sizing: border-box;" inputmode="numeric" maxlength="3">
                </div>

                <div style="margin-bottom: 16px;">
                    <label for="fiscalCNBSModal" style="display: block; margin-bottom: 4px; font-weight: bold;">NBS (9 dígitos):</label>
                    <input type="text" id="fiscalCNBSModal" value="${escaparHtml(servico.cNBS || '')}" style="width: 100%; padding: 6px; box-sizing: border-box;" inputmode="numeric" maxlength="9">
                </div>

                <div style="margin-bottom: 16px;">
                    <label for="fiscalCIndOpModal" style="display: block; margin-bottom: 4px; font-weight: bold;">Indicador de operação (cIndOp):</label>
                    <input type="text" id="fiscalCIndOpModal" value="${escaparHtml(servico.cIndOp || '')}" style="width: 100%; padding: 6px; box-sizing: border-box;" inputmode="numeric" maxlength="6">
                </div>

                <div style="margin-bottom: 16px;">
                    <label for="fiscalCClassTribModal" style="display: block; margin-bottom: 4px; font-weight: bold;">Classificação tributária (cClassTrib):</label>
                    <input type="text" id="fiscalCClassTribModal" value="${escaparHtml(servico.cClassTrib || '')}" style="width: 100%; padding: 6px; box-sizing: border-box;" inputmode="numeric" maxlength="6">
                </div>

                <div style="margin-bottom: 16px;">
                    <label for="fiscalAliquotaModal" style="display: block; margin-bottom: 4px; font-weight: bold;">Alíquota ISSQN (%):</label>
                    <input type="text" id="fiscalAliquotaModal" value="${escaparHtml(servico.aliquota || '')}" style="width: 100%; padding: 6px; box-sizing: border-box;" inputmode="decimal" placeholder="ex.: 5.00">
                    <span style="font-size: 11px; color: #666;">Deixe em branco para usar a parametrização municipal.</span>
                </div>

                <div style="margin-bottom: 16px;">
                    <label for="fiscalTribISSQNModal" style="display: block; margin-bottom: 4px; font-weight: bold;">Tributação do ISSQN:</label>
                    <select id="fiscalTribISSQNModal" style="width: 100%; padding: 6px; box-sizing: border-box;">
                        ${opcoesModal(catalogo.TRIB_ISSQN, servico.tribISSQN)}
                    </select>
                </div>

                <div style="margin-bottom: 16px;">
                    <label for="fiscalTpRetISSQNModal" style="display: block; margin-bottom: 4px; font-weight: bold;">Retenção do ISSQN:</label>
                    <select id="fiscalTpRetISSQNModal" style="width: 100%; padding: 6px; box-sizing: border-box;">
                        ${opcoesModal(catalogo.TP_RET_ISSQN, servico.tpRetISSQN)}
                    </select>
                </div>

                <div style="margin-bottom: 16px;">
                    <label for="fiscalLocalPrestacaoModal" style="display: block; margin-bottom: 4px; font-weight: bold;">Local da prestação (IBGE):</label>
                    <input type="text" id="fiscalLocalPrestacaoModal" value="${escaparHtml(servico.localPrestacao || '')}" style="width: 100%; padding: 6px; box-sizing: border-box;" inputmode="numeric" maxlength="7">
                    <span style="font-size: 11px; color: #666;">Deixe em branco = município do prestador.</span>
                </div>

                <div id="fiscalModalMensagens" class="fiscal-resultado" aria-live="polite"></div>

                <div style="display: flex; justify-content: flex-end; gap: 12px; margin-top: 24px;">
                    <button type="button" id="fecharModalParametros" style="padding: 6px 12px; background: #f0f0f0; border: none; border-radius: 4px; cursor: pointer;">Fechar</button>
                    <button type="button" id="salvarParametrosFiscais" style="padding: 6px 12px; background: #4f46e5; color: white; border: none; border-radius: 4px; cursor: pointer;">Salvar</button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);

        function fechar() {
            if (modal.parentNode === document.body) document.body.removeChild(modal);
        }

        function mensagemModal(lista, classe) {
            const box = document.getElementById('fiscalModalMensagens');
            if (!box) return;
            box.textContent = '';
            (lista || []).forEach(function (item) {
                const p = document.createElement('p');
                p.className = classe || '';
                p.textContent = item;
                box.appendChild(p);
            });
        }

        const fecharBotao = document.getElementById('fecharModalParametros');
        if (fecharBotao) fecharBotao.addEventListener('click', fechar);

        const salvarBotao = document.getElementById('salvarParametrosFiscais');
        if (salvarBotao) salvarBotao.addEventListener('click', function () {
            const base = Config.carregar ? Config.carregar(uid) : null;
            if (!base) {
                mensagemModal(['Configuração fiscal não encontrada. Salve os dados do prestador antes.'], 'fiscal-erro');
                return;
            }

            const serieNovo = lerCampoModal('fiscalSerieModal');
            const numeroNovo = lerCampoModal('fiscalNumeroDpsModal');
            const parametrosServico = {
                cTribNac: lerCampoModal('fiscalCTribNacModal'),
                cTribMun: lerCampoModal('fiscalCTribMunModal'),
                cNBS: lerCampoModal('fiscalCNBSModal'),
                cIndOp: lerCampoModal('fiscalCIndOpModal'),
                cClassTrib: lerCampoModal('fiscalCClassTribModal'),
                aliquota: lerCampoModal('fiscalAliquotaModal'),
                tribISSQN: lerCampoModal('fiscalTribISSQNModal'),
                tpRetISSQN: lerCampoModal('fiscalTpRetISSQNModal'),
                localPrestacao: lerCampoModal('fiscalLocalPrestacaoModal')
            };

            const erros = validarParametrosModal(parametrosServico, serieNovo, numeroNovo);
            if (erros.length) {
                mensagemModal(erros, 'fiscal-erro');
                return;
            }

            // Mescla sobre a configuração carregada preservando os demais campos
            // (prestador, descrição, pTotTribSN, PIS/COFINS, ambiente etc.).
            // Campos deixados em branco permanecem como estão (sem defaults).
            const novaConfig = JSON.parse(JSON.stringify(base));
            if (serieNovo) novaConfig.serie = serieNovo;
            if (numeroNovo !== '') novaConfig.proximoNumeroDps = Number(numeroNovo);
            const servicoBase = novaConfig.servico || {};
            const servicoNovo = Object.assign({}, servicoBase);
            Object.keys(parametrosServico).forEach(function (campo) {
                if (parametrosServico[campo] !== '') {
                    servicoNovo[campo] = parametrosServico[campo];
                }
            });
            novaConfig.servico = servicoNovo;

            try {
                if (typeof Config.salvar !== 'function') throw new Error('FiscalConfig.salvar indisponível.');
                Config.salvar(uid, novaConfig);
            } catch (erro) {
                console.error('Erro ao salvar configuração fiscal:', erro);
                mensagemModal(['Não foi possível salvar a configuração fiscal.'], 'fiscal-erro');
                return;
            }

            // Atualiza os parâmetros usados pela tela/extensão após salvar.
            if (uid === uidAtual) {
                estado.config = Config.carregar ? Config.carregar(uidAtual) : estado.config;
                configVersao += 1;
                contextoVersao += 1;
                invalidarOperacoes();
                estado.emissao = null;
                renderResumo();
            }
            mostrarMensagens(['Parâmetros fiscais salvos neste navegador. Nenhuma transmissão foi realizada.'], 'ok');
            fechar();
        });
    }

    function estaCarregada() {
        if (!carregado) return false;
        const user = global.firebase && global.firebase.auth ? global.firebase.auth().currentUser : null;
        return Boolean(user && uidCarregado === user.uid && uidAtual === user.uid);
    }

    function atualizarConfiguracao() {
        const user = global.firebase && global.firebase.auth ? global.firebase.auth().currentUser : null;
        const uidAnterior = uidAtual;
        uidAtual = user ? user.uid : 'local';
        const configAnterior = serializarConfiguracao(estado.config);
        estado.config = Config.carregar ? Config.carregar(uidAtual) : null;
        const configNova = serializarConfiguracao(estado.config);

        if (uidAtual !== uidAnterior || configAnterior !== configNova) {
            configVersao += 1;
            contextoVersao += 1;
            invalidarOperacoes();
            estado.emissao = null;
            limparMensagens();
        }
        renderResumo();
    }

    function inicializar() {
        if (inicializado) return;
        if (!porId('nfse')) return;
        inicializado = true;

        const competencia = porId('nfseCompetencia');
        if (competencia) competencia.addEventListener('change', renderUnidadesCompetencia);
        const unidade = porId('nfseUnidade');
        if (unidade) unidade.addEventListener('change', function () { selecionarGrupo(unidade.value); });

        const bind = function (id, evento, acao) {
            const el = porId(id);
            if (el) el.addEventListener(evento, acao);
        };
        bind('nfseEmitirNota', 'click', emitirNota);
        bind('nfseAtualizar', 'click', carregar);
        bind('nfseParametrosFiscais', 'click', mostrarPainelParametrosFiscais);

        renderHistorico();
        atualizarBotoes();

        if (global.firebase && global.firebase.auth) {
            global.firebase.auth().onAuthStateChanged(function (user) {
                const novoUid = user ? user.uid : 'local';
                if (novoUid !== uidAtual) {
                    uidAtual = novoUid;
                    carregado = false;
                    uidCarregado = null;
                    const secao = porId('nfse');
                    if (secao && secao.style.display !== 'none') carregar();
                }
            });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', inicializar);
    } else {
        inicializar();
    }

    global.NfseUI = {
        carregar: carregar,
        estaCarregada: estaCarregada,
        selecionarGrupo: selecionarGrupo,
        emitirNota: emitirNota,
        salvarHistorico: salvarHistorico,
        atualizarConfiguracao: atualizarConfiguracao,
        mostrarPainelParametrosFiscais: mostrarPainelParametrosFiscais,
        competenciaAnterior: competenciaAnterior
    };
})(typeof window !== 'undefined' ? window : globalThis);
