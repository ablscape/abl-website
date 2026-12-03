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
