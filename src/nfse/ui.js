(function (global) {
    'use strict';

    const Money = global.NfseMoney || {};
    const Billing = global.NfseBilling || {};
    const Payload = global.NfsePayload || {};
    const Store = global.NfseEmissionStore || {};
    const Client = global.NfseAgentClient || {};
    const Config = global.FiscalConfig || {};

    let uidAtual = 'local';
    let uidCarregado = null;
    let inicializado = false;
    let carregando = false;
    let carregado = false;
    let configVersao = 0;
    let contextoVersao = 0;
    let capturaContexto = null;
    const operacoesVersao = {
        analise: 0,
        preenchimento: 0,
        verificacao: 0,
        captura: 0
    };

    const estado = {
        unidades: [],
        plantoes: [],
        grupos: [],
        competencia: '',
        grupo: null,
        config: null,
        historico: [],
        historicoErro: null,
        pdfInfo: null,
        preview: null,
        payload: null,
        preenchimento: null,
        verificacao: null,
        captura: null,
        agenteOnline: false,
        avisoHistoricoMostrado: false
    };

    function porId(id) {
        return document.getElementById(id);
    }

    function texto(valor) {
        return String(valor == null ? '' : valor).trim();
    }

    function digitos(valor) {
        return texto(valor).replace(/\D/g, '');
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
            grupoChave: grupoChaveAtual(),
            payload: estado.payload,
            pdfInfo: estado.pdfInfo
        }, extras || {});
    }

    // A versão monotônica é a fonte de verdade; as referências de objetos
    // protegem contra mudanças no payload, PDF, grupo ou preenchimento.
    function contextoAindaValido(contexto) {
        if (!contexto) return false;
        if (contexto.uid !== uidAtual) return false;
        if (contexto.configVersao !== configVersao) return false;
        if (contexto.contextoVersao !== contextoVersao) return false;
        if (contexto.grupo !== estado.grupo) return false;
        if (contexto.grupoChave !== grupoChaveAtual()) return false;
        if (contexto.payload !== estado.payload) return false;
        if (contexto.pdfInfo !== estado.pdfInfo) return false;
        if (Object.prototype.hasOwnProperty.call(contexto, 'preenchimento')
            && contexto.preenchimento !== estado.preenchimento) return false;
        if (Object.prototype.hasOwnProperty.call(contexto, 'verificacao')
            && contexto.verificacao !== estado.verificacao) return false;
        if (Object.prototype.hasOwnProperty.call(contexto, 'captura')
            && contexto.captura !== estado.captura) return false;
        return true;
    }

    function iniciarOperacao(categoria, extras) {
        const chave = operacoesVersao[categoria] !== undefined ? categoria : 'preenchimento';
        operacoesVersao[chave] += 1;
        return {
            categoria: chave,
            versao: operacoesVersao[chave],
            contexto: criarContextoOperacao(extras)
        };
    }

    function operacaoAindaAtual(operacao) {
        if (!operacao) return false;
        if (operacoesVersao[operacao.categoria] !== operacao.versao) return false;
        return contextoAindaValido(operacao.contexto);
    }

    function restaurarRotulosOperacoes() {
        const rotulos = {
            nfseAnalisarPdf: 'Analisar PDF',
            nfsePreencher: 'Preencher DPS',
            nfseVerificar: 'Verificar preenchimento',
            nfseCapturar: 'Capturar tela'
        };
        Object.keys(rotulos).forEach(function (id) {
            const botao = porId(id);
            if (botao) botao.textContent = rotulos[id];
        });
        atualizarBotoes();
    }

    function invalidarOperacoes(restaurarRotulos) {
        Object.keys(operacoesVersao).forEach(function (categoria) {
            operacoesVersao[categoria] += 1;
        });
        if (restaurarRotulos !== false) restaurarRotulosOperacoes();
    }

    function limparCaptura() {
        estado.captura = null;
        capturaContexto = null;
        const captura = porId('nfseCaptura');
        if (captura) captura.removeAttribute('src');
        const wrap = porId('nfseCapturaWrap');
        if (wrap) wrap.style.display = 'none';
    }

    function limparMensagens() {
        mostrarMensagens([]);
    }

    function criarContextoSalvamento() {
        return criarContextoOperacao({
            preenchimento: estado.preenchimento,
            verificacao: estado.verificacao,
            captura: estado.captura
        });
    }

    function capturaPertenceAoContexto(contexto) {
        if (!estado.captura || !capturaContexto || !contexto) return false;
        if (capturaContexto.uid !== contexto.uid) return false;
        if (capturaContexto.configVersao !== contexto.configVersao) return false;
        if (capturaContexto.contextoVersao !== contexto.contextoVersao) return false;
        if (capturaContexto.grupo !== contexto.grupo) return false;
        if (capturaContexto.payload !== contexto.payload) return false;
        return capturaContexto.preenchimento === estado.preenchimento;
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

    function definirStatusAgente(online, detalhe) {
        estado.agenteOnline = Boolean(online);
        const el = porId('nfseStatusAgente');
        if (!el) return;
        el.className = 'nfse-status ' + (online ? 'nfse-status-online' : 'nfse-status-offline');
        el.textContent = online
            ? 'Agente local online. Emissão real bloqueada; o preenchimento exige revisão manual.'
            : (detalhe || 'Agente local offline. Inicie tools/nfse-agent com npm start.');
    }

    async function verificarAgente() {
        if (!Client || typeof Client.saude !== 'function') {
            definirStatusAgente(false, 'Cliente do agente local não carregado.');
            return false;
        }
        const input = porId('nfseAgentUrl');
        if (input && !input.value) input.value = Client.obterBaseUrl ? Client.obterBaseUrl() : Client.URL_PADRAO;
        try {
            const saude = await Client.saude();
            definirStatusAgente(Boolean(saude && saude.ok), null);
            return true;
        } catch (erro) {
            definirStatusAgente(false, erro.message || 'Agente local offline.');
            return false;
        }
    }

    function tomadorValido() {
        if (!estado.grupo || !estado.grupo.tomador) return false;
        const documento = digitos(estado.grupo.tomador.documento);
        const nome = texto(estado.grupo.tomador.nome);
        if (!documento || !nome) return false;
        const validadores = global.FiscalValidators || {};
        if (documento.length === 11) return !validadores.validarCpf || validadores.validarCpf(documento);
        if (documento.length === 14) return !validadores.validarCnpj || validadores.validarCnpj(documento);
        return false;
    }

    function conferenciaAtual() {
        const motivos = [];
        const info = estado.pdfInfo;
        if (!estado.grupo) motivos.push('Selecione uma competência e uma unidade.');
        if (!info || !info.ok) {
            motivos.push('Analise o PDF da nota/fatura para conferir o valor.');
        } else if (estado.grupo) {
            if (!Money.iguais || !Money.iguais(info.valorCentavos, estado.grupo.valorCentavos)) {
                motivos.push('Divergência de valor entre o PDF e o MyShift. O preenchimento está bloqueado.');
            }
            const documentoTomador = digitos(estado.grupo.tomador && estado.grupo.tomador.documento);
            if (info.tomadorDocumento && documentoTomador && digitos(info.tomadorDocumento) !== documentoTomador) {
                motivos.push('O documento do tomador no PDF diverge do cadastro da unidade.');
            }
            if (info.competencia && info.competencia !== estado.grupo.competencia) {
                motivos.push('A competência identificada no PDF diverge da competência selecionada.');
            }
        }
        return { ok: motivos.length === 0 && Boolean(info && info.ok), motivos: motivos };
    }

    function atualizarBotoes() {
        const conferencia = conferenciaAtual();
        const temGrupo = Boolean(estado.grupo);
        const podeConferir = temGrupo && conferencia.ok;
        const desabilitar = function (id, valor) {
            const botao = porId(id);
            if (botao) botao.disabled = Boolean(valor);
        };
        desabilitar('nfseGerarPrevia', !podeConferir);
        desabilitar('nfsePreencher', !podeConferir || !estado.payload);
        desabilitar('nfseVerificar', !estado.preenchimento);
        desabilitar('nfseCapturar', !estado.preenchimento);
        desabilitar('nfseSalvarHistorico', !podeConferir);
        desabilitar('nfseAnalisarPdf', !temGrupo);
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

        if (!tomadorValido()) {
            adicionarParagrafo(box, 'Cadastre CPF/CNPJ e nome do tomador na unidade antes de preencher a DPS.', 'fiscal-erro');
        }
        if (grupo.avisos && grupo.avisos.length) adicionarLista(box, grupo.avisos);

        const validacao = Payload.validar ? Payload.validar(estado.config, grupo) : { valido: false, erros: ['Módulo de payload não carregado.'] };
        if (!validacao.valido) {
            adicionarParagrafo(box, 'Pendências da configuração fiscal/tomador:', 'fiscal-erro');
            adicionarLista(box, (validacao.erros || []).slice(0, 8));
        } else {
            adicionarParagrafo(box, 'Configuração fiscal e tomador válidos para a prévia.', 'fiscal-ok');
        }
        if (validacao.avisos && validacao.avisos.length) adicionarLista(box, validacao.avisos.slice(0, 6));
        atualizarBotoes();
    }

    function renderPdfResultado() {
        const box = porId('nfsePdfResultado');
        if (!box) return;
        limparElemento(box);
        const info = estado.pdfInfo;
        if (!info) {
            adicionarParagrafo(box, 'Nenhum PDF analisado.');
            atualizarBotoes();
            return;
        }

        if (!info.ok) {
            adicionarParagrafo(box, 'Não foi possível confirmar o valor do PDF.', 'fiscal-erro');
            if (info.motivo) adicionarParagrafo(box, 'Motivo: ' + info.motivo);
            const candidatos = (info.candidatos || []).map(function (c) {
                return Money.formatarBR ? Money.formatarBR(c.valorCentavos) : String(c.valorCentavos);
            });
            if (candidatos.length) adicionarParagrafo(box, 'Valores candidatos: ' + candidatos.join(', '));
            adicionarLista(box, info.avisos || []);
            atualizarBotoes();
            return;
        }

        adicionarParagrafo(box, 'Valor identificado no PDF: ' + (Money.formatarBR ? Money.formatarBR(info.valorCentavos) : info.valorCentavos), 'fiscal-ok');
        adicionarParagrafo(box, 'Método: ' + (info.metodo || 'texto') + ' · confiança: ' + Math.round(Number(info.confianca || 0) * 100) + '%');
        if (info.competencia) adicionarParagrafo(box, 'Competência no PDF: ' + formatarCompetencia(info.competencia));
        if (info.tomadorDocumento) {
            adicionarParagrafo(box, 'Tomador no PDF: ' + (Money.mascararDocumento ? Money.mascararDocumento(info.tomadorDocumento) : info.tomadorDocumento));
        }

        const conferencia = conferenciaAtual();
        if (conferencia.ok) {
            adicionarParagrafo(box, 'Conferência aprovada: o valor do PDF coincide com o MyShift.', 'fiscal-ok');
        } else {
            adicionarParagrafo(box, 'Conferência bloqueada:', 'fiscal-erro');
            adicionarLista(box, conferencia.motivos);
        }
        if (info.avisos && info.avisos.length) adicionarLista(box, info.avisos);
        atualizarBotoes();
    }

    function renderPrevia() {
        const pre = porId('nfsePreview');
        if (!pre) return;
        pre.textContent = estado.preview && estado.preview.xml ? estado.preview.xml : 'Nenhuma prévia gerada.';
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
            adicionarParagrafo(box, 'Nenhuma conferência salva neste usuário.');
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
            const pdf = registro.conferenciaPdf && registro.conferenciaPdf.valorCentavos;
            detalhe.textContent = 'MyShift: ' + (Money.formatarBR ? Money.formatarBR(valor) : valor)
                + (pdf != null ? ' · PDF: ' + (Money.formatarBR ? Money.formatarBR(pdf) : pdf) : '')
                + ' · Atualizado em ' + formatarDataHora(registro.atualizadoEm);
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
        estado.pdfInfo = null;
        estado.preview = null;
        estado.payload = null;
        estado.preenchimento = null;
        estado.verificacao = null;
        limparCaptura();
        limparMensagens();
        const pdf = porId('nfsePdf');
        if (pdf) pdf.value = '';
        renderResumo();
        renderPdfResultado();
        renderPrevia();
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
                estado.historicoErro = 'Não foi possível carregar o histórico de conferências.';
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
        limparCaptura();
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
                estado.pdfInfo = null;
                estado.preview = null;
                estado.payload = null;
                estado.preenchimento = null;
                estado.verificacao = null;
                limparCaptura();
                renderCompetencias();
                renderPdfResultado();
                renderPrevia();
                renderHistorico();
                definirStatusAgente(false, 'Entre no MyShift para carregar os dados.');
                return;
            }
            uidAtual = user.uid;
            estado.config = Config.carregar ? Config.carregar(uidAtual) : null;
            await Promise.all([carregarUnidades(), carregarPlantoes(), carregarHistorico()]);
            estado.grupos = Billing.agruparFaturamento ? Billing.agruparFaturamento(estado.plantoes, estado.unidades) : [];
            estado.grupo = null;
            estado.pdfInfo = null;
            estado.preview = null;
            estado.payload = null;
            estado.preenchimento = null;
            estado.verificacao = null;
            limparCaptura();
            renderCompetencias();
            renderHistorico();
            await verificarAgente();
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

        // Se a configuração salva mudou, invalida todos os artefatos derivados.
        // Competência, unidade selecionada e PDF carregado permanecem intactos,
        // mas preenchimento, verificação, captura e mensagens não podem sobreviver.
        if (uidAtual !== uidAnterior || configAnterior !== configNova) {
            configVersao += 1;
            contextoVersao += 1;
            invalidarOperacoes();
            estado.preview = null;
            estado.payload = null;
            estado.preenchimento = null;
            estado.verificacao = null;
            limparCaptura();
            limparMensagens();
            renderPrevia();
        }
        renderResumo();
    }

    async function analisarPdf() {
        const input = porId('nfsePdf');
        const file = input && input.files && input.files[0];
        if (!file) {
            mostrarMensagens(['Selecione um arquivo PDF.'], 'erro');
            return;
        }
        if (!estado.grupo) {
            mostrarMensagens(['Selecione a competência e a unidade antes de analisar o PDF.'], 'erro');
            return;
        }

        // Uma nova análise invalida qualquer preenchimento/captura anterior.
        contextoVersao += 1;
        invalidarOperacoes();
        estado.pdfInfo = null;
        estado.preview = null;
        estado.payload = null;
        estado.preenchimento = null;
        estado.verificacao = null;
        limparCaptura();
        limparMensagens();
        renderPdfResultado();
        renderPrevia();
        const operacao = iniciarOperacao('analise');
        const botao = porId('nfseAnalisarPdf');
        if (botao) { botao.disabled = true; botao.textContent = 'Analisando...'; }
        try {
            if (!Client || typeof Client.analisarPdf !== 'function') throw new Error('Cliente do agente local não carregado.');
            const info = await Client.analisarPdf(file);
            if (!operacaoAindaAtual(operacao)) return;
            estado.pdfInfo = info;
            renderPdfResultado();
            renderPrevia();
            if (estado.pdfInfo && estado.pdfInfo.ok && conferenciaAtual().ok) {
                mostrarMensagens(['PDF conferido. Gere a prévia local antes de preencher.'], 'ok');
            }
        } catch (erro) {
            if (!operacaoAindaAtual(operacao)) return;
            estado.pdfInfo = null;
            renderPdfResultado();
            mostrarMensagemErro(erro);
        } finally {
            // O pdfInfo muda ao aplicar o resultado; a versão da operação é o
            // critério correto para decidir quem pode restaurar o botão.
            if (operacoesVersao.analise === operacao.versao) {
                if (botao) { botao.textContent = 'Analisar PDF'; botao.disabled = !estado.grupo; }
                atualizarBotoes();
            }
        }
    }

    function invalidarPreviaAtual() {
        contextoVersao += 1;
        invalidarOperacoes();
        estado.preview = null;
        estado.payload = null;
        estado.preenchimento = null;
        estado.verificacao = null;
        limparCaptura();
        renderPrevia();
        atualizarBotoes();
    }

    function gerarPrevia() {
        if (!estado.grupo) return false;
        const conferencia = conferenciaAtual();
        if (!conferencia.ok) {
            invalidarPreviaAtual();
            mostrarMensagens(conferencia.motivos, 'erro');
            return false;
        }
        try {
            const validacao = Payload.validar(estado.config, estado.grupo);
            if (!validacao.valido) {
                invalidarPreviaAtual();
                mostrarMensagens(validacao.erros || ['Configuração fiscal inválida.'], 'erro');
                return false;
            }
            const preview = Payload.montarPreview(estado.config, estado.grupo);
            const payload = Payload.montarPayloadAgente(estado.config, estado.grupo, { pdfInfo: estado.pdfInfo });
            invalidarPreviaAtual();
            estado.preview = preview;
            estado.payload = payload;
            renderPrevia();
            if (!preview.valido) {
                mostrarMensagens(preview.erros || ['Não foi possível gerar a prévia.'], 'erro');
                atualizarBotoes();
                return false;
            }
            mostrarMensagens(['Prévia local gerada. Ela não é assinada e não foi transmitida.'], 'ok');
            atualizarBotoes();
            return true;
        } catch (erro) {
            console.error('Erro ao gerar prévia NFS-e:', erro);
            invalidarPreviaAtual();
            mostrarMensagemErro(erro);
            return false;
        }
    }

    async function abrirNavegador() {
        const botao = porId('nfseAbrirNavegador');
        if (botao) botao.disabled = true;
        mostrarMensagens([]);
        try {
            await verificarAgente();
            const resultado = await Client.abrirEmissor();
            mostrarMensagens([
                'Chromium aberto em ' + (resultado && resultado.url ? resultado.url : 'Emissor Nacional') + '.',
                'Faça login no GOV.BR manualmente. O agente não solicita, não armazena e não contorna senha, CAPTCHA ou 2FA.'
            ], 'ok');
        } catch (erro) {
            mostrarMensagemErro(erro);
            definirStatusAgente(false, erro.message);
        } finally {
            if (botao) botao.disabled = false;
        }
    }

    async function preencherDps() {
        if (!estado.payload && !gerarPrevia()) return;
        if (!estado.payload) return;

        // Uma nova tentativa de preenchimento invalida imediatamente qualquer
        // resultado anterior e qualquer verificação/captura em andamento.
        contextoVersao += 1;
        invalidarOperacoes();
        estado.preenchimento = null;
        estado.verificacao = null;
        limparCaptura();
        limparMensagens();
        const payloadUsado = estado.payload;
        const operacao = iniciarOperacao('preenchimento');
        const botao = porId('nfsePreencher');
        if (botao) { botao.disabled = true; botao.textContent = 'Preenchendo...'; }
        atualizarBotoes();
        try {
            const resultadoBruto = await Client.preencherDps(payloadUsado);
            if (!operacaoAindaAtual(operacao)) return;
            estado.preenchimento = resultadoBruto;
            estado.verificacao = null;
            const resultado = estado.preenchimento || {};
            const contextoSalvar = Object.assign({}, operacao.contexto, {
                preenchimento: estado.preenchimento,
                verificacao: estado.verificacao
            });
            if (resultado.motivo === 'login_necessario') {
                definirStatusAgente(true, null);
                mostrarMensagens(['Faça login no GOV.BR na janela do Chromium e clique em Preencher DPS novamente.'], 'aviso');
            } else if (resultado.ok) {
                const faltando = (resultado.naoEncontrados || []).concat(resultado.falhas || []);
                mostrarMensagens([
                    'Campos preenchidos: ' + (resultado.preenchidos || []).join(', ') + '.',
                    faltando.length ? 'Campos não preenchidos automaticamente: ' + faltando.join(', ') + '.' : 'Todos os campos previstos foram localizados.',
                    'Revise tudo no Emissor Nacional. O agente não clica em Emitir.'
                ], faltando.length ? 'aviso' : 'ok');
                await salvarHistorico(
                    faltando.length ? 'necessita_intervencao' : 'preenchido_aguardando_autorizacao',
                    { contexto: contextoSalvar, automatico: true }
                );
            } else {
                mostrarMensagens(['O agente não localizou os campos da DPS. Ajuste os seletores ou preencha manualmente.'], 'erro');
            }
        } catch (erro) {
            if (!operacaoAindaAtual(operacao)) return;
            mostrarMensagemErro(erro);
        } finally {
            if (operacaoAindaAtual(operacao)) {
                if (botao) { botao.textContent = 'Preencher DPS'; botao.disabled = !estado.payload; }
                atualizarBotoes();
            }
        }
    }

    async function verificarPreenchimento() {
        if (!estado.payload || !estado.preenchimento) {
            mostrarMensagens(['Gere a prévia e preencha a DPS antes de verificar.'], 'erro');
            return;
        }
        estado.verificacao = null;
        limparMensagens();
        const payloadUsado = estado.payload;
        const operacao = iniciarOperacao('verificacao', {
            preenchimento: estado.preenchimento
        });
        const botao = porId('nfseVerificar');
        if (botao) { botao.disabled = true; botao.textContent = 'Verificando...'; }
        try {
            const resultadoBruto = await Client.verificarPreenchimento(payloadUsado);
            if (!operacaoAindaAtual(operacao)) return;
            estado.verificacao = resultadoBruto;
            const resultado = estado.verificacao || {};
            const contextoSalvar = Object.assign({}, operacao.contexto, {
                preenchimento: estado.preenchimento,
                verificacao: estado.verificacao
            });
            if (resultado.motivo === 'login_necessario') {
                mostrarMensagens(['Faça login no GOV.BR na janela do Chromium e verifique novamente.'], 'aviso');
            } else if (resultado.ok) {
                mostrarMensagens(['Todos os campos conferidos coincidem com o payload. Confira visualmente e conclua manualmente no Emissor Nacional.'], 'ok');
                await salvarHistorico('preenchido_aguardando_autorizacao', {
                    contexto: contextoSalvar,
                    automatico: true
                });
            } else {
                const divergentes = (resultado.campos || []).filter(function (campo) { return !campo.encontrado || !campo.confere; }).map(function (campo) { return campo.campo; });
                mostrarMensagens(['Divergências ou campos ausentes: ' + (divergentes.join(', ') || 'nenhum campo localizado') + '.'], 'erro');
            }
        } catch (erro) {
            if (!operacaoAindaAtual(operacao)) return;
            mostrarMensagemErro(erro);
        } finally {
            if (operacaoAindaAtual(operacao)) {
                if (botao) { botao.textContent = 'Verificar preenchimento'; botao.disabled = false; }
                atualizarBotoes();
            }
        }
    }

    async function capturarTela() {
        if (!estado.preenchimento) {
            mostrarMensagens(['Preencha a DPS antes de capturar a tela.'], 'erro');
            return;
        }
        const operacao = iniciarOperacao('captura', {
            preenchimento: estado.preenchimento
        });
        const botao = porId('nfseCapturar');
        if (botao) { botao.disabled = true; botao.textContent = 'Capturando...'; }
        limparMensagens();
        try {
            const resultado = await Client.capturarPreenchimento();
            if (!operacaoAindaAtual(operacao)) return;
            if (!resultado || !resultado.imagemBase64) throw new Error('O agente não retornou a captura de tela.');
            estado.captura = resultado.imagemBase64;
            capturaContexto = {
                uid: operacao.contexto.uid,
                configVersao: operacao.contexto.configVersao,
                contextoVersao: operacao.contexto.contextoVersao,
                grupo: operacao.contexto.grupo,
                payload: operacao.contexto.payload,
                preenchimento: operacao.contexto.preenchimento,
                capturadaEm: new Date().toISOString()
            };
            const img = porId('nfseCaptura');
            const wrap = porId('nfseCapturaWrap');
            if (img) img.src = 'data:' + (resultado.mimeType || 'image/png') + ';base64,' + resultado.imagemBase64;
            if (wrap) wrap.style.display = 'block';
            mostrarMensagens(['Captura gerada apenas nesta sessão. Ela não é salva no histórico.'], 'ok');
        } catch (erro) {
            if (!operacaoAindaAtual(operacao)) return;
            mostrarMensagemErro(erro);
        } finally {
            if (operacaoAindaAtual(operacao)) {
                if (botao) { botao.textContent = 'Capturar tela'; botao.disabled = false; }
                atualizarBotoes();
            }
        }
    }

    function resumoPreenchimento() {
        if (!estado.preenchimento) return null;
        return {
            ok: Boolean(estado.preenchimento.ok),
            motivo: estado.preenchimento.motivo || null,
            preenchidos: estado.preenchimento.preenchidos || [],
            naoEncontrados: estado.preenchimento.naoEncontrados || [],
            falhas: estado.preenchimento.falhas || [],
            verificado: Boolean(estado.verificacao && estado.verificacao.ok),
            camposVerificados: estado.verificacao && estado.verificacao.campos
                ? estado.verificacao.campos.map(function (campo) { return { campo: campo.campo, encontrado: Boolean(campo.encontrado), confere: Boolean(campo.confere) }; })
                : []
        };
    }

    async function salvarHistorico(status, opcoes) {
        const op = opcoes && typeof opcoes === 'object' ? opcoes : {};
        const contexto = op.contexto || criarContextoSalvamento();

        // Um resultado assíncrono invalidado nunca pode virar registro válido.
        if (!contextoAindaValido(contexto)) {
            if (!op.automatico) {
                mostrarMensagens(['A operação foi cancelada porque a configuração ou o faturamento mudou. Gere a prévia novamente.'], 'aviso');
            }
            return null;
        }

        const grupo = contexto.grupo;
        const config = contexto.config;
        if (!grupo) {
            mostrarMensagens(['Selecione o faturamento antes de salvar.'], 'erro');
            return null;
        }
        if (!config) {
            mostrarMensagens(['Configuração fiscal não carregada.'], 'erro');
            return null;
        }

        const infoPdf = contexto.pdfInfo;
        const preenchimento = resumoPreenchimento();
        // A evidência só entra se a captura pertence à mesma configuração,
        // payload e preenchimento da operação que está sendo salva.
        const evidencia = estado.captura && capturaPertenceAoContexto(contexto)
            ? { capturaGerada: true, capturadaEm: capturaContexto.capturadaEm }
            : null;

        try {
            const emissaoId = await Store.criarId(
                contexto.uid,
                grupo.competencia,
                grupo.unidadeChave,
                grupo.valorCentavos,
                grupo.origemCanonica
            );

            // Revalida após o await: grupo, configuração ou operação podem ter
            // mudado enquanto o identificador estava sendo calculado.
            if (!contextoAindaValido(contexto)) {
                if (!op.automatico) {
                    mostrarMensagens(['A operação foi cancelada porque a configuração ou o faturamento mudou.'], 'aviso');
                }
                return null;
            }

            const registro = Store.montarRegistro(contexto.uid, grupo, {
                emissaoId: emissaoId,
                status: status || 'conferido',
                config: config,
                conferencia: infoPdf ? {
                    valorCentavos: infoPdf.valorCentavos,
                    metodo: infoPdf.metodo,
                    confianca: infoPdf.confianca,
                    hashSha256: infoPdf.hashSha256,
                    nomeArquivo: infoPdf.nomeArquivo,
                    candidatos: infoPdf.candidatos
                } : null,
                preenchimento: preenchimento,
                evidencia: evidencia,
                avisos: (infoPdf && infoPdf.avisos) || []
            });
            await Store.salvarRascunho(global.firebase.firestore(), contexto.uid, registro, {
                serverTimestamp: function () { return global.firebase.firestore.FieldValue.serverTimestamp(); }
            });
            estado.historicoErro = null;
            await carregarHistorico();
            renderHistorico();
            mostrarMensagens(['Conferência salva no histórico individual.'], 'ok');
            return registro;
        } catch (erro) {
            if (erro && (erro.code === 'permission-denied' || /permission/i.test(erro.message || ''))) {
                if (!estado.avisoHistoricoMostrado) {
                    estado.avisoHistoricoMostrado = true;
                    mostrarMensagens(['A conferência não foi salva: as regras do Firestore para nfse_emissoes ainda não foram publicadas.'], 'aviso');
                }
            } else {
                console.error('Erro ao salvar histórico NFS-e:', erro);
                mostrarMensagemErro(erro);
            }
            return null;
        }
    }

    async function salvarConferenciaManual() {
        const contexto = criarContextoSalvamento();
        const status = estado.verificacao && estado.verificacao.ok
            ? 'preenchido_aguardando_autorizacao'
            : (estado.preenchimento ? 'necessita_intervencao' : 'conferido');
        await salvarHistorico(status, { contexto: contexto });
    }

    function salvarUrlAgente() {
        const input = porId('nfseAgentUrl');
        if (!input) return;
        try {
            Client.configurar(input.value);
            mostrarMensagens(['Endereço do agente atualizado.'], 'ok');
            verificarAgente();
        } catch (erro) {
            mostrarMensagemErro(erro);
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

        const inputUrl = porId('nfseAgentUrl');
        if (inputUrl && Client.URL_PADRAO) inputUrl.value = Client.obterBaseUrl ? Client.obterBaseUrl() : Client.URL_PADRAO;

        const competencia = porId('nfseCompetencia');
        if (competencia) competencia.addEventListener('change', renderUnidadesCompetencia);
        const unidade = porId('nfseUnidade');
        if (unidade) unidade.addEventListener('change', function () { selecionarGrupo(unidade.value); });

        const bind = function (id, evento, acao) {
            const el = porId(id);
            if (el) el.addEventListener(evento, acao);
        };
        bind('nfseAnalisarPdf', 'click', analisarPdf);
        bind('nfseGerarPrevia', 'click', gerarPrevia);
        bind('nfseAbrirNavegador', 'click', abrirNavegador);
        bind('nfsePreencher', 'click', preencherDps);
        bind('nfseVerificar', 'click', verificarPreenchimento);
        bind('nfseCapturar', 'click', capturarTela);
        bind('nfseSalvarHistorico', 'click', salvarConferenciaManual);
        bind('nfseAgentUrlSalvar', 'click', salvarUrlAgente);
        bind('nfseAtualizar', 'click', carregar);

        renderPrevia();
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
        gerarPrevia: gerarPrevia,
        salvarHistorico: salvarHistorico,
        atualizarConfiguracao: atualizarConfiguracao
    };
})(typeof window !== 'undefined' ? window : globalThis);
