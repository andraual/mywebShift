(function (global) {
    'use strict';

    const URL_PADRAO = 'http://127.0.0.1:8765';
    const CHAVE_URL = 'mywebshift:nfse:agent-url';
    const CHAVE_SESSAO = 'mywebshift:nfse:agent-session';
    const TIMEOUT_PADRAO = 30000;

    let baseUrl = null;
    let sessao = null;

    function criarErro(codigo, mensagem, status) {
        const erro = new Error(mensagem || codigo);
        erro.code = codigo;
        if (status) erro.status = status;
        return erro;
    }

    function urlPermitida(valor) {
        try {
            const url = new URL(String(valor || ''));
            if (url.protocol !== 'http:') return false;
            const host = url.hostname.replace(/^\[|\]$/g, '');
            return host === '127.0.0.1' || host === 'localhost' || host === '::1';
        } catch (erro) {
            return false;
        }
    }

    function normalizarUrl(valor) {
        const url = new URL(String(valor || ''));
        return url.origin;
    }

    function daPagina() {
        if (typeof location === 'undefined') return null;
        try {
            const params = new URLSearchParams(location.search || '');
            return params.get('nfseAgent');
        } catch (erro) {
            return null;
        }
    }

    function lerSessaoSalva() {
        try {
            const bruto = global.sessionStorage.getItem(CHAVE_SESSAO);
            if (!bruto) return null;
            if (bruto.charAt(0) === '{') {
                const dados = JSON.parse(bruto);
                if (!dados || !dados.nonce) return null;
                return { nonce: String(dados.nonce), expiraEm: Number(dados.expiraEm || 0) };
            }
            return { nonce: bruto, expiraEm: 0 };
        } catch (erro) {
            return null;
        }
    }

    function carregarConfiguracao() {
        const parametro = daPagina();
        if (parametro && urlPermitida(parametro)) {
            baseUrl = normalizarUrl(parametro);
            try { global.localStorage.setItem(CHAVE_URL, baseUrl); } catch (erro) {}
        }
        if (!baseUrl) {
            try {
                const salvo = global.localStorage.getItem(CHAVE_URL);
                if (salvo && urlPermitida(salvo)) baseUrl = normalizarUrl(salvo);
            } catch (erro) {}
        }
        if (!baseUrl) baseUrl = URL_PADRAO;
        if (!sessao) sessao = lerSessaoSalva();
        return baseUrl;
    }

    function configurar(valor) {
        if (!urlPermitida(valor)) {
            throw criarErro('URL_AGENTE_INVALIDA', 'O agente deve estar em http://127.0.0.1 ou http://localhost.');
        }
        baseUrl = normalizarUrl(valor);
        definirSessao(null);
        try { global.localStorage.setItem(CHAVE_URL, baseUrl); } catch (erro) {}
        return baseUrl;
    }

    function definirSessao(valor) {
        if (!valor) {
            sessao = null;
        } else if (typeof valor === 'string') {
            sessao = { nonce: valor, expiraEm: 0 };
        } else {
            sessao = { nonce: String(valor.nonce || ''), expiraEm: Number(valor.expiraEm || 0) };
        }
        try {
            if (sessao && sessao.nonce) global.sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify(sessao));
            else global.sessionStorage.removeItem(CHAVE_SESSAO);
        } catch (erro) {}
    }

    function obterBaseUrl() {
        return baseUrl || carregarConfiguracao();
    }

    function obterSessao() {
        if (!sessao) carregarConfiguracao();
        if (!sessao) return null;
        if (sessao.expiraEm && sessao.expiraEm <= Date.now() + 5000) {
            definirSessao(null);
            return null;
        }
        return sessao.nonce || null;
    }

    async function tokenFirebase() {
        if (!global.firebase || !global.firebase.auth) {
            throw criarErro('FIREBASE_AUSENTE', 'Firebase Auth não está disponível.');
        }
        const user = global.firebase.auth().currentUser;
        if (!user) throw criarErro('NAO_AUTENTICADO', 'Entre no MyShift antes de usar o agente.');
        return user.getIdToken();
    }

    async function requisitar(caminho, opcoes) {
        const o = opcoes || {};
        const url = obterBaseUrl() + caminho;
        const token = await tokenFirebase();
        const headers = Object.assign({}, o.headers || {});
        headers.Authorization = 'Bearer ' + token;
        const nonce = obterSessao();
        if (nonce) headers['X-Nfse-Nonce'] = nonce;

        let body = o.body;
        const temBlob = typeof Blob !== 'undefined' && body instanceof Blob;
        const temFormData = typeof FormData !== 'undefined' && body instanceof FormData;
        if (body && !temBlob && !temFormData && typeof body !== 'string' && !(typeof ArrayBuffer !== 'undefined' && body instanceof ArrayBuffer)) {
            headers['Content-Type'] = 'application/json';
            body = JSON.stringify(body);
        }

        const controlador = new AbortController();
        const timer = setTimeout(function () { controlador.abort(); }, o.timeout || TIMEOUT_PADRAO);
        let resposta;
        try {
            resposta = await fetch(url, {
                method: o.method || 'GET',
                headers: headers,
                body: body,
                mode: 'cors',
                credentials: 'omit',
                signal: controlador.signal
            });
        } catch (erro) {
            if (erro && erro.name === 'AbortError') {
                throw criarErro('AGENTE_TIMEOUT', 'O agente local não respondeu a tempo.');
            }
            throw criarErro('AGENTE_INDISPONIVEL', 'Não foi possível conectar ao agente local. Verifique se ele está em execução.');
        } finally {
            clearTimeout(timer);
        }

        const texto = await resposta.text();
        let dados = null;
        if (texto) {
            try { dados = JSON.parse(texto); } catch (erro) { dados = { mensagem: texto }; }
        }
        if (!resposta.ok) {
            const mensagem = dados && (dados.mensagem || dados.erro) ? (dados.mensagem || dados.erro) : 'O agente recusou a solicitação.';
            const codigo = dados && (dados.erro || dados.codigo) ? (dados.erro || dados.codigo) : 'AGENTE_ERRO';
            if (resposta.status === 401 && codigo === 'sessao_invalida') definirSessao(null);
            throw criarErro(codigo, mensagem, resposta.status);
        }
        return dados;
    }

    async function saude() {
        const url = obterBaseUrl() + '/health';
        const controlador = new AbortController();
        const timer = setTimeout(function () { controlador.abort(); }, 4000);
        try {
            const resposta = await fetch(url, {
                method: 'GET',
                mode: 'cors',
                credentials: 'omit',
                signal: controlador.signal
            });
            if (!resposta.ok) throw new Error('Health check falhou.');
            return await resposta.json();
        } catch (erro) {
            throw criarErro('AGENTE_INDISPONIVEL', 'Agente local não encontrado em ' + obterBaseUrl() + '.');
        } finally {
            clearTimeout(timer);
        }
    }

    async function iniciarSessao() {
        const dados = await requisitar('/session/start', { method: 'POST', body: {} });
        definirSessao({ nonce: dados && dados.nonce, expiraEm: dados && dados.expiraEm });
        return dados;
    }

    async function garantirSessao() {
        const nonce = obterSessao();
        if (nonce) return nonce;
        const dados = await iniciarSessao();
        return dados.nonce;
    }

    function nomeArquivoSeguro(nome) {
        return String(nome || 'documento.pdf')
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/[^\w.\- ]/g, '_')
            .slice(0, 120) || 'documento.pdf';
    }

    async function analisarPdf(file) {
        if (!file) throw criarErro('PDF_AUSENTE', 'Selecione um arquivo PDF.');
        if (file.size > 10 * 1024 * 1024) throw criarErro('PDF_GRANDE', 'O PDF deve ter até 10 MB.');
        await garantirSessao();
        return requisitar('/pdf/analyze', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/pdf',
                'X-Nfse-Nome-Arquivo': nomeArquivoSeguro(file.name)
            },
            body: file,
            timeout: 90000
        });
    }

    async function abrirEmissor() {
        await garantirSessao();
        return requisitar('/browser/open', { method: 'POST', body: {} });
    }

    async function statusNavegador() {
        await garantirSessao();
        return requisitar('/browser/status', { method: 'GET' });
    }

    async function preencherDps(payload) {
        await garantirSessao();
        return requisitar('/dps/prefill', { method: 'POST', body: { payload: payload }, timeout: 60000 });
    }

    async function verificarPreenchimento(payload) {
        await garantirSessao();
        return requisitar('/dps/verify', { method: 'POST', body: { payload: payload }, timeout: 60000 });
    }

    async function capturarPreenchimento() {
        await garantirSessao();
        return requisitar('/dps/capture', { method: 'POST', body: {} });
    }

    async function encerrarSessao() {
        if (!obterSessao()) return { ok: true };
        try {
            return await requisitar('/session/stop', { method: 'POST', body: {} });
        } finally {
            definirSessao(null);
        }
    }

    const api = {
        URL_PADRAO,
        criarErro,
        urlPermitida,
        configurar,
        carregarConfiguracao,
        obterBaseUrl,
        obterSessao,
        definirSessao,
        saude,
        iniciarSessao,
        garantirSessao,
        analisarPdf,
        abrirEmissor,
        statusNavegador,
        preencherDps,
        verificarPreenchimento,
        capturarPreenchimento,
        encerrarSessao
    };

    global.NfseAgentClient = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
