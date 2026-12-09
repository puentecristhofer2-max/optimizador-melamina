/* Plantillas de muebles: arman la lista de piezas a partir de ancho, alto y fondo, y dibujan un esquema.
   Todo en milímetros, melamina de 18 mm. Son un punto de partida: el taller revisa y ajusta.
   Disposición del frente (de abajo hacia arriba): zócalo, cajones y, encima, las puertas.
   Las puertas y los frentes de cajón van sobrepuestos (cubren los laterales). */
(function (root) {
  var E = 18;   // espesor de la melamina
  var G = 2;    // holgura entre frentes y en los bordes

  var PLANTILLAS = {
    closet:     { nombre: 'Armario o closet',          a: 1200, h: 2000, f: 550, p: 2, r: 3, z: 100, c: 0, hc: 180, cuerpo: true,  puertas: true,  cajones: true,  zocalo: true,  fondo: true, altoc: true },
    bajo:       { nombre: 'Mueble bajo (cocina, TV)',  a: 1200, h: 720,  f: 550, p: 2, r: 1, z: 100, c: 0, hc: 180, cuerpo: true,  puertas: true,  cajones: true,  zocalo: true,  fondo: true, altoc: true },
    alto:       { nombre: 'Mueble alto (colgado)',     a: 1200, h: 700,  f: 330, p: 2, r: 1, z: 0,   c: 0, hc: 180, cuerpo: true,  puertas: true,  cajones: false, zocalo: false, fondo: true  },
    cajonera:   { nombre: 'Cajonera móvil',         a: 400,  h: 630,  f: 450, p: 0, r: 0, z: 0,   c: 2, hc: 0,   gr: 300, cuerpo: true, puertas: false, cajones: true, zocalo: false, fondo: true, movil: true, grande: true },
    escritorio: { nombre: 'Escritorio',                a: 1400, h: 750,  f: 600, p: 0, r: 0, z: 0,   c: 0, hc: 150, cuerpo: false, puertas: false, cajones: false, zocalo: false, fondo: false },
    mesa:       { nombre: 'Mesa',                      a: 1200, h: 750,  f: 700, p: 0, r: 0, z: 0,   c: 0, hc: 150, cuerpo: false, puertas: false, cajones: false, zocalo: false, fondo: false }
  };

  function n(v) { var x = Math.round(parseFloat(v)); return isFinite(x) && x > 0 ? x : 0; }

  function bisagrasPorPuerta(altoPuerta) {
    if (altoPuerta <= 900) return 2;
    if (altoPuerta <= 1600) return 3;
    return 4;
  }

  // Medidas de cada parte del frente y avisos. Lo usan tanto las piezas como el dibujo.
  function layout(tipo, d) {
    var def = PLANTILLAS[tipo];
    if (!def) return null;
    var L = { def: def, A: n(d.a), H: n(d.h), F: n(d.f), avisos: [] };
    L.Z = def.zocalo ? n(d.z) : 0;
    L.C = def.cajones ? n(d.c) : 0;
    L.HC = n(d.hc) || def.hc;
    L.P = def.puertas ? n(d.p) : 0;
    L.R = def.puertas ? n(d.r) : 0;
    L.GR = def.grande ? n(d.gr) : 0;
    L.frentes = [];   // alto de cada frente de cajón, de abajo hacia arriba
    if (L.GR > 0) L.frentes.push(L.GR);
    if (def.movil) {
      // la cajonera llena todo el alto: los frentes chicos se reparten lo que sobra
      var nf = L.C + (L.GR > 0 ? 1 : 0);
      L.HC = L.C > 0 ? Math.floor((L.H - L.GR - (nf + 1) * G) / L.C) : 0;
      if (L.C > 0 && L.HC < 80) L.avisos.push('Los frentes chicos quedan muy bajos (' + L.HC + ' mm). Reduce el cajón grande o los cajones.');
    }
    for (var q = 0; q < L.C; q++) L.frentes.push(L.HC);
    var sumF = 0; L.frentes.forEach(function (h) { sumF += h; });
    L.altoP = L.H - L.Z - sumF - (L.frentes.length + 2) * G;
    L.anchoP = L.P ? Math.round(L.A / L.P - 3) : 0;
    if (!def.movil && L.C > 0 && L.Z + L.C * (L.HC + G) + 2 * E > L.H) L.avisos.push('Los cajones no caben en el alto del mueble: reduce los cajones, su alto o el zócalo.');
    if (L.P > 0 && L.altoP <= 0) L.avisos.push('No queda espacio para puertas: con ese zócalo y esos cajones sobran ' + Math.abs(L.altoP) + ' mm. Pon 0 puertas o reduce el zócalo o los cajones.');
    else if (L.P > 0 && L.altoP < 250) L.avisos.push('Las puertas quedan muy bajas (' + L.altoP + ' mm). Revisa el zócalo y los cajones.');
    return L;
  }

  // tipo: 'closet' | 'bajo' | 'alto' | 'escritorio' | 'mesa'
  // d: { a, h, f, p, r, z (zócalo), c (cajones), hc (alto del frente de cajón), fondo (id del material del fondo, vacío = sin fondo),
  //      cuerpo, puerta (ids de melamina; puerta vacía = igual que el cuerpo) }
  function generar(tipo, d) {
    var L = layout(tipo, d);
    if (!L) return null;
    var A = L.A, H = L.H, F = L.F, def = L.def;
    var base = d.cuerpo || 'u', puerta = d.puerta || base, fondoMat = def.fondo ? (d.fondo || '') : '';
    var pieces = [], hw = { bisagra: 0, jalador: 0, corredera: 0, garrucha: 0, chapa: 0 };

    if (def.cuerpo) {
      pieces.push({ n: 'Lateral', m: base, l: H, w: F, q: 2, cl: 1, ca: 0 });
      pieces.push({ n: 'Techo y piso', m: base, l: A - 2 * E, w: F, q: 2, cl: 1, ca: 0 });
      if (def.movil) pieces.push({ n: 'Listón (delantero y trasero)', m: base, l: A - 2 * E, w: 80, q: 2, cl: 1, ca: 0 });
      if (L.Z > 0) pieces.push({ n: 'Zócalo', m: base, l: A - 2 * E, w: L.Z, q: 1, cl: 1, ca: 0 });
      if (L.R > 0) pieces.push({ n: 'Repisa', m: base, l: A - 2 * E, w: F - 20, q: L.R, cl: 1, ca: 0 });
      if (L.P > 0 && L.altoP > 0) {
        pieces.push({ n: 'Puerta', m: puerta, l: L.altoP, w: L.anchoP, q: L.P, cl: 2, ca: 2 });
        hw.bisagra = L.P * bisagrasPorPuerta(L.altoP);
        hw.jalador = L.P;
      }
      if (fondoMat) pieces.push({ n: 'Fondo del mueble', m: fondoMat, l: Math.max(A, H) - 4, w: Math.min(A, H) - 4, q: 1, cl: 0, ca: 0 });
      if (L.frentes.length > 0) {
        var prof = Math.max(250, Math.floor((F - 50) / 50) * 50);
        var caja = A - 2 * E - 26, nF = L.frentes.length;
        var grupos = {};
        L.frentes.forEach(function (h) { grupos[h] = (grupos[h] || 0) + 1; });
        Object.keys(grupos).forEach(function (h) {
          h = +h; var c = grupos[h], altoC = Math.max(60, h - 40), et = Object.keys(grupos).length > 1 ? ' ' + h : '';
          pieces.push({ n: 'Frente de cajón' + et, m: puerta, l: A - 3, w: h, q: c, cl: 2, ca: 2 });
          pieces.push({ n: 'Lateral de cajón' + et + ' (corredera ' + prof + ')', m: base, l: prof, w: altoC, q: 2 * c, cl: 1, ca: 0 });
          pieces.push({ n: 'Delantero de cajón' + et, m: base, l: caja - 2 * E, w: altoC, q: c, cl: 1, ca: 0 });
          pieces.push({ n: 'Trasero de cajón' + et, m: base, l: caja - 2 * E, w: altoC, q: c, cl: 0, ca: 0 });
        });
        pieces.push({ n: 'Fondo de cajón', m: fondoMat || base, l: caja - 10, w: prof - 10, q: nF, cl: 0, ca: 0 });
        hw.corredera = nF; hw.jalador += nF;
      }
      if (def.movil) { hw.garrucha = 4; hw.chapa = 1; }
    } else if (tipo === 'escritorio') {
      pieces.push({ n: 'Tablero', m: base, l: A, w: F, q: 1, cl: 2, ca: 2 });
      pieces.push({ n: 'Lateral', m: base, l: H - E, w: F - 50, q: 2, cl: 1, ca: 0 });
      pieces.push({ n: 'Faldón trasero', m: base, l: A - 2 * E, w: 200, q: 1, cl: 1, ca: 0 });
    } else { // mesa
      pieces.push({ n: 'Tablero', m: base, l: A, w: F, q: 1, cl: 2, ca: 2 });
      pieces.push({ n: 'Lateral', m: base, l: H - E, w: F - 100, q: 2, cl: 1, ca: 0 });
      pieces.push({ n: 'Faldón (delantero y trasero)', m: base, l: A - 2 * E, w: 100, q: 2, cl: 1, ca: 0 });
    }
    pieces = pieces.filter(function (p) { return p.l > 0 && p.w > 0 && p.q > 0; });
    return { nombre: def.nombre + ' ' + A + ' × ' + H + ' × ' + F + ' mm', pieces: pieces, hw: hw, avisos: L.avisos };
  }

  // ---- Esquema del mueble: vista de frente a la izquierda y vista de lado a la derecha, con las medidas ----
  function r1(x) { return Math.round(x * 10) / 10; }
  function txt(x, y, s, size, extra) {
    return '<text x="' + r1(x) + '" y="' + r1(y) + '" font-size="' + size + '" text-anchor="middle" ' + (extra || 'class="dg-in"') + '>' + s + '</text>';
  }
  function dibujo(tipo, d) {
    var L = layout(tipo, d);
    if (!L || !(L.A > 0 && L.H > 0 && L.F > 0)) return '';
    var A = L.A, H = L.H, F = L.F, VW = 360, VH = 262, mx = 14, mb = 40, my = 10, sepa = 54;
    var s = Math.min((VW - mx - 24 - sepa) / (A + F), (VH - my - mb) / H);
    var x0 = mx, y1 = VH - mb, y0 = y1 - H * s, fw = A * s, t = Math.max(2.5, E * s);
    var o = '';
    // vista de frente
    o += '<rect class="dg-body" x="' + r1(x0) + '" y="' + r1(y0) + '" width="' + r1(fw) + '" height="' + r1(H * s) + '"/>';
    if (L.def.cuerpo) {
      o += '<rect class="dg-side" x="' + r1(x0) + '" y="' + r1(y0) + '" width="' + r1(t) + '" height="' + r1(H * s) + '"/>';
      o += '<rect class="dg-side" x="' + r1(x0 + fw - t) + '" y="' + r1(y0) + '" width="' + r1(t) + '" height="' + r1(H * s) + '"/>';
      var yb = y1;
      if (L.Z > 0) {
        o += '<rect class="dg-zoc" x="' + r1(x0 + t) + '" y="' + r1(yb - L.Z * s) + '" width="' + r1(fw - 2 * t) + '" height="' + r1(L.Z * s) + '"/>';
        if (L.Z * s > 11) o += txt(x0 + fw / 2, yb - L.Z * s / 2 + 3.5, 'Zócalo ' + L.Z, 10);
        yb -= L.Z * s;
      }
      for (var i = 0; i < L.frentes.length; i++) {
        var fh = L.frentes[i], top = yb - (G + fh) * s;
        o += '<rect class="dg-door" x="' + r1(x0) + '" y="' + r1(top) + '" width="' + r1(fw) + '" height="' + r1(fh * s) + '"/>';
        o += '<rect class="dg-handle" x="' + r1(x0 + fw / 2 - 9) + '" y="' + r1(top + 3) + '" width="18" height="3" rx="1.5"/>';
        if (fh * s > 12) o += txt(x0 + fw / 2, top + fh * s / 2 + 6, 'Cajón ' + (A - 3) + ' × ' + fh, 10);
        yb = top;
      }
      if (L.P > 0 && L.altoP > 0) {
        var dw = L.anchoP * s, paso = fw / L.P, dTop = y0 + G * s;
        for (var k = 0; k < L.P; k++) {
          var dx = x0 + k * paso + (paso - dw) / 2;
          o += '<rect class="dg-door" x="' + r1(dx) + '" y="' + r1(dTop) + '" width="' + r1(dw) + '" height="' + r1(L.altoP * s) + '"/>';
          var interior = (k % 2 === 0) ? dx + dw - 6 : dx + 6;
          o += '<circle class="dg-handle" cx="' + r1(interior) + '" cy="' + r1(dTop + L.altoP * s / 2) + '" r="2.6"/>';
          if (dw > 62 && L.altoP * s > 40) {
            o += txt(dx + dw / 2, dTop + L.altoP * s * 0.3, 'Puerta', 10) + txt(dx + dw / 2, dTop + L.altoP * s * 0.3 + 13, L.anchoP + ' × ' + L.altoP, 10);
          }
        }
      }
    } else {
      // escritorio o mesa: tablero arriba, dos laterales y faldón
      o += '<rect class="dg-side" x="' + r1(x0) + '" y="' + r1(y0) + '" width="' + r1(fw) + '" height="' + r1(t) + '"/>';
      o += '<rect class="dg-side" x="' + r1(x0 + t * 0.2) + '" y="' + r1(y0 + t) + '" width="' + r1(t) + '" height="' + r1(H * s - t) + '"/>';
      o += '<rect class="dg-side" x="' + r1(x0 + fw - t * 1.2) + '" y="' + r1(y0 + t) + '" width="' + r1(t) + '" height="' + r1(H * s - t) + '"/>';
      var fh = (tipo === 'mesa' ? 100 : 200) * s;
      o += '<rect class="dg-zoc" x="' + r1(x0 + t * 1.2) + '" y="' + r1(y0 + t) + '" width="' + r1(fw - t * 2.4) + '" height="' + r1(fh) + '"/>';
      if (fh > 11) o += txt(x0 + fw / 2, y0 + t + fh / 2 + 3.5, 'Faldón', 10);
    }
    // vista de lado
    var xs = x0 + fw + sepa, sw = F * s;
    o += '<rect class="dg-body" x="' + r1(xs) + '" y="' + r1(y0) + '" width="' + r1(sw) + '" height="' + r1(H * s) + '"/>';
    if (L.def.cuerpo) {
      if (L.Z > 0) o += '<rect class="dg-zoc" x="' + r1(xs) + '" y="' + r1(y1 - L.Z * s) + '" width="' + r1(sw) + '" height="' + r1(L.Z * s) + '"/>';
      o += '<rect class="dg-side" x="' + r1(xs) + '" y="' + r1(y0) + '" width="' + r1(sw) + '" height="' + r1(t) + '"/>';
      o += '<rect class="dg-side" x="' + r1(xs) + '" y="' + r1(y1 - L.Z * s - t) + '" width="' + r1(sw) + '" height="' + r1(t) + '"/>';
      for (var j = 1; j <= L.R; j++) {
        var ry = (y1 - (L.Z + E) * s) - ((H - L.Z - 2 * E) * s) * j / (L.R + 1);
        o += '<line class="dg-rep" x1="' + r1(xs) + '" x2="' + r1(xs + sw - 2) + '" y1="' + r1(ry) + '" y2="' + r1(ry) + '"/>';
      }
    } else {
      o += '<rect class="dg-side" x="' + r1(xs) + '" y="' + r1(y0) + '" width="' + r1(sw) + '" height="' + r1(t) + '"/>';
      o += '<rect class="dg-side" x="' + r1(xs + sw * 0.12) + '" y="' + r1(y0 + t) + '" width="' + r1(sw * 0.76) + '" height="' + r1(H * s - t) + '"/>';
    }
    o += txt(xs + sw / 2, y0 - 2, 'de lado', 9, 'class="dg-leyenda"');
    o += txt(x0 + fw / 2, y0 - 2, 'de frente', 9, 'class="dg-leyenda"');
    // cotas: ancho (abajo del frente), alto (a la derecha del frente), fondo (abajo del lado)
    var ya = y1 + 14;
    o += '<line class="dg-cota" x1="' + r1(x0) + '" x2="' + r1(x0 + fw) + '" y1="' + r1(ya) + '" y2="' + r1(ya) + '"/>' +
      '<line class="dg-cota" x1="' + r1(x0) + '" x2="' + r1(x0) + '" y1="' + r1(ya - 4) + '" y2="' + r1(ya + 4) + '"/>' +
      '<line class="dg-cota" x1="' + r1(x0 + fw) + '" x2="' + r1(x0 + fw) + '" y1="' + r1(ya - 4) + '" y2="' + r1(ya + 4) + '"/>' +
      txt(x0 + fw / 2, ya + 15, 'Ancho (A) ' + A + ' mm', 11, 'class="dg-med"');
    var xh = x0 + fw + 14;
    o += '<line class="dg-cota" x1="' + r1(xh) + '" x2="' + r1(xh) + '" y1="' + r1(y0) + '" y2="' + r1(y1) + '"/>' +
      '<line class="dg-cota" x1="' + r1(xh - 4) + '" x2="' + r1(xh + 4) + '" y1="' + r1(y0) + '" y2="' + r1(y0) + '"/>' +
      '<line class="dg-cota" x1="' + r1(xh - 4) + '" x2="' + r1(xh + 4) + '" y1="' + r1(y1) + '" y2="' + r1(y1) + '"/>' +
      '<text class="dg-med" font-size="11" text-anchor="middle" transform="translate(' + r1(xh + 14) + ' ' + r1((y0 + y1) / 2) + ') rotate(-90)">Alto (H) ' + H + ' mm</text>';
    o += '<line class="dg-cota" x1="' + r1(xs) + '" x2="' + r1(xs + sw) + '" y1="' + r1(ya) + '" y2="' + r1(ya) + '"/>' +
      '<line class="dg-cota" x1="' + r1(xs) + '" x2="' + r1(xs) + '" y1="' + r1(ya - 4) + '" y2="' + r1(ya + 4) + '"/>' +
      '<line class="dg-cota" x1="' + r1(xs + sw) + '" x2="' + r1(xs + sw) + '" y1="' + r1(ya - 4) + '" y2="' + r1(ya + 4) + '"/>' +
      txt(xs + sw / 2, ya + 15, 'Fondo (F) ' + F + ' mm', 11, 'class="dg-med"');
    return '<svg class="dg" viewBox="0 0 ' + VW + ' ' + VH + '" role="img" aria-label="Esquema del mueble con su ancho, alto y fondo">' + o + '</svg>';
  }

  var COLORES = [
    { n: 'Blanco', h: '#f1f0ec' }, { n: 'Marfil', h: '#e6dcc5' }, { n: 'Gris humo', h: '#8d9096' }, { n: 'Grafito', h: '#4a4d52' },
    { n: 'Negro', h: '#26272a' }, { n: 'Roble claro', h: '#c9a06b' }, { n: 'Cedro', h: '#a8643a' }, { n: 'Nogal', h: '#6b4a35' },
    { n: 'Wengué', h: '#3b2a22' }, { n: 'Azul', h: '#2f4b73' }, { n: 'Verde', h: '#4d6b52' }, { n: 'Terracota', h: '#b45f46' }
  ];
  // Vista de frente limpia, con colores fijos (sirve para mostrar en pantalla y para exportar a imagen).
  function dibujoColor(tipo, d, col) {
    var L = layout(tipo, d);
    if (!L || !(L.A > 0 && L.H > 0 && L.F > 0)) return '';
    var cu = (col && col.cuerpo) || '#f1f0ec', fr = (col && col.frente) || '#c9a06b', ln = '#2a2a2a';
    var A = L.A, H = L.H, F = L.F, VW = 380, VH = 300, m = 14, gp = 26, rue = L.def.movil ? 12 : 0;
    var s = Math.min((VW - 2 * m - gp) / (A + F), (VH - 2 * m - rue) / H);
    var x0 = (VW - (A + F) * s - gp) / 2, y1 = VH - m - rue, y0 = y1 - H * s, fw = A * s, t = Math.max(3, E * s);
    function rc(x, y, w, h, f, ex) { return '<rect x="' + r1(x) + '" y="' + r1(y) + '" width="' + r1(w) + '" height="' + r1(h) + '" fill="' + f + '" stroke="' + ln + '" stroke-width="1.1"' + (ex || '') + '/>'; }
    function jal(x, y, w, h) { return '<rect x="' + r1(x) + '" y="' + r1(y) + '" width="' + r1(w) + '" height="' + r1(h) + '" rx="1.5" fill="#d8d8d8" stroke="' + ln + '" stroke-width="0.6"/>'; }
    var o = '';
    if (L.def.cuerpo) {
      o += rc(x0, y0, fw, H * s, cu);
      var yb = y1;
      if (L.Z > 0) { o += rc(x0 + t, yb - L.Z * s, fw - 2 * t, L.Z * s, cu); yb -= L.Z * s; }
      for (var i = 0; i < L.frentes.length; i++) {
        var top = yb - (G + L.frentes[i]) * s;
        o += rc(x0, top, fw, L.frentes[i] * s, fr) + jal(x0 + fw / 2 - 10, top + 4, 20, 3);
        yb = top;
      }
      if (L.P > 0 && L.altoP > 0) {
        var dw = L.anchoP * s, paso = fw / L.P, dTop = y0 + G * s;
        for (var k = 0; k < L.P; k++) {
          var dx = x0 + k * paso + (paso - dw) / 2;
          o += rc(dx, dTop, dw, L.altoP * s, fr);
          o += jal((k % 2 === 0) ? dx + dw - 7 : dx + 4, dTop + L.altoP * s / 2 - 10, 3, 20);
        }
      } else if (L.P === 0 && L.frentes.length === 0) {
        o += '<text x="' + r1(x0 + fw / 2) + '" y="' + r1(y0 + H * s / 2) + '" font-size="11" text-anchor="middle" fill="#555">Sin puertas</text>';
      }
    } else {
      o += rc(x0, y0, fw, t, cu);
      o += rc(x0 + t * 0.2, y0 + t, t, H * s - t, cu);
      o += rc(x0 + fw - t * 1.2, y0 + t, t, H * s - t, cu);
      o += rc(x0 + t * 1.2, y0 + t, fw - t * 2.4, (tipo === 'mesa' ? 100 : 200) * s, fr);
    }
    if (rue) {
      [x0 + 8, x0 + fw - 8].forEach(function (cx) { o += '<circle cx="' + r1(cx) + '" cy="' + r1(y1 + 6) + '" r="5" fill="#444" stroke="' + ln + '"/>'; });
    }
    var xs = x0 + fw + gp, sw = F * s;
    if (L.def.cuerpo) { o += rc(xs, y0, sw, H * s, cu); if (L.Z > 0) o += rc(xs, y1 - L.Z * s, sw, L.Z * s, cu); }
    else { o += rc(xs, y0, sw, t, cu) + rc(xs + sw * 0.12, y0 + t, sw * 0.76, H * s - t, cu); }
    o += '<text x="' + r1(x0 + fw / 2) + '" y="' + r1(y0 - 3) + '" font-size="9" text-anchor="middle" fill="#666">frente</text><text x="' + r1(xs + sw / 2) + '" y="' + r1(y0 - 3) + '" font-size="9" text-anchor="middle" fill="#666">lado</text>';
    return '<svg xmlns="http://www.w3.org/2000/svg" class="dg-color" viewBox="0 0 ' + VW + ' ' + VH + '" width="' + VW + '" height="' + VH + '" role="img" aria-label="Mueble con los colores elegidos">' + o + '</svg>';
  }

  var api = { PLANTILLAS: PLANTILLAS, COLORES: COLORES, generar: generar, dibujo: dibujo, dibujoColor: dibujoColor, layout: layout, ESPESOR: E };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Plantillas = api;
})(typeof window !== 'undefined' ? window : this);
