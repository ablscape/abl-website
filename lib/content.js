'use strict';

// Loads everything in content/ and checks it. Problems are collected as plain-language
// messages so the person (or Claude) editing the site can see exactly what to fix.

const fs = require('fs');
const path = require('path');
const { jpegSize, variants } = require('./images');

const TYPES = ['Campus', 'Civic', 'Historic landscapes', 'Residential'];
const STORY_PARTS = [
  ['problem', 'The problem'],
  ['research', 'Research'],
  ['response', 'Response'],
  ['result', 'Result'],
];

const isText = (v) => typeof v === 'string' && v.trim().length > 0;
const isTextList = (v) => Array.isArray(v) && v.every(isText);

function readJson(root, relPath, errors) {
  const file = path.join(root, relPath);
  if (!fs.existsSync(file)) {
    errors.push(`${relPath}: file is missing`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    errors.push(`${relPath}: not valid JSON (${e.message})`);
    return null;
  }
}

function loadProject(root, slug, errors, warnings) {
  const relDir = `content/projects/${slug}`;
  const where = `${relDir}/project.json`;
  const need = (ok, message) => { if (!ok) errors.push(`${where}: ${message}`); };

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    errors.push(`${relDir}: folder name must be lowercase words joined by hyphens, like "courthouse-square"`);
  }
  const p = readJson(root, where, errors);
  if (!p) return null;

  p.slug = slug;
  p.url = `/work/${slug}/`;

  need(isText(p.title), '"title" is required');
  need(isText(p.location), '"location" is required, for example "Lexington, Virginia"');
  need(TYPES.includes(p.type), `"type" must be one of: ${TYPES.join(', ')}`);
  // "held" keeps a project in the files and off every build, the preview included, until the firm has what it
  // is waiting for. Arthur Bartenstein asked on December 10, 2026 for seven drawing-only pages to come off until
  // there are photographs ("Remove - need photos"), and Thomas for their files to stay, since they will go back up.
  need(['draft', 'published', 'held'].includes(p.status), '"status" must be "draft", "published" or "held"');
  // A draft may wait for its summary and its text: a page opened for its pictures alone shows the pictures, the
  // title and the facts on hand (Thomas, December 5, 2026, of the White Street Residence: "remove the text you'd
  // written for that page"). Both are required before a project is published.
  p.summary = isText(p.summary) ? p.summary : '';
  need(p.status !== 'published' || isText(p.summary), '"summary" is required before a project is published: one sentence describing the project');
  if (isText(p.summary) && p.summary.length > 220) {
    errors.push(`${where}: "summary" is ${p.summary.length} characters; keep it under 220`);
  }

  const published = p.status === 'published';
  p.year = p.year == null ? '' : String(p.year).trim();
  if (p.year) need(/^\d{4}$/.test(p.year), '"year" must be four digits, for example "2026"');
  if (published) {
    need(/^\d{4}$/.test(p.year), '"year" is required before a project is published');
    need(!isText(p.reviewNote), 'remove "reviewNote" before publishing: it marks text that still needs the firm\'s review');
  }

  p.story = p.story && typeof p.story === 'object' ? p.story : {};
  for (const [key] of STORY_PARTS) {
    if (p.story[key] != null) need(isTextList(p.story[key]), `"story.${key}" must be a list of paragraphs`);
  }
  if (p.description != null) need(isTextList(p.description), '"description" must be a list of paragraphs');
  p.hasStory = STORY_PARTS.some(([key]) => Array.isArray(p.story[key]) && p.story[key].length > 0);
  p.hasText = p.hasStory || (Array.isArray(p.description) && p.description.length > 0);
  need(p.status !== 'published' || p.hasText,
    'add a "story" (problem, research, response, result) or a "description" before the project is published');

  p.collaborators = Array.isArray(p.collaborators) ? p.collaborators.filter(isText) : [];
  p.legacyUrls = Array.isArray(p.legacyUrls) ? p.legacyUrls.filter(isText) : [];
  p.featured = p.featured === true;
  p.order = Number.isFinite(p.order) ? p.order : 999;

  // Photos, and drawings (plans and sketches) that sit in the same folder and are prepared the same way.
  p.photos = Array.isArray(p.photos) ? p.photos : [];
  p.drawings = Array.isArray(p.drawings) ? p.drawings : [];
  need(p.photos.length + p.drawings.length > 0, 'at least one photograph or drawing is required');
  const photosDir = path.join(root, relDir, 'photos');
  const hasDir = fs.existsSync(photosDir);
  const used = new Set();
  const checkImages = (list, kind) => {
    for (const image of list) {
      if (!isText(image.file)) {
        errors.push(`${where}: every ${kind} needs a "file", for example "01"`);
        continue;
      }
      need(isText(image.alt), `${kind} ${image.file}: "alt" is required. Describe what the ${kind === 'photo' ? 'photograph' : 'drawing'} shows.`);
      if (image.focus !== undefined && !(typeof image.focus === 'string' && /^\d{1,3}% \d{1,3}%$/.test(image.focus))) {
        errors.push(`${where}: ${kind} ${image.file}: "focus" says where the subject sits, across and then down, like "50% 40%"`);
      }
      if (image.across !== undefined && typeof image.across !== 'boolean') {
        errors.push(`${where}: ${kind} ${image.file}: "across" is true or false, without quotation marks`);
      }
      if (isText(image.alt) && image.alt.length > 200) {
        errors.push(`${where}: ${kind} ${image.file}: "alt" is ${image.alt.length} characters; keep it under 200`);
      }
      const found = hasDir ? variants(photosDir, image.file) : [];
      if (!found.length) {
        errors.push(`${where}: ${kind} ${image.file}: no files named like photos/${image.file}-1280.jpg were found`);
        continue;
      }
      try {
        const size = jpegSize(path.join(photosDir, found[found.length - 1].name));
        image.width = size.width;
        image.height = size.height;
      } catch (e) {
        errors.push(`${where}: ${kind} ${image.file}: ${e.message}`);
        continue;
      }
      image.variants = found;
      found.forEach((v) => used.add(v.name));
      if (found[found.length - 1].width < 1280) {
        warnings.push(`${where}: ${kind} ${image.file} is only ${found[found.length - 1].width} pixels wide; 2560 is the target`);
      }
    }
  };
  checkImages(p.photos, 'photo');
  checkImages(p.drawings, 'drawing');
  if (hasDir) {
    for (const name of fs.readdirSync(photosDir)) {
      if (name.endsWith('.jpg') && !used.has(name)) {
        warnings.push(`${relDir}/photos/${name}: not listed in project.json, so it will not appear`);
      }
    }
  }
  // Videos (tools/prepare_video.py makes each one's two files, videos/01.mp4 and its first frame, videos/01.jpg).
  p.videos = Array.isArray(p.videos) ? p.videos : [];
  const videosDir = path.join(root, relDir, 'videos');
  for (const video of p.videos) {
    if (!isText(video.file)) {
      errors.push(`${where}: every video needs a "file", for example "01"`);
      continue;
    }
    need(isText(video.alt), `video ${video.file}: "alt" is required. Say what the video shows.`);
    const still = path.join(videosDir, `${video.file}.jpg`);
    if (!fs.existsSync(path.join(videosDir, `${video.file}.mp4`)) || !fs.existsSync(still)) {
      errors.push(`${where}: video ${video.file}: videos/${video.file}.mp4 and videos/${video.file}.jpg were not found (tools/prepare_video.py makes both)`);
      continue;
    }
    try {
      const size = jpegSize(still);
      video.width = size.width;
      video.height = size.height;
      video.small = fs.existsSync(path.join(videosDir, `${video.file}-small.mp4`));
    } catch (e) {
      errors.push(`${where}: video ${video.file}: ${e.message}`);
    }
  }
  p.videos = p.videos.filter((video) => video.width);
  p.photos = p.photos.filter((photo) => photo.variants);
  p.drawings = p.drawings.filter((d) => d.variants);
  p.drawings.forEach((d) => { d.isDrawing = true; });
  // The cover is the image shown on cards and at the head of the project page. It may be a photograph or a drawing.
  const images = p.photos.concat(p.drawings);
  p.cover = isText(p.cover) ? p.cover : (images[0] && images[0].file);
  p.coverPhoto = images.find((image) => image.file === p.cover) || null;
  if (images.length) need(!!p.coverPhoto, `"cover" is "${p.cover}", which is not one of the photographs or drawings`);
  // A drawing may name the photograph of what was built from it ("built": "03"); the two then stand side by side.
  p.drawings.forEach((d) => {
    if (d.built === undefined || d.built === '') return;
    const photo = p.photos.find((ph) => ph.file === d.built);
    need(!!photo, `drawing ${d.file}: "built" is "${d.built}", which is not one of the photographs`);
    need(!photo || photo !== p.coverPhoto, `drawing ${d.file}: "built" names the cover photograph, which already stands at the head of the page; name another`);
    need(d !== p.coverPhoto, `drawing ${d.file}: a drawing that is the cover cannot also carry "built"`);
    if (photo && photo !== p.coverPhoto && d !== p.coverPhoto) d.builtPhoto = photo;
  });

  // "figures" places pictures with the part of the story they illustrate, so that a paragraph on the design
  // stands with the plan it explains and the account of the result with the photographs of what was built:
  //   "figures": { "response": ["05"], "result": [{ "plan": "05", "built": "03" }, ["02", "04"], "06", { "small": "07" }] }
  // An entry is a photograph or drawing by number (shown across the page), a list of two (side by side), or a
  // plan with the photograph of what was built from it (side by side, one caption). "description" is a key too.
  // A picture named here leaves the rows that would otherwise follow the text. Pictures not named here are laid
  // out as before, so a project without "figures" looks as it did.
  const rawFigures = p.figures;
  p.figures = {};
  p.placed = new Set();
  const figureKeys = STORY_PARTS.map(([key]) => key).concat('description');
  const byFile = (file) => images.find((image) => image.file === file);
  if (rawFigures != null) {
    need(typeof rawFigures === 'object' && !Array.isArray(rawFigures), '"figures" must be an object keyed by part of the story');
    for (const [key, list] of Object.entries(rawFigures || {})) {
      need(figureKeys.includes(key), `"figures": "${key}" is not a part of the story (${figureKeys.join(', ')})`);
      need(Array.isArray(list), `"figures.${key}" must be a list`);
      const resolved = [];
      (Array.isArray(list) ? list : []).forEach((entry) => {
        const one = (file, what) => {
          const image = byFile(file);
          need(!!image, `"figures.${key}": "${file}" is not one of the photographs or drawings`);
          need(!image || image !== p.coverPhoto, `"figures.${key}": "${file}" is the cover, which already stands at the head of the page`);
          need(!image || !p.placed.has(image), `"figures.${key}": "${file}" is named twice`);
          if (image) p.placed.add(image);
          return image;
        };
        if (isText(entry)) {
          const image = one(entry);
          if (image) resolved.push({ kind: image.isDrawing ? 'plan' : 'photo', image });
        } else if (Array.isArray(entry)) {
          // A row of two or three pictures side by side: photographs (two at 7 to 5, three in thirds) or sheets
          // (equal columns), so that supporting pictures and the sheets that carry a small drawing never take the
          // full width (the scale of November 22, 2026).
          need((entry.length === 2 || entry.length === 3) && entry.every(isText), `"figures.${key}": a row must be a list of two or three pictures`);
          const row = entry.map((file) => one(file)).filter(Boolean);
          if (row.length === entry.length) resolved.push({ kind: 'photos', images: row });
        } else if (entry && typeof entry === 'object' && isText(entry.small)) {
          // A photograph shown small: a third of the text's width, at the right, for a picture worth keeping but not showing large.
          const image = one(entry.small);
          need(!image || !image.isDrawing, `"figures.${key}": "small" must name a photograph`);
          if (image && !image.isDrawing) resolved.push({ kind: 'small', image });
        } else if (entry && typeof entry === 'object') {
          need(isText(entry.plan) && isText(entry.built), `"figures.${key}": a plan with what was built needs "plan" and "built"`);
          const plan = isText(entry.plan) ? one(entry.plan) : null;
          const built = isText(entry.built) ? one(entry.built) : null;
          need(!plan || plan.isDrawing, `"figures.${key}": "plan" must name a drawing`);
          need(!built || !built.isDrawing, `"figures.${key}": "built" must name a photograph`);
          if (plan && built && plan.isDrawing && !built.isDrawing) resolved.push({ kind: 'pair', plan, built });
        } else {
          need(false, `"figures.${key}": each entry is a picture number, a list of two or three, { "plan", "built" } or { "small" }`);
        }
      });
      p.figures[key] = resolved;
    }
  }

  return p;
}

