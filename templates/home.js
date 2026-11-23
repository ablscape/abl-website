'use strict';

const { esc, picture, liftStyle, reviewNote } = require('../lib/html');
const { sectionLabel, planBackdrop } = require('./parts');

// Home: photographs of built work across the whole width of the window, in a low band, each named with a link
// to its project; one of the firm's own plans across the whole width of the window, with the firm's statement
// set over it; and, to close, the places the firm has worked, with a link to Work. The account of the firm,
// the featured projects and the row of drawings have each stood here and come off at the firm's word.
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
  // is named at the lower right, where the name of the project on show is a link to its page (one link, swapped by
  // the script as the photographs change; without scripts it names the first): the home page's Selected work moved
  // to Work on November 22, 2026, and the photographs are the home page's one door into the work.
  // The photographs stop while the pointer rests on them, and a Pause button, shown only to a keyboard, stands
  // in their corner.
  const place = (v) => (typeof v === 'string' && /^\d{1,3}% \d{1,3}%$/.test(v) ? v : '');
  let pictures = '';
  if (slides.length) {
    const frames = slides.map((s, i) => `<div class="hero-slide${i === 0 ? ' is-active' : ''}"${place(s.focus) ? ` style="--focus: ${s.focus}"` : ''} data-title="${esc(s.project.title)}" data-href="${u(`/work/${s.project.slug}/`)}">
      ${picture(ctx, s.project, s.photo, { sizes: '100vw', lazy: i > 0 })}
    </div>`).join('\n    ');
    const caption = `<a class="hero-caption" href="${u(`/work/${slides[0].project.slug}/`)}" data-hero-caption>${esc(slides[0].project.title)}</a>`;
    // The firm's name and its town stand over the photographs, in white at the lower left, as the opening of the
    // site: with the photographs alone the firm found that the page "just doesn't look like a home page", and it
    // wanted the statement kept over the plan below. The town is the last line of the address, without its ZIP code.
    const town = (Array.isArray(site.address) && site.address.length ? String(site.address[site.address.length - 1]) : '').replace(/\s+\d{5}(-\d{4})?$/, '');
    pictures = `<section class="hero" data-hero aria-label="Photographs of selected projects">
  <div class="hero-frame" data-photo>
    ${frames}
    <div class="hero-scrim" aria-hidden="true"></div>
    <div class="hero-words"><div class="hero-name"><p class="hero-title">${esc(site.name)}</p>${town ? `<p class="hero-place">${esc(town)}</p>` : ''}</div>${caption}</div>
  </div>
  <button class="hero-toggle" type="button" data-hero-toggle hidden>Pause</button>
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

  // The close of the page: the places the firm has worked, in a sentence drawn from the project pages, on the
  // grid the other pages use (a pencil rule, a small-capitals label in the first four columns, the text from the
  // fifth), ending in a link that opens Work on its Selected tab. Thomas chose it on November 22, 2026 as the
  // page's close once Selected work had moved to Work; the wording is the firm's to confirm (home.projectsNote).
  const home = site.home || {};
  const close = home.projects ? `<section class="home-close" aria-label="${esc(home.projectsLabel || 'Projects')}">
  <div class="close-rule" aria-hidden="true"></div>
  <div class="close-grid">
    <span class="close-label">${esc(home.projectsLabel || 'Projects')}</span>
    <div>
      ${reviewNote(ctx, home.projectsNote)}
      <p class="close-text">${esc(home.projects)} <a class="text-link" href="${u('/work/')}">${esc(home.projectsLink || 'See the work')}</a></p>
    </div>
  </div>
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
