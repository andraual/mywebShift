const test = require('node:test');
const assert = require('node:assert/strict');

const Client = require('../src/nfse/agent-client.js');

function memoriaStorage() {
    const dados = new Map();
    return {
        getItem(chave) { return dados.has(chave) ? dados.get(chave) : null; },
        setItem(chave, valor) { dados.set(chave, String(valor)); },
        removeItem(chave) { dados.delete(chave); }
    };
}

function prepararAmbiente(fetchImpl) {
    global.localStorage = memoriaStorage();
    global.sessionStorage = memoriaStorage();
    global.firebase = {
        auth() {
            return { currentUser: { getIdToken: async () => 'token-teste' } };
        }
    };
    global.fetch = fetchImpl;
    Client.configurar('http://127.0.0.1:9876');
}

test('aceita somente agente local em HTTP loopback', () => {
    assert.equal(Client.urlPermitida('http://127.0.0.1:8765'), true);
    assert.equal(Client.urlPermitida('http://localhost:8765'), true);
    assert.equal(Client.urlPermitida('http://[::1]:8765'), true);
    assert.equal(Client.urlPermitida('https://127.0.0.1:8765'), false);
    assert.equal(Client.urlPermitida('http://example.com:8765'), false);
    assert.equal(Client.urlPermitida('file:///tmp/app.html'), false);
    assert.equal(Client.urlPermitida(''), false);
});

test('inicia sessão e envia payload encapsulado com nonce e token', async () => {
    const chamadas = [];
    prepararAmbiente(async function (url, opcoes) {
        chamadas.push({ url, opcoes });
        if (url.endsWith('/session/start')) {
            return new Response(JSON.stringify({
                nonce: 'a'.repeat(48),
                expiraEm: Date.now() + 60000,
                emissorUrl: 'https://www.nfse.gov.br/EmissorNacional/'
            }), { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify({ ok: true, preenchidos: ['valor'] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
        });
    });

    const payload = { bloqueioEmissaoReal: true, competencia: '2026-11' };
    const resultado = await Client.preencherDps(payload);

    assert.deepEqual(resultado, { ok: true, preenchidos: ['valor'] });
    assert.equal(chamadas.length, 2);
    assert.equal(chamadas[0].opcoes.headers.Authorization, 'Bearer token-teste');
    assert.equal(chamadas[1].opcoes.headers['X-Nfse-Nonce'], 'a'.repeat(48));
    assert.equal(chamadas[1].opcoes.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(chamadas[1].opcoes.body), { payload });
    assert.equal(Client.obterSessao(), 'a'.repeat(48));
    assert.match(global.sessionStorage.getItem('mywebshift:nfse:agent-session'), /a{48}/);
});

test('sessão inválida é descartada para permitir nova autenticação', async () => {
    prepararAmbiente(async function () {
        return new Response(JSON.stringify({ erro: 'sessao_invalida' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' }
        });
    });
    Client.definirSessao('b'.repeat(48));

    await assert.rejects(function () {
        return Client.statusNavegador();
    }, function (erro) {
        return erro.code === 'sessao_invalida' && erro.status === 401;
    });
    assert.equal(Client.obterSessao(), null);
    assert.equal(global.sessionStorage.getItem('mywebshift:nfse:agent-session'), null);
});
