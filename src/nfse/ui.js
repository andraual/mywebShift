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

    // A versão monotônica e as referências de grupo/configuração impedem que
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

    function escapar(valor) {
        if (global.Utils && typeof global.Utils.escaparHtml === 'function') return global.Utils.escaparHtml(valor);
        return String(valor == null ? '' : valor)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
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
                Array.prototype.push.apply(erros, Payload.validarTomador(grupo.tomador) || []);
            } else if (!tomadorValido()) {
                erros.push('Cadastre CPF/CNPJ e nome do tomador na unidade.');
            }
        }

        if (!estado.config) {
            erros.push('Dados do prestador não carregados. Preencha a aba Dados do prestador.');
        } else {
            const validadores = global.FiscalValidators || {};
            if (typeof validadores.validarPrestador === 'function') {
                const validacao = validadores.validarPrestador(estado.config);
                Array.prototype.push.apply(erros, validacao.erros || []);
            } else if (!estado.config.prestador || !texto(estado.config.prestador.razaoSocial)) {
                erros.push('Dados cadastrais do prestador estão incompletos.');
            }
        }

        return { ok: erros.length === 0, erros: erros };
    }

    function atualizarBotoes() {
        const botao = porId('nfseEmitirNota');
        const preparando = Boolean(estado.emissao && estado.emissao.status === 'preparando');
        if (botao) botao.disabled = preparando || !estado.grupo;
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

    function renderCompetencias() {
        const competencias = Billing.competenciasDosGrupos ? Billing.competenciasDosGrupos(estado.grupos) : [];
        preencherSelect('nfseCompetencia', competencias.map(function (competencia) {
            return { valor: competencia, label: formatarCompetencia(competencia) };
        }), 'Nenhuma competência com plantões');
        const select = porId('nfseCompetencia');
        if (select && competencias.length) {
            if (competencias.indexOf(estado.competencia) === -1) estado.competencia = competencias[0];
            select.value = estado.competencia;
        } else {
            estado.competencia = '';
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
            await Promise.all([carregarUnidades(), carregarPlantoes(), carregarHistorico()]);
            estado.grupos = Billing.agruparFaturamento ? Billing.agruparFaturamento(estado.plantoes, estado.unidades) : [];
            estado.grupo = null;
            estado.emissao = null;
            renderCompetencias();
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

    function montarDadosEmissao(contexto, emissaoId) {
        const grupo = contexto.grupo;
        const dados = Payload.montarPayloadAgente(contexto.config, grupo, {});
        return Object.assign({}, dados, {
            emissaoId: emissaoId,
            origem: 'myshift',
            unidade: {
                chave: grupo.unidadeChave,
                id: grupo.unidadeId || null,
                nome: grupo.unidadeNome,
                local: grupo.local,
                horas: grupo.horas,
                quantidadePlantoes: grupo.quantidadePlantoes,
                valorCentavos: grupo.valorCentavos
            },
            resumo: {
                competencia: grupo.competencia,
                valorCentavos: grupo.valorCentavos,
                valorFormatado: Money.formatarBR ? Money.formatarBR(grupo.valorCentavos) : String(grupo.valorCentavos),
                horas: grupo.horas,
                quantidadePlantoes: grupo.quantidadePlantoes
            },
            bloqueioEmissaoReal: true
        });
    }

    function mensagensResposta(resposta) {
        const r = resposta || {};
        if (r.status === 'aguardando_emissor') {
            return [
                r.mensagem || 'Dados enviados à extensão. Abra o Emissor Nacional e use o botão da extensão MyShift NFS-e para preencher a DPS.',
                'O MyShift não transmite nem confirma a emissão. Revise todos os campos no portal e conclua manualmente.'
            ];
        }
        if (r.status === 'preenchimento_parcial') {
            return [
                r.mensagem || 'A extensão preencheu parte dos campos.',
                'Campos preenchidos: ' + ((r.preenchidos || []).join(', ') || 'nenhum') + '.',
                'Revise e complete o restante no Emissor Nacional. Nenhuma emissão foi transmitida pelo MyShift.'
            ];
        }
        if (r.status === 'preenchido') {
            const preenchidos = (r.preenchidos || []).join(', ');
            const faltando = (r.naoEncontrados || []).concat(r.falhas || []);
            return [
                preenchidos ? 'Campos preenchidos pela extensão: ' + preenchidos + '.' : 'A extensão concluiu o preenchimento assistido.',
                faltando.length ? 'Campos não preenchidos automaticamente: ' + faltando.join(', ') + '.' : 'Todos os campos previstos foram localizados.',
                'Revise tudo no Emissor Nacional e confirme manualmente. Nenhuma emissão foi transmitida pelo MyShift.'
            ];
        }
        return [
            'Dados encaminhados à extensão para preenchimento assistido.',
            'Revise os campos no Emissor Nacional e confirme manualmente. Nenhuma emissão foi transmitida pelo MyShift.'
        ];
    }

    function resumoPreenchimento() {
        const emissao = estado.emissao;
        if (!emissao) return null;
        const resposta = emissao.resposta || {};
        return {
            ok: emissao.status === 'aguardando_confirmacao',
            motivo: emissao.status,
            statusPortal: resposta.status || null,
            preenchidos: resposta.preenchidos || [],
            naoEncontrados: resposta.naoEncontrados || [],
            falhas: resposta.falhas || [],
            verificado: false,
            camposVerificados: []
        };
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

    function estaCarregada() {
        if (!carregado) return false;
        const user = global.firebase && global.firebase.auth ? global.firebase.auth().currentUser : null;
        return Boolean(user && uidCarregado === user.uid && uidAtual === user.uid);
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
        atualizarConfiguracao: atualizarConfiguracao
    };
})(typeof window !== 'undefined' ? window : globalThis);
