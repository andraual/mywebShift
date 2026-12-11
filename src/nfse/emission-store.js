(function (global) {
    'use strict';

    const COLECAO = 'nfse_emissoes';
    const STATUS = Object.freeze([
        'rascunho',
        'pdf_analisado',
        'conferido',
        'divergencia',
        'aguardando_login',
        'preenchendo',
        'preenchido_aguardando_autorizacao',
        'falha_automacao',
        'necessita_intervencao',
        'emitida',
        'indeterminado'
    ]);
    const STATUS_TERMINAIS = Object.freeze(['emitida', 'indeterminado']);

    function agoraISO() {
        return new Date().toISOString();
    }

    function texto(valor) {
        return String(valor == null ? '' : valor).trim();
    }

    function limparUndefined(objeto) {
        const saida = {};
        Object.keys(objeto || {}).forEach(function (chave) {
            if (objeto[chave] !== undefined) saida[chave] = objeto[chave];
        });
        return saida;
    }

    async function sha256Hex(valor) {
        const textoEntrada = String(valor == null ? '' : valor);
        if (global.crypto && global.crypto.subtle && typeof TextEncoder !== 'undefined') {
            const bytes = new TextEncoder().encode(textoEntrada);
            const hash = await global.crypto.subtle.digest('SHA-256', bytes);
            return Array.from(new Uint8Array(hash)).map(function (b) {
                return b.toString(16).padStart(2, '0');
            }).join('');
        }
        if (typeof require === 'function') {
            const crypto = require('node:crypto');
            return crypto.createHash('sha256').update(textoEntrada, 'utf8').digest('hex');
        }
        let h1 = 0x811c9dc5;
        let h2 = 0x01000193;
        for (let i = 0; i < textoEntrada.length; i++) {
            const c = textoEntrada.charCodeAt(i);
            h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
            h2 = Math.imul(h2 ^ c, 2246822519) >>> 0;
        }
        return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
    }

    async function criarId(uid, competencia, unidadeChave, valorCentavos, origemCanonica) {
        const base = [texto(uid), texto(competencia), texto(unidadeChave), String(valorCentavos), texto(origemCanonica)].join('|');
        const hash = await sha256Hex(base);
        return 'nfse_' + hash.slice(0, 40);
    }

    function montarRegistro(uid, grupo, extras) {
        const e = extras || {};
        if (!uid) throw new Error('Usuário não autenticado.');
        if (!grupo) throw new Error('Faturamento não selecionado.');
        if (!e.emissaoId) throw new Error('Identificador da emissão não informado.');

        const config = e.config || {};
        const prestador = config.prestador || {};
        const servico = config.servico || {};
        const tomador = grupo.tomador || {};
        const conferencia = e.conferencia || {};
        const status = e.status || 'rascunho';
        if (STATUS.indexOf(status) === -1) throw new Error('Status de emissão inválido.');

        return limparUndefined({
            versao: 1,
            uid: texto(uid),
            emissaoId: texto(e.emissaoId),
            status: status,
            competencia: texto(grupo.competencia),
            unidadeChave: texto(grupo.unidadeChave),
            faturamento: {
                unidadeId: grupo.unidadeId || null,
                unidadeNome: texto(grupo.unidadeNome),
                local: texto(grupo.local),
                valorCentavos: Number(grupo.valorCentavos || 0),
                horas: Number(grupo.horas || 0),
                quantidadePlantoes: Number(grupo.quantidadePlantoes || 0),
                origemCanonica: texto(grupo.origemCanonica)
            },
            tomador: {
                documento: texto(tomador.documento).replace(/\D/g, ''),
                nome: texto(tomador.nome),
                email: texto(tomador.email)
            },
            prestador: {
                documento: texto(prestador.cnpj).replace(/\D/g, ''),
                nome: texto(prestador.razaoSocial),
                inscricaoMunicipal: texto(prestador.im),
                ambiente: texto(config.ambiente)
            },
            servico: {
                cTribNac: texto(servico.cTribNac).replace(/\D/g, ''),
                cTribMun: texto(servico.cTribMun).replace(/\D/g, ''),
                cNBS: texto(servico.cNBS).replace(/\D/g, ''),
                cIndOp: texto(servico.cIndOp).replace(/\D/g, ''),
                cClassTrib: texto(servico.cClassTrib).replace(/\D/g, ''),
                descricao: texto(servico.descricao)
            },
            conferenciaPdf: conferencia.valorCentavos === undefined ? null : {
                valorCentavos: Number(conferencia.valorCentavos),
                metodo: texto(conferencia.metodo),
                confianca: conferencia.confianca === null || conferencia.confianca === undefined
                    ? null
                    : Number(conferencia.confianca),
                hashSha256: texto(conferencia.hashSha256),
                nomeArquivo: texto(conferencia.nomeArquivo),
                candidatos: Array.isArray(conferencia.candidatos) ? conferencia.candidatos : []
            },
            preenchimento: e.preenchimento || null,
            nfse: e.nfse || null,
            evidencia: e.evidencia || null,
            avisos: Array.isArray(e.avisos) ? e.avisos : []
        });
    }

    function statusLabel(status) {
        const labels = {
            rascunho: 'Rascunho',
            pdf_analisado: 'PDF analisado',
            conferido: 'Conferido',
            divergencia: 'Divergência',
            aguardando_login: 'Aguardando login',
            preenchendo: 'Preenchendo',
            preenchido_aguardando_autorizacao: 'Preenchido — aguardando autorização',
            falha_automacao: 'Falha na automação',
            necessita_intervencao: 'Necessita intervenção',
            emitida: 'Emitida',
            indeterminado: 'Indeterminado'
        };
        return labels[status] || status || 'Desconhecido';
    }

    function statusValido(status) {
        return STATUS.indexOf(status) !== -1;
    }

    function podeAtualizar(status) {
        return status !== 'emitida' && status !== 'indeterminado';
    }

    function referencia(db, uid, emissaoId) {
        return db.collection('users').doc(uid).collection(COLECAO).doc(emissaoId);
    }

    async function salvarRascunho(db, uid, registro, deps) {
        if (!db) throw new Error('Firestore indisponível.');
        if (!registro || !registro.emissaoId) throw new Error('Registro inválido.');
        const d = deps || {};
        const carimbo = typeof d.serverTimestamp === 'function' ? d.serverTimestamp() : agoraISO();
        const ref = referencia(db, uid, registro.emissaoId);

        return db.runTransaction(async function (tx) {
            const snap = await tx.get(ref);
            if (snap.exists) {
                const atual = snap.data() || {};
                if (!podeAtualizar(atual.status)) return Object.assign({ id: ref.id }, atual, { inalterado: true });
                tx.set(ref, limparUndefined(Object.assign({}, registro, {
                    uid: uid,
                    emissaoId: ref.id,
                    criadoEm: atual.criadoEm || carimbo,
                    atualizadoEm: carimbo
                })), { merge: true });
                return Object.assign({ id: ref.id }, registro);
            }
            tx.set(ref, limparUndefined(Object.assign({}, registro, {
                uid: uid,
                emissaoId: ref.id,
                criadoEm: carimbo,
                atualizadoEm: carimbo
            })));
            return Object.assign({ id: ref.id }, registro);
        });
    }

    async function atualizarStatus(db, uid, emissaoId, status, patch, deps) {
        if (!db) throw new Error('Firestore indisponível.');
        if (!statusValido(status)) throw new Error('Status de emissão inválido.');
        const d = deps || {};
        const carimbo = typeof d.serverTimestamp === 'function' ? d.serverTimestamp() : agoraISO();
        const ref = referencia(db, uid, emissaoId);

        return db.runTransaction(async function (tx) {
            const snap = await tx.get(ref);
            if (!snap.exists) throw new Error('Registro de emissão não encontrado.');
            const atual = snap.data() || {};
            if (atual.uid !== uid) throw new Error('Registro pertence a outro usuário.');
            if (!podeAtualizar(atual.status)) throw new Error('Registro de emissão está imutável.');
            const atualizacao = limparUndefined(Object.assign({}, patch || {}, {
                status: status,
                atualizadoEm: carimbo
            }));
            delete atualizacao.uid;
            delete atualizacao.emissaoId;
            delete atualizacao.criadoEm;
            tx.update(ref, atualizacao);
            return Object.assign({ id: ref.id }, atual, atualizacao);
        });
    }

    async function carregar(db, uid, emissaoId) {
        const snap = await referencia(db, uid, emissaoId).get();
        if (!snap.exists) return null;
        return Object.assign({ id: snap.id }, snap.data());
    }

    async function listar(db, uid, limite) {
        const max = Math.min(Math.max(Number(limite) || 50, 1), 100);
        const snap = await db.collection('users').doc(uid).collection(COLECAO)
            .orderBy('competencia', 'desc')
            .limit(max)
            .get();
        return snap.docs.map(function (doc) {
            return Object.assign({ id: doc.id }, doc.data());
        });
    }

    const api = {
        COLECAO,
        STATUS,
        statusLabel,
        statusValido,
        podeAtualizar,
        sha256Hex,
        criarId,
        montarRegistro,
        salvarRascunho,
        atualizarStatus,
        carregar,
        listar
    };

    global.NfseEmissionStore = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
