(function (global) {
    'use strict';

    const Money = global.NfseMoney || (typeof require === 'function' ? require('./money.js') : null);

    function numero(valor) {
        if (valor === null || valor === undefined || valor === '') return 0;
        const n = Number(String(valor).replace(',', '.'));
        return Number.isFinite(n) ? n : 0;
    }

    function texto(valor) {
        return String(valor == null ? '' : valor).trim();
    }

    function chaveTexto(valor) {
        return texto(valor)
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/\s+/g, ' ');
    }

    function competenciaDeData(data) {
        const encontrado = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(texto(data));
        if (!encontrado) return null;
        const mes = Number(encontrado[2]);
        if (mes < 1 || mes > 12) return null;
        return encontrado[1] + '-' + encontrado[2];
    }

    function dataCompetencia(competencia) {
        const encontrado = /^(\d{4})-(\d{2})$/.exec(texto(competencia));
        if (!encontrado) return null;
        const mes = Number(encontrado[2]);
        if (mes < 1 || mes > 12) return null;
        return encontrado[1] + '-' + encontrado[2] + '-01';
    }

    function competenciaAtual(data) {
        const d = data ? new Date(data) : new Date();
        if (!Number.isFinite(d.getTime())) return null;
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    }

    function indexarUnidades(unidades) {
        const porId = {};
        const porNome = {};
        (unidades || []).forEach(function (unidade) {
            if (!unidade) return;
            if (unidade.id) porId[String(unidade.id)] = unidade;
            const nome = chaveTexto(unidade.nome);
            if (nome) porNome[nome] = unidade;
        });
        return { porId: porId, porNome: porNome };
    }

    function localizarUnidade(plantao, indice) {
        const unidadeId = texto(plantao && plantao.unidadeId);
        if (unidadeId && indice.porId[unidadeId]) return indice.porId[unidadeId];
        const local = chaveTexto(plantao && plantao.local);
        if (local && indice.porNome[local]) return indice.porNome[local];
        return null;
    }

    function valorDoPlantao(plantao) {
        const valorTotal = plantao ? plantao.valorTotal : null;
        if (valorTotal !== null && valorTotal !== undefined && String(valorTotal).trim() !== '') {
            const centavos = Money.parseCentavos(valorTotal);
            if (centavos !== null) return centavos;
        }
        const horas = numero(plantao && plantao.tempoPlantao);
        const valorHora = numero(plantao && plantao.valorHora);
        return Math.round(horas * valorHora * 100);
    }

    function normalizarPlantao(doc) {
        const plantao = doc || {};
        return {
            id: texto(plantao.id || plantao.docId),
            data: texto(plantao.data),
            horaInicio: texto(plantao.horaInicio),
            local: texto(plantao.local),
            unidadeId: texto(plantao.unidadeId) || null,
            horas: numero(plantao.tempoPlantao),
            valorHoraCentavos: Math.round(numero(plantao.valorHora) * 100),
            valorCentavos: valorDoPlantao(plantao)
        };
    }

    function assinaturaOrigem(competencia, unidadeChave, plantoes) {
        const partes = (plantoes || []).slice().sort(function (a, b) {
            if (a.data !== b.data) return a.data.localeCompare(b.data);
            return a.id.localeCompare(b.id);
        }).map(function (p) {
            return [p.id, p.data, p.horas, p.valorCentavos].join(':');
        });
        return [competencia, unidadeChave, partes.join('|')].join('|');
    }

    function agruparFaturamento(plantoes, unidades, opcoes) {
        const indice = indexarUnidades(unidades);
        const grupos = {};
        const ignorados = [];

        (plantoes || []).forEach(function (doc) {
            const p = normalizarPlantao(doc);
            const competencia = competenciaDeData(p.data);
            if (!competencia) {
                ignorados.push({ id: p.id, motivo: 'data_invalida' });
                return;
            }

            const unidade = localizarUnidade(p, indice);
            const unidadeId = unidade ? texto(unidade.id) : p.unidadeId;
            const local = p.local || (unidade ? texto(unidade.nome) : '');
            const unidadeChave = unidadeId ? 'id:' + unidadeId : 'local:' + chaveTexto(local || 'sem-unidade');
            const chave = competencia + '|' + unidadeChave;

            if (!grupos[chave]) {
                grupos[chave] = {
                    chave: chave,
                    competencia: competencia,
                    unidadeChave: unidadeChave,
                    unidadeId: unidadeId || null,
                    unidadeNome: unidade ? texto(unidade.nome) : (local || 'Sem unidade'),
                    local: local,
                    tomador: unidade && unidade.tomador ? {
                        documento: texto(unidade.tomador.documento),
                        nome: texto(unidade.tomador.nome),
                        email: texto(unidade.tomador.email)
                    } : null,
                    valorCentavos: 0,
                    horas: 0,
                    quantidadePlantoes: 0,
                    plantoes: [],
                    avisos: []
                };
            }

            const grupo = grupos[chave];
            grupo.valorCentavos += p.valorCentavos;
            grupo.horas += p.horas;
            grupo.quantidadePlantoes += 1;
            grupo.plantoes.push(p);
            if (p.valorCentavos <= 0) {
                grupo.avisos.push('Plantão ' + (p.id || p.data) + ' sem valor total identificável.');
            }
        });

        return Object.keys(grupos).map(function (chave) {
            const grupo = grupos[chave];
            grupo.plantoes.sort(function (a, b) {
                if (a.data !== b.data) return a.data.localeCompare(b.data);
                return a.id.localeCompare(b.id);
            });
            grupo.horas = Math.round(grupo.horas * 100) / 100;
            grupo.origemCanonica = assinaturaOrigem(grupo.competencia, grupo.unidadeChave, grupo.plantoes);
            return grupo;
        }).sort(function (a, b) {
            if (a.competencia !== b.competencia) return b.competencia.localeCompare(a.competencia);
            return a.unidadeNome.localeCompare(b.unidadeNome);
        });
    }

    function competenciasDosGrupos(grupos) {
        const vistos = new Set();
        (grupos || []).forEach(function (grupo) {
            if (grupo && grupo.competencia) vistos.add(grupo.competencia);
        });
        return Array.from(vistos).sort().reverse();
    }

    function gruposDaCompetencia(grupos, competencia) {
        return (grupos || []).filter(function (grupo) {
            return grupo.competencia === competencia;
        });
    }

    function buscarGrupo(grupos, chave) {
        return (grupos || []).find(function (grupo) { return grupo.chave === chave; }) || null;
    }

    function resumo(grupo) {
        if (!grupo) return null;
        return {
            competencia: grupo.competencia,
            unidade: grupo.unidadeNome,
            tomador: grupo.tomador,
            valorCentavos: grupo.valorCentavos,
            valorFormatado: Money.formatarBR(grupo.valorCentavos),
            horas: grupo.horas,
            quantidadePlantoes: grupo.quantidadePlantoes
        };
    }

    const api = {
        numero,
        chaveTexto,
        competenciaDeData,
        dataCompetencia,
        competenciaAtual,
        normalizarPlantao,
        agruparFaturamento,
        competenciasDosGrupos,
        gruposDaCompetencia,
        buscarGrupo,
        resumo
    };

    global.NfseBilling = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
