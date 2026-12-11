/* Écrans de Créneau (ancien nom : Parking Master ; dossier, ids et clés inchangés) :
   - accueil = plan d'architecte d'un parking : chaque place est un niveau (20 places, 4 rangées) ;
   - pause = borne sobre ; résultat = ticket de fin ; réglages ; attente = ticket en impression. */
import { LEVELS } from '../levels/levels.js';
import { save, persist } from '../core/save.js';
import { Q, save as saveQ } from '../../../../assets/quality.js';
import { fmt, STAR } from './hud.js';

const NAME = 'Créneau';
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const pips = (n) => [1, 2, 3].map((i) => `<i class="${i <= n ? 'on' : ''}">${STAR}</i>`).join('');
const CHAPTERS = [...new Set(LEVELS.map((l) => l.chapter))];
/* Dans une rangée, les places se libèrent dans l'ordre ; toutes les rangées sont ouvertes dès le départ. */
export const unlocked = (level) => { const same = LEVELS.filter((l) => l.chapter === level.chapter), i = same.indexOf(level); return i === 0 || !!save.best[same[i - 1].id]; };
const chapterStars = (ch) => LEVELS.filter((l) => l.chapter === ch).reduce((s, l) => s + (save.best[l.id] ? save.best[l.id].stars : 0), 0);

/* Dessins au trait, vue de dessus : voiture garée, cadenas d'une place fermée. */
const CAR = '<svg class="car" viewBox="0 0 40 80" aria-hidden="true"><rect x="7" y="6" width="26" height="68" rx="7"/><path d="M9.5 22h21M9.5 58h21"/></svg>';
const LOCK = '<svg class="lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="1.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>';
const ARROW = '<svg viewBox="0 0 26 12" aria-hidden="true"><path d="M2 6h21M19 2.5 23 6l-4 3.5"/></svg>';

export class Menus {
  constructor(game) { this.g = game; this.root = document.getElementById('screen'); }
  hide() { this.root.hidden = true; this.root.innerHTML = ''; this.root.className = 'overlay'; document.body.classList.remove('home'); }
  /* mode : plan (accueil et attente, opaque) | dim (pause, résultat, réglages) */
  open(node, mode) {
    this.root.className = 'overlay ' + mode; this.root.hidden = false; this.root.innerHTML = ''; this.root.append(node);
    this.root.scrollTop = 0;
    node.querySelector('[data-first], .btn.primary, .bay:not([disabled])')?.focus({ preventScroll: true });
  }
  button(label, fn, cls = '', first = false) {
    const b = el('button', 'btn ' + cls, label); b.type = 'button'; if (first) b.dataset.first = '';
    b.addEventListener('click', () => { this.g.audio.click(); fn(); }); return b;
  }

  /* Une place : numéro, nom, dessin au trait (garée, à prendre en pointillés, ou cadenas) et état. */
  bay(L, n, target) {
    const open = unlocked(L), b = save.best[L.id];
    const state = !open ? 'locked' : b ? 'done' : target ? 'target' : 'free';
    const btn = el('button', 'bay ' + state);
    btn.type = 'button'; btn.disabled = !open;
    btn.setAttribute('aria-label', `Place ${n}, ${L.name}, ${state === 'locked' ? 'fermée, termine la place précédente' : state === 'done' ? 'garée, ' + b.stars + ' étoile' + (b.stars > 1 ? 's' : '') + ', record ' + fmt(b.time) : state === 'target' ? 'à prendre' : 'libre'}`);
    const body = state === 'locked' ? LOCK : state === 'free' ? '' : CAR;
    const foot = state === 'locked' ? '<span>Fermée</span>'
      : state === 'done' ? `<span class="pips">${pips(b.stars)}</span><span class="bay-time">${fmt(b.time)}</span>`
      : state === 'target' ? '<span class="bay-st">À prendre</span>' : '<span>Libre</span>';
    btn.innerHTML = `<span class="bay-top"><b class="bay-num">${String(n).padStart(2, '0')}</b><span class="bay-name">${L.name}</span></span>${body}<span class="bay-bot">${foot}</span>`;
    btn.addEventListener('click', () => { this.g.audio.click(); this.g.start(L.id); });
    return btn;
  }

  title() {
    document.body.classList.add('home'); // la barre du site reste accessible sur l'accueil
    const next = LEVELS.find((L) => unlocked(L) && !save.best[L.id]) || LEVELS.find((L) => unlocked(L)) || LEVELS[0];
    const plan = el('div', 'plan');
    const top = el('header', 'plan-top', `<div class="brand"><span class="eyebrow">Plan du parking</span><h1><small class="genre" style="display:block;font-size:max(14px,.32em);letter-spacing:.04em;line-height:1.6">Stationnement</small>${NAME}</h1><p>Choisis une place. Chaque place est un niveau.</p></div>`);
    top.append(this.button('Réglages', () => this.settings(() => this.title())), this.button('Jouer', () => this.g.start(next.id), 'primary'));
    const lot = el('div', 'lot');
    CHAPTERS.forEach((ch, ci) => {
      if (ci) lot.append(el('div', 'aisle', ARROW.repeat(16)));
      const row = el('section', 'row');
      row.append(el('div', 'sign', `<b>${ch}</b><small>${chapterStars(ch)}/15 étoiles</small>`));
      LEVELS.forEach((L, i) => { if (L.chapter === ch) row.append(this.bay(L, i + 1, L === next)); });
      lot.append(row);
    });
    const keys = el('footer', 'keys', [['Z S Q D', 'conduire'], ['C', 'caméra'], ['R', 'recommencer'], ['Échap', 'pause']].map(([k, t]) => `<span><kbd>${k}</kbd>${t}</span>`).join(''));
    plan.append(top, lot, keys);
    this.open(plan, 'plan');
  }

