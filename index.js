// lckyones: tela única que liga e desliga os prompts do preset lckyones.
// Não tem texto próprio. Tudo que vai pra IA está no preset.
import { promptManager } from '../../../openai.js';

const NAME = 'lckyones';
const ctx = () => SillyTavern.getContext();

const GROUPS = [
    { title: 'Idioma', one: true, items: [['en', 'Inglês'], ['ptbr', 'Português']] },
    { title: 'Tamanho da resposta', one: true, none: 'Livre', items: [['short', 'Curta'], ['medium', 'Média'], ['long', 'Longa']] },
    { title: 'Clima da história', items: [['slowburn', 'Slowburn'], ['etl', 'Enemies to lovers'], ['darkromance', 'Dark romance'], ['deaddove', 'Dead dove'], ['angst', 'Angst'], ['comedy', 'Comédia'], ['fluff', 'Fluff'], ['nsfw18', 'NSFW']] },
    { title: 'Escrita', rows: true, items: [
        ['style', 'Estilo de escrita', 'Parágrafo longo, palavras simples, dentro da cabeça dele'],
        ['charpers', 'Fiel à ficha', 'Personagem quieto continua quieto'],
        ['omni', 'Ninguém lê pensamento', 'Só sabe o que viu ou ouviu'],
        ['dialogue', 'Diálogo natural', 'Fala curta, desvia do assunto'],
        ['banned', 'Corta clichê', 'Sem "not X but Y" e frase de romance pronta'],
        ['variety', 'Varia as respostas', 'Sorteia como começa e termina'],
        ['reminder', 'Lembrete no fim', 'Reforça: não escrever por você, sem frase picotada'],
    ] },
];

const pid = k => 'lcky-' + k;
const entry = k => {
    const pm = promptManager;
    if (!pm?.activeCharacter || !pm.getPromptById(pid(k))) return null;
    return pm.getPromptOrderEntry(pm.activeCharacter, pid(k));
};
const isOn = k => !!entry(k)?.enabled;
function setOn(k, v) {
    const e = entry(k);
    if (e) e.enabled = v;
}
function save() {
    promptManager.saveServiceSettings();
    promptManager.render(false);
}

const chip = (k, label, group) => `<button type="button" class="mp-chip" data-k="${k}" data-g="${group}">${label}</button>`;
const row = (k, label, hint) => `<button type="button" class="mp-row" data-k="${k}"><span>${label}<small>${hint}</small></span><i class="mp-sw"></i></button>`;
function html() {
    const body = GROUPS.map((g, gi) => {
        if (g.rows) return `<h4>${g.title}</h4>${g.items.map(i => row(...i)).join('')}`;
        const items = g.items.map(([k, l]) => chip(k, l, g.one ? gi : ''));
        if (g.none) items.unshift(chip('', g.none, gi));
        return `<h4>${g.title}</h4><div class="mp-grid">${items.join('')}</div>`;
    }).join('');
    return `<div class="mp-in">
    <div class="mp-head"><h3>${NAME}</h3><button type="button" class="mp-x" aria-label="Fechar">&times;</button></div>
    <p class="mp-off">Seleciona o preset <b>lckyones</b> em AI Response Configuration pra usar esta tela.</p>
    <div class="mp-body">${body}<p class="mp-note">Muda os mesmos botões da lista do preset. Pra guardar no arquivo do preset, toca em salvar preset lá.</p></div></div>`;
}

let box;
function paint() {
    const ready = !!entry('roleplay');
    box.classList.toggle('mp-is-off', !ready);
    if (!ready) return;
    box.querySelectorAll('[data-k]').forEach(b => {
        const k = b.dataset.k;
        let on;
        if (k) on = isOn(k);
        else on = !GROUPS[b.dataset.g].items.some(([x]) => isOn(x));
        b.setAttribute('aria-pressed', String(on));
        b.hidden = !!k && !entry(k);
    });
}
function onClick(e) {
    if (e.target === box || e.target.closest('.mp-x')) return box.close();
    const b = e.target.closest('[data-k]');
    if (!b) return;
    const k = b.dataset.k;
    if (b.dataset.g !== undefined && b.dataset.g !== '') {
        GROUPS[b.dataset.g].items.forEach(([x]) => setOn(x, x === k));
    } else {
        setOn(k, !isOn(k));
    }
    save();
    paint();
}
function open() { paint(); if (!box.open) box.showModal(); }

function start() {
    box = document.createElement('dialog');
    box.id = 'mp_box';
    box.innerHTML = html();
    document.body.append(box);
    box.addEventListener('click', onClick);

    const wand = document.createElement('div');
    wand.id = 'mp_wand';
    wand.className = 'list-group-item flex-container flexGap5 interactable';
    wand.tabIndex = 0;
    wand.innerHTML = `<div class="fa-solid fa-sliders extensionsMenuExtensionButton"></div><span>${NAME}</span>`;
    wand.addEventListener('click', open);
    document.getElementById('extensionsMenu')?.append(wand);

    const { eventSource, eventTypes } = ctx();
    eventSource.on(eventTypes.OAI_PRESET_CHANGED_AFTER, () => box.open && paint());
}
start();
