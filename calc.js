/* Reglas de cálculo del Cotizador de muebles.
   Medidas en milímetros, precios en soles (S/). Sin dependencias: sirve en el navegador y en Node. */
(function (root) {
  var DEFAULT_PRICES = {
    plancha: 150, canto: 1.2, bisagra: 3.5, corredera: 28,
    jalador: 7, led: 15, fuente: 35, acrilico: 180
  };
  var DEFAULT_SET = { pl: 2440, pw: 1830, desp: 10, mo: 50, margen: 20 };
  var DEFAULT_HW = { bisagra: 0, corredera: 0, jalador: 0, led: 0, fuente: 0, acrilico: 0 };
  var KERF = 4; // mm de corte entre piezas

  function num(v) {
    var n = parseFloat(v);
    return isFinite(n) && n >= 0 ? n : 0;
  }

  // Acomodo simple por estantes: piezas de mayor a menor altura, en filas dentro de cada plancha.
  function pack(pieces, PL, PW, rotar) {
    var list = [], plates = [], unfit = 0;
    (pieces || []).forEach(function (p) {
      var l = num(p.l), w = num(p.w), q = Math.min(Math.floor(num(p.q)), 200);
      if (l <= 0 || w <= 0 || PL <= 0 || PW <= 0) return;
      var opts = [[l, w]];
      if (rotar) opts.push([w, l]);
      var ok = opts.filter(function (o) { return o[0] <= PL && o[1] <= PW; });
      if (!ok.length) { unfit += q; return; }
      ok.sort(function (x, y) { return x[1] - y[1]; });
      for (var k = 0; k < q; k++) list.push({ a: ok[0][0], b: ok[0][1], area: l * w });
    });
    list.sort(function (x, y) { return y.b - x.b || y.a - x.a; });
    list.forEach(function (it) {
      var placed = false;
      for (var i = 0; i < plates.length && !placed; i++) {
        var pl = plates[i];
        for (var j = 0; j < pl.shelves.length && !placed; j++) {
          var sh = pl.shelves[j];
          if (it.b <= sh.h && sh.x + it.a <= PL) { sh.x += it.a + KERF; pl.area += it.area; placed = true; }
        }
        if (!placed && pl.y + it.b <= PW) {
          pl.shelves.push({ h: it.b, x: it.a + KERF });
          pl.y += it.b + KERF; pl.area += it.area; placed = true;
        }
      }
      if (!placed) plates.push({ shelves: [{ h: it.b, x: it.a + KERF }], y: it.b + KERF, area: it.area });
    });
    return { plates: plates, unfit: unfit };
  }

  // q: { pieces, hw, igv, completas, rotar }  P: precios  S: ajustes del taller
  function calcular(q, P, S) {
    P = Object.assign({}, DEFAULT_PRICES, P || {});
    S = Object.assign({}, DEFAULT_SET, S || {});
    var H = Object.assign({}, DEFAULT_HW, q.hw || {});
    var areaMm2 = 0, cantoMm = 0, avisos = [];
    var maxSide = Math.max(num(S.pl), num(S.pw)), minSide = Math.min(num(S.pl), num(S.pw));

    (q.pieces || []).forEach(function (p) {
      var l = num(p.l), w = num(p.w), c = num(p.q);
      areaMm2 += l * w * c;
      cantoMm += (num(p.cl) * l + num(p.ca) * w) * c;
      if (l > 0 && w > 0 && maxSide > 0) {
        var cabe = q.rotar
          ? (Math.max(l, w) <= maxSide && Math.min(l, w) <= minSide)
          : (l <= num(S.pl) && w <= num(S.pw));
        if (!cabe) avisos.push((p.n || 'Una pieza') + ' (' + l + ' × ' + w + ' mm) no cabe en una plancha de ' + num(S.pl) + ' × ' + num(S.pw) + ' mm.');
      }
    });

    var areaM2 = areaMm2 / 1e6;
    var plateM2 = num(S.pl) * num(S.pw) / 1e6;
    var usadoM2 = areaM2 * (1 + num(S.desp) / 100);
    var fraccion = plateM2 > 0 ? usadoM2 / plateM2 : 0;
    var pk = pack(q.pieces, num(S.pl), num(S.pw), q.rotar);
    var planchas = pk.plates.length;
    var cantoM = cantoMm / 1000;

    var items = [];
    if (q.completas) items.push(['Melamina · ' + planchas + (planchas === 1 ? ' plancha completa' : ' planchas completas'), planchas * num(P.plancha)]);
    else items.push(['Melamina · ' + fraccion.toFixed(2) + ' planchas de material usado', fraccion * num(P.plancha)]);
    items.push(['Tapacanto · ' + cantoM.toFixed(1) + ' m', cantoM * num(P.canto)]);
    if (num(H.bisagra) > 0) items.push(['Bisagras · ' + H.bisagra, num(H.bisagra) * num(P.bisagra)]);
    if (num(H.corredera) > 0) items.push(['Correderas · ' + H.corredera + ' pares', num(H.corredera) * num(P.corredera)]);
    if (num(H.jalador) > 0) items.push(['Jaladores · ' + H.jalador, num(H.jalador) * num(P.jalador)]);
    if (num(H.led) > 0) items.push(['Tira LED · ' + H.led + ' m', num(H.led) * num(P.led)]);
    if (num(H.fuente) > 0) items.push(['Fuentes LED · ' + H.fuente, num(H.fuente) * num(P.fuente)]);
    if (num(H.acrilico) > 0) items.push(['Acrílico · ' + H.acrilico + ' m²', num(H.acrilico) * num(P.acrilico)]);

    var material = items.reduce(function (a, b) { return a + b[1]; }, 0);
    var mano = material * num(S.mo) / 100;
    var subtotal = material + mano;
    var ganancia = subtotal * num(S.margen) / 100;
    var base = subtotal + ganancia;
    var igv = q.igv ? base * 0.18 : 0;
    var total = base + igv;

    var plates = pk.plates.map(function (pl) {
      return plateM2 > 0 ? Math.min(100, pl.area / 1e6 / plateM2 * 100) : 0;
    });
    return {
      items: items, material: material, mano: mano, ganancia: ganancia, igv: igv, total: total,
      planchas: planchas, areaM2: areaM2, plateM2: plateM2, plates: plates,
      sobranteM2: Math.max(0, planchas * plateM2 - areaM2), cantoM: cantoM, avisos: avisos
    };
  }

  var api = {
    DEFAULT_PRICES: DEFAULT_PRICES, DEFAULT_SET: DEFAULT_SET, DEFAULT_HW: DEFAULT_HW,
    num: num, pack: pack, calcular: calcular
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Calc = api;
})(typeof window !== 'undefined' ? window : this);
