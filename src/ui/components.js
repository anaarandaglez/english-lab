import { icon } from './icons.js';
import { href } from '../router.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
export const art = (path) => `${import.meta.env.BASE_URL}illustrations/${path}`;

export function hero({ bg, kicker, title, stats = [], illustration }) {
  return `<section class="hero" style="background:${bg}">
    ${illustration ? `<div class="hero__art"><img src="${art(illustration)}" alt="" width="220" height="165"></div>` : ''}
    <div class="hero__body">
      ${kicker ? `<span class="hero__kicker">${esc(kicker)}</span>` : ''}
      <h1 class="hero__title" tabindex="-1">${esc(title)}</h1>
      ${stats.length ? `<div class="hero__stats">${stats.map(([v, l]) => `<div class="hero__stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>` : ''}
    </div>
  </section>`;
}

// Honest status card for sections that become functional in a later phase.
export function stateCard({ illustration, tag, title, text, items = [], action }) {
  return `<section class="state${illustration ? '' : ' state--text'}">
    ${illustration ? `<img class="state__art" src="${art(illustration)}" alt="" width="280" height="210">` : ''}
    <div class="state__body">
      ${tag ? `<span class="state__tag">${esc(tag)}</span>` : ''}
      <h2>${esc(title)}</h2>
      ${text ? `<p>${esc(text)}</p>` : ''}
      ${items.length ? `<ul class="state__list">${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}
      ${action ? `<a class="btn-secondary" href="${href(action.to)}">${esc(action.label)} ${icon('arrow', 16)}</a>` : ''}
    </div>
  </section>`;
}
