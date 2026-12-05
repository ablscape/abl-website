'use strict';

const { TYPES } = require('../lib/content');
const { esc, reviewNote } = require('../lib/html');
const { projectCard, pageHead } = require('./parts');

// Work: every project, two to a line inside the page's margins: the picture and, beneath it, the kind of
// project, its name and its place. One row of buttons narrows the list. The page opens on Selected, the
// projects the firm marks "featured" (they stood on the home page as "Selected work" until November 22, 2026,
// when Thomas moved them here: "under work the all is too much"); then one button for each type. There is no
// All: forty-nine projects at once, twenty-nine of them houses, buried the institutional work. A Master plans
// button was mocked and held back until the firm says which projects were master plans; four on record is
// too few for a tab. Without scripts the whole list shows and the buttons stay hidden.
module.exports = function work(ctx) {
  const { projects, site } = ctx;
  const types = TYPES.filter((type) => projects.some((p) => p.type === type));
  const selected = projects.filter((p) => p.featured);
  const defaultFilter = selected.length ? 'selected' : types[0] || 'all';

  const buttons = [];
  if (selected.length) buttons.push(['selected', 'Selected']);
  types.forEach((type) => buttons.push([type, type]));

  const filters = buttons.length > 1 ? `<div class="filters" data-filters hidden>
  ${buttons.map(([value, label]) => `<button type="button" data-filter="${value}" aria-pressed="false">${label}</button>`).join('\n  ')}
</div>` : '';

  const grid = projects.length ? `<ul class="project-grid project-list" data-project-grid data-default="${defaultFilter}">
  ${projects.map((p) => `<li data-type="${p.type}"${p.featured ? ' data-tags="selected"' : ''}>
    ${projectCard(ctx, p, '(min-width: 1500px) 700px, (min-width: 768px) 48vw, 92vw')}
  </li>`).join('\n  ')}
</ul>` : '<p class="empty">Project pages are on their way.</p>';

  // The introduction under the heading came off at the firm's word on November 23, 2026 ("remove the intro text"),
  // with the figure that stood on the rule beneath it; "work.intro" in site.json holds a sentence should one return.
  const w = site.work || {};
  const intro = w.intro ? `<div class="page-lead">
    ${reviewNote(ctx, w.introNote)}
    <p>${esc(w.intro)}</p>
  </div>` : '';

  // The side-yard section from the Jackson Avenue sheets (February 2019), its house painted out, closes the page:
  // it stands at the lower right above the green band, its ground resting on the band where the yard is lowest,
  // and runs off the window's edge, as the hillside section does on a project page. Thomas chose this page for it
  // on November 22, 2026 ("lets just put it at one, and ill identify other targets"); the file is
  // static/assets/img/sideyard-section-1700.jpg, multiplied onto the page.
  const foot = `<figure class="page-foot" aria-hidden="true"><img src="${ctx.u('/assets/img/sideyard-section-1700.jpg')}" width="1700" height="906" alt="" loading="lazy"></figure>`;

  return {
    title: 'Work',
    description: `Selected projects by ${site.name}: campus, civic, historic and residential landscapes.`,
    bodyClass: 'page-work has-foot',
    body: `${pageHead(ctx, site.work && site.work.backdrop, `<div class="page-head${intro ? ' has-lead' : ''}">
  <h1>Work</h1>
  ${intro}
</div>`)}
${filters}
${grid}`,
    foot,
  };
};
