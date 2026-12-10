'use strict';

const { esc, picture, liftStyle } = require('../lib/html');
const { sectionLabel, planBackdrop, projectTile } = require('./parts');

// Home: photographs of built work across the whole width of the window, in a low band, each named with a link
// to its project and with a pair of arrows to move between them; one of the firm's own plans across the whole
// width of the window, with the firm's statement set over it; and, to close, the projects the firm features, as
// photo tiles with their names. The account of the firm, the firm's name and town over the photographs, the
// featured projects as a list, the sentence naming the places the firm has worked, and the row of drawings have
// each stood here and come off at the firm's word.
module.exports = function home(ctx) {
  const { site, projects, u } = ctx;

  const slides = site.hero
    .map((slide) => {
      const project = projects.find((p) => p.slug === slide.project);
      const photo = project && project.photos.find((ph) => ph.file === slide.photo);
      return project && photo ? { project, photo, focus: slide.focus } : null;
    })
    .filter(Boolean);

  // The photographs across the top. The band is lower than the photographs are, so each is trimmed a little at its
  // head and foot; a slide in site.json may say where its subject sits, as "focus": "50% 100%". Nothing is written
  // beneath them: the line that named the project and its place came off at the firm's word. Each photograph
  // is named at the lower left, where the name of the project on show is a link to its page (one link, swapped by
  // the script as the photographs change; without scripts it names the first). At the lower right stand two small
  // arrows, which the firm asked for on November 23, 2026, and the Pause button, shown only to a keyboard. The
  // firm's name and its town stood over the photographs at the lower left, on a darkening of the photograph's
  // foot, from round 24 until November 23, 2026, when the firm asked for the words and the darkening to come
  // off ("remove the 'ABL Landscape Architecture / Lexington, Virginia' words over the photos and the darkening
  // gradient with them"). The photographs stop while the pointer rests on them.
  const place = (v) => (typeof v === 'string' && /^\d{1,3}% \d{1,3}%$/.test(v) ? v : '');
  let pictures = '';
  if (slides.length) {
    const frames = slides.map((s, i) => `<div class="hero-slide${i === 0 ? ' is-active' : ''}"${place(s.focus) ? ` style="--focus: ${s.focus}"` : ''} data-title="${esc(s.project.title)}" data-href="${u(`/work/${s.project.slug}/`)}">
      ${picture(ctx, s.project, s.photo, { sizes: '100vw', lazy: i > 0 })}
    </div>`).join('\n    ');
    const caption = `<a class="hero-caption" href="${u(`/work/${slides[0].project.slug}/`)}" data-hero-caption>${esc(slides[0].project.title)}</a>`;
    const arrow = (dir) => `<button class="hero-arrow" type="button" data-hero-${dir} aria-label="${dir === 'prev' ? 'Previous' : 'Next'} photograph"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${dir === 'prev' ? 'M15 4.5 7.5 12 15 19.5' : 'M9 4.5 16.5 12 9 19.5'}"/></svg></button>`;
    pictures = `<section class="hero" data-hero aria-label="Photographs of selected projects">
  <div class="hero-frame" data-photo>
    ${frames}
    ${caption}
    <div class="hero-nav">
      <button class="hero-toggle" type="button" data-hero-toggle hidden>Pause</button>
      ${slides.length > 1 ? `${arrow('prev')}
      ${arrow('next')}` : ''}
    </div>
  </div>
</section>`;
  }
  // The statement over one of the firm's plans, shown at its file's own size and centered: "backdrop" in site.json
  // names a project and one of its drawings. The firm likes the statement here ("i liked the text ... over the
  // sketch"). On a phone the statement comes first and the whole plan follows.
  const back = planBackdrop(ctx, site.backdrop, { lazy: true, wide: true });
  const statement = `<section class="statement home-statement${back.plan ? ' has-plan' : ''}"${back.ratio ? ` style="--plan-ratio: ${back.ratio}; --plan-w: ${back.width}px"` : ''}>
  ${back.plan}
  <div class="statement-inner">
    <p class="statement-text">${esc(site.statement)}</p>
  </div>
  ${back.credit}
</section>`;

  // The first paragraph of the firm's introduction stood between the photographs and the plan until November 22,
  // 2026, when Thomas chose the page without it ("which do you prefer" - the version that says one thing once): it
  // said in general terms what the statement over the plan says in the firm's own, and it stands whole on the
  // Capabilities page. Before that it carried the label "The firm" until the firm said "i don't like - the firm".
  const firm = '';
  // The hillside section stood here as a divider for an hour on November 22, 2026; the firm then put it at the foot of
  // every project page instead and asked for it to come off the home page.

  // The featured projects stood here as "Selected work" until November 22, 2026, when Thomas moved them to the
  // opening tab of Work ("maybe that's where we put selected work and move it from the homepage"): the same five
  // pictures on both pages weakened both. The home page ends at the plan while the drawings row is empty.
  const selected = '';

  // The close of the page: the projects the firm features, as photo tiles across the page with the name of each
  // beneath it, under a pencil rule and the label "Projects", with a link to Work at the right. The firm asked for
  // the tiles on November 23, 2026 ("replace the paragraph list with 4 to 6 photo tiles, project name under each"),
  // in place of the sentence naming the places the firm has worked that Thomas had chosen as the close on
  // November 22 ("projects" in site.json still holds it). The tiles are the featured projects, in their order, until
  // the firm sends its ranked list for the showcase; "tiles" in site.json may name projects to show instead. A
  // named project that is still a draft is not on the live site, and the row would stand one short there, so its
  // place is taken by the next featured project that is not already in the row, until the draft is published.
  const home = site.home || {};
  const asked = Array.isArray(home.tiles) ? home.tiles : [];
  const named = asked.map((slug) => projects.find((p) => p.slug === slug)).filter(Boolean);
  const spare = projects.filter((p) => p.featured && !named.includes(p));
  const tiles = (named.length ? named.concat(spare).slice(0, asked.length) : projects.filter((p) => p.featured)).slice(0, 6);
  const close = tiles.length ? `<section class="home-close home-tiles" aria-label="${esc(home.projectsLabel || 'Projects')}">
  <div class="close-rule" aria-hidden="true"></div>
  <div class="close-head">
    <span class="close-label">${esc(home.projectsLabel || 'Projects')}</span>
    <a class="text-link all-work" href="${u('/work/')}">${esc(home.projectsLink || 'All work')}</a>
  </div>
  <ul class="tile-row">
    ${tiles.map((p) => `<li>${projectTile(ctx, p, '(min-width: 64rem) 19vw, (min-width: 48rem) 31vw, 46vw')}</li>`).join('\n    ')}
  </ul>
</section>` : '';

  // The firm's own plans and sketches, each named by its project alone: the firm asked for the kind of drawing
  // ("Plan of the entrance") to be left out, and for the drawings and their names not to be links.
  const sheets = site.drawings
    .map((entry) => {
      const project = projects.find((p) => p.slug === entry.project);
      const drawing = project && project.drawings.find((d) => d.file === entry.file);
      return project && drawing ? { project, drawing } : null;
    })
    .filter(Boolean);
  const drawings = sheets.length ? `<section class="drawings">
  ${sectionLabel('Plans and drawings')}
  <ul class="drawing-row">
    ${sheets.map(({ project, drawing }) => `<li><div class="card card-still">
      <span class="drawing-image" data-sheet${liftStyle(drawing)}>${picture(ctx, project, drawing, { sizes: '(min-width: 900px) 30vw, 100vw' })}</span>
      <span class="card-title">${esc(project.title)}</span>
    </div></li>`).join('\n    ')}
  </ul>
</section>` : '';

  return {
    title: '',
    bodyClass: 'home',
    image: slides.length ? `/work/${slides[0].project.slug}/photos/${slides[0].photo.variants[slides[0].photo.variants.length - 1].name}` : '',
    body: `<h1 class="visually-hidden">${esc(site.name)}</h1>
${pictures}
${firm}
${statement}
${selected}
${drawings}
${close}`,
  };
};
