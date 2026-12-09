/* Pantallas extra del Cotizador: propuesta para el cliente (PDF) y probador de colores.
   Usa lo que app.js expone en window.App; se carga antes que app.js y consulta App al usarse. */
(function () {
  'use strict';
  var Calc = window.Calc, Tinte = window.Tinte;
  function App() { return window.App; }
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  var COLORES_BASE = [
    { n: 'Blanco', h: '#f1f0ec' }, { n: 'Gris humo', h: '#8d9096' }, { n: 'Negro', h: '#26272a' },
    { n: 'Roble claro', h: '#c9a06b' }, { n: 'Nogal', h: '#6b4a35' }, { n: 'Wengué', h: '#3b2a22' }
  ];

  function digitos(s) { return String(s || '').replace(/\D/g, ''); }
  function telWa(s) { var d = digitos(s); return d.length === 9 ? '51' + d : d; }
  function enlaceProbador(id) { return location.origin + location.pathname + '#/ver/' + id; }

  // Lee una imagen, la reduce a maxLado píxeles y devuelve un PNG en texto (data URL).
  function procesarImagen(file, maxLado) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var s = Math.min(1, maxLado / Math.max(img.width, img.height));
        var w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s));
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        var cx = cv.getContext('2d'); cx.drawImage(img, 0, 0, w, h);
        var transp = Tinte.porcentajeTransparente(cx.getImageData(0, 0, w, h).data);
        res({ url: cv.toDataURL('image/png'), transp: transp, w: w, h: h });
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('No se pudo leer la imagen. Usa un archivo PNG o JPG.')); };
      img.src = url;
    });
  }
  function imagenLiviana(file, maxLado, limite) {
    return procesarImagen(file, maxLado).then(function (r) {
      if (r.url.length <= limite || maxLado <= 500) return r;
      return procesarImagen(file, Math.round(maxLado * 0.7));
    });
  }

  // ============ Propuesta para el cliente ============
  function lista(q, r) {
    var d = q.data || {}, hw = d.hw || {}, n = Calc.num, out = [];
    var nom = (r && r.usadas && r.usadas.length) ? r.usadas : [];
    if (r && r.modo === 'servicio') {
      out.push('Servicio de corte y canteado de melamina (' + Calc.num(r.planchas) + (r.planchas === 1 ? ' plancha' : ' planchas') + ', ' + (Math.round(r.cantoServM * 10) / 10) + ' m de canto)');
      return out;
    }
    var sinMO = r && r.modo === 'ninguna';
    var mel = (sinMO ? 'Melamina de 18 mm' : 'Fabricación en melamina de 18 mm') + (nom.length ? ' (' + nom.join(', ') + ')' : '');
    out.push(mel + (sinMO ? ', cortada y con tapacanto' : ', con tapacanto'));
    var her = [];
    if (n(hw.bisagra) > 0) her.push(n(hw.bisagra) + ' bisagras');
    if (n(hw.corredera) > 0) her.push(n(hw.corredera) + ' pares de correderas');
    if (n(hw.jalador) > 0) her.push(n(hw.jalador) + ' jaladores');
    if (n(hw.garrucha) > 0) her.push(n(hw.garrucha) + ' garruchas');
    if (n(hw.chapa) > 0) her.push(n(hw.chapa) + (n(hw.chapa) === 1 ? ' chapa' : ' chapas'));
    if (her.length) out.push('Herrajes: ' + her.join(', '));
    if (n(hw.led) > 0) out.push('Iluminación LED: ' + n(hw.led) + ' m de tira' + (n(hw.fuente) > 0 ? ' con fuente' : ''));
    if (n(hw.acrilico) > 0) out.push('Detalles en acrílico: ' + n(hw.acrilico) + ' m²');
    return out;
  }

  function vistaPropuesta(id) {
    var a = App(), esc = a.esc, money = a.money;
    function pintar(q) {
      var set = a.S.set, c = a.ctx(q.data), r = Calc.calcular(q.data, c.P, c.Sx);
      var fecha = new Date(q.fecha || Date.now());
      var fechaTxt = fecha.toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' });
      var validez = Calc.num(set.validez), adelanto = Calc.num(set.adelanto);
      var nombre = set.taller_nombre || '';
      var cab = !(set.logo || nombre || set.taller_tel) ? '' : '<div class="h-cab">' + (set.logo ? '<img class="h-logo" src="' + esc(set.logo) + '" alt="Logo">' : '') +
        '<div><div class="h-taller">' + esc(nombre) + '</div>' + (set.taller_tel ? '<div class="h-sub">Tel. / WhatsApp: ' + esc(set.taller_tel) + '</div>' : '') + '</div></div>';
      var inc = lista(q, r).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('');
      var html =
        '<div class="noprint prop-barra"><button type="button" class="primary" id="compartir">Compartir PDF</button>' +
        '<button type="button" id="descargar">Descargar PDF</button>' +
        '<button type="button" id="imprimir">Imprimir</button>' +
        '<button type="button" id="volver">Volver</button>' +
        '<p class="note" style="margin:0;flex-basis:100%" id="pdf-msg" aria-live="polite">Para agregar tu logo y condiciones, ve a Mis precios, sección Datos del taller.</p></div>' +
        '<article class="hoja">' + cab +
        '<h1 class="h-titulo">Propuesta de trabajo</h1>' +
        '<div class="h-meta"><div><span>Cliente</span><strong>' + esc(q.client || 'Cliente') + '</strong></div>' +
        '<div><span>Mueble</span><strong>' + esc(q.furniture || 'Mueble de melamina') + '</strong></div>' +
        '<div><span>Fecha</span><strong>' + esc(fechaTxt) + '</strong></div></div>' +
        '<h2 class="h-sec">Incluye</h2><ul class="h-lista">' + inc + '</ul>' +
        '<div class="h-precio"><span>Precio total' + (q.data.igv ? ' (incluye IGV)' : '') + '</span><strong>' + money(r.total) + '</strong>' +
        (adelanto > 0 ? '<em>Adelanto para iniciar (' + adelanto + '%): ' + money(r.total * adelanto / 100) + '</em>' : '') + '</div>' +
        (validez > 0 ? '<p class="h-nota">Propuesta válida por ' + validez + ' días desde su fecha.</p>' : '') +
        (set.condiciones ? '<h2 class="h-sec">Condiciones</h2><p class="h-cond">' + esc(set.condiciones) + '</p>' : '') +
        '</article>';
      a.root.innerHTML = html;
      document.title = 'Propuesta ' + (q.client || '') ;
      a.$('#imprimir').addEventListener('click', function () { window.print(); });
      var modelo = {
        taller: nombre, tel: set.taller_tel || '', cliente: q.client || 'Cliente', mueble: q.furniture || 'Mueble de melamina',
        fecha: fechaTxt, incluye: lista(q, r), totalTxt: money(r.total), igv: !!q.data.igv,
        adelanto: adelanto, adelantoTxt: money(r.total * adelanto / 100), validez: validez, condiciones: set.condiciones || ''
      };
      var nombreArchivo = ('Propuesta - ' + modelo.cliente + ' - ' + modelo.mueble).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) + '.pdf';
      function hacerPdf() {
        var pdfMsg = a.$('#pdf-msg');
        var conLogo = set.logo ? window.Pdf.logoJpeg(set.logo).catch(function () { return null; }) : Promise.resolve(null);
        return conLogo.then(function (logo) {
          return new Blob([window.Pdf.propuesta(modelo, logo, window.Pdf.medidorCanvas())], { type: 'application/pdf' });
        }).catch(function () { pdfMsg.textContent = 'No se pudo armar el PDF. Usa el botón Imprimir.'; return null; });
      }
      function bajar(blob) {
        var u = URL.createObjectURL(blob), l = document.createElement('a');
        l.href = u; l.download = nombreArchivo; document.body.appendChild(l); l.click(); l.remove();
        setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
      }
      a.$('#descargar').addEventListener('click', function () {
        hacerPdf().then(function (b) { if (b) { bajar(b); a.$('#pdf-msg').textContent = 'PDF descargado. Búscalo en tus descargas y envíalo por WhatsApp.'; } });
      });
      a.$('#compartir').addEventListener('click', function () {
        hacerPdf().then(function (b) {
          if (!b) return;
          var f = new File([b], nombreArchivo, { type: 'application/pdf' });
          if (navigator.canShare && navigator.canShare({ files: [f] })) {
            navigator.share({ files: [f], title: nombreArchivo }).catch(function (e) {
              if (e && e.name !== 'AbortError') { bajar(b); a.$('#pdf-msg').textContent = 'No se pudo abrir el menú de compartir. Se descargó el PDF.'; }
            });
          } else {
            bajar(b); a.$('#pdf-msg').textContent = 'Tu navegador no comparte archivos. Se descargó el PDF: envíalo por WhatsApp desde tus descargas.';
          }
        });
      });
      a.$('#volver').addEventListener('click', function () {
        document.title = 'Cotizador de muebles';
        if (id) return a.go('cotizaciones');
        a.S.keep = true; a.go('nueva' + (a.S.q && a.S.q.id ? '/' + a.S.q.id : ''));
      });
    }
    if (id) {
      a.root.innerHTML = '<p class="loading">Cargando…</p>';
      a.sb.from('quotes').select('*').eq('id', id).maybeSingle().then(function (r) {
        if (!r.data) return a.go('cotizaciones');
        pintar({ client: r.data.client, furniture: r.data.furniture, data: r.data.data || {}, fecha: r.data.created_at });
      });
    } else {
      if (!a.S.q) return a.go('nueva');
      pintar({ client: a.S.q.client, furniture: a.S.q.furniture, data: a.S.q.data, fecha: new Date().toISOString() });
    }
  }

  // ============ Hoja de corte para el taller ============
  function textoCantos(d, g) {
    d = Calc.num(d); g = Calc.num(g);
    var t = [];
    if (g) t.push(g + (g === 1 ? ' grueso' : ' gruesos'));
    if (d) t.push(d + (d === 1 ? ' delgado' : ' delgados'));
    return t.length ? t.join(' + ') : '—';
  }
  function dibujoPlancha(pl, PL, PW) {
    var cuerpo = pl.items.map(function (it) {
      var ancho = it.a / PL, txt = '';
      var fs = Math.max(PL / 70, Math.min(it.b / 4, PL / 38));
      if (ancho > 0.09 && it.b > PW * 0.06) {
        txt = '<text x="' + (it.x + it.a / 2) + '" y="' + (it.y + it.b / 2 - fs * 0.15) + '" text-anchor="middle" font-size="' + fs.toFixed(0) + '" font-weight="600">' + escHtml(it.n) + '</text>' +
          '<text x="' + (it.x + it.a / 2) + '" y="' + (it.y + it.b / 2 + fs * 1.05) + '" text-anchor="middle" font-size="' + (fs * 0.85).toFixed(0) + '">' + Math.round(it.rot ? it.b : it.a) + ' × ' + Math.round(it.rot ? it.a : it.b) + (it.rot ? ' ↻' : '') + '</text>';
      } else if (ancho > 0.03) {
        txt = '<text x="' + (it.x + it.a / 2) + '" y="' + (it.y + it.b / 2 + fs * 0.35) + '" text-anchor="middle" font-size="' + (fs * 0.9).toFixed(0) + '">' + escHtml(String(it.n).slice(0, 3)) + '</text>';
      }
      return '<rect x="' + it.x + '" y="' + it.y + '" width="' + it.a + '" height="' + it.b + '" fill="#e7efe9" stroke="#1b2420" stroke-width="' + (PL / 600).toFixed(1) + '"/>' + txt;
    }).join('');
    return '<svg class="plancha-svg" viewBox="0 0 ' + PL + ' ' + PW + '" role="img" aria-label="Plancha de ' + PL + ' por ' + PW + ' milímetros">' +
      '<rect x="0" y="0" width="' + PL + '" height="' + PW + '" fill="#fff" stroke="#1b2420" stroke-width="' + (PL / 300).toFixed(1) + '"/>' + cuerpo + '</svg>';
  }
  function escHtml(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  function vistaCorte(id) {
    var a = App(), esc = a.esc;
    function pintar(q) {
      var set = a.S.set, c = a.ctx(q.data), r = Calc.calcular(q.data, c.P, c.Sx);
      var PL = r.plancha.l, PW = r.plancha.w, hw = Object.assign({}, Calc.DEFAULT_HW, q.data.hw || {}), n = Calc.num;
      var fechaTxt = new Date(q.fecha || Date.now()).toLocaleDateString('es-PE', { day: 'numeric', month: 'long', year: 'numeric' });
      var cab = '<div class="h-cab">' + (set.logo ? '<img class="h-logo" src="' + esc(set.logo) + '" alt="Logo">' : '') +
        '<div><div class="h-taller">' + esc(set.taller_nombre || '') + '</div>' + (set.taller_tel ? '<div class="h-sub">Tel. / WhatsApp: ' + esc(set.taller_tel) + '</div>' : '') + '</div></div>';
      var totalPiezas = 0;
      var secciones = r.cortes.map(function (m) {
        var filas = m.piezas.map(function (p, i) {
          var cant = Math.floor(n(p.q)); totalPiezas += cant;
          return '<tr><td>' + (i + 1) + '</td><td>' + esc(p.n || 'Pieza') + '</td><td class="num">' + cant + '</td><td class="num">' + n(p.l) + '</td><td class="num">' + n(p.w) + '</td>' +
            '<td>' + esc(textoCantos(p.cl, p.clg)) + '</td><td>' + esc(textoCantos(p.ca, p.cag)) + '</td></tr>';
        }).join('');
        var dib = m.planchas.map(function (pl, i) {
          return '<figure class="plancha"><figcaption>Plancha ' + (i + 1) + ' de ' + m.planchas.length + ' · aprovechada ' + Math.min(100, pl.areaM2 / (PL * PW / 1e6) * 100).toFixed(0) + '%</figcaption>' + dibujoPlancha(pl, PL, PW) + '</figure>';
        }).join('');
        return '<section class="corte-sec"><h2 class="h-sec">' + esc(m.n) + (m.veta ? ' · no girar las piezas (veta)' : '') + '</h2>' +
          '<p class="h-nota" style="margin:0 0 6px">' + m.planchas.length + (m.planchas.length === 1 ? ' plancha' : ' planchas') + ' de ' + PL + ' × ' + PW + ' mm · tapacanto: ' + m.canto.toFixed(1) + ' m delgado, ' + m.cantoG.toFixed(1) + ' m grueso</p>' +
          '<div class="tbl"><table class="corte-tabla"><thead><tr><th>N°</th><th>Pieza</th><th>Cant.</th><th>Largo (mm)</th><th>Ancho (mm)</th><th>Cantos largos</th><th>Cantos cortos</th></tr></thead><tbody>' + filas + '</tbody></table></div>' +
          (m.noCabe ? '<div class="warnbox">' + m.noCabe + ' pieza(s) no caben en la plancha: revisa las medidas.</div>' : '') +
          '<div class="planchas">' + dib + '</div></section>';
      }).join('');
      var her = [];
      if (n(hw.bisagra) > 0) her.push(n(hw.bisagra) + ' bisagras');
      if (n(hw.corredera) > 0) her.push(n(hw.corredera) + ' pares de correderas');
      if (n(hw.jalador) > 0) her.push(n(hw.jalador) + ' jaladores');
      if (n(hw.garrucha) > 0) her.push(n(hw.garrucha) + ' garruchas');
      if (n(hw.chapa) > 0) her.push(n(hw.chapa) + (n(hw.chapa) === 1 ? ' chapa' : ' chapas'));
    if (n(hw.garrucha) > 0) her.push(n(hw.garrucha) + ' garruchas');
    if (n(hw.chapa) > 0) her.push(n(hw.chapa) + (n(hw.chapa) === 1 ? ' chapa' : ' chapas'));
      if (n(hw.led) > 0) her.push(n(hw.led) + ' m de tira LED');
      if (n(hw.fuente) > 0) her.push(n(hw.fuente) + ' fuentes LED');
      if (n(hw.acrilico) > 0) her.push(n(hw.acrilico) + ' m² de acrílico');
      a.root.innerHTML =
        '<div class="noprint prop-barra"><button type="button" class="primary" id="imprimir">Imprimir o guardar como PDF</button><button type="button" id="volver">Volver</button>' +
        '<p class="note" style="margin:0;flex-basis:100%">En la ventana de impresión elige "Guardar como PDF" para enviarla por WhatsApp. No muestra precios.</p></div>' +
        '<article class="hoja corte">' + cab + '<h1 class="h-titulo">Hoja de corte</h1>' +
        '<div class="h-meta"><div><span>Cliente</span><strong>' + esc(q.client || 'Cliente') + '</strong></div>' +
        '<div><span>Mueble</span><strong>' + esc(q.furniture || 'Mueble de melamina') + '</strong></div>' +
        '<div><span>Fecha</span><strong>' + esc(fechaTxt) + '</strong></div></div>' +
        (r.cortes.length ? secciones : '<p class="h-nota">Agrega piezas con medidas para ver la hoja de corte.</p>') +
        '<section class="corte-sec"><h2 class="h-sec">Resumen</h2><ul class="h-lista"><li>Total de piezas: ' + totalPiezas + '</li><li>Planchas: ' + r.planchas + '</li><li>Tapacanto: ' + r.cantoM.toFixed(1) + ' m</li>' +
        (her.length ? '<li>Herrajes y extras: ' + esc(her.join(', ')) + '</li>' : '') + '</ul>' +
        '<p class="h-nota">Medidas en milímetros. El acomodo en la plancha es una guía: el operario puede ajustarlo. ↻ = pieza girada.</p></section></article>';
      document.title = 'Hoja de corte ' + (q.client || '');
      a.$('#imprimir').addEventListener('click', function () { window.print(); });
      a.$('#volver').addEventListener('click', function () {
        document.title = 'Cotizador de muebles';
        if (id) return a.go('cotizaciones');
        a.S.keep = true; a.go('nueva' + (a.S.q && a.S.q.id ? '/' + a.S.q.id : ''));
      });
    }
    if (id) {
      a.root.innerHTML = '<p class="loading">Cargando…</p>';
      a.sb.from('quotes').select('*').eq('id', id).maybeSingle().then(function (r) {
        if (!r.data) return a.go('cotizaciones');
        pintar({ client: r.data.client, furniture: r.data.furniture, data: r.data.data || {}, fecha: r.data.created_at });
      });
    } else {
      if (!a.S.q) return a.go('nueva');
      pintar({ client: a.S.q.client, furniture: a.S.q.furniture, data: a.S.q.data, fecha: new Date().toISOString() });
    }
  }

  // ============ Probador de colores: pantalla del taller ============
  var nuevo = null;
  function reiniciarNuevo() {
    nuevo = { nombre: '', imagen: '', transp: 100, mask: null, modo: 'probar', herr: 'varita', tol: 35, pin: 6, deshacer: [], prev: -1, colores: COLORES_BASE.map(function (c) { return { n: c.n, h: c.h }; }), whatsapp: '' };
  }

  function vistaProbadores() {
    var a = App(), esc = a.esc, $ = a.$;
    if (!nuevo) reiniciarNuevo();
    if (!nuevo.whatsapp) nuevo.whatsapp = a.S.set.taller_tel || '';
    var activa = a.cuentaActiva();

    var inner =
      '<section class="card"><div class="card-head"><h2>Mis probadores</h2></div>' +
      '<p class="hint" style="margin-top:0">Un probador deja que tu cliente cambie el color de un mueble en su celular y te pida la cotización por WhatsApp. Se comparte con un enlace, sin que el cliente cree cuenta.</p>' +
      '<div id="pr-lista" class="pr-lista"><p class="muted">Cargando…</p></div></section>' +
      '<section class="card" style="margin-top:16px"><h2>Nuevo probador</h2>' +
      '<div class="stack" style="margin-top:12px">' +
      '<div><label for="pr-nombre">Nombre del mueble</label><input type="text" id="pr-nombre" value="' + esc(nuevo.nombre) + '" placeholder="Ej: Closet moderno 2 puertas"></div>' +
      '<div><label for="pr-img">Foto o imagen del mueble</label><input type="file" id="pr-img" accept="image/png,image/jpeg,image/webp"></div>' +
      '<div id="pr-prev"></div>' +
      '<div><label>Colores que podrá elegir el cliente</label><div id="pr-colores" class="pr-colores"></div>' +
      '<div class="actions" style="margin-top:8px"><button type="button" id="pr-addc">+ Agregar color</button></div></div>' +
      '<div><label for="pr-wa">WhatsApp donde recibirás los pedidos</label><input type="text" id="pr-wa" inputmode="tel" value="' + esc(nuevo.whatsapp) + '" placeholder="Ej: 987654321"></div>' +
      '<p class="note" style="margin:0">Los colores se aplican como un tinte que conserva luces y sombras. Sirve muy bien para colores lisos. No reproduce la textura de la veta de la madera. El cliente verá un aviso de que los colores son referenciales.</p>' +
      '<div class="actions" style="margin:0"><button type="button" class="primary" id="pr-guardar"' + (activa ? '' : ' disabled') + '>Guardar probador</button></div>' +
      (activa ? '' : '<p class="note">Tu prueba terminó: activa tu cuenta para crear probadores.</p>') +
      '<div class="msg" id="pr-msg" aria-live="polite"></div></div></section>';
    a.shell('probadores', inner);

    // Editor de la zona a pintar + prueba de colores sobre la imagen.
    var cache = null, trazo = null;
    function marcados() { var m = nuevo.mask; if (!m) return false; for (var i = 0; i < m.length; i++) if (m[i]) return true; return false; }
    function guardarDeshacer() {
      if (!nuevo.mask) return;
      nuevo.deshacer.push(new Uint8Array(nuevo.mask)); if (nuevo.deshacer.length > 12) nuevo.deshacer.shift();
    }
    function render() {
      var cv = document.getElementById('pr-cv'); if (!cv || !cache || cache.src !== nuevo.imagen) return;
      var w = cache.w, h = cache.h, n = w * h, base = cache.base.data, m = nuevo.mask, hay = marcados();
      if (cv.width !== w) { cv.width = w; cv.height = h; }
      var cx = cv.getContext('2d'), out = cx.createImageData(w, h), d = out.data, i, k;
      var col = nuevo.colores[nuevo.prev];
      if (nuevo.modo === 'probar' && col && nuevo.prev >= 0) {
        var lmSum = 0, lmPeso = 0;
        for (i = 0, k = 0; i < n; i++, k += 4) {
          var a = base[k + 3]; if (!a || (hay && !m[i])) continue;
          lmSum += (0.2126 * base[k] + 0.7152 * base[k + 1] + 0.0722 * base[k + 2]) * a; lmPeso += a;
        }
        var lm = lmPeso ? lmSum / lmPeso : 128, c = Tinte.hexToRgb(col.h);
        for (i = 0, k = 0; i < n; i++, k += 4) {
          var al = base[k + 3];
          if (!al || (hay && !m[i])) { d[k] = base[k]; d[k + 1] = base[k + 1]; d[k + 2] = base[k + 2]; d[k + 3] = al; continue; }
          var sh = (0.2126 * base[k] + 0.7152 * base[k + 1] + 0.0722 * base[k + 2]) / (lm < 1 ? 1 : lm);
          sh = sh < 0.3 ? 0.3 : (sh > 1.6 ? 1.6 : sh);
          d[k] = Math.min(255, c[0] * sh); d[k + 1] = Math.min(255, c[1] * sh); d[k + 2] = Math.min(255, c[2] * sh); d[k + 3] = al;
        }
      } else {
        var marcando = nuevo.modo === 'marcar';
        for (i = 0, k = 0; i < n; i++, k += 4) {
          if (marcando && m[i]) {
            d[k] = base[k] * 0.45 + 11; d[k + 1] = base[k + 1] * 0.45 + 105; d[k + 2] = base[k + 2] * 0.45 + 66; d[k + 3] = 255;
          } else { d[k] = base[k]; d[k + 1] = base[k + 1]; d[k + 2] = base[k + 2]; d[k + 3] = base[k + 3]; }
        }
      }
      cx.putImageData(out, 0, 0);
    }
    function varita(x, y) {
      var w = cache.w, h = cache.h, base = cache.base.data, m = nuevo.mask;
      x = Math.max(0, Math.min(w - 1, x | 0)); y = Math.max(0, Math.min(h - 1, y | 0));
      var s0 = (y * w + x) * 4; if (!base[s0 + 3]) return;
      var r0 = base[s0], g0 = base[s0 + 1], b0 = base[s0 + 2], lim = Math.pow(nuevo.tol * 2, 2);
      var visto = new Uint8Array(w * h), pila = [y * w + x]; visto[y * w + x] = 1;
      while (pila.length) {
        var p = pila.pop(), k = p * 4;
        var dr = base[k] - r0, dg = base[k + 1] - g0, db = base[k + 2] - b0;
        if (!base[k + 3] || dr * dr + dg * dg + db * db > lim) continue;
        m[p] = 1;
        var px = p % w;
        if (px > 0 && !visto[p - 1]) { visto[p - 1] = 1; pila.push(p - 1); }
        if (px < w - 1 && !visto[p + 1]) { visto[p + 1] = 1; pila.push(p + 1); }
        if (p >= w && !visto[p - w]) { visto[p - w] = 1; pila.push(p - w); }
        if (p < w * (h - 1) && !visto[p + w]) { visto[p + w] = 1; pila.push(p + w); }
      }
    }
    function pincel(x, y, val) {
      var w = cache.w, h = cache.h, base = cache.base.data, m = nuevo.mask, r = Math.max(2, nuevo.pin * Math.max(w, h) / 200), r2 = r * r;
      for (var yy = Math.max(0, Math.floor(y - r)); yy <= Math.min(h - 1, Math.ceil(y + r)); yy++) {
        for (var xx = Math.max(0, Math.floor(x - r)); xx <= Math.min(w - 1, Math.ceil(x + r)); xx++) {
          var dx = xx - x, dy = yy - y;
          if (dx * dx + dy * dy <= r2 && base[(yy * w + xx) * 4 + 3]) m[yy * w + xx] = val;
        }
      }
    }
    function pintarPrev() {
      var p = $('#pr-prev');
      if (!nuevo.imagen) { p.innerHTML = ''; return; }
      if (nuevo.prev == null || nuevo.prev >= nuevo.colores.length) nuevo.prev = -1;
      var marcar = nuevo.modo === 'marcar';
      var herr = [['varita', 'Varita'], ['pincel', 'Pincel'], ['borrador', 'Borrador']].map(function (x) {
        return '<button type="button" class="' + (nuevo.herr === x[0] ? 'primary' : '') + '" data-herr="' + x[0] + '">' + x[1] + '</button>';
      }).join('');
      var sw = '<button type="button" class="sw sw-orig' + (nuevo.prev === -1 ? ' sel' : '') + '" data-pv="-1" title="Original" aria-label="Original"></button>' +
        nuevo.colores.map(function (c, i) {
          return '<button type="button" class="sw' + (nuevo.prev === i ? ' sel' : '') + '" data-pv="' + i + '" title="' + esc(c.n) + '" aria-label="' + esc(c.n) + '" style="background:' + esc(c.h) + '"></button>';
        }).join('');
      p.innerHTML =
        '<div class="pr-modos"><button type="button" class="' + (marcar ? 'primary' : '') + '" data-modo="marcar">1. Marcar la zona</button>' +
        '<button type="button" class="' + (marcar ? '' : 'primary') + '" data-modo="probar">2. Probar colores</button></div>' +
        '<canvas id="pr-cv" class="pr-prev" aria-label="Vista previa del mueble"></canvas>' +
        (marcar
          ? '<div class="pr-herr"><div class="pr-modos">' + herr + '<button type="button" data-act="deshacer">Deshacer</button><button type="button" data-act="limpiar">Borrar marca</button></div>' +
            '<label>Parecido de color de la varita: <span id="v-tol">' + nuevo.tol + '</span></label><input type="range" min="5" max="100" value="' + nuevo.tol + '" data-sl="tol">' +
            '<label>Tamaño del pincel: <span id="v-pin">' + nuevo.pin + '</span></label><input type="range" min="1" max="20" value="' + nuevo.pin + '" data-sl="pin"></div>' +
            '<p class="note" style="margin:6px 0 0">Toca con la <strong>varita</strong> el mueble: se marca en verde todo lo parecido. Con el <strong>pincel</strong> agregas y con el <strong>borrador</strong> quitas. Solo lo marcado cambia de color; lo demás queda como está. Si no marcas nada, cambia toda la imagen.</p>'
          : '<div class="pr-sw" id="pr-sw">' + sw + '</div><p class="note" style="margin:6px 0 0">Toca un color para probarlo' + (marcados() ? ' en la zona marcada' : ' sobre tu imagen') + '.</p>') +
        (nuevo.transp < 5 && !marcados() && !marcar ? '<div class="warnbox">Esta imagen tiene fondo: el color también cambiará el fondo. Vuelve a "1. Marcar la zona" y toca el mueble con la varita.</div>' : '');
      if (cache && cache.src === nuevo.imagen) return render();
      var img = new Image(), src = nuevo.imagen;
      img.onload = function () {
        var c2 = document.createElement('canvas'); c2.width = img.naturalWidth; c2.height = img.naturalHeight;
        var x2 = c2.getContext('2d'); x2.drawImage(img, 0, 0);
        cache = { src: src, w: c2.width, h: c2.height, base: x2.getImageData(0, 0, c2.width, c2.height) };
        nuevo.mask = new Uint8Array(c2.width * c2.height);
        render();
      };
      img.src = src;
    }
    // Arma el PNG final: los píxeles marcados llevan opacidad 254 y el resto 255.
    function empaquetar() {
      if (!cache || cache.src !== nuevo.imagen) return nuevo.imagen;
      var data = new Uint8ClampedArray(cache.base.data), m = nuevo.mask, hay = marcados(), cambio = false;
      for (var i = 0, k = 3; i < m.length; i++, k += 4) {
        var a = data[k];
        if (hay && m[i] && a === 255) { data[k] = Tinte.MARCA; cambio = true; }
        else if (a === Tinte.MARCA) { data[k] = 255; cambio = true; }
      }
      if (!cambio) return nuevo.imagen;
      var cv = document.createElement('canvas'); cv.width = cache.w; cv.height = cache.h;
      cv.getContext('2d').putImageData(new ImageData(data, cache.w, cache.h), 0, 0);
      return cv.toDataURL('image/png');
    }
    function pintarColores() {
      $('#pr-colores').innerHTML = nuevo.colores.map(function (c, i) {
        return '<div class="pr-color" data-i="' + i + '"><input type="color" data-k="h" value="' + esc(c.h) + '" aria-label="Color">' +
          '<input type="text" data-k="n" value="' + esc(c.n) + '" aria-label="Nombre del color">' +
          '<button type="button" class="del" data-del="' + i + '" aria-label="Quitar color">✕</button></div>';
      }).join('');
      if ($('#pr-prev')) pintarPrev();
    }
    function cargarLista() {
      a.sb.from('probadores').select('id, nombre, imagen, colores, created_at').order('created_at', { ascending: false }).then(function (r) {
        var box = $('#pr-lista');
        if (!box) return;
        var ls = r.data || [];
        if (!ls.length) { box.innerHTML = '<div class="empty">Aún no tienes probadores. Crea el primero abajo.</div>'; return; }
        box.innerHTML = ls.map(function (p) {
          var link = enlaceProbador(p.id);
          return '<div class="pr-item"><img class="pr-thumb" src="' + esc(p.imagen) + '" alt="">' +
            '<div class="pr-info"><div class="t">' + esc(p.nombre || 'Sin nombre') + '</div>' +
            '<div class="s">' + (p.colores || []).length + ' colores</div>' +
            '<input type="text" readonly value="' + esc(link) + '" aria-label="Enlace para el cliente" onfocus="this.select()"></div>' +
            '<div class="acts"><button type="button" data-copy="' + esc(link) + '">Copiar enlace</button>' +
            '<a class="btn" href="' + esc(link) + '" target="_blank" rel="noopener">Abrir</a>' +
            '<button type="button" data-borrar="' + p.id + '">Borrar</button></div></div>';
        }).join('');
      });
    }
    pintarPrev(); pintarColores(); cargarLista();

    $('#pr-nombre').addEventListener('input', function (e) { nuevo.nombre = e.target.value; });
    $('#pr-wa').addEventListener('input', function (e) { nuevo.whatsapp = e.target.value; });
    $('#pr-img').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0], msg = $('#pr-msg');
      if (!f) return;
      a.setMsg(msg, 'Procesando imagen…');
      imagenLiviana(f, 900, 1600000).then(function (r) {
        if (r.url.length > 3000000) throw new Error('La imagen es muy pesada. Usa una más pequeña.');
        nuevo.imagen = r.url; nuevo.transp = r.transp; cache = null; nuevo.mask = null; nuevo.deshacer = [];
        nuevo.modo = r.transp < 5 ? 'marcar' : 'probar'; nuevo.prev = -1;
        a.setMsg(msg, ''); pintarPrev();
      }).catch(function (err) { a.setMsg(msg, err.message, 'err'); });
    });
    $('#pr-colores').addEventListener('input', function (e) {
      var row = e.target.closest('.pr-color'); if (!row || !e.target.dataset.k) return;
      var idx = parseInt(row.dataset.i, 10);
      nuevo.colores[idx][e.target.dataset.k] = e.target.value;
      if (e.target.dataset.k === 'h' && nuevo.imagen) { nuevo.prev = idx; nuevo.modo = 'probar'; pintarPrev(); }
    });
    var prev = $('#pr-prev');
    prev.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.pv !== undefined) { nuevo.prev = parseInt(b.dataset.pv, 10); return pintarPrev(); }
      if (b.dataset.modo) { nuevo.modo = b.dataset.modo; if (nuevo.modo === 'probar' && nuevo.prev < 0 && nuevo.colores.length) nuevo.prev = 0; return pintarPrev(); }
      if (b.dataset.herr) { nuevo.herr = b.dataset.herr; return pintarPrev(); }
      if (b.dataset.act === 'deshacer' && nuevo.deshacer.length) { nuevo.mask = nuevo.deshacer.pop(); render(); }
      if (b.dataset.act === 'limpiar' && cache) { guardarDeshacer(); nuevo.mask = new Uint8Array(cache.w * cache.h); render(); }
    });
    prev.addEventListener('input', function (e) {
      var sl = e.target.dataset.sl; if (!sl) return;
      nuevo[sl] = parseInt(e.target.value, 10);
      var v = document.getElementById(sl === 'tol' ? 'v-tol' : 'v-pin'); if (v) v.textContent = nuevo[sl];
    });
    function punto(e) {
      var cv = e.target, r = cv.getBoundingClientRect();
      return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height };
    }
    prev.addEventListener('pointerdown', function (e) {
      if (e.target.id !== 'pr-cv' || nuevo.modo !== 'marcar' || !cache) return;
      e.preventDefault();
      var pt = punto(e); guardarDeshacer();
      if (nuevo.herr === 'varita') { varita(pt.x, pt.y); render(); return; }
      trazo = { x: pt.x, y: pt.y, val: nuevo.herr === 'pincel' ? 1 : 0 };
      try { e.target.setPointerCapture(e.pointerId); } catch (err) {}
      pincel(pt.x, pt.y, trazo.val); render();
    });
    prev.addEventListener('pointermove', function (e) {
      if (!trazo || e.target.id !== 'pr-cv') return;
      var pt = punto(e), dx = pt.x - trazo.x, dy = pt.y - trazo.y, n = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) / 3));
      for (var i = 1; i <= n; i++) pincel(trazo.x + dx * i / n, trazo.y + dy * i / n, trazo.val);
      trazo.x = pt.x; trazo.y = pt.y; render();
    });
    function finTrazo() { trazo = null; }
    prev.addEventListener('pointerup', finTrazo); prev.addEventListener('pointercancel', finTrazo);
    $('#pr-colores').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || b.dataset.del === undefined) return;
      nuevo.colores.splice(parseInt(b.dataset.del, 10), 1); pintarColores();
    });
    $('#pr-addc').addEventListener('click', function () {
      if (nuevo.colores.length >= 16) return;
      nuevo.colores.push({ n: 'Color ' + (nuevo.colores.length + 1), h: '#a0a0a0' }); pintarColores();
    });
    $('#pr-guardar').addEventListener('click', function () {
      var msg = $('#pr-msg'), btn = $('#pr-guardar');
      var cols = nuevo.colores.filter(function (c) { return c.n.trim(); });
      if (!nuevo.nombre.trim()) return a.setMsg(msg, 'Escribe el nombre del mueble.', 'err');
      if (!nuevo.imagen) return a.setMsg(msg, 'Sube la imagen del mueble.', 'err');
      if (!cols.length) return a.setMsg(msg, 'Agrega al menos un color con nombre.', 'err');
      var imagenFinal = empaquetar();
      if (imagenFinal.length > 3500000) return a.setMsg(msg, 'La imagen es muy pesada. Usa una más pequeña.', 'err');
      btn.disabled = true; a.setMsg(msg, 'Guardando…');
      a.sb.from('probadores').insert({
        user_id: a.S.session.user.id, nombre: nuevo.nombre.trim(), taller: a.S.set.taller_nombre || '', logo: a.S.set.logo || '',
        whatsapp: telWa(nuevo.whatsapp), colores: cols.map(function (c) { return { n: c.n.trim(), h: c.h }; }), imagen: imagenFinal
      }).then(function (r) {
        btn.disabled = false;
        if (r.error) return a.setMsg(msg, a.errText(r.error), 'err');
        reiniciarNuevo();
        vistaProbadores();
      });
    });
    $('#pr-lista').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.copy) {
        var url = b.dataset.copy;
        try { navigator.clipboard.writeText(url).then(function () { b.textContent = 'Copiado'; }, function () { b.closest('.pr-item').querySelector('input').select(); }); }
        catch (err) { b.closest('.pr-item').querySelector('input').select(); }
      }
      if (b.dataset.borrar) {
        if (b.dataset.armed !== '1') {
          b.dataset.armed = '1'; b.textContent = 'Toca otra vez para borrar';
          setTimeout(function () { if (b.isConnected) { b.dataset.armed = ''; b.textContent = 'Borrar'; } }, 3000);
          return;
        }
        a.sb.from('probadores').delete().eq('id', b.dataset.borrar).then(function (r) {
          if (r.error) return a.setMsg($('#pr-msg'), a.errText(r.error), 'err');
          cargarLista();
        });
      }
    });
  }

  // ============ Probador de colores: pantalla pública del cliente ============
  function vistaVer(id) {
    var a = App(), esc = a.esc, root = a.root;
    function noExiste() {
      root.innerHTML = '<div class="card narrow stack"><h1>Probador no encontrado</h1><p style="margin:0">El enlace no es válido o el taller ya no lo tiene publicado. Pídele el enlace de nuevo.</p></div>';
    }
    if (!UUID.test(id || '')) return noExiste();
    root.innerHTML = '<p class="loading" style="padding:24px 0">Cargando…</p>';
    a.sb.rpc('obtener_probador', { p_id: id }).then(function (r) {
      var d = Array.isArray(r.data) ? r.data[0] : r.data;
      if (r.error || !d || !d.imagen) return noExiste();
      document.title = (d.nombre || 'Probador de colores') + (d.taller ? ' · ' + d.taller : '');
      var cols = (d.colores || []).filter(function (c) { return c && c.h; });
      var wa = digitos(d.whatsapp);
      root.innerHTML =
        '<header class="ver-cab">' + (d.logo ? '<img class="h-logo" src="' + esc(d.logo) + '" alt="">' : '') +
        '<div><div class="h-taller">' + esc(d.taller || '') + '</div><div class="h-sub">Probador de colores</div></div></header>' +
        '<section class="card ver-card"><h1 class="ver-titulo">' + esc(d.nombre) + '</h1>' +
        '<div class="ver-lienzo"><canvas id="cv" aria-label="Mueble en el color elegido"></canvas></div>' +
        '<div class="ver-color">Color: <strong id="cn">Original</strong></div>' +
        '<div class="swatches" id="sw"><button type="button" class="sw sw-orig" data-i="-1" aria-label="Color original" title="Original"></button>' +
        cols.map(function (c, i) {
          return '<button type="button" class="sw" data-i="' + i + '" style="background:' + esc(c.h) + '" aria-label="' + esc(c.n) + '" title="' + esc(c.n) + '"></button>';
        }).join('') + '</div>' +
        (wa ? '<div class="actions"><a class="btn primary" id="pedir" href="#" target="_blank" rel="noopener">Pedir cotización por WhatsApp</a></div>' : '') +
        '<p class="note">Los colores en pantalla son referenciales y pueden variar. Pide una muestra física antes de decidir.</p></section>';

      var cv = a.$('#cv'), cx = cv.getContext('2d');
      var img = new Image();
      img.onload = function () {
        cv.width = img.naturalWidth; cv.height = img.naturalHeight;
        cx.drawImage(img, 0, 0);
        var base = cx.getImageData(0, 0, cv.width, cv.height);
        var out = cx.createImageData(cv.width, cv.height);
        var marc = Tinte.hayMarcados(base.data), lm = Tinte.luminanciaMedia(base.data, marc);
        function elegir(i) {
          var nombre = 'Original';
          if (i < 0) cx.putImageData(base, 0, 0);
          else { Tinte.aplicarTinte(base.data, out.data, cols[i].h, lm, marc); cx.putImageData(out, 0, 0); nombre = cols[i].n; }
          a.$('#cn').textContent = nombre;
          root.querySelectorAll('.sw').forEach(function (b) { b.classList.toggle('sel', parseInt(b.dataset.i, 10) === i); });
          var p = a.$('#pedir');
          if (p) p.href = 'https://wa.me/' + wa + '?text=' + encodeURIComponent('Hola, vi el probador de colores y me interesa: ' + d.nombre + (i >= 0 ? ' en color ' + nombre : '') + '. ¿Me pasas una cotización?');
        }
        a.$('#sw').addEventListener('click', function (e) {
          var b = e.target.closest('.sw'); if (b) elegir(parseInt(b.dataset.i, 10));
        });
        elegir(cols.length ? 0 : -1);
      };
      img.onerror = noExiste;
      img.src = d.imagen;
    });
  }

  window.Extras = {
    procesarImagen: imagenLiviana, vistaPropuesta: vistaPropuesta, vistaCorte: vistaCorte, vistaProbadores: vistaProbadores, vistaVer: vistaVer
  };
})();
