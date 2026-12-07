/* Reglas de cálculo del Cotizador de muebles.
   Medidas en milímetros, precios en soles (S/). Sin dependencias: sirve en el navegador y en Node.

   Dos tipos de melamina: 'u' = color uniforme (las piezas se pueden girar si el usuario lo permite)
   y 'v' = con vetas (las piezas nunca se giran, para respetar la dirección de la veta).
   Mano de obra: 'porc' (% del material), 'mueble' (monto por este mueble),
   'm2' (S/ por m² de piezas) o 'dia' (días de trabajo × tarifa diaria). */
(function (root) {
  var DEFAULT_PRICES = {
    plancha_u: 150, plancha_v: 170, canto_u: 1.2, canto_v: 1.5, canto_ug: 2.2, canto_vg: 2.6,
    bisagra: 3.5, corredera: 28, jalador: 7, led: 15, fuente: 35, acrilico: 180
  };
  var DEFAULT_SET = {
    pl: 2440, pw: 1830, desp: 10, margen: 20,
    mo_modo: 'porc', mo: 50, mo_m2: 120, mo_dia: 100,
    adelanto: 50, validez: 15
  };
  var DEFAULT_HW = { bisagra: 0, corredera: 0, jalador: 0, led: 0, fuente: 0, acrilico: 0 };
  var KERF = 4; // mm de corte entre piezas
  var NOMBRE = { u: 'color uniforme', v: 'con vetas' };

  function num(v) {
    var n = parseFloat(v);
    return isFinite(n) && n >= 0 ? n : 0;
  }

  // Precios guardados antes de existir los dos tipos de melamina usaban "plancha" y "canto".
  function normPrices(P) {
    P = P || {};
    var o = Object.assign({}, DEFAULT_PRICES, P);
    if (P.plancha != null && P.plancha_u == null) { o.plancha_u = num(P.plancha); }
    if (P.canto != null && P.canto_u == null) { o.canto_u = num(P.canto); }
    if (P.canto != null && P.canto_v == null) { o.canto_v = num(P.canto); }
    return o;
  }

  // Cantos de una pieza: cuántos lados delgados (cl, ca) y gruesos (clg, cag) en largos y cortos.
  // Las cotizaciones viejas usaban un solo tipo por pieza (ct = 'g' grueso): se convierten aquí.
  function normPieza(p) {
    var o = Object.assign({}, p);
    if (o.ct === 'g') { o.clg = num(o.clg) + num(o.cl); o.cag = num(o.cag) + num(o.ca); o.cl = 0; o.ca = 0; }
    delete o.ct;
    return o;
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

  // q: { pieces, hw, igv, completas, rotar, mo_modo, mo_monto, mo_dias }
  // P: precios  S: ajustes del taller
  function calcular(q, P, S) {
    P = normPrices(P);
    S = Object.assign({}, DEFAULT_SET, S || {});
    var H = Object.assign({}, DEFAULT_HW, q.hw || {});
    var PL = num(S.pl), PW = num(S.pw);
    var maxSide = Math.max(PL, PW), minSide = Math.min(PL, PW);
    var plateM2 = PL * PW / 1e6;

    var grupos = { u: { area: 0, canto: 0, cantoG: 0, pieces: [] }, v: { area: 0, canto: 0, cantoG: 0, pieces: [] } };
    var avisos = [];
    (q.pieces || []).forEach(function (p) {
      var t = p.m === 'v' ? 'v' : 'u';
      var g = grupos[t];
      var l = num(p.l), w = num(p.w), c = num(p.q);
      g.pieces.push(p);
      g.area += l * w * c;
      var np = normPieza(p);
      g.canto += (num(np.cl) * l + num(np.ca) * w) * c;
      g.cantoG += (num(np.clg) * l + num(np.cag) * w) * c;
      if (l > 0 && w > 0 && maxSide > 0) {
        var rot = q.rotar && t === 'u';
        var cabe = rot ? (Math.max(l, w) <= maxSide && Math.min(l, w) <= minSide) : (l <= PL && w <= PW);
        if (!cabe) avisos.push((p.n || 'Una pieza') + ' (' + l + ' × ' + w + ' mm) no cabe en una plancha de ' + PL + ' × ' + PW + ' mm.');
      }
    });

    var items = [], plates = [], planchas = 0, areaM2 = 0, sobranteM2 = 0;
    ['u', 'v'].forEach(function (t) {
      var g = grupos[t];
      if (!g.pieces.length) return;
      var areaG = g.area / 1e6;
      var pk = pack(g.pieces, PL, PW, q.rotar && t === 'u');
      var nPl = pk.plates.length;
      var fraccion = plateM2 > 0 ? areaG * (1 + num(S.desp) / 100) / plateM2 : 0;
      var precio = num(P['plancha_' + t]);
      if (q.completas) items.push(['Melamina ' + NOMBRE[t] + ' · ' + nPl + (nPl === 1 ? ' plancha completa' : ' planchas completas'), nPl * precio]);
      else items.push(['Melamina ' + NOMBRE[t] + ' · ' + fraccion.toFixed(2) + ' planchas de material usado', fraccion * precio]);
      pk.plates.forEach(function (pl) {
        plates.push({ tipo: t, pct: plateM2 > 0 ? Math.min(100, pl.area / 1e6 / plateM2 * 100) : 0 });
      });
      planchas += nPl;
      areaM2 += areaG;
      sobranteM2 += Math.max(0, nPl * plateM2 - areaG);
    });
    if (!items.length) items.push(['Melamina · 0.00 planchas de material usado', 0]);

    var delM = (grupos.u.canto + grupos.v.canto) / 1000, graM = (grupos.u.cantoG + grupos.v.cantoG) / 1000;
    var cantoM = delM + graM;
    var delCosto = grupos.u.canto / 1000 * num(P.canto_u) + grupos.v.canto / 1000 * num(P.canto_v);
    var graCosto = grupos.u.cantoG / 1000 * num(P.canto_ug) + grupos.v.cantoG / 1000 * num(P.canto_vg);
    if (graM > 0) {
      items.push(['Tapacanto delgado · ' + delM.toFixed(1) + ' m', delCosto]);
      items.push(['Tapacanto grueso · ' + graM.toFixed(1) + ' m', graCosto]);
    } else items.push(['Tapacanto · ' + delM.toFixed(1) + ' m', delCosto]);
    var cantoCosto = delCosto + graCosto;
    if (num(H.bisagra) > 0) items.push(['Bisagras · ' + H.bisagra, num(H.bisagra) * num(P.bisagra)]);
    if (num(H.corredera) > 0) items.push(['Correderas · ' + H.corredera + ' pares', num(H.corredera) * num(P.corredera)]);
    if (num(H.jalador) > 0) items.push(['Jaladores · ' + H.jalador, num(H.jalador) * num(P.jalador)]);
    if (num(H.led) > 0) items.push(['Tira LED · ' + H.led + ' m', num(H.led) * num(P.led)]);
    if (num(H.fuente) > 0) items.push(['Fuentes LED · ' + H.fuente, num(H.fuente) * num(P.fuente)]);
    if (num(H.acrilico) > 0) items.push(['Acrílico · ' + H.acrilico + ' m²', num(H.acrilico) * num(P.acrilico)]);

    var material = items.reduce(function (a, b) { return a + b[1]; }, 0);

    var modo = q.mo_modo || S.mo_modo || 'porc';
    var mano, manoLabel;
    if (modo === 'mueble') {
      mano = num(q.mo_monto);
      manoLabel = 'Mano de obra (por este mueble)';
    } else if (modo === 'm2') {
      mano = areaM2 * num(S.mo_m2);
      manoLabel = 'Mano de obra (' + areaM2.toFixed(2) + ' m² × S/ ' + num(S.mo_m2) + ')';
    } else if (modo === 'dia') {
      mano = num(q.mo_dias) * num(S.mo_dia);
      manoLabel = 'Mano de obra (' + num(q.mo_dias) + (num(q.mo_dias) === 1 ? ' día' : ' días') + ' × S/ ' + num(S.mo_dia) + ')';
    } else {
      modo = 'porc';
      mano = material * num(S.mo) / 100;
      manoLabel = 'Mano de obra (' + num(S.mo) + '% del material)';
    }

    var subtotal = material + mano;
    var ganancia = subtotal * num(S.margen) / 100;
    var base = subtotal + ganancia;
    var igv = q.igv ? base * 0.18 : 0;
    var total = base + igv;

    return {
      items: items, material: material, mano: mano, manoLabel: manoLabel, modo: modo,
      ganancia: ganancia, igv: igv, total: total,
      planchas: planchas, areaM2: areaM2, plateM2: plateM2, plates: plates,
      sobranteM2: sobranteM2, cantoM: cantoM, avisos: avisos
    };
  }

  var api = {
    DEFAULT_PRICES: DEFAULT_PRICES, DEFAULT_SET: DEFAULT_SET, DEFAULT_HW: DEFAULT_HW,
    num: num, normPieza: normPieza, normPrices: normPrices, pack: pack, calcular: calcular
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Calc = api;
})(typeof window !== 'undefined' ? window : this);
