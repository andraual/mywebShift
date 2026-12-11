(function (global) {
    'use strict';

    function somenteDigitos(valor) {
        return String(valor == null ? '' : valor).replace(/\D/g, '');
    }

    function normalizarEntrada(valor) {
        if (valor === null || valor === undefined) return '';
        return String(valor)
            .replace(/\u00a0/g, ' ')
            .replace(/[\u2007\u202f]/g, ' ')
            .trim();
    }

    function parseCentavos(valor) {
        if (typeof valor === 'number') {
            if (!Number.isFinite(valor)) return null;
            return Math.round(valor * 100);
        }

        const texto = normalizarEntrada(valor);
        if (!texto) return null;

        const negativo = /^\(.*\)$/.test(texto) || /(^|[^\d])-\s*\d/.test(texto);
        const encontrado = texto.match(/-?\d[\d.,]*/);
        if (!encontrado) return null;

        let bruto = encontrado[0].replace(/^-/, '').replace(/[.,]+$/, '');
        if (!bruto) return null;

        const temVirgula = bruto.indexOf(',') !== -1;
        const temPonto = bruto.indexOf('.') !== -1;
        let separadorDecimal = null;

        if (temVirgula && temPonto) {
            separadorDecimal = bruto.lastIndexOf(',') > bruto.lastIndexOf('.') ? ',' : '.';
        } else if (temVirgula) {
            const partes = bruto.split(',');
            if (partes.length === 2 && partes[1].length > 0 && partes[1].length <= 2) {
                separadorDecimal = ',';
            } else if (partes.length > 2 && partes.slice(1).every(function (parte) { return parte.length === 3; })) {
                separadorDecimal = null;
            } else if (partes.length === 2 && partes[1].length === 3) {
                separadorDecimal = null;
            } else {
                return null;
            }
        } else if (temPonto) {
            const partes = bruto.split('.');
            if (partes.length === 2) {
                if (partes[1].length > 0 && partes[1].length <= 2) {
                    separadorDecimal = '.';
                } else if (partes[1].length === 3 && partes[0] !== '0') {
                    separadorDecimal = null;
                } else {
                    return null;
                }
            } else if (partes.length > 2 && partes.slice(1).every(function (parte) { return parte.length === 3; })) {
                separadorDecimal = null;
            } else {
                return null;
            }
        }

        let normalizado;
        if (separadorDecimal === ',') {
            normalizado = bruto.replace(/\./g, '').replace(',', '.');
        } else if (separadorDecimal === '.') {
            normalizado = bruto.replace(/,/g, '');
        } else {
            normalizado = bruto.replace(/[.,]/g, '');
        }

        if (!/^\d+(\.\d{1,2})?$/.test(normalizado)) return null;
        const numero = Number(normalizado);
        if (!Number.isFinite(numero)) return null;
        const centavos = Math.round(numero * 100);
        return negativo ? -centavos : centavos;
    }

    function formatarBR(centavos) {
        const numero = Number(centavos || 0) / 100;
        return numero.toLocaleString('pt-BR', {
            style: 'currency',
            currency: 'BRL',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).replace(/\u00a0/g, ' ');
    }

    function formatarDecimal(centavos) {
        return (Number(centavos || 0) / 100).toFixed(2);
    }

    function formatarSemSimbolo(centavos) {
        return (Number(centavos || 0) / 100).toLocaleString('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function paraNumero(centavos) {
        return Number(centavos || 0) / 100;
    }

    function iguais(a, b) {
        return Number(a) === Number(b);
    }

    function somar(centavos) {
        return (centavos || []).reduce(function (total, valor) {
            return total + Number(valor || 0);
        }, 0);
    }

    function formatarDocumento(documento) {
        const digitos = somenteDigitos(documento);
        if (digitos.length === 11) {
            return digitos.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
        }
        if (digitos.length === 14) {
            return digitos.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
        }
        return String(documento == null ? '' : documento);
    }

    function mascararDocumento(documento) {
        const digitos = somenteDigitos(documento);
        if (digitos.length === 11) return '***.***.***-' + digitos.slice(-2);
        if (digitos.length === 14) return '**.***.***/****-' + digitos.slice(-2);
        return digitos ? '***' : '';
    }

    const api = {
        somenteDigitos,
        parseCentavos,
        formatarBR,
        formatarDecimal,
        formatarSemSimbolo,
        paraNumero,
        iguais,
        somar,
        formatarDocumento,
        mascararDocumento
    };

    global.NfseMoney = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