function load(root) {
  const errors = [];
  const warnings = [];

  const site = readJson(root, 'content/site.json', errors) || {};
  const people = readJson(root, 'content/people.json', errors) || [];

  for (const key of ['name', 'url', 'description', 'statement', 'phone']) {
    if (!isText(site[key])) errors.push(`content/site.json: "${key}" is required`);
  }
  if (!Array.isArray(site.address) || !site.address.length) errors.push('content/site.json: "address" must be a list of lines');
  site.emails = Array.isArray(site.emails) ? site.emails : [];
  site.hero = Array.isArray(site.hero) ? site.hero : [];
  site.studio = site.studio || {};
  site.contact = site.contact || {};
  site.work = site.work || {};
  site.drawings = Array.isArray(site.drawings) ? site.drawings : [];

  if (!Array.isArray(people)) errors.push('content/people.json: must be a list of people');
  (Array.isArray(people) ? people : []).forEach((person, i) => {
    if (!isText(person.name)) errors.push(`content/people.json: person ${i + 1} needs a "name"`);
    if (person.bio != null && !isTextList(person.bio)) errors.push(`content/people.json: ${person.name || 'person ' + (i + 1)}: "bio" must be a list of paragraphs`);
    if (isText(person.photo) && !fs.existsSync(path.join(root, 'static/assets/img/people', person.photo))) {
      errors.push(`content/people.json: ${person.name}: photo static/assets/img/people/${person.photo} was not found`);
    }
  });

  const projectsDir = path.join(root, 'content/projects');
  const slugs = fs.existsSync(projectsDir)
    ? fs.readdirSync(projectsDir).filter((name) => fs.statSync(path.join(projectsDir, name)).isDirectory()).sort()
    : [];
  const projects = slugs.map((slug) => loadProject(root, slug, errors, warnings)).filter(Boolean);
  projects.sort((a, b) => (a.order - b.order) || a.title.localeCompare(b.title));

  if (site.backdrop && site.backdrop.project) {
    const project = projects.find((p) => p.slug === site.backdrop.project);
    if (!project) errors.push(`content/site.json: backdrop names project "${site.backdrop.project}", which does not exist`);
    else if (!project.drawings.find((d) => d.file === site.backdrop.file)) errors.push(`content/site.json: backdrop names drawing "${site.backdrop.file}", which is not in ${project.slug}`);
  }
  // The Process page names its pictures the same way: a project and the number of a drawing or photograph.
  const processPage = site.process || {};
  const pictureExists = (ref) => {
    const project = ref && projects.find((p) => p.slug === ref.project);
    return Boolean(project && (project.drawings.find((d) => d.file === ref.file) || project.photos.find((d) => d.file === ref.file)));
  };
  if (processPage.backdrop && !pictureExists(processPage.backdrop)) errors.push(`content/site.json: the Process page's backdrop names "${processPage.backdrop.project}" "${processPage.backdrop.file}", which does not exist`);
  [['work', 'Work'], ['studio', 'People'], ['capabilities', 'Capabilities'], ['contact', 'Contact']].forEach(([key, name]) => {
    const ref = site[key] && site[key].backdrop;
    if (ref && !pictureExists(ref)) errors.push(`content/site.json: the ${name} page's backdrop names "${ref.project}" "${ref.file}", which does not exist`);
  });
  ((site.capabilities && site.capabilities.items) || []).forEach((item) => {
    if (!isText(item.name)) errors.push('content/site.json: every capability needs a "name"');
  });
  (processPage.sections || []).forEach((sec) => {
    // A part may hold the place of a photograph still to come instead: "figure": { "toCome": "what it will show" }.
    if (sec.figure && typeof sec.figure.toCome === 'string') return;
    if (sec.figure && !pictureExists(sec.figure)) errors.push(`content/site.json: the Process part "${sec.title}" names a picture, "${sec.figure.project}" "${sec.figure.file}", which does not exist`);
  });
  site.drawings.forEach((entry, i) => {
    const project = projects.find((p) => p.slug === entry.project);
    if (!project) errors.push(`content/site.json: drawings ${i + 1} names project "${entry.project}", which does not exist`);
    else if (!project.drawings.find((d) => d.file === entry.file)) errors.push(`content/site.json: drawings ${i + 1} names drawing "${entry.file}", which is not in ${project.slug}`);
  });
  site.hero.forEach((slide, i) => {
    const project = projects.find((p) => p.slug === slide.project);
    if (!project) {
      errors.push(`content/site.json: hero ${i + 1} names project "${slide.project}", which does not exist`);
      return;
    }
    const photo = project.photos.find((ph) => ph.file === slide.photo);
    if (!photo) errors.push(`content/site.json: hero ${i + 1} names photo "${slide.photo}", which is not in ${project.slug}`);
  });

  return { site, people: Array.isArray(people) ? people : [], projects, errors, warnings };
}

module.exports = { load, TYPES, STORY_PARTS, isText };
