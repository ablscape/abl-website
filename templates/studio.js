'use strict';

const { esc, paragraphs, toCome } = require('../lib/html');
const { pageHead } = require('./parts');

function person(ctx, p) {
  const { u } = ctx;
  const photo = p.photo
    ? `<img src="${u('/assets/img/people/' + p.photo)}" alt="${esc(p.name)}" loading="lazy" decoding="async">`
    : (ctx.showNotes ? '<span class="photo-to-come">Photograph to come</span>' : '');
  const facts = (p.facts || []).filter((f) => Array.isArray(f.items) && f.items.length).map((f) => `<div>
          <dt>${esc(f.label)}</dt>
          <dd>${f.items.map(esc).join('<br>')}</dd>
        </div>`).join('\n        ');
  const bio = Array.isArray(p.bio) && p.bio.length ? paragraphs(p.bio) : `<p>${toCome(ctx, 'biography')}</p>`;
  // The portrait, name and address at the left; the biography and the facts at the right.
  return `<article class="person${photo ? '' : ' person-no-photo'}">
    <div class="person-side">
      ${photo ? `<div class="person-photo"${p.photo ? ' data-photo' : ' data-sheet'}>${photo}</div>` : ''}
      <h2 class="person-name">${esc(p.name)}${p.credentials ? `, <span class="credentials">${esc(p.credentials)}</span>` : ''}</h2>
      ${p.title ? `<p class="person-title">${esc(p.title)}</p>` : ''}
      ${p.email ? `<p class="person-email"><a href="mailto:${esc(p.email)}">${esc(p.email)}</a></p>` : ''}
    </div>
    <div class="person-text">
      ${bio}
      ${facts ? `<dl class="person-facts">
        ${facts}
      </dl>` : ''}
    </div>
  </article>`;
}

// People: the people of the firm. The firm's own account of itself stood under the heading until the firm asked
// for it on the Capabilities page; how the firm works is on the Process page.
module.exports = function studio(ctx) {
  const { site, people } = ctx;

  // The trees and grasses left of the deck in the Jackson Avenue sections (February 2019) close the page at the lower
  // left, running off the window's edge, their ground made level so that it rests on the green band along its whole
  // length (each column of the scan lowered by the ground's rise at that point; Thomas: "i don't love the upslope",
  // then "love it", November 22, 2026). The file is static/assets/img/grove-section-548.jpg, multiplied onto the page.
  const foot = `<figure class="page-foot at-left" aria-hidden="true"><img src="${ctx.u('/assets/img/grove-section-548.jpg')}" width="548" height="587" alt="" loading="lazy"></figure>`;

  return {
    title: 'People',
    description: `The people of ${site.name}.`,
    bodyClass: 'page-people has-foot',
    body: `${pageHead(ctx, site.studio && site.studio.backdrop, `<div class="page-head">
  <h1>People</h1>
</div>`)}
<section class="people">
  ${people.map((p) => person(ctx, p)).join('\n  ')}
</section>`,
    foot,
  };
};
