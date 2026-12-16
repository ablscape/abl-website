'use strict';

const { esc, paragraphs, picture, toCome, reviewNote, liftStyle, frameStyle } = require('../lib/html');
const { STORY_PARTS } = require('../lib/content');

// One project page: the lead image; the title and summary across the page; the facts and the first part of the
// story side by side beneath them;
// then the firm's drawings, as ink on the white of the page with no frame, each beside the photograph of what
// was built from it where the drawing names one; the rest of the story interleaved with the photographs; and
// last, smaller, any computer renderings ("rendering": true on a drawing), which give way to the photographs.
module.exports = function projectPage(ctx, project, next) {
  const { u } = ctx;

  // The title block: the same facts a drawing sheet carries in its corner.
  const rows = [
    ['Location', esc(project.location)],
    ['Client', project.client ? esc(project.client) : toCome(ctx, 'client')],
    ['Completed', project.year ? esc(project.year) : toCome(ctx, 'year')],
    ['Role', project.role ? esc(project.role) : toCome(ctx, 'role')],
    ['With', project.collaborators.length ? project.collaborators.map(esc).join('<br>') : ''],
  ].filter(([, value]) => value);

  const titleBlock = `<dl class="title-block" aria-label="Project facts">
        ${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('\n        ')}
      </dl>`;

  // The story in parts, or one description.
  const parts = project.hasStory
    ? STORY_PARTS
        .filter(([key]) => Array.isArray(project.story[key]) && project.story[key].length)
        .map(([key, label]) => [key, `<section class="story-part">
          <h2>${label}</h2>
          ${paragraphs(project.story[key])}
        </section>`])
    : project.hasText
      ? [['description', `<div class="story-part">
          ${paragraphs(project.description)}
        </div>`]]
      // A draft still waiting for its text: a gray marker in previews with notes, nothing otherwise.
      : [['description', toCome(ctx, 'the account of the project') ? `<div class="story-part">
          <p>${toCome(ctx, 'the account of the project')}</p>
        </div>` : '']];

  const captionText = (image) => [image.caption ? esc(image.caption) : '', image.credit ? `Photograph: ${esc(image.credit)}.` : ''].filter(Boolean).join(' ');
  const caption = (image) => {
    const text = captionText(image);
    return text ? `<figcaption>${text}</figcaption>` : '';
  };

  // The frame of a picture on the page is a link to the picture's largest file (Thomas, December 3, 2026: "if we
  // click on a picture, we can view it larger"). The script opens the picture in the viewer, as large as the
  // window allows, with its own caption (static/assets/js/site.js, "The picture viewer"); the link carries what
  // the viewer needs: the file's size, its other sizes and the caption. Without the script the link opens the
  // file itself. "sheet" marks one of the firm's drawings, whose paper takes the page's color.
  // "opens: false" leaves a picture out of the viewer: its frame is then a plain block, as every frame was before
  // the viewer, and nothing happens under a click. The picture at the head of the page is the one such picture
  // (see the lead, below).
  let openable = 0;   // how many of this page's pictures open; the viewer's library is loaded only if one does
  const frame = (image, o) => {
    const cls = `class="frame${o.cls ? ` ${o.cls}` : ''}"`;
    const kind = `${o.sheet ? 'data-sheet' : 'data-photo'}${o.style || ''}`;
    const img = picture(ctx, project, image, { sizes: o.sizes, lazy: o.lazy !== false });
    if (o.opens === false) return `<div ${cls} ${kind}>${img}</div>`;
    openable += 1;
    const base = `/work/${project.slug}/photos/`;
    const largest = image.variants[image.variants.length - 1];
    const height = Math.round(image.height * largest.width / image.width);
    const srcset = image.variants.map((v) => `${u(base + v.name)} ${v.width}w`).join(', ');
    const words = captionText(image);
    const attrs = [
      cls,
      kind,
      `href="${u(base + largest.name)}"`,
      `data-pswp-width="${largest.width}"`,
      `data-pswp-height="${height}"`,
      `data-pswp-srcset="${srcset}"`,
      words ? `data-caption="${words}"` : '',
    ].filter(Boolean);
    return `<a ${attrs.join(' ')}>${img}</a>`;
  };

  const photoFigure = (photo, sizes) => `<figure${frameStyle(photo)}>
      ${frame(photo, { sizes })}
      ${caption(photo)}
    </figure>`;

  // Photographs other than the lead that "figures" does not place are dealt out in pairs, a last odd one alone.
  // The scale of the page (November 22, 2026): the lead has the full width by right; a picture named alone in
  // "figures" stands alone, no taller than about three quarters of the window; pairs and rows of three carry the
  // supporting pictures and the sheets whose drawing is small on the paper.
  const cover = project.coverPhoto;
  const paired = project.drawings.map((d) => d.builtPhoto).filter(Boolean);
  // A video may stand at the head of the page in the cover's place (see the lead, below); the cover photograph
  // then takes its turn in the rows, and still stands for the project in the lists.
  const leadVideo = project.videos.find((video) => video.lead);
  const rest = project.photos.filter((photo) => (leadVideo || photo !== cover) && !paired.includes(photo) && !project.placed.has(photo));
  const groups = [];
  for (let i = 0; i < rest.length; i += 2) groups.push(rest.slice(i, i + 2));
  const sheetFigure = (d, sizes) => `<figure class="plan">
      ${frame(d, { sheet: true, style: liftStyle(d), sizes })}
      ${caption(d)}
    </figure>`;
  const groupHtml = (group) => {
    if (group.length === 1) return `<div class="photo-row photo-one">\n    ${photoFigure(group[0], '(min-width: 1500px) 1400px, 100vw')}\n  </div>`;
    const sheets = group.every((image) => image.isDrawing);
    const photos = group.every((image) => !image.isDrawing);
    const cls = group.length === 3 ? 'photo-trio' : photos ? 'photo-pair' : 'photo-halves';
    const sizesOf = (i) => (group.length === 3 ? '(min-width: 900px) 32vw, 100vw'
      : cls === 'photo-pair' ? (i === 0 ? '(min-width: 900px) 58vw, 100vw' : '(min-width: 900px) 42vw, 100vw') : '(min-width: 900px) 48vw, 100vw');
    return `<div class="photo-row ${cls}${sheets ? ' sheet-row' : ''}">\n    ${group.map((image, i) => (image.isDrawing ? sheetFigure(image, sizesOf(i)) : photoFigure(image, sizesOf(i)))).join('\n    ')}\n  </div>`;
  };

  // A drawing beside the photograph of what was built from it: one caption under the two on the page, and in the
  // viewer each picture under its own.
  const planPairHtml = (plan, photo) => {
    const words = [plan.caption, photo.caption, photo.credit ? `Photograph: ${photo.credit}.` : ''].filter(Boolean).map(esc).join(' ');
    return `<figure class="plan plan-pair">
      ${frame(plan, { cls: 'pair-plan', sheet: true, style: liftStyle(plan), sizes: '(min-width: 900px) 58vw, 100vw' })}
      ${frame(photo, { cls: 'pair-photo', sizes: '(min-width: 900px) 42vw, 100vw' })}
      ${words ? `<figcaption>${words}</figcaption>` : ''}
    </figure>`;
  };

  const drawingHtml = (d) => {
    if (!d.builtPhoto) {
      return `<figure class="plan">
      ${frame(d, { sheet: true, style: frameStyle(d), sizes: '(min-width: 1100px) 1100px, 100vw' })}
      ${caption(d)}
    </figure>`;
    }
    // The drawing and the place as built, side by side; one caption for the two.
    return planPairHtml(d, d.builtPhoto);
  };

  // Computer renderings stand after the photographs, two to a line and smaller, as plain pictures.
  const renderings = project.drawings.filter((d) => d !== cover && d.rendering === true);
  const renderingHtml = renderings.length ? `<div class="photo-row rendering-row${renderings.length === 1 ? ' is-single' : ''}">
    ${renderings.map((d) => `<figure>
      ${frame(d, { sizes: '(min-width: 900px) 48vw, 100vw' })}
      ${caption(d)}
    </figure>`).join('\n    ')}
  </div>` : '';

  // The pictures a part of the story names ("figures" in project.json) follow that part's text.
  const figureHtml = (entry) => {
    if (entry.kind === 'plan') return drawingHtml({ ...entry.image, builtPhoto: null });
    if (entry.kind === 'photo') return groupHtml([entry.image]);
    if (entry.kind === 'photos') return groupHtml(entry.images);
    if (entry.kind === 'small') return `<div class="photo-row photo-small">\n    ${photoFigure(entry.image, '(min-width: 900px) 30vw, 100vw')}\n  </div>`;
    return planPairHtml(entry.plan, entry.built);
  };
  const figuresOf = (key) => (project.figures[key] || []).map(figureHtml);

  // Lay the page out: first part beside the facts; drawings; then photographs and parts in turn; then renderings.
  // When no drawing or photograph falls between the parts, the whole story reads as one column beside the facts.
  const body = [];
  const extraDrawings = project.drawings.filter((d) => d !== cover && d.rendering !== true && !project.placed.has(d));
  const hasFigures = Object.values(project.figures).some((list) => list.length);
  const together = !groups.length && !extraDrawings.length && !renderings.length && !hasFigures;
  const first = parts.shift() || ['', ''];
  const opening = together ? [first].concat(parts.splice(0)).map(([, html]) => html).join('\n      ') : first[1];
  // The title stands alone across the page, with the summary under it; the facts and the text begin on one line
  // beneath. The firm found the title too slight in the facts' narrow column, with the text beginning above it.
  body.push(`<div class="project-opening">
    <header class="project-head">
      <p class="project-kind">${esc(project.type)}</p>
      <h1>${esc(project.title)}</h1>
      ${project.summary ? `<p class="project-summary">${esc(project.summary)}</p>` : (toCome(ctx, 'summary') ? `<p class="project-summary">${toCome(ctx, 'summary')}</p>` : '')}
    </header>
    <div class="project-facts">
      ${titleBlock}
    </div>
    <div class="project-lead">
      ${reviewNote(ctx, project.reviewNote)}
      ${opening}
    </div>
  </div>`);
  figuresOf(first[0]).forEach((html) => body.push(html));
  extraDrawings.forEach((d) => body.push(drawingHtml(d)));
  let g = 0;
  parts.forEach(([key, part]) => {
    const own = figuresOf(key);
    if (!own.length && g < groups.length) body.push(groupHtml(groups[g++]));
    body.push(`<div class="project-text">${part}</div>`);
    own.forEach((html) => body.push(html));
  });
  while (g < groups.length) body.push(groupHtml(groups[g++]));
  if (renderingHtml) body.push(renderingHtml);

  // Videos close the pictures: two to a line in halves, a last odd one alone, like the photographs. A video is
  // its first frame and a play button until a visitor presses it; nothing moves unasked, nothing loads before
  // then ("preload" is none), and it plays where it stands, with the browser's own controls. Thomas asked for the
  // videos from his flight over the White Street Residence on December 5, 2026 and approved this from a mock-up
  // ("yes you can add the videos"). The frame is marked as a photograph so that the mark and the returning links
  // are white over it. Without the script the browser's controls are there from the start.
  const videoFigure = (video) => `<figure class="video" style="--w: ${video.width}; --h: ${video.height}">
      <div class="frame video-frame" data-photo data-video>
        <video controls controlslist="nodownload noplaybackrate" disablepictureinpicture playsinline preload="none" width="${video.width}" height="${video.height}" poster="${u(`/work/${project.slug}/videos/${video.file}.jpg`)}" aria-label="${esc(video.alt)}">
          <source src="${u(`/work/${project.slug}/videos/${video.file}.mp4`)}" type="video/mp4">
        </video>
      </div>
      ${video.caption ? `<figcaption>${esc(video.caption)}</figcaption>` : ''}
    </figure>`;
  const rowVideos = project.videos.filter((video) => video !== leadVideo);
  for (let i = 0; i < rowVideos.length; i += 2) {
    const pair = rowVideos.slice(i, i + 2);
    body.push(`<div class="photo-row video-row ${pair.length === 2 ? 'photo-halves' : 'photo-one'}">\n    ${pair.map(videoFigure).join('\n    ')}\n  </div>`);
  }

  // The firm's section through a hillside house (August 2021) closes every project page: the figure stands on the
  // rule above "Next project" and the slope runs down to the road, which rests on the green foot of the page. The
  // firm asked for exactly this ("the guy is a top the line above next project and have it go down to the green
  // box", November 22, 2026). The paper is made transparent by multiply blending; the file is static/assets/img/section-foot-*.jpg.
  const foot = `<figure class="foot-section" aria-hidden="true"><img src="${u('/assets/img/section-foot-1920.jpg')}" srcset="${u('/assets/img/section-foot-1920.jpg')} 1920w, ${u('/assets/img/section-foot-2560.jpg')} 2560w" sizes="60vw" width="2560" height="749" alt="" loading="lazy"></figure>`;
  const nextLink = next && next !== project ? `<nav class="project-next has-section" aria-label="More work">
    <a href="${u(next.url)}"><span class="next-label">Next project</span> <span class="next-title">${esc(next.title)}</span></a>
    ${foot}
    <a class="text-link all-work" href="${u('/work/')}">All work</a>
  </nav>` : '';

  const largest = cover.variants[cover.variants.length - 1].name;

  // The lead. The picture at the head of the page does not open in the viewer, photograph or drawing: it stands
  // across the page already, and Thomas asked for it to be left out the day the viewer was built ("the header
  // photos i don' think need to be tap to enlarge", then "like the header pictures", December 3, 2026). For an
  // hour a drawing at the head still opened, so that its lettering could be enlarged; then the enlarging came out
  // of the viewer at his word, and opened, a drawing at the head is no larger than it stands here (measured the
  // same day in a window 1,440 by 900: of the 29 drawings that head a page none opened larger, 27 smaller).
  // A video at the head (a video in "videos" with "lead": true): silent, it starts by itself when the page opens
  // and runs in a loop, with a small button at its lower right to stop it; for a visitor whose system asks for
  // less motion it stands still on its first frame until asked to play. On a phone a lighter copy is used where
  // one exists (videos/NN-small.mp4). Thomas asked for it on the White Street Residence page on December 7, 2026
  // ("make the video the main picture ... this kind of video that begins automatically and is kind of
  // cinematic"), and approved it from a recording of the page ("that looks great"). It is the one place on the
  // site where something starts moving unasked besides the home page's photographs. A leading video with
  // "rest": true plays once and stays on its last picture, where the button plays it again: the same day, having
  // seen the loop, he asked for the video "to stop when the path leading up to the house is centered". "speed"
  // (1.1 for a tenth faster) is the rate the page plays the file at: later that morning he asked for it sped up
  // "ever, ever so slightly", and the page's player does that with the file's own frames, where a faster file
  // would have had to be made of in-between pictures, which came out soft (see the script).
  const vbase = `/work/${project.slug}/videos/`;
  const leadVideoHtml = leadVideo ? `<div class="frame video-frame lead-video" data-photo data-lead-video style="--w: ${leadVideo.width}; --h: ${leadVideo.height}">
      <video autoplay muted${leadVideo.rest ? '' : ' loop'}${Number(leadVideo.speed) > 0 && Number(leadVideo.speed) !== 1 ? ` data-speed="${Number(leadVideo.speed)}"` : ''} playsinline preload="auto" disablepictureinpicture width="${leadVideo.width}" height="${leadVideo.height}" poster="${u(`${vbase}${leadVideo.file}.jpg`)}" aria-label="${esc(leadVideo.alt)}">
        ${leadVideo.small ? `<source src="${u(`${vbase}${leadVideo.file}-small.mp4`)}" type="video/mp4" media="(max-width: 40rem)">\n        ` : ''}<source src="${u(`${vbase}${leadVideo.file}.mp4`)}" type="video/mp4">
      </video>
    </div>` : '';
  const lead = leadVideoHtml || frame(cover, { sheet: cover.isDrawing, style: cover.isDrawing ? liftStyle(cover) : '', sizes: '100vw', lazy: false, opens: false });
  // A lead photograph runs across the whole window on a computer where its file allows it: Thomas, December 16,
  // 2026, in a comment on Courthouse Square's ("can i see a mock of what this would look like if it went across
  // the entire page horizontally", then "similar to" Stimson's page for Oak Springs Farm), chose this from a
  // mock-up of three ("i like. B") with one adjustment recommended to him: the photograph takes three quarters of
  // the window's height, as Stimson's does, and less wherever the title would otherwise leave the first screen.
  // It is trimmed at its head and foot only, about "focus" in its entry ("50% 40%": across, then down), and never
  // at its sides. A photograph whose largest file is under 1,920 pixels wide stays inside the page's margins,
  // because across a large display it would be shown at twice its size or more; it runs across the window by
  // itself once a larger file is prepared. "across": false in a photograph's entry keeps it inside the margins
  // whatever its size. A drawing or a video at the head is not touched. The stylesheet has the sizes
  // (.project-hero.is-across).
  const ACROSS_FROM = 1920;
  const focusOf = (v) => (typeof v === 'string' && /^\d{1,3}% \d{1,3}%$/.test(v) ? v : '');
  const across = !leadVideo && !cover.isDrawing && cover.width >= ACROSS_FROM && cover.across !== false;
  const acrossStyle = across ? ` style="--w: ${cover.width}; --h: ${cover.height}${focusOf(cover.focus) ? `; --focus: ${cover.focus}` : ''}"` : '';
  // The viewer's library (PhotoSwipe, static/assets/vendor/photoswipe/) is loaded only on a project page with a
  // picture that opens: a page that is its lead and nothing else has none.
  const viewer = openable > 0;

  return {
    title: project.title,
    description: project.summary,
    image: `/work/${project.slug}/photos/${largest}`,
    bodyClass: 'project-page',
    styles: viewer ? ['/assets/vendor/photoswipe/photoswipe.css'] : [],
    scripts: viewer ? ['/assets/vendor/photoswipe/photoswipe.umd.min.js', '/assets/vendor/photoswipe/photoswipe-lightbox.umd.min.js'] : [],
    body: `<article class="project">
  <figure class="project-hero ${leadVideo ? 'is-photo is-video' : cover.isDrawing ? 'is-drawing' : 'is-photo'}${across ? ' is-across' : ''}"${acrossStyle}>
    ${lead}
    ${leadVideo ? (leadVideo.caption ? `<figcaption>${esc(leadVideo.caption)}</figcaption>` : '') : caption(cover)}
  </figure>
  <div class="project-body">
  ${body.join('\n  ')}
  </div>
  ${nextLink}
</article>`,
  };
};
