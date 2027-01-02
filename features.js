/* ==========================================================
   REXBAZAAR  FEATURES  (batch 1)
   - Search suggestions
   - Recently viewed
   - Quick view popup
   - Sticky Add to Cart bar (product page, phones)
   - Share product
   - Back to top
   This file only ADDS things. It does not change your existing
   code. It uses BTProducts, BTCart and BTUtil when they exist.
========================================================== */
(function () {
  'use strict';

  var P = window.BTProducts;
  var U = window.BTUtil || {
    escapeHtml: function (s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    },
    formatINR: function (n) { return '₹' + Number(n || 0); }
  };
  var esc = U.escapeHtml;
  var RECENT_KEY = 'bt_recent_v1';
  var VIEWS_KEY = 'bt_views_v1';
  var SEEN_KEY = 'bt_seen_v1';

  /* ---------- tiny helpers ---------- */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function store(get, key, value) {
    try {
      if (get) return JSON.parse(localStorage.getItem(key) || 'null');
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* storage blocked: ignore */ }
    return null;
  }

  var toastTimer = null;
  function toast(message) {
    var t = $('#ft-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'ft-toast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      document.body.appendChild(t);
    }
    t.textContent = message;
    t.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-show'); }, 2400);
  }

  function priceOf(p, pack) {
    var base = pack ? Number(pack.price) : P.fromPrice(p);
    return P.salePrice ? P.salePrice(base, p.discount) : base;
  }

  function fromPriceOf(p) {
    var packs = (P.availablePacks ? P.availablePacks(p) : p.packs) || [];
    if (!packs.length) packs = p.packs || [];
    var best = null;
    packs.forEach(function (k) {
      var v = priceOf(p, k);
      if (best === null || v < best) best = v;
    });
    return best === null ? 0 : best;
  }

  function loadProducts() {
    if (!P || !P.load) return Promise.resolve([]);
    return Promise.resolve(P.load()).then(function () { return P.getAll(); }, function () { return P.getAll ? P.getAll() : []; });
  }

  /* ==========================================================
     1. SEARCH SUGGESTIONS
  ========================================================== */

  var SEARCH_SEL = '#header-search, #drawer-search-input, .search-pill input[type="search"]';
  var box = null, boxInput = null, boxItems = [], boxIndex = -1;

  function closeBox() {
    if (box) { box.hidden = true; box.innerHTML = ''; }
    boxItems = []; boxIndex = -1; boxInput = null;
  }

  function placeBox(input) {
    var r = input.getBoundingClientRect();
    var width = Math.max(r.width, 300);
    var left = Math.min(Math.max(8, r.left), window.innerWidth - width - 8);
    box.style.left = left + 'px';
    box.style.top = (r.bottom + 6) + 'px';
    box.style.width = width + 'px';
  }

  function renderBox(input, query) {
    var q = query.trim().toLowerCase();
    if (q.length < 2) { closeBox(); return; }

    loadProducts().then(function (all) {
      if (input.value.trim().toLowerCase() !== q) return;

      var hits = all.filter(function (p) {
        var hay = (p.name + ' ' + (p.category || '') + ' ' + (p.description || '')).toLowerCase();
        return hay.indexOf(q) !== -1;
      }).sort(function (a, b) {
        var an = a.name.toLowerCase().indexOf(q) === 0 ? 0 : 1;
        var bn = b.name.toLowerCase().indexOf(q) === 0 ? 0 : 1;
        return an - bn;
      }).slice(0, 6);

      if (!box) {
        box = document.createElement('div');
        box.id = 'ft-suggest';
        box.setAttribute('role', 'listbox');
        box.addEventListener('mousedown', function (e) { e.preventDefault(); });
        document.body.appendChild(box);
      }

      var html = '';
      hits.forEach(function (p, i) {
        html += '<a class="ft-sg-item" role="option" id="ft-sg-' + i + '" href="' + P.productUrl(p) + '">' +
          '<img src="' + esc(P.imageFor(p)) + '" data-pid="' + esc(p.id) + '" alt="" width="44" height="44" loading="lazy">' +
          '<span class="ft-sg-text"><strong>' + esc(p.name) + '</strong>' +
          '<small>' + esc((P.getCategory && P.getCategory(p.category) && P.getCategory(p.category).label) || p.category || '') + '</small></span>' +
          '<span class="ft-sg-price">' + esc(U.formatINR(fromPriceOf(p))) + '</span></a>';
      });
      if (!hits.length) html += '<div class="ft-sg-empty">No product found for “' + esc(query.trim()) + '”</div>';
      html += '<a class="ft-sg-all" role="option" href="shop.html?q=' + encodeURIComponent(query.trim()) + '">See all results for “' + esc(query.trim()) + '”</a>';

      box.innerHTML = html;
      boxItems = $$('.ft-sg-item, .ft-sg-all', box);
      boxIndex = -1;
      boxInput = input;
      placeBox(input);
      box.hidden = false;
    });
  }

  var searchTimer = null;
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t.matches || !t.matches(SEARCH_SEL)) return;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () { renderBox(t, t.value); }, 150);
  });

  document.addEventListener('keydown', function (e) {
    if (!box || box.hidden || e.target !== boxInput) return;
    if (e.key === 'Escape') { closeBox(); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      boxIndex += e.key === 'ArrowDown' ? 1 : -1;
      if (boxIndex < 0) boxIndex = boxItems.length - 1;
      if (boxIndex >= boxItems.length) boxIndex = 0;
      boxItems.forEach(function (el, i) { el.classList.toggle('is-on', i === boxIndex); });
    } else if (e.key === 'Enter' && boxIndex >= 0) {
      e.preventDefault();
      window.location.href = boxItems[boxIndex].getAttribute('href');
    }
  });

  document.addEventListener('click', function (e) {
    if (box && !box.hidden && !(e.target.closest && (e.target.closest('#ft-suggest') || e.target.matches(SEARCH_SEL)))) closeBox();
  });
  window.addEventListener('resize', function () { if (box && !box.hidden && boxInput) placeBox(boxInput); });
  window.addEventListener('scroll', function () { if (box && !box.hidden) closeBox(); }, { passive: true });

  /* ==========================================================
     2. RECENTLY VIEWED
  ========================================================== */

  function recentIds() {
    var v = store(true, RECENT_KEY);
    return Array.isArray(v) ? v : [];
  }

  function currentDetailsProduct(all) {
    if (!/product-details/.test(location.pathname)) return null;
    var params = new URLSearchParams(location.search);
    var id = params.get('id');
    var slug = params.get('slug');
    var found = null;
    all.forEach(function (p) {
      if (id && String(p.id) === String(id)) found = p;
      else if (!id && slug && p.slug === slug) found = p;
    });
    return found;
  }

  function mountRecent(all) {
    var current = currentDetailsProduct(all);

    if (current) {
      var ids = recentIds().filter(function (x) { return String(x) !== String(current.id); });
      ids.unshift(String(current.id));
      store(false, RECENT_KEY, ids.slice(0, 12));
      var vc = store(true, VIEWS_KEY) || {}; vc[String(current.id)] = (Number(vc[String(current.id)]) || 0) + 1; store(false, VIEWS_KEY, vc);
    }

    var show = recentIds().filter(function (id) { return !current || String(id) !== String(current.id); });
    var items = show.map(function (id) {
      return all.filter(function (p) { return String(p.id) === String(id); })[0];
    }).filter(Boolean).slice(0, 10);

    var old = $('#ft-recent');
    if (old) old.remove();
    if (!items.length) return;
    var onHome = /(^|\/)(index\.html)?$/.test(location.pathname);
    if (!onHome && !/product-details/.test(location.pathname)) return;

    var anchor = $('#site-footer');
    if (!anchor) return;

    var sec = document.createElement('section');
    sec.id = 'ft-recent';
    sec.className = 'ft-recent';
    sec.innerHTML = '<div class="container"><h2 class="ft-recent-title">Recently viewed</h2><div class="ft-recent-row">' +
      items.map(function (p) {
        return '<a class="ft-rv-card" href="' + P.productUrl(p) + '">' +
          '<img src="' + esc(P.imageFor(p)) + '" data-pid="' + esc(p.id) + '" alt="' + esc(p.name) + '" width="160" height="120" loading="lazy">' +
          '<span class="ft-rv-name">' + esc(p.name) + '</span>' +
          '<span class="ft-rv-price">From ' + esc(U.formatINR(fromPriceOf(p))) + '</span></a>';
      }).join('') + '</div></div>';
    anchor.parentNode.insertBefore(sec, anchor);
  }

  /* ==========================================================
     3. QUICK VIEW POPUP
  ========================================================== */

  var qv = null, qvState = null, lastFocus = null;

  function qvClose() {
    if (!qv) return;
    qv.hidden = true;
    document.documentElement.classList.remove('ft-lock');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function qvRender() {
    var s = qvState, p = s.product;
    var packs = p.packs || [];
    var pack = packs.filter(function (k) { return String(k.id) === String(s.packId); })[0];
    var inStock = pack && P.packHasStock(pack);
    var price = priceOf(p, pack);

    qv.querySelector('.ft-qv-body').innerHTML =
      '<div class="ft-qv-img"><img src="' + esc(P.imageFor(p)) + '" data-pid="' + esc(p.id) + '" alt="' + esc(p.name) + '"></div>' +
      '<div class="ft-qv-info">' +
        '<h3 id="ft-qv-title">' + esc(p.name) + '</h3>' +
        '<p class="ft-qv-price">' + esc(U.formatINR(price)) + '</p>' +
        '<div class="ft-qv-label">Pack size</div>' +
        '<div class="ft-qv-packs">' + packs.map(function (k) {
          var ok = P.packHasStock(k);
          return '<button type="button" class="ft-pack' + (String(k.id) === String(s.packId) ? ' is-on' : '') + '"' +
            (ok ? '' : ' disabled') + ' data-pack="' + esc(k.id) + '">' + esc(k.label) + (ok ? '' : ' · Out') + '</button>';
        }).join('') + '</div>' +
        '<div class="ft-qv-label">Quantity</div>' +
        '<div class="ft-qty"><button type="button" data-q="-1" aria-label="Less">−</button><span>' + s.qty +
        '</span><button type="button" data-q="1" aria-label="More">+</button></div>' +
        '<div class="ft-qv-actions">' +
          '<button type="button" class="btn btn-primary ft-qv-add"' + (inStock ? '' : ' disabled') + '>' + (inStock ? 'Add to Cart' : 'Out of stock') + '</button>' +
          '<a class="btn btn-outline" href="' + P.productUrl(p) + '">View full details</a>' +
        '</div>' +
      '</div>';
  }

  function qvOpen(product, trigger) {
    if (!qv) {
      qv = document.createElement('div');
      qv.id = 'ft-qv';
      qv.hidden = true;
      qv.innerHTML = '<div class="ft-qv-backdrop"></div>' +
        '<div class="ft-qv-dialog" role="dialog" aria-modal="true" aria-labelledby="ft-qv-title">' +
        '<button type="button" class="ft-qv-close" aria-label="Close">×</button><div class="ft-qv-body"></div></div>';
      document.body.appendChild(qv);

      qv.addEventListener('click', function (e) {
        var t = e.target;
        if (t.classList.contains('ft-qv-backdrop') || t.classList.contains('ft-qv-close')) { qvClose(); return; }
        var pk = t.closest('.ft-pack');
        if (pk && !pk.disabled) { qvState.packId = pk.getAttribute('data-pack'); qvRender(); return; }
        var q = t.closest('[data-q]');
        if (q) {
          qvState.qty = Math.min(20, Math.max(1, qvState.qty + Number(q.getAttribute('data-q'))));
          qvRender(); return;
        }
        if (t.closest('.ft-qv-add')) {
          if (!window.BTCart || !window.BTCart.add) { toast('Cart is not ready yet'); return; }
          Promise.resolve(window.BTCart.add(qvState.product.id, qvState.packId, qvState.qty)).then(function (ok) {
            if (ok !== false) { toast('Added to cart'); qvClose(); }
          });
        }
      });
      document.addEventListener('keydown', function (e) {
        if (qv && !qv.hidden && e.key === 'Escape') qvClose();
      });
    }

    var first = P.firstAvailablePack ? P.firstAvailablePack(product) : (product.packs || [])[0];
    qvState = { product: product, packId: first ? first.id : (product.packs[0] && product.packs[0].id), qty: 1 };
    lastFocus = trigger || null;
    qvRender();
    qv.hidden = false;
    document.documentElement.classList.add('ft-lock');
    var c = qv.querySelector('.ft-qv-close'); if (c) c.focus();
  }

  function decorateCards() {
    if (!P || !P.getById) return;
    $$('.product-card:not(.ft-qv-ready)').forEach(function (card) {
      card.classList.add('ft-qv-ready');
      var img = $('img[data-pid]', card);
      var wrap = $('.pc-image-wrap', card);
      if (!img || !wrap) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'ft-quick';
      b.setAttribute('data-pid', img.getAttribute('data-pid'));
      b.setAttribute('aria-label', 'Quick view');
      b.innerHTML = '<span aria-hidden="true">👁</span> Quick view';
      wrap.appendChild(b);
    });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.ft-quick');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var p = P.getById(b.getAttribute('data-pid'));
    if (p) qvOpen(p, b);
  });

  /* ==========================================================
     4. STICKY ADD TO CART BAR  +  5. SHARE  (product page)
  ========================================================== */

  var stickyBuilt = false;

  function setupDetails() {
    var add = $('#pd-add');
    if (!add) return;

    if (!$('#ft-share')) {
      var anchor = $('#pd-wishlist') || add;
      var s = document.createElement('button');
      s.type = 'button';
      s.id = 'ft-share';
      s.className = 'btn btn-outline ft-share';
      s.textContent = 'Share';
      anchor.parentNode.insertBefore(s, anchor.nextSibling);
      s.addEventListener('click', function () {
        var title = (document.title || 'RexBazaar').replace(/\s*\|.*$/, '');
        var url = location.href;
        if (navigator.share) {
          navigator.share({ title: title, text: title + ' – RexBazaar', url: url }).catch(function () {});
        } else if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(function () { toast('Link copied'); }, function () { toast('Copy the link from the address bar'); });
        } else {
          toast('Copy the link from the address bar');
        }
      });
    }

    if (stickyBuilt) return;
    stickyBuilt = true;

    var bar = document.createElement('div');
    bar.id = 'ft-sticky';
    bar.hidden = true;
    bar.innerHTML = '<div class="ft-st-price"><small>Total</small><strong id="ft-st-total"></strong></div>' +
      '<button type="button" class="btn btn-primary" id="ft-st-add"></button>' +
      '<button type="button" class="btn btn-buy-now" id="ft-st-buy"></button>';
    document.body.appendChild(bar);

    function sync() {
      var a = $('#pd-add'), b = $('#pd-buy-now'), t = $('#pd-total') || $('#pd-price');
      if (!a) return;
      $('#ft-st-total').textContent = t ? t.textContent : '';
      var sa = $('#ft-st-add'), sb = $('#ft-st-buy');
      sa.textContent = a.textContent; sa.disabled = a.disabled;
      if (b) { sb.hidden = false; sb.textContent = b.textContent; sb.disabled = b.disabled; } else { sb.hidden = true; }
    }

    $('#ft-st-add').addEventListener('click', function () { var a = $('#pd-add'); if (a && !a.disabled) a.click(); });
    $('#ft-st-buy').addEventListener('click', function () { var b = $('#pd-buy-now'); if (b && !b.disabled) b.click(); });

    var visible = true;
    function place() {
      var show = !visible && window.innerWidth <= 860;
      bar.hidden = !show;
      document.documentElement.classList.toggle('ft-has-sticky', show);
    }

    function watch() {
      var a = $('#pd-add');
      if (!a) return;
      sync();
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (en) {
          visible = en[0].isIntersecting;
          place();
        }).observe(a);
      }
    }
    watch();

    var holder = $('#product-detail');
    if (holder && 'MutationObserver' in window) {
      new MutationObserver(function () { sync(); }).observe(holder, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['disabled'] });
    }
    window.addEventListener('resize', place);
  }

  /* ==========================================================
     6. BACK TO TOP
  ========================================================== */

  function setupTop() {
    var b = document.createElement('button');
    b.type = 'button';
    b.id = 'ft-top';
    b.setAttribute('aria-label', 'Back to top');
    b.innerHTML = '↑';
    b.hidden = true;
    document.body.appendChild(b);
    var shown = false, ticking = false;
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        var s = window.pageYOffset > 700;
        if (s !== shown) { shown = s; b.hidden = !s; }
        ticking = false;
      });
    }, { passive: true });
    b.addEventListener('click', function () {
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
  }




  /* ==========================================================
     MOBILE: no whole-page zoom (only product photos zoom)
  ========================================================== */

  function lockPageZoom() {
    var m = document.querySelector('meta[name="viewport"]');
    if (!m) { m = document.createElement('meta'); m.name = 'viewport'; document.head.appendChild(m); }
    m.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');
    // iOS Safari ignores user-scalable: stop the pinch gesture on the page itself
    document.addEventListener('gesturestart', function (e) {
      if (!e.target.closest || !e.target.closest('.gg-zoom')) e.preventDefault();
    }, { passive: false });
  }

  function zoomBox(src, alt) {
    var ov = document.createElement('div');
    ov.className = 'gg-zoom';
    ov.innerHTML = '<button type="button" class="gg-zoom-x" aria-label="Close">&times;</button>' +
      '<img alt="" draggable="false"><p class="gg-zoom-hint">Pinch or double-tap to zoom</p>';
    var img = ov.querySelector('img');
    img.src = src; img.alt = alt || '';
    var s = 1, x = 0, y = 0, pts = {}, d0 = 0, s0 = 1, last = 0, sx = 0, sy = 0, downOnBg = false;
    function apply() {
      var w = img.clientWidth * s, h = img.clientHeight * s;
      var mx = Math.max(0, (w - ov.clientWidth) / 2), my = Math.max(0, (h - ov.clientHeight) / 2);
      x = Math.min(mx, Math.max(-mx, x)); y = Math.min(my, Math.max(-my, y));
      img.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
    }
    function dist() { var k = Object.keys(pts); if (k.length < 2) return 0; var a = pts[k[0]], b = pts[k[1]]; return Math.hypot(a.x - b.x, a.y - b.y); }
    function close() { ov.remove(); document.body.style.overflow = ''; document.removeEventListener('keydown', esc); }
    function esc(e) { if (e.key === 'Escape') close(); }
    ov.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.gg-zoom-x')) { close(); return; }
      ov.setPointerCapture && ov.setPointerCapture(e.pointerId);
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (Object.keys(pts).length === 2) { d0 = dist(); s0 = s; }
      sx = e.clientX; sy = e.clientY; downOnBg = (e.target === ov);
      var now = Date.now();
      if (Object.keys(pts).length === 1 && now - last < 300) { s = s > 1 ? 1 : 2.5; x = y = 0; apply(); }
      last = now;
    });
    ov.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return;
      var px = pts[e.pointerId];
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (Object.keys(pts).length === 2 && d0) { s = Math.min(5, Math.max(1, s0 * dist() / d0)); apply(); }
      else if (s > 1) { x += e.clientX - px.x; y += e.clientY - px.y; apply(); }
    });
    function up(e) {
      var moved = Math.hypot(e.clientX - sx, e.clientY - sy);
      delete pts[e.pointerId]; d0 = 0;
      if (s <= 1.02) { s = 1; x = y = 0; apply(); }
      if (downOnBg && moved < 6 && s === 1) close();
    }
    ov.addEventListener('pointerup', up);
    ov.addEventListener('pointercancel', function (e) { delete pts[e.pointerId]; d0 = 0; });
    ov.addEventListener('wheel', function (e) { e.preventDefault(); s = Math.min(5, Math.max(1, s - e.deltaY * 0.003)); apply(); }, { passive: false });
    document.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    document.body.appendChild(ov);
  }

  function setupZoomPhotos() {
    document.addEventListener('click', function (e) {
      var im = e.target.closest && e.target.closest('.product-detail-main-image img');
      if (!im) return;
      if (window.matchMedia('(min-width: 901px)').matches) return;   // desktop keeps its hover zoom
      zoomBox(im.currentSrc || im.src, im.alt);
    });
  }

  /* ==========================================================
     WELCOME LOGIN (home page, first visit only)
     Mobile number OTP  +  Continue with Google.
     Not shown to logged-in users. Shown once per browser.
     (The offer popup waits until this one is closed.)
  ========================================================== */

  var WELCOME_KEY = 'gg_welcome_v1';

  function welcomeLogin() {
    var onHome = /(^|\/)(index\.html)?$/.test(location.pathname);
    if (!onHome) return;
    try { if (localStorage.getItem(WELCOME_KEY)) return; } catch (e) { return; }

    window.__ggWelcome = true;                       // offer popup waits for us
    function done() { window.__ggWelcome = false; document.dispatchEvent(new Event('gg-welcome-closed')); }

    var sb = window.supabaseClient;
    if (!sb || !sb.auth) { done(); return; }

    sb.auth.getSession().then(function (r) {
      var has = r && r.data && r.data.session;
      if (has) { try { localStorage.setItem(WELCOME_KEY, '1'); } catch (e) {} done(); return; }
      setTimeout(function () { open(); }, 1200);
    }).catch(done);

    function open() {
      try { localStorage.setItem(WELCOME_KEY, '1'); } catch (e) {}
      var phone = '';
      var timer = null;

      var ov = document.createElement('div');
      ov.className = 'gw-ov';
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      ov.setAttribute('aria-label', 'Log in or sign up');
      ov.innerHTML =
        '<div class="gw-box">' +
          '<button type="button" class="gw-x" aria-label="Close">&times;</button>' +
          '<div class="gw-body">' +
            '<h2 class="gw-title">LOG IN / SIGN UP</h2>' +
            '<p class="gw-sub">Join now for a seamless shopping experience</p>' +
            '<ul class="gw-list"><li>Easy order tracking</li><li>Save your cart and wishlist</li><li>Deals for new customers</li></ul>' +

            '<form class="gw-step gw-step-phone" novalidate>' +
              '<label class="gw-label" for="gw-phone">MOBILE NUMBER*</label>' +
              '<div class="gw-field"><span>+91</span><input id="gw-phone" type="tel" inputmode="numeric" maxlength="10" autocomplete="tel-national" placeholder="Enter 10 digit mobile number"></div>' +
              '<p class="gw-note">By continuing, I agree to the <a href="privacy-policy.html">Privacy Policy</a>.</p>' +
              '<button type="submit" class="gw-btn">GET OTP</button>' +
            '</form>' +

            '<form class="gw-step gw-step-otp" novalidate hidden>' +
              '<label class="gw-label" for="gw-otp">ENTER OTP SENT TO <b class="gw-num"></b></label>' +
              '<div class="gw-field"><input id="gw-otp" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6 digit OTP"></div>' +
              '<p class="gw-note"><button type="button" class="gw-link gw-change">Change number</button> &middot; <button type="button" class="gw-link gw-resend" disabled>Resend OTP</button></p>' +
              '<button type="submit" class="gw-btn">VERIFY &amp; CONTINUE</button>' +
            '</form>' +

            '<div class="gw-captcha" style="display:flex;justify-content:center;margin-top:10px"></div>' +
            '<p class="gw-msg" role="status" aria-live="polite"></p>' +
          '</div>' +
          '<div class="gw-or"><span>OR</span>' +
            '<button type="button" class="gw-google"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.5 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.5-4.1 7-10.2 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg> Continue with Google</button>' +
          '</div>' +
          '<div class="gw-foot">Prefer email? <a href="login.html">Login</a> &middot; <a href="register.html">Create account</a> &middot; <button type="button" class="gw-link gw-skip">Continue browsing</button></div>' +
        '</div>';

      var $ = function (s) { return ov.querySelector(s); };
      var msg = $('.gw-msg');
      function say(t, bad) { msg.textContent = t || ''; msg.className = 'gw-msg' + (bad ? ' is-bad' : ''); }

      function close() {
        clearInterval(timer);
        ov.classList.remove('is-on');
        document.removeEventListener('keydown', esck);
        setTimeout(function () { ov.remove(); done(); }, 250);
      }
      function esck(e) { if (e.key === 'Escape') close(); }

      function friendly(err) {
        var m = String((err && err.message) || '').toLowerCase();
        if (m.indexOf('provider') > -1 || m.indexOf('sms') > -1 || m.indexOf('unsupported') > -1 || m.indexOf('not enabled') > -1)
          return 'Mobile OTP is not switched on yet. Please continue with Google or use email.';
        if (m.indexOf('rate') > -1 || m.indexOf('too many') > -1 || m.indexOf('seconds') > -1) return 'Please wait a little before asking for another OTP.';
        if (m.indexOf('expired') > -1 || m.indexOf('invalid') > -1 || m.indexOf('token') > -1) return 'That OTP is wrong or expired. Please try again.';
        return (err && err.message) || 'Something went wrong. Please try again.';
      }

      function countdown() {
        var b = $('.gw-resend'), n = 30;
        b.disabled = true; b.textContent = 'Resend OTP in ' + n + 's';
        clearInterval(timer);
        timer = setInterval(function () {
          n--;
          if (n <= 0) { clearInterval(timer); b.disabled = false; b.textContent = 'Resend OTP'; }
          else b.textContent = 'Resend OTP in ' + n + 's';
        }, 1000);
      }

      var cap = null;
      (function () {
        function go() { cap = window.BTCaptcha ? window.BTCaptcha.mount($('.gw-captcha')) : null; }
        if (window.BTCaptcha) go();
        else { var sc = document.createElement('script'); sc.src = 'captcha.js'; sc.onload = go; document.head.appendChild(sc); }
      })();

      function sendOtp(btn) {
        say('');
        if (btn) btn.disabled = true;
        var need = cap && cap.enabled;
        return (need ? cap.token() : Promise.resolve('')).then(function (ct) {
          if (need && !ct) { if (btn) btn.disabled = false; say('Please complete the security check.', true); return false; }
          return sb.auth.signInWithOtp({ phone: '+91' + phone, options: { channel: 'sms', captchaToken: ct || undefined } }).then(function (r) {
            if (need) cap.reset();
            if (btn) btn.disabled = false;
            if (r.error) { say(friendly(r.error), true); return false; }
            return true;
          });
        }).catch(function (e) { if (btn) btn.disabled = false; say(friendly(e), true); return false; });
      }

      $('.gw-step-phone').addEventListener('submit', function (e) {
        e.preventDefault();
        var v = $('#gw-phone').value.replace(/\D/g, '');
        if (!/^[6-9]\d{9}$/.test(v)) { say('Enter a valid 10 digit mobile number.', true); return; }
        phone = v;
        var btn = $('.gw-step-phone .gw-btn'); btn.textContent = 'SENDING…';
        sendOtp(btn).then(function (ok) {
          btn.textContent = 'GET OTP';
          if (!ok) return;
          $('.gw-num').textContent = '+91 ' + phone;
          $('.gw-step-phone').hidden = true; $('.gw-step-otp').hidden = false;
          countdown(); $('#gw-otp').focus();
        });
      });

      $('.gw-step-otp').addEventListener('submit', function (e) {
        e.preventDefault();
        var t = $('#gw-otp').value.replace(/\D/g, '');
        if (t.length < 6) { say('Enter the 6 digit OTP.', true); return; }
        var btn = $('.gw-step-otp .gw-btn'); btn.disabled = true; btn.textContent = 'VERIFYING…'; say('');
        sb.auth.verifyOtp({ phone: '+91' + phone, token: t, type: 'sms' }).then(function (r) {
          if (r.error) { btn.disabled = false; btn.innerHTML = 'VERIFY &amp; CONTINUE'; say(friendly(r.error), true); return; }
          say('Logged in. Welcome to RexBazaar!');
          setTimeout(function () { location.reload(); }, 700);
        }).catch(function (er) { btn.disabled = false; btn.innerHTML = 'VERIFY &amp; CONTINUE'; say(friendly(er), true); });
      });

      $('.gw-change').addEventListener('click', function () {
        clearInterval(timer); say('');
        $('.gw-step-otp').hidden = true; $('.gw-step-phone').hidden = false; $('#gw-phone').focus();
      });
      $('.gw-resend').addEventListener('click', function () {
        sendOtp(null).then(function (ok) { if (ok) { say('OTP sent again.'); countdown(); } });
      });

      $('.gw-google').addEventListener('click', function () {
        var b = this; b.disabled = true; say('');
        sb.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: location.origin + '/login.html', queryParams: { prompt: 'select_account' } }
        }).then(function (r) { if (r.error) { b.disabled = false; say(friendly(r.error), true); } })
          .catch(function (er) { b.disabled = false; say(friendly(er), true); });
      });

      $('#gw-phone').addEventListener('input', function () { this.value = this.value.replace(/\D/g, ''); });
      $('#gw-otp').addEventListener('input', function () { this.value = this.value.replace(/\D/g, ''); });
      ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('.gw-x') || e.target.closest('.gw-skip')) close(); });
      document.addEventListener('keydown', esck);

      document.body.appendChild(ov);
      requestAnimationFrame(function () { ov.classList.add('is-on'); $('#gw-phone').focus(); });
    }
  }

  /* ==========================================================
     OFFER POPUP (home page): new visitors -> welcome offers,
     returning visitors -> most-viewed products
  ========================================================== */

  function offerPopup(all) {
    var onHome = /(^|\/)(index\.html)?$/.test(location.pathname);
    if (!onHome || !all || !all.length) return;
    if (window.__ggWelcome) {            // first-visit login box is open: show offers after it closes
      document.addEventListener('gg-welcome-closed', function () { offerPopup(all); }, { once: true });
      return;
    }
    var today = new Date().toISOString().slice(0, 10);
    try { if (localStorage.getItem('bt_offer_day') === today) return; } catch (e) {}

    var seen = store(true, SEEN_KEY);
    var views = store(true, VIEWS_KEY) || {};
    var returning = !!seen;
    store(false, SEEN_KEY, 1);

    function byId(id) { return all.filter(function (p) { return String(p.id) === String(id); })[0]; }
    var items = [], title, kicker, text;

    if (returning) {
      items = Object.keys(views).sort(function (a, b) { return views[b] - views[a]; })
        .map(byId).filter(Boolean).slice(0, 3);
    }
    if (returning && items.length) {
      kicker = 'PICKED FOR YOU'; title = 'Welcome back';
      text = 'Products you looked at most. Grab them before they are gone.';
    } else {
      items = all.filter(function (p) { return Number(p.discount) > 0 && (!P.productStockStatus || P.productStockStatus(p) !== 'out_of_stock'); })
        .sort(function (a, b) { return b.discount - a.discount; }).slice(0, 3);
      if (!items.length) items = all.slice(0, 3);
      kicker = 'WELCOME OFFER'; title = 'New Customer Deals';
      text = 'Fashion, footwear, groceries and more from trusted sellers at special prices. Cash on Delivery available.';
    }
    if (!items.length) return;

    var rows = items.map(function (p) {
      var pack = (P.firstAvailablePack && P.firstAvailablePack(p)) || (p.packs || [])[0] || {};
      var mrp = Number(pack.price) || 0;
      var sale = priceOf(p, pack);
      var off = Number(p.discount) > 0 ? '<span class="ft-op-off">' + Math.round(p.discount) + '% off</span>' : '';
      var old = sale < mrp ? '<s>' + esc(U.formatINR(mrp)) + '</s>' : '';
      return '<div class="ft-op-item">' +
        '<a href="' + P.productUrl(p) + '"><img src="' + esc(P.imageFor(p)) + '" alt="' + esc(p.name) + '" width="80" height="80" loading="lazy"></a>' +
        '<div class="ft-op-info"><a class="ft-op-name" href="' + P.productUrl(p) + '">' + esc(p.name) + '</a>' +
        '<span class="ft-op-pack">' + esc(pack.label || '') + '</span>' +
        '<div class="ft-op-row"><b>' + esc(U.formatINR(sale)) + '</b>' + old + off +
        '<button type="button" class="ft-op-add" data-id="' + esc(p.id) + '" data-pack="' + esc(pack.id || '') + '">ADD</button></div></div></div>';
    }).join('');

    var ov = document.createElement('div');
    ov.className = 'ft-op';
    ov.setAttribute('role', 'dialog');
    ov.setAttribute('aria-modal', 'true');
    ov.setAttribute('aria-label', title);
    ov.innerHTML = '<div class="ft-op-box">' +
      '<button type="button" class="ft-op-x" aria-label="Close">&times;</button>' +
      '<div class="ft-op-kick">' + kicker + '</div><h2 class="ft-op-title">' + title + '</h2>' +
      '<p class="ft-op-text">' + text + '</p><div class="ft-op-list">' + rows + '</div>' +
      '<a class="ft-op-all" href="shop.html">EXPLORE ALL</a></div>';

    function close() { ov.classList.remove('is-on'); setTimeout(function () { ov.remove(); }, 250); document.removeEventListener('keydown', esck); }
    function esck(e) { if (e.key === 'Escape') close(); }

    ov.addEventListener('click', function (e) {
      if (e.target === ov || e.target.closest('.ft-op-x')) return close();
      var b = e.target.closest('.ft-op-add');
      if (!b) return;
      if (!window.BTCart || !window.BTCart.add) { toast('Cart is not ready yet'); return; }
      b.disabled = true;
      Promise.resolve(window.BTCart.add(b.getAttribute('data-id'), b.getAttribute('data-pack'), 1)).then(function (ok) {
        b.disabled = false;
        if (ok !== false) { b.textContent = 'ADDED'; b.classList.add('is-done'); toast('Added to cart'); }
      });
    });

    setTimeout(function () {
      try { localStorage.setItem('bt_offer_day', today); } catch (e) {}
      document.body.appendChild(ov);
      document.addEventListener('keydown', esck);
      requestAnimationFrame(function () { ov.classList.add('is-on'); });
    }, 1500);
  }

  /* ==========================================================
     START
  ========================================================== */


  /* ------------------------------------------------------------
     FOOTER: make sure the legal pages are linked on every page
  ------------------------------------------------------------ */
  /* Desktop menu icon + pages drawer (all pages) */
  function siteMenuDrawer() {
    if (document.getElementById('rb-menu-style')) return;
    var st = document.createElement('style');
    st.id = 'rb-menu-style';
    st.textContent = '    .rb-mbtn{display:none;align-items:center;justify-content:center;width:42px;height:42px;border:1px solid rgba(0,0,0,.18);border-radius:10px;background:#fff;color:#111;cursor:pointer;padding:0;margin-right:10px;flex:0 0 auto}    .rb-mbtn:hover{background:#f3f3f3}    .rb-mbtn.rb-float{position:fixed;top:14px;left:14px;z-index:900;box-shadow:0 2px 8px rgba(0,0,0,.15)}    @media (min-width:901px){.rb-mbtn{display:inline-flex}}    .rb-dback{position:fixed;inset:0;background:rgba(0,0,0,.45);opacity:0;visibility:hidden;transition:.2s;z-index:1000}    .rb-drawer{position:fixed;top:0;left:0;bottom:0;width:300px;max-width:85vw;background:#fff;z-index:1001;transform:translateX(-100%);transition:transform .25s;overflow-y:auto;box-shadow:4px 0 20px rgba(0,0,0,.2);padding:16px 14px 30px}    .rb-open .rb-dback{opacity:1;visibility:visible}    .rb-open .rb-drawer{transform:none}    .rb-drawer .rb-dh{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}    .rb-drawer .rb-dh b{font-size:1.2rem}    .rb-drawer .rb-x{border:0;background:#f1f1f1;border-radius:8px;width:36px;height:36px;font-size:20px;cursor:pointer}    .rb-drawer h4{margin:16px 8px 6px;font-size:.75rem;letter-spacing:.08em;text-transform:uppercase;color:#777}    .rb-drawer a{display:block;padding:11px 12px;border-radius:8px;color:#111;text-decoration:none;font-weight:500}    .rb-drawer a:hover{background:#f1f1f1}.rb-prof{display:flex;align-items:center;gap:12px;padding:12px;margin:4px 0 6px;border-radius:12px;background:#f6f6f6}.rb-av{width:46px;height:46px;border-radius:50%;background:#111;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:1.1rem;flex:0 0 auto;overflow:hidden}.rb-av img{width:100%;height:100%;object-fit:cover}.rb-pn{min-width:0}.rb-pn b{display:block;font-size:.98rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.rb-pn small{color:#666;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.rb-so{display:block;width:100%;margin-top:14px;padding:11px;border:1px solid #ddd;border-radius:8px;background:#fff;font:inherit;font-weight:600;cursor:pointer}  ';
    document.head.appendChild(st);
    // Menu icon (opens a drawer listing all pages) - shown on desktop like the mobile menu icon
    (function () {
      function build() {
        if (document.getElementById('rb-drawer')) return;
        var main = [['Home','index.html'],['Shop','shop.html'],['Products','products.html'],['Services','services.html'],['About','about.html'],['Contact','contact.html'],['FAQs','faq.html']];
        var legal = [['Terms & Conditions','terms-and-conditions.html'],['Privacy Policy','privacy-policy.html'],['Cancellation & Refund','refund-policy.html'],['Shipping Policy','shipping-policy.html']];
        var acct = [['My account','account.html'],['My orders','orders.html'],['Wishlist','wishlist.html'],['Cart','cart.html']];
        function list(t, a) { return '<h4>' + t + '</h4>' + a.map(function (l) { return '<a href="' + l[1] + '">' + l[0].replace(/&/g, '&amp;') + '</a>'; }).join(''); }
        var wrap = document.createElement('div');
        wrap.id = 'rb-drawer';
        wrap.innerHTML = '<div class="rb-dback"></div><aside class="rb-drawer" aria-label="Site menu"><div class="rb-dh"><b>RexBazaar</b><button class="rb-x" type="button" aria-label="Close menu">&times;</button></div>' +
          '<div class="rb-prof" id="rb-prof"><span class="rb-av"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg></span><span class="rb-pn"><b>Welcome</b><small>Sign in to your account</small></span></div>' +
          list('Pages', main) + list('Policies', legal) + list('Account', acct) + '<div id="rb-auth"><a href="login.html">Sign in</a><a href="register.html">Create account</a></div></aside>';
        document.body.appendChild(wrap);
        function close() { wrap.classList.remove('rb-open'); }
        wrap.querySelector('.rb-dback').addEventListener('click', close);
        wrap.querySelector('.rb-x').addEventListener('click', close);
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
        var btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'rb-mbtn'; btn.setAttribute('aria-label', 'Open menu');
        btn.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M3 12h18M3 18h18"/></svg>';
        btn.addEventListener('click', function () { wrap.classList.add('rb-open'); });
        try {
          var sb = window.supabaseClient;
          if (sb && sb.auth) sb.auth.getSession().then(function (r) {
            var u = r && r.data && r.data.session && r.data.session.user;
            if (!u) return;
            var md = u.user_metadata || {};
            var name = md.full_name || md.name || (u.email ? u.email.split('@')[0] : 'My account');
            var pic = md.avatar_url || md.picture || '';
            var av = pic ? '<img alt="" src="' + String(pic).replace(/"/g, '&quot;') + '">' : String(name).charAt(0).toUpperCase();
            var p = document.getElementById('rb-prof');
            var esc = function (s) { return String(s).replace(/[&<>"']/g, function (m) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]; }); };
            if (p) p.innerHTML = '<span class="rb-av">' + av + '</span><span class="rb-pn"><b>' + esc(name) + '</b><small>' + esc(u.email || u.phone || '') + '</small></span>';
            var a = document.getElementById('rb-auth');
            if (a) {
              a.innerHTML = '<button type="button" class="rb-so">Sign out</button>';
              a.querySelector('.rb-so').addEventListener('click', function () {
                sb.auth.signOut().then(function () { location.href = 'index.html'; });
              });
            }
          }).catch(function () {});
        } catch (e) {}
        var row = document.querySelector('#site-header .nav-row-inner');
        if (row) { row.insertBefore(btn, row.firstChild); } else { btn.className += ' rb-float'; document.body.appendChild(btn); }
      }
      var tries = 0;
      (function wait() {
        if (document.querySelector('#site-header .nav-row-inner') || ++tries > 20) build(); else setTimeout(wait, 150);
      })();
    })();
  }

  /* Checkout page: modern layout (CSS file + title/stepper) */
  function checkoutUI() {
    if (!document.body || document.body.getAttribute('data-page') !== 'checkout') return;
    if (!document.getElementById('co-ui-css')) {
      var l = document.createElement('link');
      l.id = 'co-ui-css'; l.rel = 'stylesheet'; l.href = 'checkout-ui.css';
      document.head.appendChild(l);
    }
    var tries = 0;
    (function wait() {
      var body = document.querySelector('main .page-body');
      if (!body) { if (++tries < 40) setTimeout(wait, 150); return; }
      if (!document.getElementById('co-head')) {
        var h = document.createElement('div');
        h.id = 'co-head';
        h.innerHTML =
          '<div class="co-head"><a class="co-back" href="cart.html" aria-label="Back to cart">&larr;</a>' +
          '<a class="co-logo" href="index.html"><svg width="34" height="34" viewBox="0 0 24 24" fill="#F36B21"><path d="M5 8h14l-1.2 12.2a1.5 1.5 0 01-1.5 1.3H7.7a1.5 1.5 0 01-1.5-1.3z"/><path d="M8.5 8V6.5a3.5 3.5 0 017 0V8" fill="none" stroke="#F36B21" stroke-width="1.8" stroke-linecap="round"/></svg><span>REX<b>BAZAAR</b></span></a></div>' +
          '<h1 class="co-title">Checkout</h1>' +
          '<div class="co-steps" aria-label="Checkout steps">' +
            '<div class="co-step on"><i>1</i>Information</div><span class="co-line"></span>' +
            '<div class="co-step"><i>2</i>Shipping</div><span class="co-line"></span>' +
            '<div class="co-step"><i>3</i>Payment</div>' +
          '</div>';
        body.insertBefore(h, body.firstChild);
      }
      // item count badge on the order summary heading
      function decorate(li) {
        if (li.getAttribute('data-co')) return;
        var sp = li.querySelectorAll(':scope > span');
        if (sp.length < 2) return;
        li.setAttribute('data-co', '1');
        var txt = sp[0].textContent, price = sp[1].textContent;
        var m = txt.match(/^(.*?)\s*\(([^)]*)\)\s*\u00d7\s*(\d+)\s*$/);
        var name = m ? m[1] : txt, pack = m ? m[2] : '', qty = m ? m[3] : '';
        var img = '';
        try {
          var P = window.BTProducts, list = (P && P.getAll && P.getAll()) || [];
          for (var i = 0; i < list.length; i++) {
            if (String(list[i].name).trim() === name.trim()) { img = P.imageFor(list[i]); break; }
          }
        } catch (e) {}
        function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
        li.innerHTML =
          '<div class="co-img">' + (img ? '<img src="' + esc(img) + '" alt="' + esc(name) + '">' : '\uD83D\uDECD\uFE0F') + '</div>' +
          '<div class="co-info"><b>' + esc(name) + '</b>' + (pack ? '<small>' + esc(pack) + '</small>' : '') + (qty ? '<small>Quantity: ' + esc(qty) + '</small>' : '') + '</div>' +
          '<strong>' + esc(price) + '</strong>';
      }
      function badge() {
        var s = document.getElementById('checkout-summary');
        if (!s) return;
        s.querySelectorAll('.summary-list li').forEach(decorate);
        var h2 = s.querySelector('h2');
        var n = s.querySelectorAll('.summary-list li').length;
        if (h2 && n && !h2.querySelector('.co-count')) {
          var b = document.createElement('span'); b.className = 'co-count'; b.textContent = '(' + n + ')';
          h2.appendChild(b);
        }
      }
      var s = document.getElementById('checkout-summary');
      if (s && window.MutationObserver) {
        new MutationObserver(badge).observe(s, { childList: true });
      }
      badge();
    })();
  }

  /* Home page: "Shop by Category" cards - Nighties / Fancy Items (replaces the old Shirts / Pants / New Arrivals block) */
  function homeSlider(anchor) {
    if (document.getElementById('rb-hs')) return;
    if (!document.getElementById('rb-hs-font')) {
      var fl = document.createElement('link'); fl.id = 'rb-hs-font'; fl.rel = 'stylesheet';
      fl.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Playfair+Display:wght@700&display=swap';
      document.head.appendChild(fl);
    }
    if (!document.getElementById('rb-hs-style')) {
      var st = document.createElement('style'); st.id = 'rb-hs-style';
      st.textContent =
        '#rb-hs{background:#fff;padding:56px 16px 70px;font-family:Inter,system-ui,sans-serif;color:#1c2333;text-align:center}' +
        '#rb-hs .hs-pill{display:inline-flex;align-items:center;gap:8px;background:#f3f4f7;border-radius:999px;padding:8px 18px;font-size:.85rem;font-weight:600;color:#111}' +
        '#rb-hs .hs-pill:before{content:"";width:8px;height:8px;border-radius:50%;background:#7b7f8c}' +
        '#rb-hs h2{margin:18px 0 12px;font-family:"Playfair Display",Georgia,serif;font-weight:700;font-size:clamp(2rem,5vw,3rem);line-height:1.15;background:linear-gradient(90deg,#0b0f1a 55%,#9aa0ae);-webkit-background-clip:text;background-clip:text;color:transparent;display:inline-block}' +
        '#rb-hs .hs-sub{max-width:620px;margin:0 auto 38px;color:#5f6b82;font-size:1.05rem;line-height:1.6}' +
        '#rb-hs .hs-grid{display:flex;justify-content:center;gap:28px;flex-wrap:wrap;max-width:1100px;margin:0 auto}' +
        '#rb-hs .hs-card{position:relative;flex:1 1 320px;max-width:340px;text-decoration:none;color:inherit;border-radius:28px;overflow:hidden;background:#fff;box-shadow:0 18px 40px rgba(15,23,42,.14);transition:transform .3s,box-shadow .3s;display:block}' +
        '#rb-hs .hs-card:hover{transform:translateY(-6px);box-shadow:0 24px 50px rgba(15,23,42,.2)}' +
        '#rb-hs .hs-img{position:relative;height:300px;background-size:cover;background-position:center;display:grid;place-content:center}' +
        '#rb-hs .hs-img svg{width:58%;max-width:190px;height:auto;filter:drop-shadow(0 12px 16px rgba(0,0,0,.25))}' +
        '#rb-hs .hs-img:after{content:"";position:absolute;inset:auto 0 0 0;height:45%;background:linear-gradient(to top,rgba(20,24,40,.55),transparent)}' +
        '#rb-hs .hs-chip{position:absolute;z-index:2;left:22px;top:22px;padding:11px 20px;border-radius:14px;background:rgba(255,255,255,.22);border:1px solid rgba(255,255,255,.45);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);color:#fff;font-weight:700;font-size:1rem}' +
        '#rb-hs .hs-go{position:absolute;z-index:2;right:22px;bottom:34px;width:52px;height:52px;border-radius:50%;background:rgba(255,255,255,.28);border:1px solid rgba(255,255,255,.5);color:#fff;font-size:22px;display:grid;place-content:center;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}' +
        '#rb-hs .hs-info{position:relative;z-index:3;margin:-26px 18px 18px;background:#fbfcfe;border-radius:22px;padding:26px 16px 24px;box-shadow:0 -6px 20px rgba(15,23,42,.06)}' +
        '#rb-hs .hs-info b{display:block;font-size:1.5rem;font-weight:700;color:#1c2333}' +
        '#rb-hs .hs-info span{display:block;margin-top:6px;color:#6b7690;font-size:.92rem}' +
        '@media(max-width:700px){#rb-hs{padding:40px 14px 50px}#rb-hs .hs-card{max-width:100%}#rb-hs .hs-img{height:240px}}';
      document.head.appendChild(st);
    }
    var nightie = '<svg viewBox="0 0 200 260" aria-hidden="true"><path d="M70 10q30 16 60 0l8 40q-6 14-6 30l22 150q-56 28-112 0L64 80q0-16-6-30z" fill="#fff4f8" stroke="#f3b6cc" stroke-width="3"/><path d="M70 10q-8 22-6 42M130 10q8 22 6 42" fill="none" stroke="#f3b6cc" stroke-width="3"/><path d="M62 160q38 22 76 0M56 200q44 24 88 0" fill="none" stroke="#e98fb0" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round"/><path d="M84 52q16 18 32 0" fill="none" stroke="#e98fb0" stroke-width="3"/><circle cx="100" cy="78" r="6" fill="#e98fb0"/></svg>';
    var fancy = '<svg viewBox="0 0 220 240" aria-hidden="true"><circle cx="82" cy="130" r="62" fill="none" stroke="#ffd66b" stroke-width="12"/><circle cx="82" cy="130" r="62" fill="none" stroke="#fff3c4" stroke-width="3" stroke-dasharray="3 12" stroke-linecap="round"/><circle cx="132" cy="142" r="52" fill="none" stroke="#f08ad0" stroke-width="12"/><circle cx="132" cy="142" r="52" fill="none" stroke="#ffe1f4" stroke-width="3" stroke-dasharray="3 10" stroke-linecap="round"/><path d="M96 20l14 22-14 14-14-14z" fill="#ffd66b" stroke="#fff3c4" stroke-width="3"/><path d="M168 38l10 16-10 10-10-10z" fill="#f08ad0" stroke="#ffe1f4" stroke-width="3"/><path d="M40 40l6 10-6 6-6-6z" fill="#fff3c4"/></svg>';
    // To use real photos, add cat-nighties.jpg and cat-fancy.jpg to the site folder (same level as index.html)
    var cards = [
      { name: 'Nighties', sub: 'Soft, comfy night wear', bg: 'linear-gradient(145deg,#e0518a,#8e1a4a)', art: nightie, photo: 'cat-nighties.jpg', href: 'products.html?q=nighty' },
      { name: 'Fancy Items', sub: 'Bangles, accessories & more', bg: 'linear-gradient(145deg,#8a4fc4,#3d1a6b)', art: fancy, photo: 'cat-fancy.jpg', href: 'products.html?q=fancy' }
    ];
    var sec = document.createElement('section');
    sec.id = 'rb-hs'; sec.setAttribute('aria-label', 'Shop by category');
    sec.innerHTML =
      '<span class="hs-pill">Discover Collections</span><br><h2>Shop by Category</h2>' +
      '<p class="hs-sub">Explore our carefully curated collections designed for every aspect of your lifestyle</p>' +
      '<div class="hs-grid">' + cards.map(function (c, i) {
        return '<a class="hs-card" href="' + c.href + '"><div class="hs-img" data-i="' + i + '" style="background-image:' + c.bg + '">' + c.art +
          '<span class="hs-chip">' + c.name + '</span><span class="hs-go" aria-hidden="true">&rarr;</span></div>' +
          '<div class="hs-info"><b>' + c.name + '</b><span>' + c.sub + '</span></div></a>';
      }).join('') + '</div>';
    anchor.parentNode.insertBefore(sec, anchor);
    // use real photos automatically if they exist
    cards.forEach(function (c, i) {
      var im = new Image();
      im.onload = function () {
        var box = sec.querySelector('.hs-img[data-i="' + i + '"]');
        if (box) { box.style.backgroundImage = 'url(' + c.photo + ')'; var s = box.querySelector('svg'); if (s) s.style.display = 'none'; }
      };
      im.src = c.photo;
    });
  }

  /* Home page: remove the category strip (Tees/Shoes/...), the promo banners (Today's offers / Wholesale)
     and the "Shop by Category" collection section */
  function hideHomeBanners() {
    if (!/(^|\/)(index\.html)?$/.test(location.pathname)) return;
    function txt(el) { return (el.textContent || '').replace(/\s+/g, ' ').toUpperCase(); }
    // smallest element that contains ALL the given words
    function common(words) {
      var all = document.body.querySelectorAll('section, div, ul, nav, article, main');
      var best = null, bestLen = 1e9;
      for (var i = 0; i < all.length; i++) {
        var el = all[i];
        if (el.closest('header, footer, #site-header, #site-footer, #rb-drawer')) continue;
        var t = txt(el), ok = true;
        for (var w = 0; w < words.length; w++) { if (t.indexOf(words[w]) === -1) { ok = false; break; } }
        if (ok && t.length < bestLen) { best = el; bestLen = t.length; }
      }
      return best;
    }
    function hide(el, force) {
      if (!el) return;
      var main = document.getElementById('main') || document.querySelector('main');
      if (el === document.body || el === main) return;
      // climb while the parent holds only this block
      while (el.parentElement && el.parentElement !== main && el.parentElement !== document.body && el.parentElement.children.length === 1) el = el.parentElement;
      // if inside a <section> that has no hero heading, hide the whole section
      var sec = el.closest('section');
      if (sec && sec !== main && (force || !sec.querySelector('h1'))) el = sec;
      if ((!force && el.querySelector('h1')) || el.querySelector('#site-header')) return;
      if (el.getAttribute('data-hidden-banner')) return;
      el.setAttribute('data-hidden-banner', '1');
      el.style.setProperty('display', 'none', 'important');
    }
    function run() {
      hide(common(['TEES', 'SHOES', 'ELECTRONICS']));
      hide(common(['EXPLORE CATEGORIES', 'VIEW ALL']));
      hide(common(["TODAY'S OFFERS", 'SHOP ALL OFFERS']));
      hide(common(['MASALA', 'CHILLI POWDER', 'ORGANICS', 'MANGO PICKLES', 'PEANUTS']), true);
      hide(common(["TODAY'S OFFERS", 'WHOLESALE']));
      var cat = common(['SHOP BY CATEGORY']);
      if (cat) {
        var main2 = document.getElementById('main') || document.querySelector('main');
        var anchor = cat;
        while (anchor.parentElement && anchor.parentElement !== main2 && anchor.parentElement !== document.body && anchor.parentElement.children.length === 1) anchor = anchor.parentElement;
        var s2 = anchor.closest('section');
        if (s2 && s2 !== main2 && !s2.querySelector('h1')) anchor = s2;
        var old = document.getElementById('rb-hs'); if (old) old.remove();
        hide(cat);
      }
      var reels = document.querySelectorAll('.reel-offers, .reel-bulk');
      for (var i = 0; i < reels.length; i++) hide(reels[i]);
    }
    run();
    var n = 0, t = setInterval(function () { run(); if (++n > 40) clearInterval(t); }, 400);
  }

  /* Header category chips -> their own pages */
  function categoryChipLinks() {
    var map = { 'peanuts': 'peanuts.html', 'mango pickles': 'mango-pickles.html', 'red chilli': 'red-chilli.html', 'rice': 'rice.html' };
    function fix() {
      var links = document.querySelectorAll('#site-header a, #site-footer a, #rb-drawer a');
      for (var i = 0; i < links.length; i++) {
        var key = (links[i].textContent || '').trim().toLowerCase();
        if (map[key]) links[i].setAttribute('href', map[key]);
      }
    }
    fix();
    var n = 0, t = setInterval(function () { fix(); if (++n > 20) clearInterval(t); }, 400);
  }

  /* Home hero: replace the 4 category tiles (Peanuts / Mango Pickles / Red Chilli / Rice) with new items.
     Edit the names, links and colours in TILES below. Optional photos: hero-nighties.jpg, hero-fancy.jpg, hero-kitchen.jpg, hero-daily.jpg */
  function heroTiles() {
    if (!/(^|\/)(index\.html)?$/.test(location.pathname)) return;
    var TILES = [
      { name: 'Nighties', href: 'products.html?q=nighty', photo: 'hero-nighties.jpg', bg: 'linear-gradient(145deg,#e0518a,#8e1a4a)',
        art: '<svg viewBox="0 0 200 260"><path d="M70 10q30 16 60 0l8 40q-6 14-6 30l22 150q-56 28-112 0L64 80q0-16-6-30z" fill="#fff4f8" stroke="#f3b6cc" stroke-width="4"/><path d="M62 160q38 22 76 0M56 200q44 24 88 0" fill="none" stroke="#e98fb0" stroke-width="4" stroke-dasharray="2 8" stroke-linecap="round"/></svg>' },
      { name: 'Fancy Items', href: 'products.html?q=fancy', photo: 'hero-fancy.jpg', bg: 'linear-gradient(145deg,#8a4fc4,#3d1a6b)',
        art: '<svg viewBox="0 0 220 240"><circle cx="82" cy="130" r="62" fill="none" stroke="#ffd66b" stroke-width="14"/><circle cx="132" cy="142" r="52" fill="none" stroke="#f08ad0" stroke-width="14"/><path d="M96 20l14 22-14 14-14-14z" fill="#ffd66b"/></svg>' },
      { name: 'T-Shirts', href: 'products.html?q=shirt', photo: 'hero-tshirts.jpg', remote: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=700&q=75', bg: 'linear-gradient(145deg,#3b6fd1,#14306b)',
        art: '<svg viewBox="0 0 200 200"><path d="M70 28l-48 26 18 36 22-10v96h76V80l22 10 18-36-48-26q-10 14-30 14t-30-14z" fill="#fff" stroke="#c7d6f5" stroke-width="5" stroke-linejoin="round"/></svg>' },
      { name: 'Sneakers', href: 'products.html?q=sneaker', photo: 'hero-sneakers.jpg', remote: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=700&q=75', bg: 'linear-gradient(145deg,#d8433a,#6e120d)',
        art: '<svg viewBox="0 0 220 150"><path d="M10 100q0-10 10-12l40-10q16-4 22-20l8-18 30 18q16 10 36 14l36 8q14 4 14 18v14H10z" fill="#fff" stroke="#f5c6c2" stroke-width="5" stroke-linejoin="round"/><path d="M10 118h206" stroke="#f5c6c2" stroke-width="10" stroke-linecap="round"/><path d="M96 50l18 12M110 40l18 12" stroke="#f5c6c2" stroke-width="5" stroke-linecap="round"/></svg>' }
    ];
    if (!document.getElementById('rb-tile-style')) {
      var st = document.createElement('style'); st.id = 'rb-tile-style';
      st.textContent = 'a.rb-tile{position:relative!important;background-size:cover!important;background-position:center!important;overflow:hidden;display:block;text-decoration:none}' +
        'a.rb-tile .rbt-art{position:absolute;inset:12px 0 40px 0;display:grid;place-items:center}' +
        'a.rb-tile .rbt-art svg{height:100%;width:auto;max-width:70%;filter:drop-shadow(0 6px 8px rgba(0,0,0,.3))}' +
        'a.rb-tile .rbt-label{z-index:2;position:absolute;left:0;right:0;bottom:14px;text-align:center;color:#fff;font-weight:800;font-size:1.15rem;text-shadow:0 2px 8px rgba(0,0,0,.45)}' +
        'a.rb-tile:after{content:"";position:absolute;inset:auto 0 0 0;height:50%;background:linear-gradient(to top,rgba(0,0,0,.45),transparent);pointer-events:none}';
      document.head.appendChild(st);
    }
    var names = ['peanuts', 'mango pickles', 'red chilli', 'rice'];
    function visible(el) { return el.offsetWidth > 0 && el.offsetHeight > 0; }
    function run() {
      var main = document.getElementById('main') || document.querySelector('main') || document.body;
      var as = main.querySelectorAll('a'), tiles = [];
      for (var i = 0; i < as.length; i++) {
        var a = as[i];
        if (a.closest('#site-header, #site-footer, #rb-drawer, #rb-hs') || a.classList.contains('rb-tile') || !visible(a)) continue;
        var t = (a.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
        if (names.indexOf(t) !== -1 && a.offsetWidth > 120 && a.offsetHeight > 70) tiles.push(a);
      }
      if (tiles.length < 4) return false;
      for (var k = 0; k < 4; k++) {
        var d = TILES[k], a2 = tiles[k];
        a2.classList.add('rb-tile');
        a2.setAttribute('href', d.href);
        a2.style.setProperty('background-image', d.bg, 'important');
        a2.innerHTML = '<span class="rbt-art">' + d.art + '</span><span class="rbt-label">' + d.name + '</span>';
        (function (el, ph, rm) {
          function use(src) { el.style.setProperty('background-image', 'url(' + src + ')', 'important'); var ar = el.querySelector('.rbt-art'); if (ar) ar.style.display = 'none'; }
          var im = new Image();
          im.onload = function () { use(ph); };
          im.onerror = function () {
            if (!rm) return;
            var i2 = new Image(); i2.onload = function () { use(rm); }; i2.src = rm;
          };
          im.src = ph;
        })(a2, d.photo, d.remote);
      }
      return true;
    }
    // poll quickly so the old tiles are replaced as early as possible
    var n = 0, t = setInterval(function () {
      if (run()) { window.__rbTilesDone = true; clearInterval(t); return; }
      if (++n > 100) {
        clearInterval(t); window.__rbTilesDone = true;
        // could not find the tiles: make sure nothing stays hidden by the early-hide CSS in style.css
        var rs = document.createElement('style');
        rs.textContent = '#main a[href*="category=peanut"],#main a[href*="category=mango"],#main a[href*="category=red"],#main a[href*="category=rice"]{visibility:visible!important}';
        document.head.appendChild(rs);
      }
    }, 100);
  }

  /* Avoid the "unstyled flash": style.css hides the page until the theme files are loaded (see snippet in style.css) */
  function revealPage() {
    var root = document.documentElement, t0 = Date.now(), done = false;
    function sheetsReady() {
      var need = ['market-ui.css', 'features.css'];
      for (var i = 0; i < need.length; i++) {
        var l = document.querySelector('link[href*="' + need[i] + '"]');
        if (l && !l.sheet) return false;      // present but still loading
      }
      return true;
    }
    function reveal() {
      if (done) return; done = true;
      root.classList.add('rb-ready');
    }
    (function wait() {
      var onHome = /(^|\/)(index\.html)?$/.test(location.pathname);
      var tilesOk = !onHome || window.__rbTilesDone || Date.now() - t0 > 1800;
      if ((sheetsReady() && tilesOk) || Date.now() - t0 > 2600) { reveal(); return; }
      setTimeout(wait, 60);
    })();
  }

  function legalFooterLinks() {
    var wanted = [
      ['terms-and-conditions.html', 'Terms and conditions'],
      ['shipping-policy.html', 'Shipping policy'],
      ['refund-policy.html', 'Refund and return policy'],
      ['privacy-policy.html', 'Privacy policy']
    ];

    function add() {
      var foot = document.querySelector('.site-footer');
      if (!foot) return false;
      var ref = foot.querySelector('a[href="privacy-policy.html"]') ||
                foot.querySelector('a[href="contact.html"]');
      var list = ref && ref.closest ? ref.closest('ul') : null;
      if (!list) return false;
      wanted.forEach(function (w) {
        if (foot.querySelector('a[href="' + w[0] + '"]')) return;
        var li = document.createElement('li');
        var a = document.createElement('a');
        a.href = w[0];
        a.textContent = w[1];
        li.appendChild(a);
        list.appendChild(li);
      });
      return true;
    }

    if (add() || !('MutationObserver' in window)) return;
    var obs = new MutationObserver(function () {
      if (add()) obs.disconnect();
    });
    obs.observe(document.body, { childList: true, subtree: true });
    setTimeout(function () { obs.disconnect(); }, 15000);
  }

  /* header + drawer search: stay on Products page when searching there; Shop/other pages keep default (shop.html) */
  function searchToProducts() {
    if (!/products\.html|\/products\/?$/.test(location.pathname)) return;
    document.addEventListener('submit', function (e) {
      var f = e.target;
      if (!f || !f.matches || !f.matches('.search-pill, .drawer-search, #site-header form[role="search"]')) return;
      var i = f.querySelector('input[name="q"]');
      var q = i ? i.value.trim() : '';
      e.preventDefault();
      e.stopImmediatePropagation();
      location.href = 'products.html' + (q ? '?q=' + encodeURIComponent(q) : '');
    }, true);
  }

  /* footer: new content + new phone number on all pages */
  function footerFix() {
    var n = 0;
    (function run() {
      var f = document.getElementById('site-footer');
      if (f && f.textContent.length > 50) {
        var w = document.createTreeWalker(f, NodeFilter.SHOW_TEXT), t, list = [];
        while ((t = w.nextNode())) list.push(t);
        list.forEach(function (t) {
          var v = t.nodeValue;
          if (/Peanuts, Mango Pickles, Red Chilli\s*&\s*Rice/i.test(v)) v = "India's marketplace for nighties, fancy items, T-shirts & sneakers.";
          v = v.replace(/Brit\.?\s*Tuna/gi, 'RexBazaar').replace(/9082844086|\+?91[\s-]?9082844086|90828\s?44086/g, '7603830513');
          if (v !== t.nodeValue) t.nodeValue = v;
        });
        var map = { 'peanuts': ['Nighties', 'products.html?q=nighty'], 'mango pickles': ['Fancy Items', 'products.html?q=fancy'], 'red chilli': ['T-Shirts', 'products.html?q=shirt'], 'rice': ['Sneakers', 'products.html?q=sneaker'] };
        f.querySelectorAll('a').forEach(function (a) {
          var k = a.textContent.trim().toLowerCase();
          if (map[k]) { a.textContent = map[k][0]; a.setAttribute('href', map[k][1]); }
          var h = a.getAttribute('href') || '';
          if (/9082844086/.test(h)) a.setAttribute('href', h.replace(/9082844086/g, '7603830513'));
        });
      }
      if (++n < 40) setTimeout(run, 400);
    })();
  }

  /* home background: dresses + fancy items photo slideshow (local bg-1..6.jpg override remote) */
  function bgFancy() {
    var b = document.body;
    var home = (b && b.getAttribute('data-page') === 'home') || /\/(index\.html)?$/.test(location.pathname);
    if (!home) return;
    var st = document.createElement('style');
    st.textContent = '.bg-slides:not(.rb-bg){display:none!important}' +
      '.rb-bg{position:fixed;inset:0;z-index:-1;background:#1a0f24}' +
      '.rb-bg .s{position:absolute;inset:0;opacity:0;transition:opacity 1.2s ease;background-size:cover;background-position:center;background-color:#1a0f24}' +
      '.rb-bg .s.on{opacity:1}' +
      '.rb-bg::after{content:"";position:absolute;inset:0;background:rgba(10,8,16,.55)}';
    document.head.appendChild(st);
    var slides = [
      { l: 'bg-1.jpg', r: 'https://images.unsplash.com/photo-1550951195-2cbd9ca5e0d5?auto=format&fit=crop&w=1600&q=70' },
      { l: 'bg-2.jpg', r: 'https://images.unsplash.com/photo-1586878340506-af074f2ee999?auto=format&fit=crop&w=1600&q=70' },
      { l: 'bg-3.jpg', r: 'https://images.unsplash.com/photo-1756027843099-9aa45b538762?auto=format&fit=crop&w=1600&q=70' },
      { l: 'bg-4.jpg', r: 'https://images.unsplash.com/photo-1762342345465-d021b8491309?auto=format&fit=crop&w=1600&q=70' },
      { l: 'bg-5.jpg', r: 'https://images.unsplash.com/photo-1749928439074-be9238bf1bee?auto=format&fit=crop&w=1600&q=70' },
      { l: 'bg-6.jpg', r: 'https://images.unsplash.com/photo-1640183297213-863406155597?auto=format&fit=crop&w=1600&q=70' }
    ];
    var box = document.createElement('div'); box.className = 'bg-slides rb-bg'; box.setAttribute('aria-hidden', 'true');
    var els = [];
    slides.forEach(function (x) {
      var d = document.createElement('div'); d.className = 's'; box.appendChild(d);
      var try1 = new Image();
      try1.onload = function () { d.style.backgroundImage = 'url(' + x.l + ')'; d.setAttribute('data-ok', '1'); };
      try1.onerror = function () {
        var m = new Image();
        m.onload = function () { d.style.backgroundImage = 'url(' + x.r + ')'; d.setAttribute('data-ok', '1'); };
        m.src = x.r;
      };
      try1.src = x.l;
      els.push(d);
    });
    b.insertBefore(box, b.firstChild);
    var k = -1;
    function next() {
      for (var j = 1; j <= els.length; j++) {
        var n = (k + j) % els.length;
        if (els[n].getAttribute('data-ok')) {
          if (k >= 0) els[k].classList.remove('on');
          k = n; els[k].classList.add('on'); return;
        }
      }
    }
    setTimeout(next, 300);
    setInterval(next, 3500);
  }

  /* ---------- Product highlights + size (product details page) ---------- */
  var HL_CACHE = {};
  function productHighlights() {
    if (document.body.getAttribute('data-page') !== 'product-details') return;
    var host = document.getElementById('product-detail');
    if (!host) return;
    var anchor = host.querySelector('#rb-acc') || host.querySelector('.product-detail-description') ||
                 host.querySelector('.product-highlights');
    if (!anchor) return;
    if (document.getElementById('rb-hl')) return;

    var qs = new URLSearchParams(location.search);
    var id = qs.get('id');
    if (!id && qs.get('slug') && window.BTProducts && BTProducts.getBySlug) {
      var bp = BTProducts.getBySlug(qs.get('slug'));
      if (bp) id = bp.id;
    }
    if (!id || !window.supabaseClient) return;

    function esc(s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }

    function render(list) {
      if (document.getElementById('rb-hl')) return;
      var a = host.querySelector('#rb-acc') || host.querySelector('.product-detail-description') ||
              host.querySelector('.product-highlights');
      if (!a || !list || !list.length) return;

      var sizeItem = null, rest = [];
      list.forEach(function (it) {
        if (!it || !it.label || !it.value) return;
        if (!sizeItem && /^size$/i.test(String(it.label).trim())) sizeItem = it;
        else rest.push(it);
      });

      if (!document.getElementById('rb-hl-css')) {
        var st = document.createElement('style');
        st.id = 'rb-hl-css';
        st.textContent =
          '#rb-hl{margin:22px 0;padding:20px;border-radius:18px;border:1px solid rgba(127,127,127,.28);background:rgba(127,127,127,.07)}' +
          '#rb-hl h2{margin:0 0 14px;font-size:1.15rem;letter-spacing:.2px}' +
          '.rb-size{margin-bottom:18px;padding-bottom:16px;border-bottom:1px solid rgba(127,127,127,.25)}' +
          '.rb-size-t{font-size:.82rem;opacity:.7;margin-bottom:8px;text-transform:uppercase;letter-spacing:.8px}' +
          '.rb-chips{display:flex;flex-wrap:wrap;gap:8px}' +
          '.rb-chip{min-width:46px;text-align:center;padding:8px 16px;border-radius:999px;border:1.5px solid currentColor;font-weight:700;font-size:.92rem;line-height:1}' +
          '.rb-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 28px}' +
          '.rb-row{padding:12px 0;border-bottom:1px solid rgba(127,127,127,.22)}' +
          '.rb-row small{display:block;font-size:.8rem;opacity:.65;margin-bottom:3px}' +
          '.rb-row b{display:block;font-size:.97rem;font-weight:600;word-break:break-word}' +
          '@media(max-width:560px){#rb-hl{padding:16px}.rb-grid{grid-template-columns:1fr 1fr;gap:0 16px}}';
        document.head.appendChild(st);
      }

      var html = '<h2>Size &amp; specifications</h2>';
      if (sizeItem) {
        var sizes = String(sizeItem.value).split(/[,/|]+/).map(function (s) { return s.trim(); }).filter(Boolean);
        html += '<div class="rb-size"><div class="rb-size-t">Size</div><div class="rb-chips">' +
          sizes.map(function (s) { return '<span class="rb-chip">' + esc(s) + '</span>'; }).join('') +
          '</div></div>';
      }
      if (rest.length) {
        html += '<div class="rb-grid">' + rest.map(function (it) {
          return '<div class="rb-row"><small>' + esc(it.label) + '</small><b>' + esc(it.value) + '</b></div>';
        }).join('') + '</div>';
      }
      var box = document.createElement('section');
      box.id = 'rb-hl';
      box.innerHTML = html;
      if (a.id === 'rb-acc') a.insertBefore(box, a.firstChild);
      else a.parentNode.insertBefore(box, a);
      if (window.RB_LAYOUT) window.RB_LAYOUT();
    }

    if (HL_CACHE[id] !== undefined) { render(HL_CACHE[id]); return; }
    HL_CACHE[id] = [];
    window.supabaseClient.from('products').select('highlights').eq('id', id).maybeSingle()
      .then(function (r) {
        var list = (r && r.data && Array.isArray(r.data.highlights)) ? r.data.highlights : [];
        HL_CACHE[id] = list;
        render(list);
      })
      .catch(function () {});
  }

  /* ---------- Colour options (product details page) ---------- */
  var COL_CACHE = {}, COL_SEL = {};
  function productColors() {
    if (document.body.getAttribute('data-page') !== 'product-details') return;
    var host = document.getElementById('product-detail');
    if (!host || document.getElementById('rb-colors')) return;
    var anchor = host.querySelector('.product-detail-actions') ||
                 host.querySelector('.product-detail-total') ||
                 host.querySelector('.product-detail-price');
    if (!anchor) return;

    var qs = new URLSearchParams(location.search);
    var id = qs.get('id');
    if (!id && qs.get('slug') && window.BTProducts && BTProducts.getBySlug) {
      var bp = BTProducts.getBySlug(qs.get('slug'));
      if (bp) id = bp.id;
    }
    if (!id || !window.supabaseClient) return;

    function esc(s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }

    function pick(c, box) {
      COL_SEL[id] = c.name;
      box.querySelector('.rb-col-name').textContent = c.name;
      box.querySelectorAll('.rb-sw').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-name') === c.name);
      });
      var img = document.getElementById('pd-image');
      if (img && c.image_url) { img.removeAttribute('srcset'); img.src = c.image_url; }
      var wa = document.getElementById('pd-whatsapp');
      if (wa && wa.href) {
        try {
          var u = new URL(wa.href), t = u.searchParams.get('text') || '';
          t = t.replace(/\s*\|?\s*Colou?r: .*$/, '') + ' | Color: ' + c.name;
          u.searchParams.set('text', t);
          wa.href = u.toString();
        } catch (e) {}
      }
      window.RB_SELECTED_COLOR = c.name;
    }

    function render(list) {
      if (document.getElementById('rb-colors') || !list || !list.length) return;
      var a = host.querySelector('.product-detail-actions') ||
              host.querySelector('.product-detail-total') ||
              host.querySelector('.product-detail-price');
      if (!a) return;

      if (!document.getElementById('rb-col-css')) {
        var st = document.createElement('style');
        st.id = 'rb-col-css';
        st.textContent =
          '#rb-colors{margin:16px 0}' +
          '#rb-colors .rb-col-h{font-size:.95rem;margin-bottom:10px}' +
          '#rb-colors .rb-col-h b{font-weight:700}' +
          '.rb-sws{display:flex;flex-wrap:wrap;gap:10px}' +
          '.rb-sw{width:64px;padding:3px;border-radius:12px;border:1.5px solid rgba(127,127,127,.4);background:transparent;cursor:pointer;color:inherit;font:inherit;transition:transform .15s,border-color .15s}' +
          '.rb-sw:hover{transform:translateY(-2px)}' +
          '.rb-sw.on{border-color:currentColor;box-shadow:0 0 0 2px currentColor}' +
          '.rb-sw img{display:block;width:100%;height:74px;object-fit:cover;border-radius:9px}' +
          '.rb-sw .dot{display:block;width:100%;height:74px;border-radius:9px}' +
          '.rb-sw small{display:block;margin-top:4px;font-size:.72rem;text-align:center;opacity:.85;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}';
        document.head.appendChild(st);
      }

      var box = document.createElement('div');
      box.id = 'rb-colors';
      box.innerHTML =
        '<div class="rb-col-h">Selected Color: <b class="rb-col-name"></b></div>' +
        '<div class="rb-sws">' + list.map(function (c) {
          return '<button type="button" class="rb-sw" data-name="' + esc(c.name) + '" title="' + esc(c.name) + '">' +
            (c.image_url ? '<img alt="' + esc(c.name) + '" src="' + esc(c.image_url) + '">'
                         : '<span class="dot" style="background:' + esc(c.hex || '#ccc') + '"></span>') +
            '<small>' + esc(c.name) + '</small></button>';
        }).join('') + '</div>';
      a.parentNode.insertBefore(box, a);

      var first = list[0];
      if (COL_SEL[id]) {
        first = list.filter(function (c) { return c.name === COL_SEL[id]; })[0] || list[0];
      }
      box.querySelector('.rb-col-name').textContent = first.name;
      box.querySelectorAll('.rb-sw').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-name') === first.name);
        b.addEventListener('click', function () {
          var c = list.filter(function (x) { return x.name === b.getAttribute('data-name'); })[0];
          if (c) pick(c, box);
        });
      });
      window.RB_SELECTED_COLOR = first.name;
      if (COL_SEL[id]) pick(first, box);
    }

    if (COL_CACHE[id] !== undefined) { render(COL_CACHE[id]); return; }
    COL_CACHE[id] = [];
    window.supabaseClient.from('products').select('colors').eq('id', id).maybeSingle()
      .then(function (r) {
        var list = (r && r.data && Array.isArray(r.data.colors)) ? r.data.colors.filter(function (c) { return c && c.name; }) : [];
        COL_CACHE[id] = list;
        render(list);
      })
      .catch(function () {});
  }

  /* ---------- Hide all WhatsApp order / chat buttons on every page ---------- */
  function hideProductWhatsapp() {
    if (document.getElementById('rb-nowa')) return;
    var st = document.createElement('style');
    st.id = 'rb-nowa';
    st.textContent = '#pd-whatsapp,.product-detail-whatsapp,.btn-whatsapp,.drawer-wa,.wa-float,a[data-whatsapp],a[href*="wa.me"].btn,a[href*="api.whatsapp.com"].btn{display:none!important}';
    document.head.appendChild(st);
  }

  /* ---------- Product page layout: sticky details, accordions, sticky cart bar ---------- */
  var RB_BAR_OBS = null, RB_BAR_EL = null;
  function productLayout() {
    if (document.body.getAttribute('data-page') !== 'product-details') return;
    var host = document.getElementById('product-detail');
    var content = host && host.querySelector('.product-detail-content');
    if (!content) return;

    if (!document.getElementById('rb-pd-css')) {
      var st = document.createElement('style');
      st.id = 'rb-pd-css';
      st.textContent =
        'body[data-page="product-details"] .product-detail-short{display:none!important}' +
        'body[data-page="product-details"] .product-detail-title{font-size:clamp(1.5rem,2.4vw,2.1rem);line-height:1.2;letter-spacing:.2px;margin:6px 0 10px}' +
        'body[data-page="product-details"] #pd-price{font-size:1.7rem;font-weight:700}' +
        'body[data-page="product-details"] .product-detail-actions{display:grid!important;grid-template-columns:1fr!important;gap:10px!important;margin-top:14px}' +
        'body[data-page="product-details"] .product-detail-actions>*{width:100%!important;min-height:48px;border-radius:4px!important;text-transform:uppercase;letter-spacing:.1em;font-weight:600;font-size:.86rem;display:flex;align-items:center;justify-content:center;gap:8px;box-sizing:border-box}' +
        'body[data-page="product-details"] #pd-add,body[data-page="product-details"] #pd-buy-now,body[data-page="product-details"] #pd-wishlist{background:#1a1a1a!important;color:#fff!important;border:1px solid #1a1a1a!important}' +
        'body[data-page="product-details"] #pd-add{order:1}body[data-page="product-details"] #pd-wishlist{order:2}body[data-page="product-details"] #pd-buy-now{order:3}' +
        'body[data-page="product-details"] .product-detail-actions>*:not(#pd-add):not(#pd-buy-now):not(#pd-wishlist){order:4;background:transparent!important;color:inherit!important;border:1px solid rgba(127,127,127,.5)!important}' +
        '#rb-acc{margin-top:22px;border-top:1px solid rgba(127,127,127,.3)}' +
        '.rb-ac{border-bottom:1px solid rgba(127,127,127,.3)}' +
        '.rb-ac>summary{list-style:none;cursor:pointer;display:flex;justify-content:space-between;align-items:center;padding:16px 2px;font-weight:600;letter-spacing:.3px}' +
        '.rb-ac>summary::-webkit-details-marker{display:none}' +
        '.rb-ac>summary::after{content:"+";font-size:1.4rem;font-weight:300;line-height:1}' +
        '.rb-ac[open]>summary::after{content:"\\2212"}' +
        '.rb-ac-b{padding:0 2px 18px;line-height:1.7}' +
        '.rb-ac-b p{margin:0 0 10px}' +
        '.rb-ac-b #rb-hl{margin:0;padding:0;border:0;background:none;border-radius:0}' +
        '.rb-ac-b #rb-hl h2{display:none}' +
        '.rb-ac-b .product-highlight-grid{margin-top:0}' +
        '#rb-bar{position:fixed;left:50%;bottom:14px;transform:translate(-50%,140%);width:min(680px,calc(100% - 24px));display:flex;align-items:center;gap:12px;padding:10px 14px;background:#fff;color:#111;border-radius:10px;box-shadow:0 6px 28px rgba(0,0,0,.22);z-index:900;transition:transform .25s}' +
        '#rb-bar.on{transform:translate(-50%,0)}' +
        '#rb-bar img{width:44px;height:56px;object-fit:cover;border-radius:6px;flex:none}' +
        '#rb-bar .t{flex:1;min-width:0}#rb-bar .t b{display:block;font-size:.92rem;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
        '#rb-bar .t small{display:block;font-size:.78rem;opacity:.7;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
        '#rb-bar button{flex:none;background:#1a1a1a;color:#fff;border:0;border-radius:4px;padding:14px 22px;font-weight:600;letter-spacing:.1em;font-size:.82rem;cursor:pointer;text-transform:uppercase}' +
        '.rb-rel-h{justify-content:center!important;text-align:center}.rb-rel-h .btn{display:none!important}.rb-rel-h .section-title{text-align:center;width:100%}' +
        '@media(min-width:900px){' +
          'body[data-page="product-details"] .product-detail-grid{display:grid!important;grid-template-columns:minmax(0,1.08fr) minmax(0,1fr)!important;gap:44px!important;align-items:start!important}' +
          'body[data-page="product-details"] .product-detail-media{position:sticky;top:var(--rb-top,96px);align-self:start}' +
        '}' +
        '@media(max-width:899px){#rb-bar{bottom:0;left:0;transform:translate(0,140%);width:100%;border-radius:12px 12px 0 0}#rb-bar.on{transform:translate(0,0)}}';
      document.head.appendChild(st);
    }

    /* sticky offset = bottom of the fixed/sticky site header */
    (function () {
      var bottom = 0;
      var els = document.querySelectorAll('#site-header, #site-header *, body > header, body > nav');
      for (var i = 0; i < els.length; i++) {
        var cs = getComputedStyle(els[i]);
        if (cs.position === 'fixed' || cs.position === 'sticky') {
          var r = els[i].getBoundingClientRect();
          if (r.top <= 2 && r.height > 20 && r.bottom > bottom && r.bottom < 400) bottom = r.bottom;
        }
      }
      document.documentElement.style.setProperty('--rb-top', (bottom ? Math.round(bottom) + 16 : 96) + 'px');
    })();

    /* accordions */
    function mk(title, open) {
      var d = document.createElement('details');
      d.className = 'rb-ac'; if (open) d.open = true;
      var s = document.createElement('summary'); s.textContent = title;
      var b = document.createElement('div'); b.className = 'rb-ac-b';
      d.appendChild(s); d.appendChild(b);
      return d;
    }
    var acc = document.getElementById('rb-acc');
    if (!acc) {
      var desc = content.querySelector('.product-detail-description');
      if (!desc) return;
      acc = document.createElement('div');
      acc.id = 'rb-acc';

      var dsec = mk('Description', true);
      var db = dsec.querySelector('.rb-ac-b');
      Array.prototype.slice.call(desc.children).forEach(function (c) {
        if (c.tagName !== 'H2') db.appendChild(c);
      });
      var nxt = desc.nextElementSibling;
      while (nxt && nxt.classList.contains('product-info-row')) {
        var n2 = nxt.nextElementSibling; db.appendChild(nxt); nxt = n2;
      }
      acc.appendChild(dsec);
      desc.remove();

      var hl = content.querySelector('.product-highlights');
      if (hl) {
        var hsec = mk('Product Highlights', false);
        Array.prototype.slice.call(hl.children).forEach(function (c) {
          if (c.tagName !== 'H2') hsec.querySelector('.rb-ac-b').appendChild(c);
        });
        acc.appendChild(hsec);
        hl.remove();
      }

      var rsec = mk('Exchange / Return', false);
      rsec.querySelector('.rb-ac-b').innerHTML =
        '<p>You can request a return or exchange within <b>7 days of delivery</b> if the item is damaged, defective or not what you ordered.</p>' +
        '<p><a href="refund-policy.html">Read our Refund &amp; Returns policy</a></p>';
      acc.appendChild(rsec);

      var csec = mk('Contact Us', false);
      csec.querySelector('.rb-ac-b').innerHTML =
        '<p>Phone: <a href="tel:+917603830513">7603830513</a></p>' +
        '<p>Email: <a href="mailto:rexbazaarofficial@gmail.com">rexbazaarofficial@gmail.com</a></p>';
      acc.appendChild(csec);

      content.appendChild(acc);
    }

    /* size & specifications box into its own accordion */
    var box = document.getElementById('rb-hl');
    if (box && !box.closest('.rb-ac')) {
      var ssec = mk('Size & Specifications', true);
      ssec.querySelector('.rb-ac-b').appendChild(box);
      acc.insertBefore(ssec, acc.firstChild);
    }

    /* related products heading */
    var rel = document.getElementById('related-grid');
    var head = rel && rel.previousElementSibling;
    if (head && head.classList.contains('section-head') && !head.classList.contains('rb-rel-h')) {
      head.classList.add('rb-rel-h');
      var ht = head.querySelector('.section-title');
      if (ht) ht.textContent = 'Customers who bought this also bought';
    }

    /* sticky add-to-cart bar */
    var add = document.getElementById('pd-add');
    var bar = document.getElementById('rb-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'rb-bar';
      bar.innerHTML = '<img alt="" src=""><div class="t"><b></b><small></small></div><button type="button">Add to cart</button>';
      bar.querySelector('button').addEventListener('click', function () {
        var a = document.getElementById('pd-add'); if (a) a.click();
      });
      document.body.appendChild(bar);
    }
    function fillBar() {
      var im = document.getElementById('pd-image'), h1 = host.querySelector('.product-detail-title');
      if (im) bar.querySelector('img').src = im.getAttribute('src') || '';
      if (h1) bar.querySelector('b').textContent = h1.textContent;
      var bits = [];
      var pk = host.querySelector('.pack-option input:checked');
      if (pk && pk.closest('label')) bits.push(pk.closest('label').textContent.replace(/\s+/g, ' ').split('₹')[0].trim());
      if (window.RB_SELECTED_COLOR) bits.push(window.RB_SELECTED_COLOR);
      bar.querySelector('small').textContent = bits.join(' – ');
    }
    if (add && RB_BAR_EL !== add) {
      if (RB_BAR_OBS) RB_BAR_OBS.disconnect();
      RB_BAR_EL = add;
      if ('IntersectionObserver' in window) {
        RB_BAR_OBS = new IntersectionObserver(function (es) {
          var e = es[0];
          var past = !e.isIntersecting && e.boundingClientRect.top < 0;
          if (past) fillBar();
          bar.classList.toggle('on', past);
        });
        RB_BAR_OBS.observe(add);
      }
    }
  }

  /* ---------- Product page: clean boutique style ---------- */
  function productStyle() {
    if (document.body.getAttribute('data-page') !== 'product-details') return;
    if (document.getElementById('rb-pd-style')) return;
    var lk = document.createElement('link');
    lk.rel = 'stylesheet';
    lk.href = 'https://fonts.googleapis.com/css2?family=Trirong:wght@400;500&display=swap';
    document.head.appendChild(lk);
    var P = 'body[data-page=product-details] ';
    var css = [
      P + '{background:#fff!important;background-image:none!important}',
      P + '#main,' + P + '#main .container,' + P + '#product-detail,' + P + '.product-detail-grid,' + P + '.product-detail-media,' + P + '.product-detail-content{background:#fff!important;border:0!important;box-shadow:none!important;border-radius:0!important}',
      P + '.product-detail-media{padding:0!important}',
      P + '.product-detail-main-image,' + P + '.product-detail-main-image img{border-radius:0!important;border:0!important;box-shadow:none!important;background:#f4f2f7}',
      P + '.product-detail-badge{left:auto!important;right:12px!important;top:12px!important;background:#1a1a1a!important;color:#fff!important;border-radius:2px!important;font-size:.72rem!important;letter-spacing:.3px;padding:5px 10px!important}',
      P + '.product-detail-thumbnail{border-radius:0!important}',
      P + '.product-detail-content{border-top:1px solid #e3e3e3!important;padding-top:26px!important}',
      P + '.product-detail-category{display:none!important}',
      P + '.product-detail-title{font-family:Trirong,Georgia,serif!important;font-weight:400!important;font-size:clamp(1.8rem,3vw,2.6rem)!important;line-height:1.25!important;letter-spacing:.5px;color:#222!important;margin:0 0 14px!important}',
      P + '.product-detail-price{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;margin:6px 0 14px}',
      P + '#pd-price{font-size:1.55rem!important;font-weight:400!important;color:#222!important}',
      P + '#pd-mrp{font-size:1.55rem!important;color:#555!important;text-decoration:line-through}',
      P + '.product-detail-discount{background:none!important;color:#2a8a3a!important;padding:0!important;font-weight:600;font-size:.95rem}',
      P + '#pd-stock{background:none!important;padding:0!important;border-radius:0!important;color:#d9931c!important;font-weight:500}',
      P + '.product-pack-section h3,' + P + '.product-qty-section h3{font-size:.95rem!important;font-weight:400!important;color:#444!important;text-transform:none!important;letter-spacing:0!important;margin:0 0 8px!important}',
      P + '.pack-options{display:flex;flex-wrap:wrap;gap:10px}',
      P + '.pack-option{border:1px solid #1a1a1a!important;border-radius:3px!important;background:#fff!important;box-shadow:none!important;color:#1a1a1a!important;padding:8px 16px!important;min-width:0!important}',
      P + '.pack-option *{color:inherit!important;background:none!important}',
      P + '.pack-option:has(input:checked),' + P + '.pack-option.active,' + P + '.pack-option.selected{background:#1a1a1a!important;color:#fff!important}',
      P + '.qty-control{border:1px solid #b9b9b9!important;border-radius:2px!important;background:#fff!important;box-shadow:none!important}',
      P + '.qty-control button,' + P + '.qty-control input{background:transparent!important;border:0!important;color:#222!important}',
      P + '.product-detail-total{background:none!important;border:0!important;border-top:1px solid #e3e3e3!important;border-radius:0!important;padding:14px 0 0!important}',
      P + '.product-detail-total strong{color:#222!important}',
      P + '.product-detail-actions>*{border-radius:0!important}',
      P + '#rb-colors .rb-col-h{font-size:.95rem;color:#444}',
      P + '#rb-colors .rb-sw{width:42px;padding:2px;border-radius:50%}',
      P + '#rb-colors .rb-sw img,' + P + '#rb-colors .rb-sw .dot{height:36px;width:36px;border-radius:50%}',
      P + '#rb-colors .rb-sw small{display:none}',
      P + '.rb-ac>summary{font-weight:500;color:#333}',
      P + '.rb-ac-b,' + P + '.rb-ac-b p{color:#666}'
    ].join('\n');
    var st = document.createElement('style');
    st.id = 'rb-pd-style';
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* ---------- Brand story banner (after product details, changes with category) ---------- */
  var STORY = {
    fashion: { eye: 'Quality in every piece', h: 'Chosen with Care',
      p: 'At RexBazaar, every product is reviewed before it goes live. From trusted sellers to your doorstep, we focus on comfort, good fit and honest prices.',
      bg: 'linear-gradient(135deg,#3b2a3f,#7a3b63)', img: 'photo-1550951195-2cbd9ca5e0d5' },
    peanuts: { eye: 'Fresh and crunchy', h: 'Good Taste, Every Bite',
      p: 'Carefully chosen peanuts, packed fresh and sealed to keep the crunch for your everyday snacking and cooking.',
      bg: 'linear-gradient(135deg,#4a3218,#a9732b)', remote: '02OCYlQ8cAc' },
    pickles: { eye: 'Traditional flavour', h: 'Taste You Can Trust',
      p: 'Pickles from trusted sellers, packed fresh so you get the authentic, tangy taste that goes with every meal.',
      bg: 'linear-gradient(135deg,#3f4a17,#8a9a2b)', remote: '1UQjDNfp5fw' },
    chilli: { eye: 'Pure spice', h: 'Bold Colour, Real Heat',
      p: 'Rich red chilli with strong colour and real heat, packed clean and fresh for your kitchen.',
      bg: 'linear-gradient(135deg,#4a0f0f,#b3261e)' },
    rice: { eye: 'Everyday staple', h: 'Good Grain, Good Meals',
      p: 'Clean, carefully packed rice for your family\'s daily meals.',
      bg: 'linear-gradient(135deg,#4d4632,#b59f63)', remote: '-LdilhDx3sk' }
  };

  function storyKey(text) {
    text = String(text || '').toLowerCase();
    if (/peanut|groundnut/.test(text)) return 'peanuts';
    if (/pickle|achar|mango/.test(text)) return 'pickles';
    if (/chill?i|chilly|masala|spice/.test(text)) return 'chilli';
    if (/rice|basmati|ponni/.test(text)) return 'rice';
    return 'fashion';
  }

  function productStory() {
    if (document.body.getAttribute('data-page') !== 'product-details') return;
    var host = document.getElementById('product-detail');
    if (!host || !host.querySelector('.product-detail-grid')) return;

    var qs = new URLSearchParams(location.search);
    var pid = qs.get('id'), prod = null;
    if (window.BTProducts) {
      if (pid && BTProducts.getById) prod = BTProducts.getById(pid);
      else if (qs.get('slug') && BTProducts.getBySlug) prod = BTProducts.getBySlug(qs.get('slug'));
    }
    var catEl = host.querySelector('.product-detail-category');
    var titleEl = host.querySelector('.product-detail-title');
    var key = storyKey(
      (prod ? (prod.category + ' ' + prod.name) : '') + ' ' +
      (catEl ? catEl.textContent : '') + ' ' + (titleEl ? titleEl.textContent : '')
    );

    var old = document.getElementById('rb-story');
    if (old && old.getAttribute('data-key') === key) return;
    if (old) old.remove();

    if (!document.getElementById('rb-story-css')) {
      var st = document.createElement('style');
      st.id = 'rb-story-css';
      st.textContent = [
        '#rb-story{position:relative;width:100vw;margin:48px 0 0 calc(50% - 50vw);min-height:440px;display:flex;align-items:center;justify-content:center;text-align:center;color:#fff;background:#2a2a2a center/cover no-repeat;overflow:hidden}',
        '#rb-story::before{content:"";position:absolute;inset:0;background:linear-gradient(rgba(0,0,0,.42),rgba(0,0,0,.5))}',
        '#rb-story .in{position:relative;max-width:760px;padding:40px 22px}',
        '#rb-story small{display:block;font-size:.8rem;letter-spacing:.2em;text-transform:uppercase;margin-bottom:18px;opacity:.95}',
        '#rb-story h2{font-family:Trirong,Georgia,serif;font-weight:400;font-size:clamp(2.2rem,6vw,4.2rem);line-height:1.1;margin:0 0 20px;color:#fff}',
        '#rb-story p{font-size:1.1rem;line-height:1.6;margin:0;color:#fff}',
        '@media(max-width:600px){#rb-story{min-height:340px}#rb-story p{font-size:1rem}}'
      ].join('\n');
      document.head.appendChild(st);
    }

    var d = STORY[key];
    var sec = document.createElement('section');
    sec.id = 'rb-story';
    sec.setAttribute('data-key', key);
    sec.style.backgroundImage = d.bg;
    sec.innerHTML = '<div class="in"><small></small><h2></h2><p></p></div>';
    sec.querySelector('small').textContent = d.eye;
    sec.querySelector('h2').textContent = d.h;
    sec.querySelector('p').textContent = d.p;
    host.parentNode.insertBefore(sec, host.nextSibling);

    /* photo order: your own story-<category>.jpg, then a free stock photo, else the colour background */
    var tries = ['story-' + key + '.jpg'];
    if (d.img) tries.push('https://images.unsplash.com/' + d.img + '?auto=format&fit=crop&w=1800&q=70');
    if (d.remote) tries.push('https://unsplash.com/photos/' + d.remote + '/download?force=true&w=1800');
    (function next(i) {
      if (i >= tries.length) return;
      var im = new Image();
      im.onload = function () { sec.style.backgroundImage = 'url(' + tries[i] + ')'; };
      im.onerror = function () { next(i + 1); };
      im.src = tries[i];
    })(0);
  }

  function start() {
    lockPageZoom();
    setupZoomPhotos();
    setupTop();
    revealPage();
    welcomeLogin();
    legalFooterLinks();
    siteMenuDrawer();
    categoryChipLinks();
    searchToProducts();
    footerFix();
    bgFancy();
    checkoutUI();
    hideHomeBanners();
    heroTiles();
    window.RB_LAYOUT = productLayout;
    hideProductWhatsapp();
    productStyle();
    productLayout();
    productHighlights();
    productColors();
    productStory();
    if (!P) return;

    loadProducts().then(function (all) {
      mountRecent(all);
      offerPopup(all);
      decorateCards();
      setupDetails();
    });

    if ('MutationObserver' in window) {
      var pending = false;
      new MutationObserver(function () {
        if (pending) return;
        pending = true;
        requestAnimationFrame(function () {
          pending = false;
          decorateCards();
          setupDetails();
          productLayout();
          productHighlights();
          productColors();
          productLayout();
          productStory();
        });
      }).observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
