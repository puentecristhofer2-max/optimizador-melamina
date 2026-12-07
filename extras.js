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
    var mel = 'Fabricación en melamina de 18 mm' + (nom.length ? ' (' + nom.join(', ') + ')' : '');
    out.push(mel + ', con tapacanto');
    var her = [];
    if (n(hw.bisagra) > 0) her.push(n(hw.bisagra) + ' bisagras');
    if (n(hw.corredera) > 0) her.push(n(hw.corredera) + ' pares de correderas');
    if (n(hw.jalador) > 0) her.push(n(hw.jalador) + ' jaladores');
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

  // ============ Probador de colores: pantalla del taller ============
  var nuevo = null;
  function reiniciarNuevo() {
    nuevo = { nombre: '', imagen: '', transp: 100, colores: COLORES_BASE.map(function (c) { return { n: c.n, h: c.h }; }), whatsapp: '' };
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
      '<div><label for="pr-img">Imagen del mueble (PNG con fondo transparente)</label><input type="file" id="pr-img" accept="image/png,image/jpeg,image/webp"></div>' +
      '<div id="pr-prev"></div>' +
      '<div><label>Colores que podrá elegir el cliente</label><div id="pr-colores" class="pr-colores"></div>' +
      '<div class="actions" style="margin-top:8px"><button type="button" id="pr-addc">+ Agregar color</button></div></div>' +
      '<div><label for="pr-wa">WhatsApp donde recibirás los pedidos</label><input type="text" id="pr-wa" inputmode="tel" value="' + esc(nuevo.whatsapp) + '" placeholder="Ej: 987654321"></div>' +
      '<p class="note" style="margin:0">Los colores se aplican como un tinte que conserva luces y sombras. Sirve muy bien para colores lisos. No reproduce la textura de la veta de la madera. El cliente verá un aviso de que los colores son referenciales.</p>' +
      '<div class="actions" style="margin:0"><button type="button" class="primary" id="pr-guardar"' + (activa ? '' : ' disabled') + '>Guardar probador</button></div>' +
      (activa ? '' : '<p class="note">Tu prueba terminó: activa tu cuenta para crear probadores.</p>') +
      '<div class="msg" id="pr-msg" aria-live="polite"></div></div></section>';
    a.shell('probadores', inner);

    // Vista previa: el taller prueba cada color sobre su imagen antes de guardar.
    var cache = null;
    function dibujarPrev() {
      var cv = document.getElementById('pr-cv'); if (!cv || !cache || cache.src !== nuevo.imagen) return;
      var i = nuevo.prev, col = nuevo.colores[i];
      var cx = cv.getContext('2d');
      cv.width = cache.w; cv.height = cache.h;
      if (!col || i < 0) { cx.putImageData(cache.base, 0, 0); return; }
      var out = cx.createImageData(cache.w, cache.h);
      Tinte.aplicarTinte(cache.base.data, out.data, col.h, cache.lm);
      cx.putImageData(out, 0, 0);
    }
    function pintarPrev() {
      var p = $('#pr-prev');
      if (!nuevo.imagen) { p.innerHTML = ''; return; }
      if (nuevo.prev == null || nuevo.prev >= nuevo.colores.length) nuevo.prev = -1;
      var sw = '<button type="button" class="sw sw-orig' + (nuevo.prev === -1 ? ' sel' : '') + '" data-pv="-1" title="Original" aria-label="Original"></button>' +
        nuevo.colores.map(function (c, i) {
          return '<button type="button" class="sw' + (nuevo.prev === i ? ' sel' : '') + '" data-pv="' + i + '" title="' + esc(c.n) + '" aria-label="' + esc(c.n) + '" style="background:' + esc(c.h) + '"></button>';
        }).join('');
      p.innerHTML = '<canvas id="pr-cv" class="pr-prev" aria-label="Vista previa del mueble"></canvas>' +
        '<div class="pr-sw" id="pr-sw">' + sw + '</div><p class="note" style="margin:6px 0 0">Toca un color para probarlo sobre tu imagen.</p>' +
        (nuevo.transp < 5 ? '<div class="warnbox">Esta imagen no tiene fondo transparente: el color también cambiará el fondo. Usa un PNG con el mueble recortado (puedes quitar el fondo con herramientas gratuitas en internet).</div>' : '');
      if (cache && cache.src === nuevo.imagen) return dibujarPrev();
      var img = new Image(), src = nuevo.imagen;
      img.onload = function () {
        var c2 = document.createElement('canvas'); c2.width = img.naturalWidth; c2.height = img.naturalHeight;
        var x2 = c2.getContext('2d'); x2.drawImage(img, 0, 0);
        var base = x2.getImageData(0, 0, c2.width, c2.height);
        cache = { src: src, w: c2.width, h: c2.height, base: base, lm: Tinte.luminanciaMedia(base.data) };
        dibujarPrev();
      };
      img.src = src;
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
        nuevo.imagen = r.url; nuevo.transp = r.transp;
        a.setMsg(msg, ''); pintarPrev();
      }).catch(function (err) { a.setMsg(msg, err.message, 'err'); });
    });
    $('#pr-colores').addEventListener('input', function (e) {
      var row = e.target.closest('.pr-color'); if (!row || !e.target.dataset.k) return;
      var idx = parseInt(row.dataset.i, 10);
      nuevo.colores[idx][e.target.dataset.k] = e.target.value;
      if (e.target.dataset.k === 'h' && nuevo.imagen) {
        nuevo.prev = idx; dibujarPrev();
        var sws = document.querySelectorAll('#pr-sw .sw');
        sws.forEach(function (b) { b.classList.toggle('sel', parseInt(b.dataset.pv, 10) === idx); if (parseInt(b.dataset.pv, 10) === idx) b.style.background = e.target.value; });
      }
    });
    $('#pr-prev').addEventListener('click', function (e) {
      var b = e.target.closest('.sw'); if (!b) return;
      nuevo.prev = parseInt(b.dataset.pv, 10); dibujarPrev();
      document.querySelectorAll('#pr-sw .sw').forEach(function (x) { x.classList.toggle('sel', x === b); });
    });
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
      btn.disabled = true; a.setMsg(msg, 'Guardando…');
      a.sb.from('probadores').insert({
        user_id: a.S.session.user.id, nombre: nuevo.nombre.trim(), taller: a.S.set.taller_nombre || '', logo: a.S.set.logo || '',
        whatsapp: telWa(nuevo.whatsapp), colores: cols.map(function (c) { return { n: c.n.trim(), h: c.h }; }), imagen: nuevo.imagen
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
        var lm = Tinte.luminanciaMedia(base.data);
        function elegir(i) {
          var nombre = 'Original';
          if (i < 0) cx.putImageData(base, 0, 0);
          else { Tinte.aplicarTinte(base.data, out.data, cols[i].h, lm); cx.putImageData(out, 0, 0); nombre = cols[i].n; }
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
    procesarImagen: imagenLiviana, vistaPropuesta: vistaPropuesta, vistaProbadores: vistaProbadores, vistaVer: vistaVer
  };
})();
