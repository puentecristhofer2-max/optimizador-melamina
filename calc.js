/* Reglas de cálculo del Cotizador de muebles.
   Medidas en milímetros, precios en soles (S/). Sin dependencias: sirve en el navegador y en Node.

   Cada taller arma su lista de melaminas (nombre, precio de plancha, canto delgado y grueso).
   Las que tienen vetas nunca se giran; las demás se pueden girar si el usuario lo permite.
   Mano de obra: 'porc' (% del material), 'mueble' (monto por este mueble),
   'm2' (S/ por m² de piezas), 'dia' (días de trabajo × tarifa diaria), 'ninguna' (solo venden material)
   o 'servicio' (solo corte y canteado: canteo por metro, cada lado se cuenta completo al metro; sin planchas ni tapacanto). */
(function (root) {
  var DEFAULT_PRICES = {
    bisagra: 3.5, corredera: 28, jalador: 7, garrucha: 6, chapa: 12, led: 15, fuente: 35, acrilico: 180
  };
  // Lista de melaminas del taller. 'veta' = tiene vetas: sus piezas nunca se giran.
  // Los ids 'u' y 'v' son los de las cotizaciones antiguas (uniforme y con vetas).
  var DEFAULT_MELAMINAS = [
    { id: 'u', n: 'Color uniforme', plancha: 150, cd: 1.2, cg: 2.2, veta: false },
    { id: 'v', n: 'Con vetas', plancha: 170, cd: 1.5, cg: 2.6, veta: true },
    { id: 'h', n: 'Hardboard 3 mm', plancha: 40, cd: 0, cg: 0, veta: false }
  ];
  var DEFAULT_SET = {
    pl: 2440, pw: 1830, desp: 10, margen: 20,
    mo_modo: 'porc', mo: 50, mo_m2: 120, mo_dia: 100, mo_canteo: 2.5, mo_corte: 0, canteo_red: '1',
    adelanto: 50, validez: 15
  };
  var DEFAULT_HW = { bisagra: 0, corredera: 0, jalador: 0, garrucha: 0, chapa: 0, led: 0, fuente: 0, acrilico: 0 };
  var KERF = 4; // mm de corte entre piezas

  function num(v) {
    var n = parseFloat(v);
    return isFinite(n) && n >= 0 ? n : 0;
  }

  // Precios guardados antes de existir la lista de melaminas usaban plancha_u, canto_u, etc.
  function normPrices(P) {
    P = P || {};
    var o = Object.assign({}, DEFAULT_PRICES, P);
    delete o.melaminas;
    var lista = Array.isArray(P.melaminas) ? P.melaminas : null;
    if (!lista || !lista.length) {
      var cu = P.canto_u != null ? P.canto_u : P.canto, cv = P.canto_v != null ? P.canto_v : P.canto;
      var pu = P.plancha_u != null ? P.plancha_u : P.plancha;
      lista = [
        { id: 'u', n: 'Color uniforme', plancha: pu != null ? pu : 150, cd: cu != null ? cu : 1.2, cg: P.canto_ug != null ? P.canto_ug : 2.2, veta: false },
        { id: 'v', n: 'Con vetas', plancha: P.plancha_v != null ? P.plancha_v : 170, cd: cv != null ? cv : 1.5, cg: P.canto_vg != null ? P.canto_vg : 2.6, veta: true },
        { id: 'h', n: 'Hardboard 3 mm', plancha: 40, cd: 0, cg: 0, veta: false }
      ];
    }
    var vistos = {};
    o.melaminas = lista.map(function (m, i) {
      var id = String(m.id || ('m' + (i + 1)));
      while (vistos[id]) id += 'x';
      vistos[id] = true;
      return { id: id, n: String(m.n || ('Melamina ' + (i + 1))), plancha: num(m.plancha), cd: num(m.cd), cg: num(m.cg), veta: !!m.veta, h: /^#[0-9a-f]{6}$/i.test(m.h || '') ? m.h : '' };
    });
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
      for (var k = 0; k < q; k++) list.push({ a: ok[0][0], b: ok[0][1], area: l * w, n: p.n || 'Pieza', rot: ok[0][0] !== l });
    });
    list.sort(function (x, y) { return y.b - x.b || y.a - x.a; });
    list.forEach(function (it) {
      var placed = false;
      for (var i = 0; i < plates.length && !placed; i++) {
        var pl = plates[i];
        for (var j = 0; j < pl.shelves.length && !placed; j++) {
          var sh = pl.shelves[j];
          if (it.b <= sh.h && sh.x + it.a <= PL) { pl.items.push({ n: it.n, x: sh.x, y: sh.y, a: it.a, b: it.b, rot: it.rot }); sh.x += it.a + KERF; pl.area += it.area; placed = true; }
        }
        if (!placed && pl.y + it.b <= PW) {
          pl.shelves.push({ h: it.b, x: it.a + KERF, y: pl.y });
          pl.items.push({ n: it.n, x: 0, y: pl.y, a: it.a, b: it.b, rot: it.rot });
          pl.y += it.b + KERF; pl.area += it.area; placed = true;
        }
      }
      if (!placed) plates.push({ shelves: [{ h: it.b, x: it.a + KERF, y: 0 }], items: [{ n: it.n, x: 0, y: 0, a: it.a, b: it.b, rot: it.rot }], y: it.b + KERF, area: it.area });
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

    var mels = P.melaminas, porId = {};
    mels.forEach(function (m) { porId[m.id] = m; });
    var grupos = {};
    mels.forEach(function (m) { grupos[m.id] = { area: 0, canto: 0, cantoG: 0, pieces: [] }; });
    var avisos = [];
    (q.pieces || []).forEach(function (p) {
      var mel = porId[p.m] || mels[0];
      var g = grupos[mel.id];
      var l = num(p.l), w = num(p.w), c = num(p.q);
      g.pieces.push(p);
      g.area += l * w * c;
      var np = normPieza(p);
      g.canto += (num(np.cl) * l + num(np.ca) * w) * c;
      g.cantoG += (num(np.clg) * l + num(np.cag) * w) * c;
      if (l > 0 && w > 0 && maxSide > 0) {
        var rot = q.rotar && !mel.veta;
        var cabe = rot ? (Math.max(l, w) <= maxSide && Math.min(l, w) <= minSide) : (l <= PL && w <= PW);
        if (!cabe) avisos.push((p.n || 'Una pieza') + ' (' + l + ' × ' + w + ' mm) no cabe en una plancha de ' + PL + ' × ' + PW + ' mm.');
      }
    });

    // Canteado como servicio: cada lado canteado se cobra por metro completo (o medio metro, o exacto).
    var red = String(S.canteo_red == null ? '1' : S.canteo_red), cantoServM = 0;
    function contar(mm) {
      if (mm <= 0) return 0;
      if (red === '0') return mm / 1000;
      var u = red === '0.5' ? 500 : 1000;
      return Math.ceil(mm / u - 1e-9) * u / 1000;
    }
    (q.pieces || []).forEach(function (p0) {
      var np = normPieza(p0), l = num(p0.l), w = num(p0.w), c = num(p0.q);
      cantoServM += (num(np.cl) + num(np.clg)) * contar(l) * c + (num(np.ca) + num(np.cag)) * contar(w) * c;
    });

    var items = [], plates = [], planchas = 0, areaM2 = 0, sobranteM2 = 0, usadas = [], cortes = [];
    var delM = 0, graM = 0, delCosto = 0, graCosto = 0;
    mels.forEach(function (mel) {
      var g = grupos[mel.id];
      delM += g.canto / 1000; graM += g.cantoG / 1000;
      delCosto += g.canto / 1000 * mel.cd; graCosto += g.cantoG / 1000 * mel.cg;
      if (!g.pieces.length) return;
      usadas.push(mel.n);
      var areaG = g.area / 1e6;
      var pk = pack(g.pieces, PL, PW, q.rotar && !mel.veta);
      var nPl = pk.plates.length;
      cortes.push({ id: mel.id, n: mel.n, veta: mel.veta, piezas: g.pieces.map(normPieza), planchas: pk.plates.map(function (pl) { return { items: pl.items, areaM2: pl.area / 1e6 }; }), canto: g.canto / 1000, cantoG: g.cantoG / 1000, noCabe: pk.unfit });
      var fraccion = plateM2 > 0 ? areaG * (1 + num(S.desp) / 100) / plateM2 : 0;
      var precio = mel.plancha;
      if (q.completas) items.push(['Melamina ' + mel.n + ' · ' + nPl + (nPl === 1 ? ' plancha completa' : ' planchas completas'), nPl * precio, 'mel']);
      else items.push(['Melamina ' + mel.n + ' · ' + fraccion.toFixed(2) + ' planchas de material usado', fraccion * precio, 'mel']);
      pk.plates.forEach(function (pl) {
        plates.push({ tipo: mel.id, nombre: mel.n, pct: plateM2 > 0 ? Math.min(100, pl.area / 1e6 / plateM2 * 100) : 0 });
      });
      planchas += nPl;
      areaM2 += areaG;
      sobranteM2 += Math.max(0, nPl * plateM2 - areaG);
    });
    if (!items.length) items.push(['Melamina · 0.00 planchas de material usado', 0, 'mel']);

    var cantoM = delM + graM;
    if (graM > 0) {
      items.push(['Tapacanto delgado · ' + delM.toFixed(1) + ' m', delCosto, 'canto']);
      items.push(['Tapacanto grueso · ' + graM.toFixed(1) + ' m', graCosto, 'canto']);
    } else items.push(['Tapacanto · ' + delM.toFixed(1) + ' m', delCosto, 'canto']);
    var cantoCosto = delCosto + graCosto;
    if (num(H.bisagra) > 0) items.push(['Bisagras · ' + H.bisagra, num(H.bisagra) * num(P.bisagra)]);
    if (num(H.corredera) > 0) items.push(['Correderas · ' + H.corredera + ' pares', num(H.corredera) * num(P.corredera)]);
    if (num(H.jalador) > 0) items.push(['Jaladores · ' + H.jalador, num(H.jalador) * num(P.jalador)]);
    if (num(H.garrucha) > 0) items.push(['Garruchas · ' + H.garrucha, num(H.garrucha) * num(P.garrucha)]);
    if (num(H.chapa) > 0) items.push(['Chapas · ' + H.chapa, num(H.chapa) * num(P.chapa)]);
    if (num(H.led) > 0) items.push(['Tira LED · ' + H.led + ' m', num(H.led) * num(P.led)]);
    if (num(H.fuente) > 0) items.push(['Fuentes LED · ' + H.fuente, num(H.fuente) * num(P.fuente)]);
    if (num(H.acrilico) > 0) items.push(['Acrílico · ' + H.acrilico + ' m²', num(H.acrilico) * num(P.acrilico)]);

    var modo = q.mo_modo || S.mo_modo || 'porc';
    // Solo corte y canteado: el cliente trae las planchas; el tapacanto va dentro de la tarifa por metro.
    if (modo === 'servicio') items = items.filter(function (it) { return it[2] !== 'mel' && it[2] !== 'canto'; });
    var material = items.reduce(function (a, b) { return a + b[1]; }, 0);
    var mano, manoLabel, manoLineas = null;
    if (modo === 'servicio') {
      var cCanteo = cantoServM * num(S.mo_canteo), cCorte = planchas * num(S.mo_corte);
      mano = cCanteo + cCorte;
      manoLabel = 'Corte y canteado';
      var como = red === '0' ? 'metros exactos' : (red === '0.5' ? 'cada lado al medio metro' : 'cada lado al metro completo');
      manoLineas = [['Canteado · ' + cantoServM.toFixed(1).replace(/\.0$/, '') + ' m (' + como + ') × S/ ' + num(S.mo_canteo), cCanteo]];
      if (cCorte > 0) manoLineas.push(['Corte · ' + planchas + (planchas === 1 ? ' plancha' : ' planchas') + ' × S/ ' + num(S.mo_corte), cCorte]);
    } else if (modo === 'ninguna') {
      mano = 0;
      manoLabel = 'Sin mano de obra (solo material)';
    } else if (modo === 'mueble') {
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
      items: items, material: material, mano: mano, manoLabel: manoLabel, manoLineas: manoLineas, cantoServM: cantoServM, modo: modo,
      ganancia: ganancia, igv: igv, total: total,
      planchas: planchas, areaM2: areaM2, plateM2: plateM2, plates: plates,
      sobranteM2: sobranteM2, cantoM: cantoM, avisos: avisos, usadas: usadas, cortes: cortes, plancha: { l: PL, w: PW }
    };
  }

  var api = {
    DEFAULT_PRICES: DEFAULT_PRICES, DEFAULT_MELAMINAS: DEFAULT_MELAMINAS, DEFAULT_SET: DEFAULT_SET, DEFAULT_HW: DEFAULT_HW,
    num: num, normPieza: normPieza, normPrices: normPrices, pack: pack, calcular: calcular
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Calc = api;
})(typeof window !== 'undefined' ? window : this);
