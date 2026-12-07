(function () {
  var root = document.documentElement;
  root.classList.add('js');

  // Menu mobile
  var header = document.querySelector('.site-header');
  var toggle = document.querySelector('.nav-toggle');
  if (header && toggle) {
    var setOpen = function (open) {
      header.classList.toggle('nav-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
    };
    toggle.addEventListener('click', function () {
      setOpen(!header.classList.contains('nav-open'));
    });
    header.querySelectorAll('.mobile-menu a').forEach(function (link) {
      link.addEventListener('click', function () { setOpen(false); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') setOpen(false);
    });
  }

  // En-tête plus opaque après défilement
  if (header) {
    var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 24); };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  // Année du pied de page
  document.querySelectorAll('[data-year]').forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });

  // Sujet pré-sélectionné dans le formulaire de contact (?sujet=protection)
  var subject = document.querySelector('#sujet');
  if (subject) {
    var wanted = new URLSearchParams(window.location.search).get('sujet');
    if (wanted && subject.querySelector('option[value="' + wanted + '"]')) subject.value = wanted;
  }

  // Carrousels horizontaux (boutons précédent / suivant + barre de progression)
  document.querySelectorAll('[data-carousel]').forEach(function (carousel) {
    var track = carousel.querySelector('.carousel__track');
    var prev = carousel.querySelector('[data-carousel-prev]');
    var next = carousel.querySelector('[data-carousel-next]');
    var progress = carousel.querySelector('[data-carousel-progress]');
    if (!track) return;
    var step = function () {
      var slide = track.querySelector(':scope > *');
      var gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      return slide ? slide.getBoundingClientRect().width + gap : track.clientWidth * 0.8;
    };
    var update = function () {
      var max = track.scrollWidth - track.clientWidth;
      if (prev) prev.disabled = track.scrollLeft <= 4;
      if (next) next.disabled = track.scrollLeft >= max - 4;
      if (progress) {
        var visible = track.clientWidth / track.scrollWidth;
        var ratio = max > 0 ? track.scrollLeft / max : 1;
        progress.style.width = (visible + (1 - visible) * ratio) * 100 + '%';
      }
    };
    if (prev) prev.addEventListener('click', function () { track.scrollBy({ left: -step(), behavior: 'smooth' }); });
    if (next) next.addEventListener('click', function () { track.scrollBy({ left: step(), behavior: 'smooth' }); });
    track.addEventListener('keydown', function (e) {
      if (e.target !== track) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); track.scrollBy({ left: step(), behavior: 'smooth' }); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); track.scrollBy({ left: -step(), behavior: 'smooth' }); }
    });
    track.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  });

  // Plombs des vitraux : même épaisseur en pixels que la bordure de l’arche (--lead)
  var vitraux = document.querySelectorAll('.vitrail-svg');
  if (vitraux.length) {
    var lead = parseFloat(getComputedStyle(root).getPropertyValue('--lead')) || 3;
    var fitStroke = function (svg) {
      var w = svg.clientWidth || svg.getBoundingClientRect().width;
      var vb = svg.viewBox && svg.viewBox.baseVal;
      if (w && vb && vb.width) svg.style.strokeWidth = (lead * vb.width / w).toFixed(3);
    };
    vitraux.forEach(fitStroke);
    if ('ResizeObserver' in window) {
      var ro = new ResizeObserver(function (entries) { entries.forEach(function (e) { fitStroke(e.target); }); });
      vitraux.forEach(function (svg) { ro.observe(svg); });
    }
  }

  // Apparition au défilement
  var items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    items.forEach(function (el) { el.classList.add('is-visible'); });
    return;
  }
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0.1 });
  items.forEach(function (el) { observer.observe(el); });

  // Carrousel 3D (page Création) : plaques de verre en cylindre, glisser pour tourner
  document.querySelectorAll('[data-ring3d]').forEach(function (ring) {
    var stage = ring.querySelector('.ring3d__stage');
    var items = Array.prototype.slice.call(ring.querySelectorAll('.ring3d__item'));
    var plates = items.map(function (it) { return it.querySelector('.glass'); });
    // Tranches et voile d’ombre ajoutés au chargement (décor, ignorés par les lecteurs d’écran)
    plates.forEach(function (p) {
      p.querySelector('.glass__face').insertAdjacentHTML('beforeend', '<span class="glass__dim"></span>');
      p.insertAdjacentHTML('afterbegin', '<span class="glass__edge glass__edge--l"></span><span class="glass__edge glass__edge--r"></span><span class="glass__edge glass__edge--t"></span><span class="glass__edge glass__edge--b"></span>');
    });
    ring.classList.add('is-3d');
    var n = items.length, step = 360 / n, radius = 0;
    var angle = 0, velocity = 0, dragging = false, lastX = 0, visible = true;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var render = function () {
      stage.style.transform = 'translateZ(' + (-radius) + 'px) rotateY(' + angle + 'deg)';
      // Angle de chaque plaque face au visiteur : déplace le reflet et assombrit l’arrière
      plates.forEach(function (p, i) {
        var rel = ((i * step + angle) % 360 + 540) % 360 - 180;
        p.style.setProperty('--rel', rel.toFixed(1));
        p.style.setProperty('--dim', (Math.abs(rel) / 180 * 0.45).toFixed(2));
        items[i].style.opacity = Math.abs(rel) > 100 ? 0 : 1;
      });
    };
    var layout = function () {
      var w = items[0].offsetWidth;
      radius = Math.round((w + 22) / (2 * Math.tan(Math.PI / n)));
      items.forEach(function (it, i) { it.style.transform = 'rotateY(' + (i * step) + 'deg) translateZ(' + radius + 'px)'; });
      render();
    };
    var tick = function () {
      if (!dragging && visible) {
        velocity *= 0.95;
        angle += velocity + (reduce || Math.abs(velocity) > 0.05 ? 0 : -0.08);
        render();
      }
      requestAnimationFrame(tick);
    };
    ring.addEventListener('pointerdown', function (e) {
      dragging = true; lastX = e.clientX; velocity = 0;
      ring.classList.add('is-dragging');
    });
    window.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - lastX; lastX = e.clientX;
      velocity = dx * 0.15; angle += velocity; render();
    });
    window.addEventListener('pointerup', function () { dragging = false; ring.classList.remove('is-dragging'); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }).observe(ring);
    }
    window.addEventListener('resize', layout);
    layout(); requestAnimationFrame(tick);
  });

  // Carrousel en boucle (cartes Réalisations) : copies avant et après la liste,
  // et retour discret sur les originaux quand on atteint une copie
  document.querySelectorAll('[data-loop]').forEach(function (track) {
    var section = track.closest('section');
    var originals = Array.prototype.slice.call(track.children);
    var n = originals.length;
    var mark = function (el) {
      el.setAttribute('aria-hidden', 'true');
      el.removeAttribute('tabindex');
      return el;
    };
    originals.slice().reverse().forEach(function (el) { track.insertBefore(mark(el.cloneNode(true)), track.firstChild); });
    originals.forEach(function (el) { track.appendChild(mark(el.cloneNode(true))); });
    var setWidth = function () { return track.children[2 * n].offsetLeft - track.children[n].offsetLeft; };
    var step = function () { var c = track.children[n]; return c.offsetWidth + parseFloat(getComputedStyle(track).columnGap || 20); };
    var jump = function (x) {
      track.style.scrollSnapType = 'none';
      track.scrollLeft = x;
      void track.offsetWidth;
      track.style.scrollSnapType = '';
    };
    var home = function () { jump(track.children[n].offsetLeft - track.children[0].offsetLeft); };
    var timer;
    track.addEventListener('scroll', function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        var w = setWidth(), x = track.scrollLeft;
        if (x < w * 0.5) jump(x + w);
        else if (x > w * 1.5) jump(x - w);
      }, 140);
    }, { passive: true });
    var go = function (dir) { track.scrollBy({ left: dir * step(), behavior: 'smooth' }); };
    var prev = section && section.querySelector('[data-loop-prev]');
    var next = section && section.querySelector('[data-loop-next]');
    if (prev) prev.addEventListener('click', function () { go(-1); });
    if (next) next.addEventListener('click', function () { go(1); });
    window.addEventListener('resize', home);
    home();
  });
})();
