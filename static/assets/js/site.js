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
    if (nav) {
      document.body.appendChild(drawLinks(''));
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
    var measure = function () { above = Math.max(0, header.getBoundingClientRect().top + window.pageYOffset); place(); };
    var update = function () {
      waiting = false;
      var y = window.pageYOffset;
      var shift = Math.max(0, above - y);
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
