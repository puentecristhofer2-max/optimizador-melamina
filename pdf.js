/* Generador de PDF de la propuesta. Sin librerías: arma el archivo PDF a mano (texto en Helvetica,
   logo en JPEG). Sirve en el navegador y en Node.

   Pdf.propuesta(modelo, logo, medir) devuelve un Uint8Array con el PDF.
     modelo: { taller, tel, cliente, mueble, fecha, incluye[], totalTxt, igv, adelanto, adelantoTxt,
               validez, condiciones }
     logo:   { bytes: Uint8Array (JPEG), w, h } o null
     medir:  function (texto, tamaño, negrita) -> ancho en puntos */
(function (root) {
  var W = 595.28, H = 841.89, M = 50; // A4 en puntos
  var VERDE = [0.055, 0.42, 0.36], CAJA = [0.055, 0.231, 0.2], TEXTO = [0.106, 0.141, 0.125];
  var GRIS = [0.33, 0.39, 0.36], BLANCO = [1, 1, 1];
  var WIN1252 = { '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97 };

  function aBytes(str) {
    var out = new Uint8Array(str.length);
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      out[i] = c < 256 ? c : (WIN1252[str[i]] || 63);
    }
    return out;
  }
  function esc(s) { return String(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)'); }
  function fx(n) { return String(Math.round(n * 100) / 100); }

  // Parte el texto en líneas que caben en "ancho" puntos. Respeta los saltos de línea.
  function envolver(texto, size, negrita, ancho, medir) {
    var lineas = [];
    String(texto == null ? '' : texto).split(/\r?\n/).forEach(function (parrafo) {
      var palabras = parrafo.split(/\s+/).filter(Boolean), actual = '';
      if (!palabras.length) { lineas.push(''); return; }
      palabras.forEach(function (p) {
        // palabra más ancha que la línea: se corta por letras
        while (medir(p, size, negrita) > ancho && p.length > 1) {
          var k = p.length;
          while (k > 1 && medir(p.slice(0, k), size, negrita) > ancho) k--;
          if (actual) { lineas.push(actual); actual = ''; }
          lineas.push(p.slice(0, k)); p = p.slice(k);
        }
        var prueba = actual ? actual + ' ' + p : p;
        if (medir(prueba, size, negrita) <= ancho) actual = prueba;
        else { lineas.push(actual); actual = p; }
      });
      if (actual) lineas.push(actual);
    });
    return lineas;
  }

  function propuesta(m, logo, medir) {
    var paginas = [[]], y = H - M;
    function op(s) { paginas[paginas.length - 1].push(s); }
    function nueva() { paginas.push([]); y = H - M; }
    function asegurar(alto) { if (y - alto < M) nueva(); }
    function color(c) { op(c[0] + ' ' + c[1] + ' ' + c[2] + ' rg'); }
    function texto(s, x, yy, size, negrita, c) {
      color(c);
      op('BT /' + (negrita ? 'F2' : 'F1') + ' ' + size + ' Tf ' + fx(x) + ' ' + fx(yy) + ' Td (' + esc(s) + ') Tj ET');
    }
    var ancho = W - 2 * M;

    // --- Encabezado: logo, nombre y teléfono
    var hayCab = !!(logo || m.taller || m.tel);
    if (hayCab) {
      var lw = 0, lh = 0, y0 = y;
      if (logo) {
        var esc1 = Math.min(150 / logo.w, 54 / logo.h, 1 * 10);
        lw = logo.w * esc1; lh = logo.h * esc1;
        op('q ' + fx(lw) + ' 0 0 ' + fx(lh) + ' ' + fx(M) + ' ' + fx(y0 - lh) + ' cm /Im1 Do Q');
      }
      var tx = M + (logo ? lw + 14 : 0), ty = y0 - 18;
      if (m.taller) { texto(m.taller, tx, ty, 16, true, TEXTO); ty -= 17; }
      if (m.tel) texto('Tel. / WhatsApp: ' + m.tel, tx, ty, 10, false, GRIS);
      var hCab = Math.max(lh, 40);
      y = y0 - hCab - 10;
      op(VERDE[0] + ' ' + VERDE[1] + ' ' + VERDE[2] + ' RG 1.5 w ' + fx(M) + ' ' + fx(y) + ' m ' + fx(W - M) + ' ' + fx(y) + ' l S');
      y -= 30;
    }

    // --- Título y datos
    texto('Propuesta de trabajo', M, y, 20, true, TEXTO); y -= 30;
    [['CLIENTE', m.cliente], ['MUEBLE', m.mueble], ['FECHA', m.fecha]].forEach(function (par) {
      var ls = envolver(par[1], 11, true, ancho, medir);
      asegurar(14 + ls.length * 14 + 6);
      texto(par[0], M, y, 8, false, GRIS); y -= 13;
      ls.forEach(function (l) { texto(l, M, y, 11, true, TEXTO); y -= 14; });
      y -= 6;
    });

    // --- Qué incluye
    y -= 6; asegurar(40);
    texto('Incluye', M, y, 12, true, VERDE); y -= 18;
    (m.incluye || []).forEach(function (it) {
      var ls = envolver(it, 11, false, ancho - 16, medir);
      asegurar(ls.length * 15 + 2);
      texto('•', M + 4, y, 11, false, TEXTO);
      ls.forEach(function (l) { texto(l, M + 16, y, 11, false, TEXTO); y -= 15; });
      y -= 2;
    });

    // --- Caja del precio
    var hCaja = m.adelanto > 0 ? 98 : 78;
    y -= 10; asegurar(hCaja + 10);
    color(CAJA); op(fx(M) + ' ' + fx(y - hCaja) + ' ' + fx(ancho) + ' ' + fx(hCaja) + ' re f');
    texto(('PRECIO TOTAL' + (m.igv ? ' (INCLUYE IGV)' : '')), M + 18, y - 24, 9, false, BLANCO);
    texto(m.totalTxt, M + 18, y - 56, 26, true, BLANCO);
    if (m.adelanto > 0) texto('Adelanto para iniciar (' + m.adelanto + '%): ' + m.adelantoTxt, M + 18, y - 80, 10, false, BLANCO);
    y -= hCaja + 16;

    if (m.validez > 0) { asegurar(18); texto('Propuesta válida por ' + m.validez + ' días desde su fecha.', M, y, 9, false, GRIS); y -= 20; }

    // --- Condiciones
    if (m.condiciones) {
      asegurar(50);
      texto('Condiciones', M, y, 12, true, VERDE); y -= 18;
      envolver(m.condiciones, 11, false, ancho, medir).forEach(function (l) {
        asegurar(15); texto(l, M, y, 11, false, TEXTO); y -= 15;
      });
    }

    // --- Armado del archivo
    var partes = [], pos = 0, offs = [];
    function poner(x) { var b = typeof x === 'string' ? aBytes(x) : x; partes.push(b); pos += b.length; }
    function objeto(n, cuerpo) { offs[n] = pos; poner(n + ' 0 obj\n'); cuerpo(); poner('\nendobj\n'); }
    var nObj = 4 + (logo ? 1 : 0) + paginas.length * 2;
    var primeraPag = 5 + (logo ? 1 : 0), kids = [];
    for (var i = 0; i < paginas.length; i++) kids.push((primeraPag + i * 2) + ' 0 R');

    poner('%PDF-1.4\n%âãÏÓ\n');
    objeto(1, function () { poner('<< /Type /Catalog /Pages 2 0 R >>'); });
    objeto(2, function () { poner('<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + paginas.length + ' >>'); });
    objeto(3, function () { poner('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'); });
    objeto(4, function () { poner('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'); });
    if (logo) {
      objeto(5, function () {
        poner('<< /Type /XObject /Subtype /Image /Width ' + logo.w + ' /Height ' + logo.h +
          ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + logo.bytes.length + ' >>\nstream\n');
        poner(logo.bytes); poner('\nendstream');
      });
    }
    paginas.forEach(function (ops, k) {
      var np = primeraPag + k * 2, nc = np + 1;
      objeto(np, function () {
        poner('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>' +
          (logo ? ' /XObject << /Im1 5 0 R >>' : '') + ' >> /Contents ' + nc + ' 0 R >>');
      });
      var cont = aBytes(ops.join('\n'));
      objeto(nc, function () { poner('<< /Length ' + cont.length + ' >>\nstream\n'); poner(cont); poner('\nendstream'); });
    });
    var xref = pos;
    poner('xref\n0 ' + (nObj + 1) + '\n0000000000 65535 f \n');
    for (var n = 1; n <= nObj; n++) poner(('0000000000' + offs[n]).slice(-10) + ' 00000 n \n');
    poner('trailer\n<< /Size ' + (nObj + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');

    var total = 0; partes.forEach(function (p) { total += p.length; });
    var out = new Uint8Array(total), o = 0;
    partes.forEach(function (p) { out.set(p, o); o += p.length; });
    return out;
  }

  // ---- Ayudas solo del navegador ----
  function medidorCanvas() {
    var cx = document.createElement('canvas').getContext('2d');
    return function (s, size, negrita) {
      cx.font = (negrita ? 'bold ' : '') + '100px Arial, Helvetica, sans-serif';
      return cx.measureText(s).width * size / 100;
    };
  }
  // Convierte el logo (PNG o JPG en texto) a JPEG sobre fondo blanco.
  function logoJpeg(dataUrl) {
    return new Promise(function (res, rej) {
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight;
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(img, 0, 0);
        var b64 = cv.toDataURL('image/jpeg', 0.9).split(',')[1], bin = atob(b64), bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        res({ bytes: bytes, w: w, h: h });
      };
      img.onerror = function () { rej(new Error('logo')); };
      img.src = dataUrl;
    });
  }

  var api = { propuesta: propuesta, envolver: envolver, medidorCanvas: medidorCanvas, logoJpeg: logoJpeg };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Pdf = api;
})(typeof window !== 'undefined' ? window : this);
