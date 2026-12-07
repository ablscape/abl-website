// Small behaviors. The site reads and works without them.
(function () {
  'use strict';

  var root = document.documentElement;
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };

  // Preview builds only: a button in the bar at the top hides the notes, to show the pages as they will look.
  var notesToggle = document.querySelector('[data-notes-toggle]');
  if (notesToggle) {
    var setNotes = function (off) {
      root.classList.toggle('notes-off', off);
      notesToggle.textContent = off ? 'Show notes' : 'Hide notes';
      try { window.sessionStorage.setItem('abl-notes-off', off ? '1' : ''); } catch (e) { /* storage is optional */ }
    };
    var wasOff = false;
    try { wasOff = window.sessionStorage.getItem('abl-notes-off') === '1'; } catch (e) { /* storage is optional */ }
    notesToggle.hidden = false;
    setNotes(wasOff);
    notesToggle.addEventListener('click', function () { setNotes(!root.classList.contains('notes-off')); });
  }

  // The "abl" that stays. A mark fixed to the window draws the "abl" of the logo, at the logo's own place and size
  // (the stylesheet keeps the two in register), and the logo in the header shows its two words only, so that the
  // header scrolls away and the letters stay where they were. Every photograph gets a white copy of the mark and
  // every drawing a green one, fixed at the same spot and clipped to the picture, so the mark reads green over
  // the page and over drawings, and white over photographs.
  var mark = document.querySelector('[data-travel-mark]');
  var header = document.querySelector('.site-header');
  if (mark && header) {
    var nav = header.querySelector('.site-nav');
    var drawLinks = function (kind) {
      var row = document.createElement('span');
      row.className = 'float-links' + (kind ? ' float-links-' + kind : '');
      row.setAttribute('aria-hidden', 'true');
      each(nav.querySelectorAll('a'), function (a) {
        var word = document.createElement('span');
        word.textContent = a.textContent;
        row.appendChild(word);
      });
      return row;
    };
    var copyOfMark = function (kind) {
      var copy = document.createElement('span');
      copy.className = 'travel-mark travel-mark-' + kind;
      copy.setAttribute('aria-hidden', 'true');
      copy.innerHTML = mark.innerHTML;
      return copy;
    };
    each(document.querySelectorAll('[data-photo], [data-sheet]'), function (frame) {
      var kind = frame.hasAttribute('data-photo') ? 'on-photo' : 'on-sheet';
      frame.classList.add('carries-mark');
      frame.appendChild(copyOfMark(kind));
      if (nav) frame.appendChild(drawLinks(kind));
    });

    // The mark is a link home, but the pictures' copies stand above it, so over a photograph or a drawing a click
    // reached the picture instead (Thomas, November 23, 2026: "i should be able to click on the abl icon that
    // travels"). An unseen link the mark's size stands on top of everything at the mark's place and takes the
    // pointer and the keyboard; the drawn mark itself steps out of the tab order.
    var hit = document.createElement('a');
    hit.className = 'mark-hit';
    hit.href = mark.getAttribute('href');
    hit.setAttribute('aria-label', mark.getAttribute('aria-label') || 'Home');
    document.body.appendChild(hit);
    mark.setAttribute('aria-hidden', 'true');
    mark.setAttribute('tabindex', '-1');
    hit.addEventListener('mouseenter', function () { root.classList.add('mark-hover'); });
    hit.addEventListener('mouseleave', function () { root.classList.remove('mark-hover'); });
    hit.addEventListener('focus', function () { root.classList.add('mark-hover'); });
    hit.addEventListener('blur', function () { root.classList.remove('mark-hover'); });

    // The links come back when the visitor scrolls up, drawn the way the mark is: one copy for the page
    // and one inside every picture, with the links themselves on top of everything, unseen, to take the
    // pointer and the keyboard.
    var floating = null;
    var pageLinks = null;
    if (nav) {
      pageLinks = drawLinks('');
      document.body.appendChild(pageLinks);
      floating = document.createElement('nav');
      floating.className = 'float-nav';
      floating.setAttribute('aria-label', 'Main, repeated while scrolling');
      floating.innerHTML = nav.innerHTML;
      floating.inert = true;
      document.body.appendChild(floating);
    }

    var lastY = window.pageYOffset;
    var waiting = false;
    // Whatever stands above the header (the bar of a preview build) pushes the logo down; the mark starts as
    // far down and rises with the page to its own place.
    var above = 0;
    var shifted = false;
    // The mark is placed from the logo's own box, measured here on load and whenever the header changes shape:
    // the stylesheet's reckoning from --logo-w and --head-pad holds while the logo sits at the header's top, and
    // in a window between 640 and 700 pixels wide the five links wrap to two lines, the header grows and the
    // logo, centered in it, moves down and shrinks a little, so the mark stood 20 pixels above the logo's "abl"
    // (the firm, November 23, 2026: "at some widths 'landscape architecture' drifts out of line with the 'abl'").
    // The "abl" is the first 81.6 of the logo's 232 units and starts 4 units down.
    var logo = header.querySelector('.logo img');
    var place = function () {
      if (!logo) return;
      var h = header.getBoundingClientRect();
      var l = logo.getBoundingClientRect();
      if (!l.width) return;
      root.style.setProperty('--mark-top', (l.top - h.top + l.width * 4 / 232) + 'px');
      root.style.setProperty('--mark-left', l.left + 'px');
      root.style.setProperty('--mark-w', (l.width * 81.6 / 232) + 'px');
    };
    // A word of the links, or the mark, is never cut by the side of a photograph. Each picture's own copy changes
    // the look exactly at the picture's edge. That is right where the head or the foot of a picture passes behind a
    // word, and wrong where a picture's side falls inside one: on the Work page in a window about 780 wide
    // "Contact" lay across the left picture's edge, the gap and the right picture's edge and came out in three
    // pieces, white, dark, white (Thomas, December 3, 2026: "look at the contact - it looks weird"). From a mock-up
    // of the word kept whole and dark and the word kept whole and white he chose white.
    // So, wherever a photograph's side cuts a word or the mark: if what is left of it lies in the gap between two
    // photographs standing side by side (or is a sliver of three pixels or less at its end), it stays white, and a
    // strip of the white look, with its shadow, is laid over the gap, with paper beneath the pictures to hide the
    // page's own dark copy; if more of it than that runs out onto the open
    // page, where a white letter would be lost, it is drawn as the page draws
    // it, dark on a soft white patch, and a strip of that look is laid over the part on the photograph, so that the
    // word reads in one piece beside the dark words that follow it. The strips belong to the page and are as tall
    // as the pictures beside them, so the look still changes exactly where a picture's head or foot passes.
    // A drawing counts as the page here: the links and the mark are dark over both.
    var strips = document.createElement('div');
    strips.className = 'look-strips';
    strips.setAttribute('aria-hidden', 'true');
    document.body.appendChild(strips);
    var laid = '';
    var GAP = 48;      // the widest space between two pictures that still reads as the gap between them
    var inward = function (x, way) {
      var dpr = window.devicePixelRatio || 1;
      return way > 0 ? Math.ceil(x * dpr - 0.01) / dpr : Math.floor(x * dpr + 0.01) / dpr;
    };
    var whole = function () {
      var sx = window.pageXOffset;
      var sy = window.pageYOffset;
      var photos = [];
      each(document.querySelectorAll('.carries-mark[data-photo]'), function (frame) {
        var r = frame.getBoundingClientRect();
        if (r.width >= 2 && r.height >= 2) photos.push({ l: r.left, r: r.right, t: r.top + sy, b: r.bottom + sy });
      });
      var things = [];
      if (pageLinks) each(pageLinks.children, function (word, i) {
        var r = word.getBoundingClientRect();
        if (r.width) things.push({ word: i, l: r.left, r: r.right });
      });
      var m = mark.getBoundingClientRect();
      if (m.width) things.push({ word: -1, l: m.left, r: m.right });
      var plan = [];
      things.forEach(function (thing) {
        var width = thing.r - thing.l;
        var near = photos.filter(function (p) { return p.r > thing.l - GAP && p.l < thing.r + GAP; });
        if (!near.some(function (p) { return p.r > thing.l + 1.5 && p.l < thing.r - 1.5; })) return;
        var edges = [];
        near.forEach(function (p) { edges.push(p.t, p.b); });
        edges.sort(function (a, b) { return a - b; });
        for (var k = 0; k < edges.length - 1; k += 1) {
          var y0 = edges[k];
          var y1 = edges[k + 1];
          if (y1 - y0 < 0.5) continue;
          var mid = (y0 + y1) / 2;
          var here = near.filter(function (p) { return p.t <= mid && p.b >= mid; }).sort(function (a, b) { return a.l - b.l; });
          // The parts of it over photographs in this band, joined where they touch.
          var over = [];
          here.forEach(function (p) {
            var a = Math.max(p.l, thing.l);
            var b = Math.min(p.r, thing.r);
            if (b - a <= 0) return;
            var last = over[over.length - 1];
            if (last && a <= last[1] + 0.5) last[1] = Math.max(last[1], b); else over.push([a, b]);
          });
          var covered = over.reduce(function (sum, c) { return sum + c[1] - c[0]; }, 0);
          if (covered < 1.5 || width - covered < 1.5) continue;       // not over a photograph here, or wholly over one
          // The parts of it not over photographs: in a gap between two pictures, or out on the page.
          var rest = [];
          var x = thing.l;
          over.forEach(function (c) { if (c[0] - x > 0.5) rest.push([x, c[0]]); x = c[1]; });
          if (thing.r - x > 0.5) rest.push([x, thing.r]);
          var onPage = 0;
          rest.forEach(function (piece) {
            var left = -Infinity;
            var right = Infinity;
            here.forEach(function (p) {
              if (p.r <= piece[0] + 0.5) left = Math.max(left, p.r);
              if (p.l >= piece[1] - 0.5) right = Math.min(right, p.l);
            });
            piece.gap = right - left <= GAP ? [left, right] : null;
            if (!piece.gap) onPage += piece[1] - piece[0];
          });
          if (onPage > 3) {
            // It runs out onto the page: dark, with a strip of the page's look over each part on a photograph.
            over.forEach(function (c) { plan.push({ word: thing.word, white: false, l: c[0] - 14, r: c[1] + 14, t: y0, b: y1, soft: 'both' }); });
          } else {
            // It stays white: a strip of the white look across each gap, and over a sliver at its end.
            // A strip's side that meets a picture's edge is drawn back to the screen's next whole pixel inside
            // the gap, so that no strip lies over a picture's last column of pixels. That leaves, at most, one
            // column of the screen between the picture and the strip, and what shows there differs by browser:
            // Chrome draws the picture's own white copy in it, Safari and Firefox let the page through, and the
            // page's dark copy of the word showed as a dark tick across each white letter. So under the pictures
            // ("under", below) a patch of paper the word's size covers the page's copy from two pixels inside
            // one picture to two pixels inside the next, and nothing dark is left to show.
            rest.forEach(function (piece) {
              if (piece.gap) plan.push({ word: thing.word, white: true, gap: true, l: inward(piece.gap[0], 1), r: inward(piece.gap[1], -1), t: y0, b: y1, soft: '', under: [piece.gap[0] - 2, piece.gap[1] + 2] });
              else if (piece[0] <= thing.l + 0.5) plan.push({ word: thing.word, white: true, l: piece[0] - 16, r: inward(piece[1], -1), t: y0, b: y1, soft: 'left', under: [piece[0] - 2, piece[1] + 2] });
              else plan.push({ word: thing.word, white: true, l: inward(piece[0], 1), r: piece[1] + 16, t: y0, b: y1, soft: 'right', under: [piece[0] - 2, piece[1] + 2] });
            });
          }
        }
      });
      var sign = plan.map(function (s) { return [s.word, s.white ? 1 : 0, s.gap ? 1 : 0, Math.round(s.l * 2), Math.round(s.r * 2), Math.round(s.t * 2), Math.round(s.b * 2), s.soft].join(' '); }).join('|');
      if (sign === laid) return;
      laid = sign;
      strips.textContent = '';
      plan.forEach(function (s) {
        if (s.r - s.l < 0.5) return;
        var strip = document.createElement('div');
        strip.className = 'look-strip' + (s.white ? ' is-white' : ' is-dark') + (s.gap ? ' is-gap' : '') + (s.soft ? ' fades-' + s.soft : '');
        strip.style.left = (s.l + sx) + 'px';
        strip.style.top = s.t + 'px';
        strip.style.width = (s.r - s.l) + 'px';
        strip.style.height = (s.b - s.t) + 'px';
        if (s.word < 0) {
          strip.appendChild(copyOfMark(s.white ? 'on-photo' : 'on-page'));
        } else {
          var row = drawLinks(s.white ? 'on-photo' : '');
          row.children[s.word].className = 'is-whole';
          strip.appendChild(row);
        }
        strips.appendChild(strip);
        if (!s.under) return;
        // The paper beneath a white word: above the page's own copy, beneath the pictures.
        var under = document.createElement('div');
        under.className = 'look-under';
        under.style.left = (s.under[0] + sx) + 'px';
        under.style.top = s.t + 'px';
        under.style.width = (s.under[1] - s.under[0]) + 'px';
        under.style.height = (s.b - s.t) + 'px';
        if (s.word < 0) {
          var paper = document.createElement('span');
          paper.className = 'travel-mark-paper';
          under.appendChild(paper);
        } else {
          var blank = drawLinks('');
          blank.children[s.word].className = 'is-whole';
          under.appendChild(blank);
        }
        strips.appendChild(under);
      });
    };
    var measure = function () { above = Math.max(0, header.getBoundingClientRect().top + window.pageYOffset); place(); whole(); };
    var update = function () {
      waiting = false;
      var y = window.pageYOffset;
      // Pulled down past its top, a page in Safari reports a position below zero, and the browser moves the mark
      // down with the page by itself. Counted here as well, the pull moved the mark twice: on a phone the "abl"
      // dropped away from the logo's words and lay over the page's title until the page sprang back (Thomas,
      // December 7, 2026: "the ABL does this when you scroll up too far which looks weird"). So a position
      // below zero counts as zero.
      var shift = Math.max(0, above - Math.max(0, y));
      if (shift > 0 || shifted) {
        root.style.setProperty('--mark-shift', shift + 'px');
        shifted = shift > 0;
      }
      var past = header.getBoundingClientRect().bottom < 0;
      var showNav = root.classList.contains('nav-on');
      if (!past) showNav = false;
      else if (y < lastY - 6) showNav = true;
      else if (y > lastY + 6) showNav = false;
      if (Math.abs(y - lastY) > 6) lastY = y;
      root.classList.toggle('nav-on', showNav);
      if (floating) floating.inert = !showNav;
    };
    window.addEventListener('scroll', function () {
      if (!waiting) { waiting = true; window.requestAnimationFrame(update); }
    }, { passive: true });
    window.addEventListener('resize', function () { measure(); update(); });
    window.addEventListener('load', function () { measure(); update(); });
    if (window.ResizeObserver) new ResizeObserver(function () { measure(); update(); }).observe(header);
    // The pictures move when the page's layout does: when its length changes, when the typeface arrives and the
    // links take their true widths, and when the Work page's buttons rearrange its list (below).
    if (window.ResizeObserver) new ResizeObserver(function () { whole(); }).observe(document.body);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measure(); });
    root.addEventListener('abl:layout', function () { whole(); });
    if (logo && !logo.complete) logo.addEventListener('load', function () { measure(); update(); });
    measure();
    update();
    root.classList.add('mark-ready');
  }

  // Home: fade from one photograph to the next, every six seconds (nine until November 23, 2026, when the firm asked
  // for six). Two arrows at the lower right move between them by hand and restart the count. The photographs stop
  // while the pointer rests on them; a keyboard finds a Pause button beside the arrows; and they do not move for a
  // visitor whose system asks for less motion.
  var hero = document.querySelector('[data-hero]');
  if (hero) {
    var slides = hero.querySelectorAll('.hero-slide');
    var frame = hero.querySelector('.hero-frame');
    var toggle = hero.querySelector('[data-hero-toggle]');
    var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var index = 0;
    var timer = null;
    var paused = still;

    var caption = hero.querySelector('[data-hero-caption]');
    var name = function () {
      if (!caption) return;
      var slide = slides[index];
      caption.textContent = slide.getAttribute('data-title') || '';
      caption.setAttribute('href', slide.getAttribute('data-href') || caption.getAttribute('href'));
    };
    var show = function (next) {
      slides[index].classList.remove('is-active');
      index = next % slides.length;
      slides[index].classList.add('is-active');
      // The project's name fades out, changes and fades back while the photographs cross.
      if (caption) {
        caption.classList.add('is-changing');
        window.setTimeout(function () { name(); caption.classList.remove('is-changing'); }, 500);
      }
    };
    var start = function () {
      if (timer || paused || slides.length < 2) return;
      timer = window.setInterval(function () { show(index + 1); }, 6000);
    };
    var stop = function () {
      window.clearInterval(timer);
      timer = null;
    };

    if (slides.length > 1) {
      var hovered = false;
      var step = function (by) {
        show(index + by + slides.length);
        stop();
        if (!hovered) start();
      };
      var prev = hero.querySelector('[data-hero-prev]');
      var next = hero.querySelector('[data-hero-next]');
      if (prev) prev.addEventListener('click', function () { step(-1); });
      if (next) next.addEventListener('click', function () { step(1); });
      toggle.hidden = false;
      toggle.textContent = paused ? 'Play' : 'Pause';
      toggle.addEventListener('click', function () {
        paused = !paused;
        toggle.textContent = paused ? 'Play' : 'Pause';
        if (paused) stop(); else start();
      });
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) stop(); else start();
      });
      frame.addEventListener('mouseenter', function () { hovered = true; stop(); });
      frame.addEventListener('mouseleave', function () { hovered = false; start(); });
      start();
    }
  }

  // Work: one row of buttons narrows the list. A button names a type, or a tag a project carries in data-tags
  // ("selected" for the projects the firm features); "all" would show everything.
  var grid = document.querySelector('[data-project-grid]');
  var bar = document.querySelector('[data-filters]');
  if (grid && bar) {
    var buttons = bar.querySelectorAll('[data-filter]');
    var items = grid.querySelectorAll('[data-type]');
    var matches = function (item, filter) {
      if (filter === 'all' || item.getAttribute('data-type') === filter) return true;
      var tags = (item.getAttribute('data-tags') || '').split(/\s+/);
      return tags.indexOf(filter) !== -1;
    };
    var apply = function (filter) {
      each(items, function (item) {
        var match = matches(item, filter);
        item.hidden = !match;
        if (match) item.classList.add('is-in');
      });
      each(buttons, function (button) {
        button.setAttribute('aria-pressed', String(button.getAttribute('data-filter') === filter));
      });
      // The list has rearranged itself: the mark and the links are kept whole against the pictures' new places.
      try { root.dispatchEvent(new Event('abl:layout')); } catch (e) { /* an old browser keeps the old strips */ }
    };
    // A filter is named in the address by its slug ("#historic-landscapes"), so that a visitor can link to a tab.
    var slug = function (name) { return name.toLowerCase().replace(/\s+/g, '-'); };
    var fromAddress = function () {
      var wanted = decodeURIComponent((window.location.hash || '').slice(1)).toLowerCase();
      var found = Array.prototype.filter.call(buttons, function (button) {
        return slug(button.getAttribute('data-filter')) === wanted;
      })[0];
      return found ? found.getAttribute('data-filter') : grid.getAttribute('data-default');
    };
    each(buttons, function (button) {
      button.addEventListener('click', function () {
        var filter = button.getAttribute('data-filter');
        apply(filter);
        if (window.history && window.history.replaceState) {
          window.history.replaceState(null, '', '#' + slug(filter));
        }
      });
    });
    bar.hidden = false;
    var first = fromAddress();
    each(buttons, function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-filter') === first));
    });
    each(items, function (item) {
      item.hidden = !matches(item, first);
    });
  }

  // The picture viewer. On a project page the frame of a picture is a link to the picture's largest file
  // (templates/project.js; the picture at the head of the page is not one). A click, a tap or the Enter key
  // opens the picture as large as the window allows and never larger than its file, on the page's own white,
  // with its caption beneath it, its number among the page's pictures at the upper left and Close at the upper
  // right (Thomas, December 3, 2026: "if we click on a picture, we can view it larger"; he chose white over a
  // dark surround, so that a sheet stays ink on the page). The arrows at the sides and the arrow keys move
  // between the pictures, Home and End reach the first and the last, and Esc closes, as does a click on the
  // picture or beside it. On a phone a swipe moves between the pictures, a drag down closes, and a tap hides
  // the words. The browser's Back closes the viewer and stays on the page.
  // On a computer that is all it does: a picture opens to fit the window and nothing enlarges it further, not a
  // click, the wheel or a key. The viewer did enlarge for its first hours, and Thomas found it too much ("we
  // should be able to click on it and for it to expand, but the whole zoom thing is too much"). On a touch
  // screen one gesture stays, at his word the same day: two fingers spread on an open picture enlarge it,
  // toward its file's own pixels and never past them, and two fingers brought together return it (and, from
  // there, close the viewer). On a phone an opened picture is hardly larger than it stands on the page, the
  // gesture has no button to show, and it is the one a phone's owner expects. A double tap does nothing.
  // The site's restraint holds here: the viewer fades in and out, a picture changes without sliding unless a
  // finger carries it, and for a visitor whose system asks for less motion the viewer simply appears.
  // The library is PhotoSwipe (static/assets/vendor/photoswipe/), loaded only on a project page with a picture
  // that opens. Without it, or without this script, a picture's link opens its file.
  var gallery = document.querySelector('.project');
  if (gallery && window.PhotoSwipeLightbox && window.PhotoSwipe && gallery.querySelector('a.frame[data-pswp-width]')) {
    var chevron = '<svg aria-hidden="true" class="pswp__icn" viewBox="0 0 24 24" width="30" height="30"><path d="M15 4.5 7.5 12 15 19.5"/></svg>';
    var heading = document.querySelector('.project-head h1');
    var viewer = new window.PhotoSwipeLightbox({
      gallery: gallery,
      children: 'a.frame[data-pswp-width]',
      pswpModule: window.PhotoSwipe,
      mainClass: 'abl-viewer',
      bgOpacity: 1,
      showHideAnimationType: 'fade',
      showAnimationDuration: 220,
      hideAnimationDuration: 180,
      // No enlarging but by two fingers on a touch screen (see above): a click on the open picture closes the
      // viewer, as a click beside it does, a second tap is a tap like the first, and the viewer shows no
      // button for enlarging. The wheel and the library's Z key are turned away further down. Two fingers
      // never take a picture past its own size.
      imageClickAction: 'close',
      doubleTapAction: false,
      maxZoomLevel: 1,
      zoom: false,
      closeTitle: 'Close',
      arrowPrevTitle: 'Previous picture',
      arrowNextTitle: 'Next picture',
      errorMsg: 'This picture could not be loaded.',
      closeSVG: '<span class="pswp__word">Close</span><svg aria-hidden="true" class="pswp__icn" viewBox="0 0 24 24" width="26" height="26"><path d="M6 6l12 12M18 6 6 18"/></svg>',
      arrowPrevSVG: chevron,
      arrowNextSVG: chevron,
      preloaderSVG: '<span class="pswp__word">Loading</span>',
      // The room kept clear around a picture: the bar above it, the caption beneath it and, in a window wide
      // enough to show them, the arrows at its sides. The stylesheet's heights for the bar and the caption are
      // these same numbers (".abl-viewer" in site.css); change the two together.
      paddingFn: function (size) {
        var wide = size.x >= 720;
        var low = size.y < 500;
        return { top: low ? 44 : (wide ? 56 : 52), bottom: low ? 44 : (wide ? 68 : 80), left: wide ? 76 : 0, right: wide ? 76 : 0 };
      }
    });

    // What the viewer takes from a picture's link beyond its file: the caption, and the "lift" of a drawing made
    // on gray paper, so that its paper is the white of the page here as well.
    viewer.addFilter('domItemData', function (item, link) {
      item.caption = link.getAttribute('data-caption') || '';
      item.lift = link.style.getPropertyValue('--lift').trim();
      // A picture never opens smaller than it stands on the page. The viewer shows a picture no larger than the
      // size its link states, which is its largest file's. A few files are smaller than their place on the page
      // (the second photograph of Courthouse Square is 640 pixels wide and stands 1,025 wide in a window of
      // 1,440), and opened at the file's size such a picture shrank under the click. For those the size stated
      // is the size on the page: the picture opens as it stands there, and no larger.
      var shown = link.querySelector('img');
      var onPage = shown ? shown.getBoundingClientRect().width : 0;
      if (item.w && item.h && onPage > item.w) {
        item.h = item.height = Math.round(item.h * onPage / item.w);
        item.w = item.width = Math.round(onPage);
      }
      return item;
    });
    viewer.on('slideInit', function (e) {
      if (!e.slide.data.lift) return;
      e.slide.container.classList.add('is-lifted');
      e.slide.container.style.setProperty('--lift', e.slide.data.lift);
    });
    // The wheel does nothing over an open picture: with Ctrl held, which is also how a trackpad's pinch
    // arrives, the library would enlarge it.
    viewer.on('wheel', function (e) { e.preventDefault(); });
    // "Close" is written on its button, so the button needs no tooltip saying so.
    viewer.addFilter('uiElement', function (element, data) {
      if (data.name === 'close') element.removeAttribute('title');
      return element;
    });

    viewer.on('uiRegister', function () {
      var pswp = viewer.pswp;
      // The caption, beneath the picture.
      pswp.ui.registerElement({
        name: 'caption',
        order: 30,
        isButton: false,
        appendTo: 'root',
        onInit: function (element) {
          var words = document.createElement('span');
          element.appendChild(words);
          pswp.on('change', function () {
            words.textContent = (pswp.currSlide && pswp.currSlide.data.caption) || '';
          });
        }
      });
      // For a screen reader: which picture is on show and what it shows, said as the pictures change.
      pswp.ui.registerElement({
        name: 'status',
        className: 'pswp__status visually-hidden',
        order: 31,
        isButton: false,
        appendTo: 'root',
        onInit: function (element) {
          element.setAttribute('role', 'status');
          pswp.on('change', function () {
            var count = pswp.getNumItems();
            var shows = (pswp.currSlide && pswp.currSlide.data.alt) || '';
            var place = count > 1 ? 'Picture ' + (pswp.currIndex + 1) + ' of ' + count : '';
            element.textContent = place && shows ? place + ': ' + shows : place || shows;
          });
        }
      });
    });
    viewer.on('afterInit', function () {
      var dialog = viewer.pswp.element;
      dialog.setAttribute('aria-modal', 'true');
      dialog.setAttribute('aria-label', (heading ? heading.textContent + ': ' : '') + 'pictures');
    });

    // Home and End reach the first and the last picture. The library's Z key, which would enlarge, does nothing.
    viewer.on('keydown', function (e) {
      var event = e.originalEvent;
      if (event.key === 'z' || event.key === 'Z' || event.keyCode === 90) { e.preventDefault(); return; }
      if (event.ctrlKey || event.metaKey || event.altKey || (event.key !== 'Home' && event.key !== 'End')) return;
      viewer.pswp.goTo(event.key === 'Home' ? 0 : viewer.pswp.getNumItems() - 1);
    });
    // From the moment a picture is opened until the viewer is gone, the keys that would scroll the page behind
    // it do nothing there (a space on a button still presses it). The library listens to the keyboard only once
    // the viewer has faded in, so an Esc pressed during that moment is kept and closes the viewer as it arrives.
    var whileOpen = function (event) {
      var pswp = viewer.pswp;
      if (!pswp || event.ctrlKey || event.metaKey || event.altKey) return;
      var key = event.key;
      var onButton = event.target && event.target.closest && event.target.closest('button');
      if (/^(Arrow(Up|Down|Left|Right)|Page(Up|Down)|Home|End)$/.test(key) || (key === ' ' && !onButton)) event.preventDefault();
      if (key === 'Escape' && !pswp.opener.isOpen && !pswp.isDestroying) pswp.on('openingAnimationEnd', function () { pswp.close(); });
    };
    viewer.on('destroy', function () { document.removeEventListener('keydown', whileOpen); });
    // Whether a picture was opened from the keyboard or with the pointer decides where the keyboard's focus goes
    // (below). The library judges by the place of the click, taking a click with no place for the keyboard's,
    // and Safari gives a click made with the Enter key the place of the picture's middle; the click's own kind is
    // read here instead, before the library sees the click. While the viewer is open a picture's link opens
    // nothing else: a link that kept the focus behind the viewer would answer Enter by leaving the page for its file.
    var byKeyboard = false;
    gallery.addEventListener('click', function (event) {
      if (!event.target.closest || !event.target.closest('a.frame[data-pswp-width]')) return;
      if (viewer.pswp) { event.preventDefault(); return; }
      byKeyboard = event.pointerType === '' || event.detail === 0 || (!event.clientX && !event.clientY);
    }, true);

    // The browser's Back closes the viewer and stays on the page; without this it would leave the project, and
    // on a phone Back is how an open picture is most often dismissed. Opening the viewer adds an entry to the
    // history, and closing it by any other means takes that entry away again. Where the history cannot be
    // written (some embedded windows), the viewer works without it.
    var held = false;
    var marked = function () {
      try { return !!(window.history.state && window.history.state.ablViewer); } catch (err) { return false; }
    };
    // A page reloaded while the viewer was open: the entry stays, and is an ordinary one again.
    if (marked()) { try { window.history.replaceState(null, ''); } catch (err) { /* history is optional */ } }
    viewer.on('beforeOpen', function () {
      document.addEventListener('keydown', whileOpen);
      // A picture opened from the keyboard: the focus moves into the viewer, and when the viewer closes it returns
      // to the picture's link with its ring, so that the keyboard's place on the page is kept (the library does
      // both once it knows no pointer opened the viewer). A picture opened with the pointer leaves the browser's
      // focus on its link behind the viewer, and closing with Esc would then draw the keyboard's ring around
      // that picture on the page; the link lets go of the focus. If Tab is used in the viewer after all, the
      // focus still returns to the link.
      var link = document.activeElement;
      if (byKeyboard) viewer.pswp.options.initialPointerPos = null;
      else if (link && link.matches && link.matches('.project a.frame')) link.blur();
      try { window.history.pushState({ ablViewer: true }, ''); } catch (err) { /* history is optional */ }
      held = marked();
    });
    viewer.on('close', function () {
      var back = held && marked();
      held = false;
      if (back) window.history.back();
    });
    window.addEventListener('popstate', function () {
      var pswp = viewer.pswp;
      if (!held || !pswp) return;
      held = false;
      if (pswp.opener.isOpen) pswp.destroy();
      else pswp.on('openingAnimationEnd', function () { pswp.destroy(); });
    });

    viewer.init();
  }

  // A video on a project page is its first frame and a play button until the visitor presses it. The page is
  // written with the browser's own controls, so that a video works without this script; here they are put away
  // until the video starts, and the button is drawn over the still. Nothing loads before the press.
  each(document.querySelectorAll('[data-video]'), function (frame) {
    var video = frame.querySelector('video');
    if (!video) return;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'video-play';
    button.setAttribute('aria-label', 'Play the video' + (video.getAttribute('aria-label') ? ': ' + video.getAttribute('aria-label') : ''));
    button.innerHTML = '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle cx="32" cy="32" r="30"/><path d="M26 21 44 32 26 43Z"/></svg>';
    video.controls = false;
    frame.appendChild(button);
    var started = function () {
      button.hidden = true;
      video.controls = true;
    };
    button.addEventListener('click', function () {
      started();
      var playing = video.play();
      if (playing && playing.catch) playing.catch(function () {});
      video.focus();
    });
    video.addEventListener('play', started);
    // A frame is clipped at its own edge (it carries its own copy of the mark). While its video fills the
    // screen the clip is set aside, so that no browser can cut the picture to the frame's place on the page.
    var full = function () {
      var el = document.fullscreenElement || document.webkitFullscreenElement;
      frame.classList.toggle('is-full', !!el && (el === video || frame.contains(el)));
    };
    document.addEventListener('fullscreenchange', full);
    document.addEventListener('webkitfullscreenchange', full);
  });

  // A video at the head of a project page runs by itself, silent. It must be stoppable: a small button stops and
  // starts it; it rests while it is out of view; and for a visitor whose system asks for less motion it stands
  // still on its first frame until asked. One that plays once (no "loop" on it) stays on its last picture when
  // it ends, and the button then plays it again from the beginning.
  each(document.querySelectorAll('[data-lead-video]'), function (frame) {
    var video = frame.querySelector('video');
    if (!video) return;
    var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var stopped = calm;        // by the visitor's wish, as against merely out of view
    var ended = false;         // a video that plays once has reached its last picture
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'video-pause';
    button.innerHTML = '<svg class="when-playing" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M12 9v14M20 9v14"/></svg><svg class="when-paused" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M12 9 23 16 12 23Z"/></svg>';
    var show = function () {
      button.setAttribute('aria-pressed', stopped ? 'true' : 'false');
      button.setAttribute('aria-label', stopped ? (ended ? 'Play the video again' : 'Play the video') : 'Pause the video');
    };
    var run = function () { var playing = video.play(); if (playing && playing.catch) playing.catch(function () {}); };
    // A video may be played a little faster or slower than its file runs ("speed" in the project's file; 1.1 is a
    // tenth faster). Thomas asked for the White Street video sped up "ever, ever so slightly" (December 7, 2026).
    // The player does it with the file's own frames, each shown a little sooner. A file made faster would need
    // pictures between the camera's frames, and a tenth-faster stretch made that way lost a quarter of the
    // lawn's fine detail and pulsed three times a second as the frames fell on and off the camera's own.
    var speed = parseFloat(video.getAttribute('data-speed'));
    var pace = function () { if (speed > 0 && video.playbackRate !== speed) { video.defaultPlaybackRate = speed; video.playbackRate = speed; } };
    pace();
    video.addEventListener('loadedmetadata', pace);
    video.addEventListener('play', pace);
    if (calm) { video.removeAttribute('autoplay'); video.pause(); }
    button.addEventListener('click', function () {
      stopped = !stopped;
      if (stopped) video.pause(); else { ended = false; run(); }
      show();
    });
    video.addEventListener('ended', function () { stopped = true; ended = true; show(); });
    show();
    frame.appendChild(button);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        if (stopped) return;
        if (entries[0].isIntersecting) run(); else video.pause();
      }, { threshold: 0.05 }).observe(frame);
    }
  });

  // Pictures and passages fade in as they come into view.
  var targets = document.querySelectorAll('.project-list > li, .tile-row > li, .drawing-row > li, .photo-row, .plan, .statement-text, .firm-text, .person, .part-figure');
  if ('IntersectionObserver' in window && targets.length) {
    var seen = new IntersectionObserver(function (entries) {
      each(entries, function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          seen.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    each(targets, function (el) {
      el.classList.add('reveal');
      seen.observe(el);
    });
  }
})();
