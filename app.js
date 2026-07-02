/* ============================================================
   The Bake Crave - client logic (vanilla JS, no dependencies)

   Security notes:
   - All dynamic and user-supplied values are written with
     textContent / createElement. innerHTML is never used, so
     neither typed input nor tampered localStorage can inject
     HTML or scripts (no DOM-based XSS).
   - localStorage is read defensively (try/catch + shape checks).
   - There is no backend: no network calls, no secrets. Checkout
     is a front-end demo that records a mock order locally.
   ============================================================ */
(function () {
  'use strict';

  /* ---------- data ---------- */
  var PRODUCTS = [
    { id: 'set-pocket', name: 'Pocket Pals, Set of 4', sub: '4 cutters plus matching detail stamps', price: 13, tag: 'Set of 4', img: 'assets/pocket-pals-set.jpeg' },
    { id: 'set-dino',   name: 'Dino Friends, Set of 4', sub: '4 cutters plus matching detail stamps', price: 13, tag: 'Set of 4', img: 'assets/dino-friends-set.jpeg' },
    { id: 'pika',  name: 'Happy Mouse Cutter & Stamp', sub: 'Approx. 9cm tall', price: 5,   tag: 'Single', ph: 'Happy mouse cutter photo coming soon' },
    { id: 'char',  name: 'Little Flame Cutter & Stamp', sub: 'Approx. 8cm tall', price: 4.5, tag: 'Single', ph: 'Little flame cutter photo coming soon' },
    { id: 'squir', name: 'Tiny Turtle Cutter & Stamp',  sub: 'Approx. 8cm tall', price: 4.5, tag: 'Single', ph: 'Tiny turtle cutter photo coming soon' },
    { id: 'bulba', name: 'Leafy Pal Cutter & Stamp',    sub: 'Approx. 8cm tall', price: 4.5, tag: 'Single', ph: 'Leafy pal cutter photo coming soon' },
    { id: 'egg',   name: 'Baby Dino in Egg',            sub: 'Approx. 8cm tall', price: 4,   tag: 'Single', ph: 'Baby dino cutter photo coming soon' },
    { id: 'rex',   name: 'Happy T-Rex',                 sub: 'Approx. 9cm tall', price: 4.5, tag: 'Single', ph: 'Happy T-Rex cutter photo coming soon' },
    { id: 'lrex',  name: 'Little Rex',                  sub: 'Approx. 8cm tall', price: 4,   tag: 'Single', ph: 'Little Rex cutter photo coming soon' },
    { id: 'spike', name: 'Spiky Dino',                  sub: 'Approx. 8cm tall', price: 4,   tag: 'Single', ph: 'Spiky dino cutter photo coming soon' }
  ];
  var FEATURED_IDS = ['set-pocket', 'set-dino', 'pika'];
  var ORDERS_KEY = 'bakecrave-orders-v1';

  function productById(id) {
    for (var i = 0; i < PRODUCTS.length; i++) { if (PRODUCTS[i].id === id) return PRODUCTS[i]; }
    return null;
  }

  /* ---------- state ---------- */
  var state = {
    page: 'home',
    cart: {},        // id -> qty
    qty: {},         // id -> pending qty on shop cards
    orders: [],
    lastOrder: null,
    email: ''
  };

  /* ---------- storage (defensive) ---------- */
  function loadOrders() {
    try {
      var raw = localStorage.getItem(ORDERS_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      // keep only well-shaped records; ignore anything unexpected
      return parsed.filter(function (o) {
        return o && typeof o === 'object' &&
          typeof o.id === 'string' &&
          typeof o.email === 'string' &&
          Array.isArray(o.items) &&
          typeof o.total === 'number' && isFinite(o.total);
      });
    } catch (e) { return []; }
  }
  function saveOrders() {
    try { localStorage.setItem(ORDERS_KEY, JSON.stringify(state.orders)); } catch (e) { /* storage may be full or blocked */ }
  }

  /* ---------- tiny DOM helper ---------- */
  function el(tag, opts, kids) {
    var node = document.createElement(tag);
    if (opts) {
      if (opts.class) node.className = opts.class;
      if (opts.text != null) node.textContent = opts.text;      // always escaped
      if (opts.type) node.type = opts.type;
      if (opts.src) node.setAttribute('src', opts.src);
      if (opts.alt != null) node.alt = opts.alt;
      if (opts.title) node.title = opts.title;
      if (opts.aria) node.setAttribute('aria-label', opts.aria);
      if (opts.onClick) node.addEventListener('click', opts.onClick);
      if (opts.attrs) { for (var k in opts.attrs) { if (Object.prototype.hasOwnProperty.call(opts.attrs, k)) node.setAttribute(k, opts.attrs[k]); } }
    }
    if (kids) { for (var i = 0; i < kids.length; i++) { if (kids[i] != null) node.appendChild(kids[i]); } }
    return node;
  }

  function fmt(n) {
    var s = Number(n).toFixed(2);
    return '£' + (s.slice(-3) === '.00' ? s.slice(0, -3) : s);
  }

  /* ---------- product media (photo or branded placeholder) ---------- */
  function productMedia(p, cls) {
    if (p.img) return el('img', { class: cls || 'card-media', src: p.img, alt: p.name });
    return el('div', { class: 'img-placeholder' }, [
      el('span', { class: 'ph-heart', text: '♥' }),
      el('span', { text: p.ph || 'Photo coming soon' })
    ]);
  }

  /* ---------- cart mutations ---------- */
  function pendingQty(id) { return state.qty[id] || 1; }
  function setPendingQty(id, v) { state.qty[id] = Math.max(1, v); renderPage(); }

  function addToCart(id, btn) {
    var q = pendingQty(id);
    state.cart[id] = (state.cart[id] || 0) + q;
    updateBadge();
    if (btn) {
      btn.textContent = 'Added to basket ♥';
      clearTimeout(btn._t);
      btn._t = setTimeout(function () { btn.textContent = 'Add to basket'; }, 1400);
    }
  }
  function changeLine(id, delta) {
    var next = (state.cart[id] || 0) + delta;
    if (next <= 0) { delete state.cart[id]; } else { state.cart[id] = next; }
    updateBadge();
    renderCheckout();
  }

  function cartCount() {
    var t = 0; for (var id in state.cart) { if (state.cart.hasOwnProperty(id)) t += state.cart[id]; } return t;
  }
  function cartTotal() {
    var t = 0;
    for (var id in state.cart) {
      if (!state.cart.hasOwnProperty(id)) continue;
      var p = productById(id); if (p) t += p.price * state.cart[id];
    }
    return t;
  }
  function updateBadge() {
    var b = document.getElementById('cart-count');
    if (b) b.textContent = String(cartCount());
  }

  /* ---------- product cards ---------- */
  function featuredCard(p) {
    var addBtn = el('button', { class: 'add-btn btn-sm', text: 'Add to basket' });
    addBtn.addEventListener('click', function () { addToCart(p.id, addBtn); });
    var priceRow = el('div', { class: 'row-between row-top' }, [
      el('span', { class: 'price', text: fmt(p.price) }),
      addBtn
    ]);
    return el('div', { class: 'card' }, [
      productMedia(p),
      el('div', { class: 'card-body' }, [
        el('span', { class: 'pill-tag', text: p.tag }),
        el('div', { class: 'card-title', text: p.name }),
        priceRow
      ])
    ]);
  }

  function shopCard(p) {
    var qtyLabel = el('span', { class: 'step-qty', text: String(pendingQty(p.id)) });
    var dec = el('button', { class: 'step-btn', text: '−', aria: 'Decrease quantity', onClick: function () { setPendingQty(p.id, pendingQty(p.id) - 1); } });
    var inc = el('button', { class: 'step-btn', text: '+', aria: 'Increase quantity', onClick: function () { setPendingQty(p.id, pendingQty(p.id) + 1); } });
    var addBtn = el('button', { class: 'add-btn', text: 'Add to basket' });
    addBtn.addEventListener('click', function () { addToCart(p.id, addBtn); });

    return el('div', { class: 'card' }, [
      productMedia(p),
      el('div', { class: 'card-body' }, [
        el('div', { class: 'row-between' }, [
          el('span', { class: 'pill-tag', text: p.tag }),
          el('span', { class: 'stock', text: '● In stock, printed to order' })
        ]),
        el('div', { class: 'flow' }, [
          el('div', { class: 'card-title', text: p.name }),
          el('div', { class: 'card-sub', text: p.sub })
        ]),
        el('div', { class: 'row-between row-top' }, [
          el('span', { class: 'price', text: fmt(p.price) }),
          el('div', { class: 'stepper' }, [dec, qtyLabel, inc])
        ]),
        addBtn
      ])
    ]);
  }

  function customTile() {
    return el('div', { class: 'custom-tile' }, [
      el('div', { class: 'circle', text: '♥' }),
      el('div', { class: 'card-title', text: "Can't see your shape?" }),
      el('p', { class: 'lead', text: "We'll design and print a cutter just for you." }),
      el('button', { class: 'btn-dark', text: 'Custom design for £25', onClick: function () { navigate('custom'); } })
    ]);
  }

  function renderFeatured() {
    var grid = document.getElementById('featured-grid');
    if (!grid) return;
    grid.textContent = '';
    FEATURED_IDS.forEach(function (id) { var p = productById(id); if (p) grid.appendChild(featuredCard(p)); });
  }
  function renderShop() {
    var grid = document.getElementById('shop-grid');
    if (!grid) return;
    grid.textContent = '';
    PRODUCTS.forEach(function (p) { grid.appendChild(shopCard(p)); });
    grid.appendChild(customTile());
  }

  /* ---------- checkout ---------- */
  function renderCheckout() {
    var host = document.getElementById('checkout-body');
    if (!host) return;
    host.textContent = '';

    if (cartCount() === 0) {
      host.appendChild(el('div', { class: 'empty-card' }, [
        el('div', { class: 'circle', text: '♥' }),
        el('div', { class: 'h2', text: 'Nothing in here yet' }),
        el('p', { class: 'lead', text: 'Your future biscuits are waiting in the shop.' }),
        el('button', { class: 'btn-primary btn-sm', text: 'Browse cutters', onClick: function () { navigate('shop'); } })
      ]));
      return;
    }

    // line items
    var lines = el('div', { class: 'lines-card' });
    for (var id in state.cart) {
      if (!state.cart.hasOwnProperty(id)) continue;
      (function (id) {
        var p = productById(id); if (!p) return;
        var q = state.cart[id];
        lines.appendChild(el('div', { class: 'cart-line' }, [
          el('div', { class: 'line-avatar', text: p.name.charAt(0) }),
          el('div', { class: 'line-info' }, [
            el('div', { class: 'line-name', text: p.name }),
            el('div', { class: 'line-unit', text: fmt(p.price) + ' each' })
          ]),
          el('div', { class: 'stepper' }, [
            el('button', { class: 'step-btn sm', text: '−', aria: 'Decrease quantity', onClick: function () { changeLine(id, -1); } }),
            el('span', { class: 'step-qty', text: String(q) }),
            el('button', { class: 'step-btn sm', text: '+', aria: 'Increase quantity', onClick: function () { changeLine(id, 1); } })
          ]),
          el('div', { class: 'line-total', text: fmt(p.price * q) }),
          el('button', { class: 'line-remove', text: '×', title: 'Remove', aria: 'Remove item', onClick: function () { changeLine(id, -q); } })
        ]));
      })(id);
    }

    // summary
    var emailInput = el('input', { type: 'email', attrs: { placeholder: 'you@example.com', autocomplete: 'email', maxlength: '120', value: state.email } });
    emailInput.value = state.email;
    emailInput.addEventListener('input', function () { state.email = emailInput.value; });

    var errorBanner = el('div', { class: 'error-banner hidden', text: 'Please add a valid email so we can send your order confirmation.' });

    var payBtn = el('button', { class: 'paypal-btn', aria: 'Pay with PayPal (demo)' }, [
      el('span', { class: 'paypal-mark' }, [document.createTextNode('Pay'), el('span', { class: 'pal', text: 'Pal' })]),
      el('span', { class: 'paypal-label', text: 'Checkout' })
    ]);
    payBtn.addEventListener('click', function () {
      var email = (state.email || '').trim();
      if (!isValidEmail(email)) { errorBanner.classList.remove('hidden'); return; }
      errorBanner.classList.add('hidden');
      placeOrder(email);
    });

    var summary = el('div', { class: 'summary-card' }, [
      el('h2', { class: 'h2', text: 'Order summary' }),
      el('div', { class: 'summary-rows' }, [
        el('div', { class: 'row-between' }, [el('span', { text: 'Subtotal' }), el('span', { class: 'strong', text: fmt(cartTotal()) })]),
        el('div', { class: 'row-between' }, [el('span', { text: 'UK delivery' }), el('span', { class: 'included', text: 'Included' })]),
        el('div', { class: 'divider-dash' }),
        el('div', { class: 'row-between total-row' }, [el('span', { class: 'strong', text: 'Total' }), el('span', { class: 'strong', text: fmt(cartTotal()) })])
      ]),
      el('label', { class: 'field', text: 'Email for your receipt' }, [emailInput]),
      errorBanner,
      el('div', { class: 'demo-note', text: 'Demo checkout: this is a preview store. No real payment is taken and no card or PayPal details are collected.' }),
      payBtn,
      el('p', { class: 'reassure', text: 'In the live shop, payment is handled securely by PayPal and your receipt is emailed straight after payment.' })
    ]);

    host.appendChild(el('div', { class: 'checkout-grid' }, [lines, summary]));
  }

  function isValidEmail(v) {
    return typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 120;
  }

  function placeOrder(email) {
    var items = [];
    for (var id in state.cart) {
      if (!state.cart.hasOwnProperty(id)) continue;
      var p = productById(id); if (!p) continue;
      items.push({ name: p.name, qty: state.cart[id], price: p.price });
    }
    if (!items.length) return;
    var total = items.reduce(function (s, it) { return s + it.price * it.qty; }, 0);
    var order = {
      id: 'BC-' + String(1040 + state.orders.length + 1),
      date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
      email: email,
      items: items,
      total: total
    };
    state.orders = [order].concat(state.orders);
    state.lastOrder = order;
    state.cart = {};
    state.email = '';
    saveOrders();
    updateBadge();
    navigate('confirm');
  }

  /* ---------- confirmation ---------- */
  function renderConfirm() {
    var host = document.getElementById('confirm-body');
    if (!host) return;
    host.textContent = '';
    var o = state.lastOrder;
    if (!o) {
      host.appendChild(el('div', { class: 'empty-card' }, [
        el('div', { class: 'h2', text: 'No recent order' }),
        el('button', { class: 'btn-primary btn-sm', text: 'Back to shop', onClick: function () { navigate('shop'); } })
      ]));
      return;
    }

    var receiptLines = o.items.map(function (it) {
      return el('div', { class: 'receipt-line' }, [
        el('span', { class: 'name', text: it.qty + ' × ' + it.name }),
        el('span', { class: 'strong', text: fmt(it.price * it.qty) })
      ]);
    });

    host.appendChild(el('div', { class: 'confirm-check', text: '✓', aria: 'Success' }));
    host.appendChild(el('div', { class: 'center-head' }, [
      el('h1', { class: 'h1 h1-md', text: 'Thank you, order ' + o.id }),
      el('p', { class: 'lead', text: 'This is a demo order, so no payment was actually taken. In the live shop a confirmation and receipt would be emailed to ' + o.email + '.' })
    ]));
    host.appendChild(el('div', { class: 'receipt-card' }, [
      el('div', { class: 'receipt-meta' }, [
        el('span', { text: 'Receipt · ' + o.date }),
        el('span', { text: o.id })
      ]),
      el('div', { class: 'divider-dash' })
    ].concat(receiptLines).concat([
      el('div', { class: 'divider-dash' }),
      el('div', { class: 'receipt-total' }, [
        el('span', { class: 'strong', text: 'Total' }),
        el('span', { class: 'strong', text: fmt(o.total) })
      ])
    ])));
    host.appendChild(el('div', { class: 'cta-row items-center no-print' }, [
      el('button', { class: 'btn-outline btn-sm', text: 'Download receipt', onClick: printReceipt }),
      el('button', { class: 'btn-outline btn-sm', text: 'View my orders', onClick: function () { navigate('orders'); } }),
      el('button', { class: 'btn-primary btn-sm', text: 'Keep shopping', onClick: function () { navigate('shop'); } })
    ]));
  }

  function printReceipt() { try { window.print(); } catch (e) { /* printing unavailable */ } }

  /* ---------- orders ---------- */
  function renderOrders() {
    var host = document.getElementById('orders-body');
    if (!host) return;
    host.textContent = '';
    if (!state.orders.length) {
      host.appendChild(el('div', { class: 'empty-card' }, [
        el('div', { class: 'h2', text: 'No orders yet' }),
        el('p', { class: 'lead', text: "Once you've checked out, your receipts will live here." }),
        el('button', { class: 'btn-primary btn-sm', text: 'Start shopping', onClick: function () { navigate('shop'); } })
      ]));
      return;
    }
    state.orders.forEach(function (o) {
      var summary = o.items.map(function (it) { return it.qty + ' × ' + it.name; }).join('  ·  ');
      host.appendChild(el('div', { class: 'order-card' }, [
        el('div', { class: 'order-head' }, [
          el('div', { class: 'flow' }, [
            el('div', { class: 'order-id', text: 'Order ' + o.id }),
            el('div', { class: 'order-meta', text: o.date + ' · ' + o.email })
          ]),
          el('div', { class: 'cta-row items-center' }, [
            el('span', { class: 'price', text: fmt(o.total) }),
            el('button', { class: 'btn-outline btn-sm', text: 'Download receipt', onClick: printReceipt })
          ])
        ]),
        el('div', { class: 'order-summary', text: summary })
      ]));
    });
  }

  /* ---------- custom form ---------- */
  function wireCustomForm() {
    var form = document.getElementById('custom-form');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = document.getElementById('c-name').value.trim();
      var email = document.getElementById('c-email').value.trim();
      var idea = document.getElementById('c-idea').value.trim();
      var err = document.getElementById('custom-error');
      if (!name || !isValidEmail(email) || idea.length < 4) { err.classList.remove('hidden'); return; }
      err.classList.add('hidden');
      form.classList.add('hidden');
      document.getElementById('custom-sent').classList.remove('hidden');
    });
  }

  /* ---------- navigation ---------- */
  function navigate(page) {
    state.page = page;
    var views = document.querySelectorAll('.page-view');
    for (var i = 0; i < views.length; i++) {
      views[i].hidden = (views[i].getAttribute('data-page') !== page);
    }
    renderPage();
    try { window.scrollTo({ top: 0 }); } catch (e) { window.scrollTo(0, 0); }
    if (location.hash !== '#' + page) {
      try { history.replaceState(null, '', '#' + page); } catch (e) { /* ignore */ }
    }
  }

  function renderPage() {
    updateBadge();
    switch (state.page) {
      case 'home': renderFeatured(); break;
      case 'shop': renderShop(); break;
      case 'checkout': renderCheckout(); break;
      case 'confirm': renderConfirm(); break;
      case 'orders': renderOrders(); break;
      default: break;
    }
  }

  var VALID_PAGES = { home: 1, shop: 1, custom: 1, about: 1, checkout: 1, confirm: 1, orders: 1 };

  function init() {
    state.orders = loadOrders();

    // delegate all [data-nav] clicks
    document.addEventListener('click', function (e) {
      var t = e.target;
      while (t && t !== document) {
        if (t.getAttribute && t.getAttribute('data-nav')) {
          navigate(t.getAttribute('data-nav'));
          return;
        }
        t = t.parentNode;
      }
    });

    wireCustomForm();

    var start = (location.hash || '').replace('#', '');
    if (!VALID_PAGES[start] || start === 'confirm') start = 'home';
    navigate(start);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
