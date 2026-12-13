'use strict';

class FakeClassList {
    constructor(elemento) {
        this.elemento = elemento;
    }

    add() {
        Array.prototype.forEach.call(arguments, (nome) => this.elemento._classes.add(nome));
    }

    remove() {
        Array.prototype.forEach.call(arguments, (nome) => this.elemento._classes.delete(nome));
    }

    toggle(nome, forcar) {
        const ativar = forcar === undefined
            ? !this.elemento._classes.has(nome)
            : Boolean(forcar);
        if (ativar) this.elemento._classes.add(nome);
        else this.elemento._classes.delete(nome);
        return ativar;
    }

    contains(nome) {
        return this.elemento._classes.has(nome);
    }
}

class FakeElement {
    constructor(id, tagName, ownerDocument) {
        this.id = id || '';
        this.tagName = String(tagName || 'div').toUpperCase();
        this.ownerDocument = ownerDocument || null;
        this._text = '';
        this._classes = new Set();
        this.children = [];
        this.parentNode = null;
        this.attributes = {};
        this.listeners = {};
        this.style = {};
        this.value = '';
        this.src = '';
        this.disabled = false;
        this.files = [];
        this.classList = new FakeClassList(this);
    }

    get className() {
        return Array.from(this._classes).join(' ');
    }

    set className(valor) {
        this._classes = new Set(String(valor || '').split(/\s+/).filter(Boolean));
    }

    get textContent() {
        return this._text + this.children.map((filho) => filho.textContent).join('');
    }

    set textContent(valor) {
        this._text = String(valor == null ? '' : valor);
        this.children = [];
    }

    appendChild(filho) {
        filho.parentNode = this;
        this.children.push(filho);
        return filho;
    }

    removeChild(filho) {
        const indice = this.children.indexOf(filho);
        if (indice >= 0) this.children.splice(indice, 1);
        filho.parentNode = null;
        return filho;
    }

    addEventListener(evento, funcao) {
        if (!this.listeners[evento]) this.listeners[evento] = [];
        this.listeners[evento].push(funcao);
    }

    removeEventListener(evento, funcao) {
        const lista = this.listeners[evento] || [];
        const indice = lista.indexOf(funcao);
        if (indice >= 0) lista.splice(indice, 1);
    }

    setAttribute(nome, valor) {
        this.attributes[nome] = String(valor);
        if (nome === 'src') this.src = String(valor);
        if (nome === 'class') this.className = valor;
    }

    getAttribute(nome) {
        if (nome === 'class') return this.className || null;
        return Object.prototype.hasOwnProperty.call(this.attributes, nome)
            ? this.attributes[nome]
            : null;
    }

    removeAttribute(nome) {
        delete this.attributes[nome];
        if (nome === 'src') this.src = '';
        if (nome === 'class') this.className = '';
    }

    focus() {
        if (this.ownerDocument) this.ownerDocument.activeElement = this;
    }

    click() {
        const respostas = [];
        (this.listeners.click || []).slice().forEach((funcao) => {
            respostas.push(funcao.call(this, { type: 'click', target: this }));
        });
        return respostas.length === 1 ? respostas[0] : respostas;
    }

    dispatch(evento) {
        const objeto = Object.assign({
            type: 'keydown',
            target: this,
            currentTarget: this,
            defaultPrevented: false,
            preventDefault() { objeto.defaultPrevented = true; }
        }, evento || {});
        (this.listeners[objeto.type] || []).slice().forEach((funcao) => {
            funcao.call(this, objeto);
        });
        return objeto;
    }

    querySelectorAll(seletor) {
        if (seletor === '[role="tab"]') {
            return this.children.filter((filho) => filho.getAttribute('role') === 'tab');
        }
        return [];
    }
}

class FakeDocument {
    constructor() {
        this.readyState = 'complete';
        this.elements = new Map();
        this.activeElement = null;
        this.listeners = {};
        this.querySelectorMap = new Map();
    }

    criar(id, tagName) {
        const elemento = new FakeElement(id, tagName, this);
        if (id) this.elements.set(id, elemento);
        return elemento;
    }

    getElementById(id) {
        return this.elements.get(id) || this.criar(id);
    }

    createElement(tagName) {
        return new FakeElement(null, tagName, this);
    }

    createTextNode(texto) {
        return { nodeType: 3, textContent: String(texto == null ? '' : texto) };
    }

    addEventListener(evento, funcao) {
        if (!this.listeners[evento]) this.listeners[evento] = [];
        this.listeners[evento].push(funcao);
    }

    definirQuery(seletor, elemento) {
        this.querySelectorMap.set(seletor, elemento);
    }

    querySelector(seletor) {
        if (this.querySelectorMap.has(seletor)) return this.querySelectorMap.get(seletor);
        return null;
    }
}

function criarDocumentoFake() {
    return new FakeDocument();
}

module.exports = {
    FakeElement,
    FakeDocument,
    criarDocumentoFake
};
