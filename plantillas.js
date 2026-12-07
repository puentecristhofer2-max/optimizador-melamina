/* Plantillas de muebles: arman la lista de piezas a partir de ancho, alto y fondo.
   Todo en milímetros, melamina de 18 mm. Son un punto de partida: el taller revisa y ajusta.
   Incluyen zócalo opcional. No incluyen el fondo de hardboard ni cajones. */
(function (root) {
  var E = 18;        // espesor de la melamina
  var HOLGURA_ALTO = 4;   // holgura de las puertas en alto
  var HOLGURA_ANCHO = 3;  // holgura entre puertas

  var PLANTILLAS = {
    closet:  { nombre: 'Closet o ropero',          a: 1200, h: 2000, f: 550, p: 2, r: 3, z: 100, puertas: true },
    bajo:    { nombre: 'Mueble bajo con puertas',  a: 1600, h: 500,  f: 400, p: 2, r: 1, z: 100, puertas: true },
    escritorio: { nombre: 'Escritorio',            a: 1400, h: 750,  f: 600, p: 0, r: 0, z: 0, puertas: false }
  };

  function n(v) { var x = Math.round(parseFloat(v)); return isFinite(x) && x > 0 ? x : 0; }

  function bisagrasPorPuerta(altoPuerta) {
    if (altoPuerta <= 900) return 2;
    if (altoPuerta <= 1600) return 3;
    return 4;
  }

  // tipo: 'closet' | 'bajo' | 'escritorio'
  // d: { a, h, f, p, r, z (alto del zócalo, 0 = sin zócalo), cuerpo, puerta }
  function generar(tipo, d) {
    var def = PLANTILLAS[tipo];
    if (!def) return null;
    var A = n(d.a), H = n(d.h), F = n(d.f), P = n(d.p), R = n(d.r), Z = n(d.z);
    // d.cuerpo y d.puerta: id de la melamina de cada parte (puerta vacía = igual que el cuerpo)
    var base = d.cuerpo || 'u';
    var puerta = d.puerta || base;
    var pieces = [], hw = { bisagra: 0, jalador: 0 };

    if (def.puertas) {
      pieces.push({ n: 'Lateral', m: base, l: H, w: F, q: 2, cl: 1, ca: 0 });
      pieces.push({ n: 'Techo y piso', m: base, l: A - 2 * E, w: F, q: 2, cl: 1, ca: 0 });
      if (Z > 0) pieces.push({ n: 'Zócalo', m: base, l: A - 2 * E, w: Z, q: 1, cl: 1, ca: 0 });
      if (R > 0) pieces.push({ n: 'Repisa', m: base, l: A - 2 * E, w: F - 20, q: R, cl: 1, ca: 0 });
      if (P > 0) {
        var altoP = H - HOLGURA_ALTO;
        var anchoP = Math.round(A / P - HOLGURA_ANCHO);
        pieces.push({ n: 'Puerta', m: puerta, l: altoP, w: anchoP, q: P, cl: 2, ca: 2 });
        hw.bisagra = P * bisagrasPorPuerta(altoP);
        hw.jalador = P;
      }
    } else {
      pieces.push({ n: 'Tablero', m: base, l: A, w: F, q: 1, cl: 2, ca: 2 });
      pieces.push({ n: 'Lateral', m: base, l: H - E, w: F - 50, q: 2, cl: 1, ca: 0 });
      if (Z > 0) pieces.push({ n: 'Zócalo', m: base, l: A - 2 * E, w: Z, q: 1, cl: 1, ca: 0 });
      pieces.push({ n: 'Faldón trasero', m: base, l: A - 2 * E, w: 200, q: 1, cl: 1, ca: 0 });
    }
    pieces = pieces.filter(function (p) { return p.l > 0 && p.w > 0 && p.q > 0; });
    return {
      nombre: def.nombre + ' ' + A + ' × ' + H + ' × ' + F + ' mm',
      pieces: pieces, hw: hw
    };
  }

  var api = { PLANTILLAS: PLANTILLAS, generar: generar, ESPESOR: E };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Plantillas = api;
})(typeof window !== 'undefined' ? window : this);
