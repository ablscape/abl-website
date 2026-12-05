'use strict';

const { esc, paragraphs, toCome, reviewNote } = require('../lib/html');
const { pageHead } = require('./parts');

// Capabilities: the title and the firm's one-sentence account of what it does, over one of the firm's drawings
// when "backdrop" names one, as on the other pages; the firm's own introduction in the text column, its first
// paragraph a size larger, with the line on its certification (they stood on the People page until the firm
// asked for them here); then each capability in the form the Process page gives its parts, a hairline with the
// name at the left and, at the right, a sentence explaining what the capability is; then what the firm does for
// private properties. Everything comes from "capabilities" in content/site.json.
// The page listed the projects that show each capability, and closed with the firm's qualifications, until the
// firm asked for explanations in place of the examples and for the qualifications to stay on the People page.
module.exports = function capabilities(ctx) {
  const { site, u } = ctx;
  const c = site.capabilities || {};
  const items = Array.isArray(c.items) ? c.items : [];

  // The heading stands alone over the drawing: the opening sentence that stood under it came off at the firm's
  // word on November 23, 2026 ("remove ... the paragraph under the heading"), as did the sentence on private
  // properties that closed the list. Both return only if the firm asks; "lead" and "private" in site.json hold them.
  const head = pageHead(ctx, c.backdrop, c.lead ? `<div class="page-head has-lead">
  <h1>Capabilities</h1>
  <div class="page-lead">
    <p>${esc(c.lead)}</p>
  </div>
</div>` : `<div class="page-head">
  <h1>Capabilities</h1>
</div>`);

  const note = reviewNote(ctx, c.note);
  const noteBlock = note ? `<div class="process-note">
  ${note}
</div>` : '';

  const paras = Array.isArray(c.intro) ? c.intro : [];
  // The firm's section through a modern front entry in Elkton (June 2020) stands in the empty columns beside the
  // firm's introduction, its ground line resting on the rule beneath, as the firm mocked it up (November 22, 2026).
  const figure = `<figure class="intro-figure" aria-hidden="true"><img src="${u('/assets/img/entry-section-1280.jpg')}" srcset="${u('/assets/img/entry-section-1280.jpg')} 1280w, ${u('/assets/img/entry-section-1920.jpg')} 1920w" sizes="(min-width: 64rem) 30vw, 60vw" width="2788" height="3178" alt="" loading="lazy"></figure>`;
  const intro = paras.length || c.certification ? `<section class="page-intro has-figure">
  ${figure}
  ${paras.length ? `<p class="intro-lead">${esc(paras[0])}</p>` : ''}
  ${paragraphs(paras.slice(1))}
</section>` : '';
  // The certification closes the list of capabilities: it stood under the introduction until the firm asked for the
  // rule beneath the introduction to come up (November 22, 2026).
  const certification = c.certification ? `<p class="intro-note parts-note">${esc(c.certification)}</p>` : '';

  const part = (title, body) => `<section class="part">
  <div class="part-head">
    <h2 class="part-title">${esc(title)}</h2>
  </div>
  <div class="part-body">
    ${body}
  </div>
</section>`;

  const blocks = items.map((item) => {
    // A capability whose sentence is still to come stands by its name; its place is marked only in a preview
    // with notes.
    const text = item.text ? `<p>${esc(item.text)}</p>` : (ctx.showNotes ? `<p>${toCome(ctx, 'what this is, in a sentence')}</p>` : '');
    return part(item.name, text);
  });

  if (c.private) blocks.push(part('Private properties', `<p>${esc(c.private)}</p>`));

  // The VMI tree-plan section A (May 2022), its barracks and title block gone, closes the page at the lower right: the
  // road cut rests on the band and the sidewalks ride above it on their curbs, as the section draws them; the sheet's
  // left end fades out. Thomas chose it for this page on November 22, 2026 ("what about" the sheet; "great").
  // Files static/assets/img/vmi-section-{1920,2560}.jpg, multiplied onto the page.
  const foot = `<figure class="page-foot vmi" aria-hidden="true"><img src="${u('/assets/img/vmi-section-1920.jpg')}" srcset="${u('/assets/img/vmi-section-1920.jpg')} 1920w, ${u('/assets/img/vmi-section-2560.jpg')} 2560w" sizes="45vw" width="1920" height="980" alt="" loading="lazy"></figure>`;

  return {
    title: 'Capabilities',
    description: c.lead || `What ${site.name} does.`,
    bodyClass: 'page-capabilities has-foot',
    body: `${head}
${noteBlock}
${intro}
<div class="parts">
${blocks.join('\n')}
${certification}
</div>`,
    foot,
  };
};