  /* Attente avant le décor : ticket en cours d'impression (pas d'écran noir). */
  loading() {
    this.open(el('div', 'loading-screen', `<span class="eyebrow">${NAME}</span><p>Ticket en cours d’impression…</p><i class="strip" aria-hidden="true"></i>`), 'plan');
  }

  /* Pause : borne sobre. */
  pause() {
    const card = el('article', 'pause-card');
    card.innerHTML = `<span class="eyebrow">${NAME}</span><h2>Pause</h2><p>Le chrono est arrêté.</p>`;
    const vol = el('label', 'vol', 'Volume <input type="range" min="0" max="1" step="0.05">');
    const r = vol.querySelector('input'); r.value = save.volume; r.addEventListener('input', () => { save.volume = +r.value; this.g.audio.setVolume(save.volume); });
    card.append(
      this.button('Continuer', () => this.g.resume(), '', true),
      this.button('Recommencer', () => this.g.restart()),
      this.button('Réglages', () => this.settings(() => this.pause())),
      this.button('Au plan', () => this.g.toMenu()),
      vol);
    this.open(card, 'dim');
  }

  /* Ticket de fin, épuré. */
  result(r) {
    const L = r.level, idx = LEVELS.indexOf(L), next = LEVELS[idx + 1] && LEVELS[idx + 1].chapter === L.chapter ? LEVELS[idx + 1] : null;
    const card = el('article', 'ticket');
    card.innerHTML = `<header><span>${NAME}</span><span>N° ${String(idx + 1).padStart(3, '0')}</span></header>
      <h2>Bien garé</h2><p class="t-lvl">${L.chapter} · ${L.name}</p>
      <dl class="t-data"><div><dt>Durée</dt><dd>${fmt(r.time)}</dd></div><div><dt>Chocs légers</dt><dd>${r.warns || 0}</dd></div></dl>
      <div class="punch" role="img" aria-label="${r.stars} étoile${r.stars > 1 ? 's' : ''} sur 3">${[1, 2, 3].map((i) => `<i class="${i <= r.stars ? 'on' : ''}"></i>`).join('')}</div>
      <p class="t-note">3 étoiles avant ${fmt(L.stars[0])} · 2 étoiles avant ${fmt(L.stars[1])}</p>
      ${r.record ? '<p class="t-rec">Nouveau record</p>' : ''}`;
    const foot = el('footer', 't-foot');
    if (next) foot.append(this.button('Niveau suivant', () => this.g.start(next.id), 'primary'));
    foot.append(this.button('Rejouer', () => this.g.start(L.id), next ? '' : 'primary'), this.button('Au plan', () => this.g.toMenu()));
    card.append(foot);
    this.open(card, 'dim');
  }

  /* Réglages : mêmes options que le panneau commun (qualité, ombres, distance, détails, images/s, guidage) et le volume. */
  settings(back) {
    const seg = (k, label, opts, cur) => `<div class="opt"><span>${label}</span><div class="seg" role="group" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" data-k="${k}" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${t}</button>`).join('')}</div></div>`;
    const card = el('article', 'board');
    card.innerHTML = `<header class="board-h"><span class="eyebrow">${NAME}</span><h2>Réglages</h2></header>
      ${seg('mode', 'Qualité graphique', [['auto', 'Auto'], ['haut', 'Belle'], ['moyen', 'Moyenne'], ['bas', 'Légère']], Q.mode)}
      ${seg('shadows', 'Ombres', [[1, 'Oui'], [0, 'Non']], +Q.shadows)}
      ${seg('dist', 'Distance d’affichage', [['court', 'Courte'], ['normal', 'Normale'], ['long', 'Longue']], Q.dist)}
      ${seg('small', 'Petits objets lointains', [[1, 'Oui'], [0, 'Non']], +Q.small)}
      ${seg('fps30', 'Images par seconde', [[0, '60'], [1, '30']], +Q.fps30)}
      ${seg('guide', 'Guidage de conduite', [['haut', 'Flèche en haut'], ['sol', 'Tracé au sol'], ['both', 'Les deux'], ['none', 'Rien']], Q.guide)}
      <label class="opt"><span>Volume</span><input type="range" min="0" max="1" step="0.05" value="${save.volume}"></label>
      <p class="note">Réglages gardés sur cet appareil. « Auto » s’adapte aux images par seconde.</p>
      <footer><button type="button" class="btn" data-back data-first>Retour</button></footer>`;
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-back]')) { this.g.audio.click(); return back(); }
      const b = e.target.closest('button[data-k]'); if (!b) return;
      const k = b.dataset.k, v = b.dataset.v;
      if (k === 'mode' || k === 'dist' || k === 'guide') Q[k] = v; else if (k === 'shadows' || k === 'small') Q[k] = v === '1'; else Q.fps30 = v === '1';
      saveQ(); dispatchEvent(new CustomEvent('gamesettings', { detail: { ...Q } }));
      this.settings(back);
      this.root.querySelector(`button[data-k="${k}"][data-v="${v}"]`)?.focus({ preventScroll: true });
    });
    card.querySelector('input').addEventListener('input', (e) => { save.volume = +e.target.value; this.g.audio.setVolume(save.volume); persist(); });
    this.open(card, 'dim');
  }
}
