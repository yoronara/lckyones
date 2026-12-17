import { BASE, MOODS, LENGTHS, WRITING, MOODBOARD, GLM_REMINDER } from './rules.js';

const KEY = 'lckyones';
const NAME = 'lckyones';
const ctx = () => SillyTavern.getContext();

const DEFAULTS = {
    on: true, model: 'claude', length: 'char',
    moods: { etl: true, darkromance: true },
    writing: { card: true, minds: true, slow: true, talk: true, plain: true },
    moodboard: false,
};

function settings() {
    const all = ctx().extensionSettings;
    const s = all[KEY] ??= structuredClone(DEFAULTS);
    for (const k of Object.keys(DEFAULTS)) if (s[k] === undefined) s[k] = structuredClone(DEFAULTS[k]);
    return s;
}

function mainText(s, raw) {
    const m = s.model;
    const pick = (set, on) => Object.keys(set).filter(k => on[k]).map(k => set[k][m]);
    const writing = pick(WRITING, s.writing);
    const moods = pick(MOODS, s.moods);
    const gap = m === 'glm' ? '\n' : '\n\n';
    const out = [BASE[m]];
    if (writing.length) out.push(`# Writing${gap}${writing.join(gap)}`);
    if (moods.length) out.push(`# Tone of this story${gap}${moods.join(gap)}`);
    if (s.moodboard) out.push(`# Card\n${MOODBOARD.text}`);
    const text = out.join('\n\n');
    return raw ? text : ctx().substituteParams(text);
}

function endText(s, raw) {
    const out = [LENGTHS[s.length].text];
    if (s.moodboard) out[0] += ' The card at the top does not count.';
    if (s.model === 'glm') out.push(GLM_REMINDER);
    const text = `[${out.join(' ')}]`;
    return raw ? text : ctx().substituteParams(text);
}

// Moodboards antigos saem do que vai pra IA (só o último fica). O chat salvo não muda.
const MOOD_RE = /<div class="mpmood"[\s\S]*?<\/details>\s*<\/div>\s*/g;
function dropOldMoodboards(chat, keepLast) {
    let kept = !keepLast;
    for (let i = chat.length - 1; i >= 0; i--) {
        const msg = chat[i];
        if (msg.role !== 'assistant' || typeof msg.content !== 'string' || !msg.content.includes('class="mpmood"')) continue;
        if (!kept) { kept = true; continue; }
        msg.content = msg.content.replace(MOOD_RE, '') || '...';
    }
}

// Só entra na resposta do RP. Resumos, legendas e outras chamadas de extensões ficam de fora.
let waiting = false;
function onStart(type, _opts, dryRun) {
    if (dryRun) return;
    waiting = type !== 'quiet' && type !== 'impersonate';
}
function onPrompt(data) {
    if (data.dryRun || !waiting) return;
    waiting = false;
    const s = settings();
    if (!s.on) return;
    const chat = data.chat;
    dropOldMoodboards(chat, s.moodboard);
    let last = chat.length;
    for (let i = chat.length - 1; i >= 0; i--) if (chat[i].role === 'user') { last = i; break; }
    chat.splice(last, 0, { role: 'system', content: endText(s) });
    chat.unshift({ role: 'system', content: mainText(s) });
}

/* ---------- tela ---------- */
const row = (path, label, hint) => `<button type="button" class="mp-row" data-set="${path}"><span>${label}<small>${hint}</small></span><i class="mp-sw"></i></button>`;
const chip = (path, label, value = '') => `<button type="button" class="mp-chip" data-set="${path}" data-value="${value}">${label}</button>`;

function html() {
    return `<div class="mp-in">
    <div class="mp-head"><h3>${NAME}</h3><button type="button" class="mp-row mp-power" data-set="on" aria-label="Ligar ou desligar"><i class="mp-sw"></i></button><button type="button" class="mp-x" aria-label="Fechar">&times;</button></div>
    <p class="mp-off">Desligado. Nada daqui vai pra IA.</p>
    <div class="mp-body">
      <h4>Modelo</h4><div class="mp-grid mp-c">${chip('model', 'GLM', 'glm')}${chip('model', 'Claude', 'claude')}</div>
      <h4>Clima da história</h4><div class="mp-grid">${Object.entries(MOODS).map(([k, v]) => chip(`moods.${k}`, v.label)).join('')}</div>
      <h4>Tamanho da resposta</h4><div class="mp-grid">${Object.entries(LENGTHS).map(([k, v]) => chip('length', v.label, k)).join('')}</div>
      <h4>Escrita</h4>${Object.entries(WRITING).map(([k, v]) => row(`writing.${k}`, v.label, v.hint)).join('')}
      ${row('moodboard', MOODBOARD.label, MOODBOARD.hint)}
      <button type="button" class="mp-chip mp-see">Ver o que vai pra IA</button>
      <pre class="mp-pre" hidden></pre>
    </div></div>`;
}

let box;
function read(s, path) { return path.split('.').reduce((o, k) => o?.[k], s); }
function paint() {
    const s = settings();
    box.classList.toggle('mp-is-off', !s.on);
    box.querySelectorAll('[data-set]').forEach(b => {
        const v = read(s, b.dataset.set);
        b.setAttribute('aria-pressed', String(b.dataset.value ? v === b.dataset.value : !!v));
    });
    const pre = box.querySelector('.mp-pre');
    if (!pre.hidden) pre.textContent = `NO COMEÇO DO PROMPT\n\n${mainText(s, true)}\n\n\nANTES DA SUA ÚLTIMA MENSAGEM\n\n${endText(s, true)}`;
}
function onClick(e) {
    if (e.target === box || e.target.closest('.mp-x')) return box.close();
    if (e.target.closest('.mp-see')) {
        const pre = box.querySelector('.mp-pre');
        pre.hidden = !pre.hidden;
        box.querySelector('.mp-see').textContent = pre.hidden ? 'Ver o que vai pra IA' : 'Esconder';
        return paint();
    }
    const b = e.target.closest('[data-set]');
    if (!b) return;
    const s = settings();
    const path = b.dataset.set.split('.');
    const key = path.pop();
    const obj = path.length ? read(s, path.join('.')) : s;
    obj[key] = b.dataset.value || !obj[key];
    ctx().saveSettingsDebounced();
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

    const ext = document.createElement('div');
    ext.innerHTML = `<div class="menu_button menu_button_icon" id="mp_open" style="width:100%"><i class="fa-solid fa-sliders"></i><span>Abrir ${NAME}</span></div>`;
    ext.firstElementChild.addEventListener('click', open);
    document.getElementById('extensions_settings2')?.append(ext);

    const { eventSource, eventTypes } = ctx();
    eventSource.on(eventTypes.GENERATION_STARTED, onStart);
    eventSource.on(eventTypes.CHAT_COMPLETION_PROMPT_READY, onPrompt);
    eventSource.on(eventTypes.GENERATION_STOPPED, () => { waiting = false; });
}
start();
