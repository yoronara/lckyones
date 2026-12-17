import { BASE, STYLES, VARY, MOODS, LENGTHS, WRITING, MOODBOARD, GLM_REMINDER } from './rules.js';

const KEY = 'lckyones';
const NAME = 'lckyones';
const ctx = () => SillyTavern.getContext();

const DEFAULTS = {
    on: true, model: 'claude', style: 'tense', length: 'char', vary: true,
    moods: { etl: true, darkromance: true },
    writing: { card: true, minds: true, slow: true, think: true },
    moodboard: false,
};

function settings() {
    const all = ctx().extensionSettings;
    const s = all[KEY] ??= structuredClone(DEFAULTS);
    for (const k of Object.keys(DEFAULTS)) if (s[k] === undefined) s[k] = structuredClone(DEFAULTS[k]);
    for (const k of Object.keys(DEFAULTS.writing)) s.writing[k] ??= DEFAULTS.writing[k];
    return s;
}

function mainText(s, raw) {
    const m = s.model;
    const pick = (set, on) => Object.keys(set).filter(k => on[k]).map(k => set[k][m]);
    const writing = pick(WRITING, s.writing);
    const moods = pick(MOODS, s.moods);
    const gap = m === 'glm' ? '\n' : '\n\n';
    const style = STYLES[s.style];
    const out = [BASE[m], `# Voice\n${style[m]}\n\nA sample of the voice, with unrelated people. Match how it sounds and reuse nothing from it:\n<voice_sample>\n${style.sample}\n</voice_sample>`];
    if (writing.length) out.push(`# Characters and pace${gap}${writing.join(gap)}`);
    if (moods.length) out.push(`# Tone of this story${gap}${moods.join(gap)}`);
    if (s.moodboard) out.push(`# Card\n${MOODBOARD.text}`);
    const text = out.join('\n\n');
    return raw ? text : ctx().substituteParams(text);
}

let lastOpen = '', lastClose = '';
const draw = (list, skip) => { const l = list.filter(x => !skip.includes(Array.isArray(x) ? x[0] : x)); return l[Math.floor(Math.random() * l.length)]; };
function varyText(chat) {
    const prev = chat.findLast(m => m.role === 'assistant' && typeof m.content === 'string');
    const skip = [lastOpen];
    if (prev && /^["“«—]/.test(prev.content.replace(MOOD_RE, '').trim())) skip.push('talk');
    const o = draw(VARY.open, skip), c = draw(VARY.close, [lastClose]);
    lastOpen = o[0]; lastClose = c;
    return `For this reply: open with ${o[1]}, and end on ${c}. If that would be out of character, ignore it.`;
}

function endText(s, raw, vary) {
    const out = [LENGTHS[s.length].text];
    if (s.moodboard) out[0] += ' The card at the top does not count.';
    if (vary) out.push(vary);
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
let waiting = false, kind = '';
const START = '[[lckyones:start]]', END = '[[lckyones:end]]';
function put(chat, tag, text) {
    const i = chat.findIndex(m => typeof m.content === 'string' && m.content.includes(tag));
    if (i < 0) return false;
    chat[i].content = chat[i].content.replace(tag, () => text).trim();
    if (!chat[i].content) chat.splice(i, 1);
    return true;
}
function onStart(type, _opts, dryRun) {
    if (dryRun) return;
    kind = type;
    waiting = type !== 'quiet' && type !== 'impersonate';
}
function onPrompt(data) {
    const chat = data.chat;
    const s = settings();
    const use = !data.dryRun && waiting && s.on;
    if (!data.dryRun) waiting = false;
    if (!use) { put(chat, START, ''); put(chat, END, ''); return; }
    dropOldMoodboards(chat, s.moodboard);
    const end = endText(s, false, s.vary && kind !== 'continue' ? varyText(chat) : '');
    if (!put(chat, END, end)) {
        const last = chat.findLastIndex(m => m.role === 'user');
        chat.splice(last < 0 ? chat.length : last, 0, { role: 'system', content: end });
    }
    if (!put(chat, START, mainText(s))) chat.unshift({ role: 'system', content: mainText(s) });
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
      <h4>Estilo da escrita</h4><div class="mp-grid">${Object.entries(STYLES).map(([k, v]) => chip('style', v.label, k)).join('')}</div>
      <p class="mp-hint"></p><blockquote class="mp-sample"></blockquote>
      <h4>Clima da história</h4><div class="mp-grid">${Object.entries(MOODS).map(([k, v]) => chip(`moods.${k}`, v.label)).join('')}</div>
      <h4>Tamanho da resposta</h4><div class="mp-grid">${Object.entries(LENGTHS).map(([k, v]) => chip('length', v.label, k)).join('')}</div>
      <h4>Personagem e ritmo</h4>${Object.entries(WRITING).map(([k, v]) => row(`writing.${k}`, v.label, v.hint)).join('')}
      ${row('vary', VARY.label, VARY.hint)}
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
    box.querySelector('.mp-hint').textContent = STYLES[s.style].hint;
    box.querySelector('.mp-sample').textContent = STYLES[s.style].sample;
    const pre = box.querySelector('.mp-pre');
    if (!pre.hidden) pre.textContent = `NO COMEÇO DO PROMPT\n\n${mainText(s, true)}\n\n\nANTES DA SUA ÚLTIMA MENSAGEM\n\n${endText(s, true, s.vary ? 'For this reply: open with (sorteado), and end on (sorteado). If that would be out of character, ignore it.' : '')}`;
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
