/* Cotizador de muebles: pantallas, cuentas y guardado con Supabase. */
(function () {
  'use strict';
  var C = window.CONFIG, Calc = window.Calc;
  var root = document.getElementById('app');

  var sb = null;
  try { sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY); } catch (e) {}

  var S = {
    session: null, profile: null,
    prices: Calc.normPrices({}),
    set: Object.assign({}, Calc.DEFAULT_SET),
    quotes: [], search: '', estF: '',
    q: null // cotización abierta en el editor
  };

  // ---------- utilidades ----------
  var fmt = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
  function money(n) { return fmt.format(n).replace('PEN', 'S/').replace(/\s+/g, ' '); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function num(v) { return Calc.num(v); }
  function $(sel, el) { return (el || root).querySelector(sel); }
  // Un cero no se muestra: el campo sale vacío para escribir directo, sin borrar nada.
  function vc(x) { return Calc.num(x) ? esc(x) : ''; }
  function setMsg(el, text, kind) { if (!el) return; el.textContent = text || ''; el.className = 'msg' + (kind ? ' ' + kind : ''); }
  function errText(e) {
    var m = (e && e.message) || String(e || '');
    if (/Invalid login/i.test(m)) return 'Correo o contraseña incorrectos.';
    if (/already registered/i.test(m)) return 'Ese correo ya tiene cuenta. Inicia sesión.';
    if (/Password should/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres.';
    if (/row-level security/i.test(m)) return 'Tu prueba gratis terminó. Activa tu cuenta en "Mi cuenta" para seguir guardando cotizaciones.';
    if (/Email not confirmed/i.test(m)) return 'Revisa tu correo y confirma tu cuenta antes de entrar.';
    return m || 'Ocurrió un error. Intenta de nuevo.';
  }
  function cuentaActiva() {
    var p = S.profile;
    if (!p) return false;
    var now = Date.now();
    return new Date(p.trial_ends_at).getTime() > now || (p.paid_until && new Date(p.paid_until).getTime() > now);
  }
  function diasRestantes() {
    var p = S.profile;
    if (!p) return 0;
    var fin = Math.max(new Date(p.trial_ends_at).getTime(), p.paid_until ? new Date(p.paid_until).getTime() : 0);
    return Math.max(0, Math.ceil((fin - Date.now()) / 86400000));
  }
  // Precios que usa una cotización: los suyos guardados (snap) o, si no tiene, los de hoy.
  var CAMPOS_SNAP = ['pl', 'pw', 'desp', 'margen', 'mo_modo', 'mo', 'mo_m2', 'mo_dia', 'mo_canteo', 'mo_corte', 'canteo_red'];
  function ctx(data) {
    if (data && data.snap && data.snap.prices) {
      return { P: Calc.normPrices(data.snap.prices), Sx: Object.assign({}, S.set, data.snap.set || {}), fijo: true };
    }
    return { P: S.prices, Sx: S.set, fijo: false };
  }
  function hacerSnap() {
    var set = {};
    CAMPOS_SNAP.forEach(function (k) { if (S.set[k] != null) set[k] = S.set[k]; });
    return { prices: JSON.parse(JSON.stringify(S.prices)), set: set, fecha: new Date().toISOString() };
  }
  function primeraMel(data) { return ctx(data).P.melaminas[0].id; }
  function nuevaCotizacion() {
    return {
      id: null, client: '', furniture: '',
      data: {
        pieces: [{ n: 'Pieza 1', m: S.prices.melaminas[0].id, l: 0, w: 0, q: 1, cl: 0, ca: 0 }],
        hw: Object.assign({}, Calc.DEFAULT_HW), igv: false, completas: false, rotar: false,
        mo_modo: '', mo_monto: 0, mo_dias: 1
      }
    };
  }

  // ---------- datos ----------
  function cargarPerfilYAjustes() {
    var uid = S.session.user.id;
    return Promise.all([
      sb.from('profiles').select('*').eq('id', uid).maybeSingle(),
      sb.from('settings').select('*').eq('user_id', uid).maybeSingle()
    ]).then(function (r) {
      S.profile = r[0].data || null;
      if (r[1].data) {
        S.prices = Calc.normPrices(r[1].data.prices || {});
        S.set = Object.assign({}, Calc.DEFAULT_SET, r[1].data.settings || {});
      }
    });
  }
  function cargarCotizaciones() {
    return sb.from('quotes').select('id, client, furniture, total, created_at, data')
      .order('created_at', { ascending: false }).limit(300).then(function (r) {
        S.quotes = r.data || [];
      });
  }

  // ---------- navegación ----------
  function ruta() {
    var h = (location.hash || '').replace(/^#\/?/, '');
    var p = h.split('/');
    return { name: p[0] || '', id: p[1] || null };
  }
  function go(path) { location.hash = '#/' + path; }

  // Pie con ayuda por WhatsApp y enlace a términos
  function pie() {
    var texto = 'Hola, necesito ayuda con el ' + C.NOMBRE_APP + (S.session && S.session.user ? '. Mi correo es ' + S.session.user.email : '') + '.';
    return '<footer class="pie noprint">¿Dudas o problemas? <a href="https://wa.me/' + encodeURIComponent(C.WHATSAPP_SOPORTE) + '?text=' + encodeURIComponent(texto) + '" target="_blank" rel="noopener">Escríbenos por WhatsApp</a> · <a href="#/terminos">Términos y privacidad</a></footer>';
  }

  function shell(active, inner) {
    var links = [['cotizaciones', 'Cotizaciones'], ['nueva', 'Nueva'], ['precios', 'Mis precios'], ['cuenta', 'Mi cuenta']];
    var nav = links.map(function (l) {
      return '<a href="#/' + l[0] + '"' + (active === l[0] ? ' aria-current="page"' : '') + '>' + l[1] + '</a>';
    }).join('');
    var banner = '';
    if (S.profile && !cuentaActiva()) {
      banner = '<div class="banner warn">Tu prueba gratis terminó. Puedes ver lo que ya guardaste, pero para crear cotizaciones nuevas activa tu cuenta en <a href="#/cuenta">Mi cuenta</a>.</div>';
    } else if (S.profile && !S.profile.paid_until) {
      var d = diasRestantes();
      banner = '<div class="banner">Prueba gratis: te ' + (d === 1 ? 'queda 1 día' : 'quedan ' + d + ' días') + '. Para seguir después, mira cómo pagar en <a href="#/cuenta">Mi cuenta</a>.</div>';
    } else if (S.profile && S.profile.paid_until) {
      var dp = Math.ceil((new Date(S.profile.paid_until).getTime() - Date.now()) / 86400000);
      if (dp <= 5) banner = '<div class="banner warn">Tu suscripción vence ' + (dp <= 1 ? 'hoy o mañana' : 'en ' + dp + ' días') + '. Para renovar, mira <a href="#/cuenta">Mi cuenta</a>.</div>';
    }
    root.innerHTML = '<header class="top"><span class="brand">' + esc(C.NOMBRE_APP) + '</span><nav class="nav" aria-label="Principal">' + nav + '</nav></header>' + banner + inner + pie();
  }

  // ---------- términos y privacidad (pública) ----------
  function vistaTerminos() {
    var wa = 'https://wa.me/' + encodeURIComponent(C.WHATSAPP_SOPORTE);
    root.innerHTML = '<article class="card legal"><h1>Términos de uso y privacidad</h1>' +
      '<p class="note" style="margin-top:4px">' + esc(C.NOMBRE_APP) + ' · Texto base, última actualización: diciembre de 2026.</p>' +
      '<h2>1. Qué es este servicio</h2><p>' + esc(C.NOMBRE_APP) + ' es una herramienta para que talleres de melamina y carpintería calculen cotizaciones a partir de medidas y precios que el propio taller escribe. Lo ofrece Cristhofer Puente Legonia.</p>' +
      '<p>Los cálculos (planchas, cantos, esquema de corte, totales) son estimados. El taller es responsable de revisar medidas, precios y resultados antes de entregar una cotización o cortar material. No nos hacemos responsables por errores de medidas o precios, ni por pérdidas de material o trabajo derivadas del uso de los cálculos.</p>' +
      '<h2>2. Cuenta, prueba y pago</h2><p>Cada cuenta es para un taller. Incluye 14 días de prueba gratis. Después, el servicio cuesta ' + esc(C.PRECIO_MENSUAL) + ' por mes, que se paga por Yape o transferencia y se activa a mano; no hay cobro automático ni renovación sin tu pago. Cuando la cuenta vence, no se pueden ver ni crear cotizaciones hasta renovar. Tus datos no se borran por vencer. Si quieres que los borremos, nos lo pides.</p>' +
      '<p>Podemos cambiar el precio o las funciones, avisando con anticipación a quienes tengan una suscripción activa.</p>' +
      '<h2>3. Uso de la cuenta</h2><p>Tu cuenta es personal para tu taller: no la compartas con otros talleres. Eres responsable de lo que se haga con tu correo y tu contraseña. No uses el servicio para fines ilegales ni para intentar entrar a datos de otros usuarios.</p>' +
      '<h2>4. Qué datos guardamos</h2><ul><li>Tu correo y tu contraseña. La contraseña la guarda cifrada el proveedor de acceso; nosotros no la vemos.</li>' +
      '<li>Tus precios y ajustes, el nombre, teléfono, logo y condiciones de tu taller.</li>' +
      '<li>Tus cotizaciones: nombre del cliente, mueble, medidas, piezas y totales.</li>' +
      '</ul>' +
      '<h2>5. Para qué y quién los ve</h2><p>Los usamos para que la app funcione, darte soporte y confirmar tus pagos. No vendemos tus datos ni los compartimos con publicidad. Solo tú los ves con tu cuenta. El administrador puede acceder a la base de datos para dar soporte o resolver fallas.</p>' +
      '<p>Usamos proveedores externos: Supabase (cuentas y base de datos) y Vercel (publicación de la página). Tus datos pueden almacenarse en servidores fuera del Perú.</p>' +
      '<h2>6. Imágenes que compartes</h2><p>Los colores que pruebas sobre una plantilla no se guardan en nuestros servidores. La imagen que compartes se genera en tu teléfono y la envías tú a quien quieras.</p>' +
      '<h2>7. Datos de tus clientes</h2><p>Si guardas nombres de tus clientes, asegúrate de tener su permiso para hacerlo. Tú decides qué escribes en cada cotización.</p>' +
      '<h2>8. Tus derechos</h2><p>Puedes pedir ver, corregir o borrar tus datos, o cerrar tu cuenta, escribiéndonos por <a href="' + wa + '" target="_blank" rel="noopener">WhatsApp</a>.</p>' +
      '<div class="actions"><button type="button" class="primary" id="t-volver">Volver</button></div></article>';
    $('#t-volver').addEventListener('click', function () { location.hash = S.session ? '#/cotizaciones' : ''; if (!S.session) pintar(); });
  }

  // ---------- pantalla: entrar ----------
  function vistaEntrar() {
    root.innerHTML =
      '<div class="card narrow stack"><h1>' + esc(C.NOMBRE_APP) + '</h1>' +
      '<p class="hint" style="margin:0">Cotiza muebles de melamina desde tu celular. 14 días gratis, sin tarjeta.</p>' +
      '<form id="f-auth" class="stack" novalidate>' +
      '<div><label for="em">Correo</label><input type="email" id="em" autocomplete="email" required></div>' +
      '<div><label for="pw">Contraseña</label><input type="password" id="pw" autocomplete="current-password" required minlength="6"></div>' +
      '<div class="actions" style="margin:0"><button type="submit" class="primary" id="b-in">Entrar</button><button type="button" id="b-up">Crear cuenta</button></div>' +
      '<div class="msg" id="m-auth" aria-live="polite"></div></form>' +
      '<button type="button" class="link" id="b-reset">Olvidé mi contraseña</button>' +
      '<p class="note" style="margin:0">Al crear tu cuenta aceptas los <a href="#/terminos">términos de uso y la política de privacidad</a>.</p></div>' + pie();
    var msg = $('#m-auth');
    function datos() { return { email: $('#em').value.trim(), password: $('#pw').value }; }
    $('#f-auth').addEventListener('submit', function (e) {
      e.preventDefault();
      var d = datos();
      if (!d.email || !d.password) return setMsg(msg, 'Escribe tu correo y contraseña.', 'err');
      setMsg(msg, 'Entrando…');
      sb.auth.signInWithPassword(d).then(function (r) { if (r.error) setMsg(msg, errText(r.error), 'err'); });
    });
    $('#b-up').addEventListener('click', function () {
      var d = datos();
      if (!d.email || d.password.length < 6) return setMsg(msg, 'Escribe tu correo y una contraseña de al menos 6 caracteres.', 'err');
      setMsg(msg, 'Creando cuenta…');
      sb.auth.signUp(d).then(function (r) {
        if (r.error) return setMsg(msg, errText(r.error), 'err');
        if (!r.data.session) setMsg(msg, 'Cuenta creada. Revisa tu correo para confirmarla y luego entra.', 'ok');
      });
    });
    $('#b-reset').addEventListener('click', function () {
      var email = $('#em').value.trim();
      if (!email) return setMsg(msg, 'Escribe tu correo arriba y vuelve a tocar este botón.', 'err');
      sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }).then(function (r) {
        if (r.error) setMsg(msg, errText(r.error), 'err');
        else setMsg(msg, 'Te enviamos un enlace para cambiar la contraseña.', 'ok');
      });
    });
  }

  // ---------- pantalla: lista de cotizaciones ----------
  var ESTADOS = [['cotizado', 'Cotizado'], ['aprobado', 'Aprobado'], ['fabricacion', 'En fabricación'], ['entregado', 'Entregado'], ['cobrado', 'Cobrado']];
  function estadoDe(q) { var e = q.data && q.data.estado; return ESTADOS.some(function (x) { return x[0] === e; }) ? e : 'cotizado'; }
  function vistaLista() {
    var inner =
      '<section class="card"><div class="card-head"><h2>Cotizaciones guardadas</h2><a class="btn primary" href="#/nueva">+ Nueva cotización</a></div>' +
      '<label for="bus" class="hint" style="margin:0 0 6px">Buscar por cliente o mueble</label>' +
      '<input type="search" id="bus" value="' + esc(S.search) + '" placeholder="Ej: García, closet">' +
      '<div class="est-chips" id="est-chips"></div><div id="resumen" class="resumen"></div>' +
      '<div class="qlist" id="qlist" style="margin-top:10px"></div></section>';
    shell('cotizaciones', inner);
    function pintar() {
      var t = S.search.toLowerCase();
      var lista = S.quotes.filter(function (q) { return (!t || (q.client + ' ' + q.furniture).toLowerCase().indexOf(t) >= 0) && (!S.estF || estadoDe(q) === S.estF); });
      var box = $('#qlist');
      var cnt = {}; S.quotes.forEach(function (q) { cnt[estadoDe(q)] = (cnt[estadoDe(q)] || 0) + 1; });
      $('#est-chips').innerHTML = '<button type="button" data-f="" aria-pressed="' + (S.estF === '') + '">Todas (' + S.quotes.length + ')</button>' +
        ESTADOS.map(function (x) { return '<button type="button" data-f="' + x[0] + '" aria-pressed="' + (S.estF === x[0]) + '">' + x[1] + ' (' + (cnt[x[0]] || 0) + ')</button>'; }).join('');
      var hoy = new Date(), mes = 0, mesN = 0, cerr = 0, cerrN = 0, cobr = 0, porC = 0;
      S.quotes.forEach(function (q) {
        var e = estadoDe(q), tot = Calc.num(q.total), d = new Date(q.created_at), esMes = d.getMonth() === hoy.getMonth() && d.getFullYear() === hoy.getFullYear();
        if (esMes) { mes += tot; mesN++; if (e !== 'cotizado') { cerr += tot; cerrN++; } if (e === 'cobrado') cobr += tot; }
        if (e === 'aprobado' || e === 'fabricacion' || e === 'entregado') porC += tot;
      });
      $('#resumen').innerHTML = S.quotes.length ? '<div><span>Cotizado este mes</span><strong>' + money(mes) + '</strong><small>' + mesN + ' trabajos</small></div>' +
        '<div><span>Cerrado este mes</span><strong>' + money(cerr) + '</strong><small>' + cerrN + ' aprobados o más</small></div>' +
        '<div><span>Cobrado este mes</span><strong>' + money(cobr) + '</strong></div>' +
        '<div><span>Por cobrar</span><strong>' + money(porC) + '</strong><small>aprobados, en fabricación o entregados</small></div>' : '';
      if (!lista.length) {
        box.innerHTML = '<div class="empty">' + (S.quotes.length ? 'No hay resultados.' : 'Aún no guardaste cotizaciones. Toca "Nueva cotización" para empezar.') + '</div>';
        return;
      }
      box.innerHTML = lista.map(function (q) {
        var f = new Date(q.created_at).toLocaleDateString('es-PE');
        return '<div class="qrow"><div><div class="t">' + esc(q.furniture || 'Mueble sin nombre') + '</div>' +
          '<div class="s">' + esc(q.client || 'Sin cliente') + ' · ' + f + '</div>' +
          '<select class="est-sel est-' + estadoDe(q) + '" data-est="' + q.id + '" aria-label="Estado del trabajo">' + ESTADOS.map(function (x) { return '<option value="' + x[0] + '"' + (x[0] === estadoDe(q) ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select></div>' +
          '<div class="tot">' + money(q.total) + '</div>' +
          '<div class="acts"><button type="button" data-open="' + q.id + '">Abrir</button>' +
          '<button type="button" data-prop="' + q.id + '">Propuesta</button><button type="button" data-corte="' + q.id + '">Corte</button>' +
          '<button type="button" data-dup="' + q.id + '">Duplicar</button>' +
          '<button type="button" data-del="' + q.id + '">Borrar</button></div></div>';
      }).join('');
    }
    pintar();
    $('#bus').addEventListener('input', function (e) { S.search = e.target.value; pintar(); });
    $('#est-chips').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; S.estF = b.dataset.f; pintar(); });
    $('#qlist').addEventListener('change', function (e) {
      var sel = e.target.closest('select[data-est]'); if (!sel) return;
      var q = S.quotes.filter(function (x) { return x.id === sel.dataset.est; })[0]; if (!q) return;
      var antes = estadoDe(q), nuevo = Object.assign({}, q.data, { estado: sel.value, estado_fecha: new Date().toISOString() });
      sel.disabled = true;
      sb.from('quotes').update({ data: nuevo }).eq('id', q.id).then(function (r) {
        if (r.error) { alert(errText(r.error)); sel.value = antes; sel.disabled = false; return; }
        q.data = nuevo; pintar();
      });
    });
    $('#qlist').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.open) return go('nueva/' + b.dataset.open);
      if (b.dataset.prop) return go('propuesta/' + b.dataset.prop);
      if (b.dataset.corte) return go('corte/' + b.dataset.corte);
      if (b.dataset.dup) {
        var orig = S.quotes.filter(function (q) { return q.id === b.dataset.dup; })[0];
        if (!orig) return;
        sb.from('quotes').insert({
          user_id: S.session.user.id, client: orig.client, furniture: (orig.furniture || '') + ' (copia)',
          data: Object.assign({}, orig.data, { estado: 'cotizado', estado_fecha: null }), total: orig.total
        }).then(function (r) {
          if (r.error) return alert(errText(r.error));
          cargarCotizaciones().then(vistaLista);
        });
      }
      if (b.dataset.del) {
        if (b.dataset.armed !== '1') {
          b.dataset.armed = '1'; b.textContent = 'Toca otra vez para borrar';
          setTimeout(function () { if (b.isConnected) { b.dataset.armed = ''; b.textContent = 'Borrar'; } }, 3000);
          return;
        }
        sb.from('quotes').delete().eq('id', b.dataset.del).then(function (r) {
          if (r.error) return alert(errText(r.error));
          cargarCotizaciones().then(vistaLista);
        });
      }
    });
  }

  // ---------- pantalla: editor de cotización ----------
  var OPC_CANTO = [['0,0', 'Ningún lado'], ['1,0', '1 lado delgado (el otro sin canto)'], ['2,0', '2 lados delgados'], ['0,1', '1 lado grueso (el otro sin canto)'], ['0,2', '2 lados gruesos'], ['1,1', '1 grueso + 1 delgado']];
  function opcionesMel(lista, sel) {
    return lista.map(function (m) { return '<option value="' + esc(m.id) + '"' + (m.id === sel ? ' selected' : '') + '>' + esc(m.n) + '</option>'; }).join('');
  }
  function selectLados(d, g) {
    var v = (Calc.num(d)) + ',' + (Calc.num(g));
    return OPC_CANTO.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === v ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('');
  }
  var HW = [
    ['bisagra', 'Bisagras (unid.)'], ['corredera', 'Correderas (pares)'], ['jalador', 'Jaladores (unid.)'],
    ['garrucha', 'Garruchas (unid.)'], ['chapa', 'Chapas (unid.)'],
    ['led', 'Tira LED (metros)'], ['fuente', 'Fuentes LED (unid.)'], ['acrilico', 'Acrílico (m²)']
  ];

  var offEditor = null;
  var MODOS = [['porc', 'Porcentaje del material'], ['mueble', 'Monto por este mueble'], ['m2', 'Por m² de piezas'], ['dia', 'Por días de trabajo'], ['ninguna', 'Sin cobro de mano de obra (solo material)'], ['servicio', 'Solo corte y canteado (el cliente trae las planchas)']];
  function modoActual(q) { return q.data.mo_modo || S.set.mo_modo || 'porc'; }
  function moExtra(q) {
    var m = modoActual(q);
    if (m === 'mueble') {
      return '<label for="mo-monto">Mano de obra de este mueble (S/)</label><input type="number" inputmode="decimal" min="0" step="any" id="mo-monto" value="' + vc(q.data.mo_monto) + '">';
    }
    if (m === 'dia') {
      return '<label for="mo-dias">Días de trabajo</label><input type="number" inputmode="decimal" min="0" step="any" id="mo-dias" value="' + vc(q.data.mo_dias) + '">' +
        '<p class="note">Tarifa por día: S/ ' + esc(num(S.set.mo_dia)) + '. Se cambia en Mis precios.</p>';
    }
    if (m === 'servicio') return '<p class="note">Se cobra el canteado por metro (S/ ' + esc(num(S.set.mo_canteo)) + ' por metro, cada lado canteado se cuenta según tu redondeo) y el corte por plancha (S/ ' + esc(num(S.set.mo_corte)) + '). No se cobran planchas ni tapacanto. Las tarifas se cambian en Mis precios.</p>';
    if (m === 'ninguna') return '<p class="note">No se cobra mano de obra en esta cotización: solo material, herrajes y tu margen.</p>';
    if (m === 'm2') return '<p class="note">Tarifa: S/ ' + esc(num(S.set.mo_m2)) + ' por m² de piezas. Se cambia en Mis precios.</p>';
    return '<p class="note">' + esc(num(S.set.mo)) + '% del material. Se cambia en Mis precios.</p>';
  }
  function tarjetaMO(q) {
    var m = modoActual(q);
    return '<section class="card"><h2>Mano de obra</h2><div class="stack" style="margin-top:12px"><div><label for="mo-modo">Forma de cobrar</label><select id="mo-modo">' +
      MODOS.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === m ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
      '</select></div><div id="mo-extra">' + moExtra(q) + '</div></div></section>';
  }
  function vistaEditor(id) {
    function montar() {
      var q = S.q;
      var puedeGuardar = cuentaActiva();
      var inner =
        '<div class="grid"><div class="col">' +
        '<section class="card"><h2>Trabajo</h2><div class="row2" style="margin-top:12px">' +
        '<div><label for="cli">Cliente</label><input type="text" id="cli" value="' + esc(q.client) + '" placeholder="Nombre del cliente"></div>' +
        '<div><label for="mue">Mueble</label><input type="text" id="mue" value="' + esc(q.furniture) + '" placeholder="Ej: Closet 2 puertas"></div></div></section>' +
        '<details class="card" id="plantilla"><summary>Plantilla: armar las piezas con un esquema</summary><div class="stack" style="margin-top:12px">' +
        '<p class="hint" style="margin:0">Elige el mueble y escribe sus medidas: el esquema se dibuja solo. Las puertas se descuentan del zócalo y de los cajones. Reemplaza las piezas actuales; es un punto de partida, revisa y ajusta.</p>' +
        '<div class="pl-tipos" id="pl-tipos">' +
        Object.keys(window.Plantillas.PLANTILLAS).map(function (k) { return '<button type="button" data-tipo="' + k + '" aria-pressed="' + (k === 'closet') + '">' + window.Plantillas.PLANTILLAS[k].nombre + '</button>'; }).join('') + '</div>' +
        '<div id="pl-dib" class="pl-dib"></div><p class="pl-av" id="pl-av" hidden></p>' +
        '<div class="pl-col"><h3>Probar colores</h3><div id="pl-vista" class="pl-dib"></div>' +
        '<label>Cuerpo del mueble</label><div class="pl-sw" id="sw-cuerpo"></div>' +
        '<label>Puertas y cajones</label><div class="pl-sw" id="sw-frente"></div>' +
        '<p class="hint" id="pl-colnom" style="margin:0"></p><p class="hint" id="pl-paleta" style="margin:0"></p>' +
        '<div class="row2"><button type="button" id="pl-img" class="primary">Compartir imagen</button></div>' +
        '<p class="hint" style="margin:0">Colores referenciales: pueden variar según el fabricante y la pantalla.</p></div>' +
        '<div class="fields">' +
        '<div><label for="pl-a">Ancho (A) mm</label><input type="number" inputmode="decimal" min="0" id="pl-a" value="1200"></div>' +
        '<div><label for="pl-h">Alto (H) mm</label><input type="number" inputmode="decimal" min="0" id="pl-h" value="2000"></div>' +
        '<div><label for="pl-f">Fondo (F) mm</label><input type="number" inputmode="decimal" min="0" id="pl-f" value="550"></div>' +
        '<div data-solo="puertas"><label for="pl-p">Puertas</label><input type="number" inputmode="numeric" min="0" id="pl-p" value="2"></div>' +
        '<div data-solo="puertas"><label for="pl-r">Repisas</label><input type="number" inputmode="numeric" min="0" id="pl-r" value="3"></div>' +
        '<div data-solo="zocalo"><label for="pl-z">Zócalo: alto (mm)</label><input type="number" inputmode="decimal" min="0" id="pl-z" value="100"></div>' +
        '<div data-solo="cajones"><label for="pl-c">Cajones</label><input type="number" inputmode="numeric" min="0" id="pl-c" value=""></div>' +
        '<div data-solo="altoc"><label for="pl-hc">Alto del frente de cajón (mm)</label><input type="number" inputmode="decimal" min="0" id="pl-hc" value="180"></div>' +
        '<div data-solo="grande"><label for="pl-gr">Cajón grande: alto del frente (mm)</label><input type="number" inputmode="decimal" min="0" id="pl-gr" value=""></div></div>' +
        '<div class="row2"><div><label for="pl-cuerpo">Melamina del cuerpo</label><select id="pl-cuerpo">' + opcionesMel(S.prices.melaminas, '') + '</select></div>' +
        '<div data-solo="puertas cajones"><label for="pl-puerta">Melamina de puertas y frentes</label><select id="pl-puerta"><option value="">Igual que el cuerpo</option>' + opcionesMel(S.prices.melaminas, '') + '</select></div></div>' +
        '<div class="row2" data-solo="fondo"><div><label for="pl-fondo">Fondo del mueble (atrás)</label><select id="pl-fondo"><option value="">Sin fondo</option>' + opcionesMel(S.prices.melaminas, (S.prices.melaminas.filter(function (m) { return /hardboard|fibro|mdf|delgad/i.test(m.n); })[0] || {}).id) + '</select></div><div></div></div>' +
        '<p class="hint" style="margin:0">El fondo y el fondo de los cajones usan el material que elijas (por ejemplo Hardboard 3 mm; agrégalo en Mis precios si no lo ves). Los cajones suman sus correderas y jaladores.</p>' +
        '<div class="actions" style="margin:0"><button type="button" class="primary" id="pl-armar">Armar piezas</button></div><div class="msg" id="pl-msg" aria-live="polite"></div></div></details>' +
        '<section class="card"><div class="card-head"><h2>Piezas</h2><button type="button" class="primary" id="add">+ Agregar pieza</button></div>' +
        '<p class="hint">Medidas en milímetros. Material: color uniforme o con vetas (las piezas con vetas no se giran). En cantos, en cada lado largo y corto elige si lleva tapacanto delgado, grueso o uno de cada uno.</p>' +
        '<div class="tbl"><table><thead><tr><th>Pieza</th><th>Material</th><th>Cant.</th><th>Largo (mm)</th><th>Ancho (mm)</th><th>Cantos en lados largos</th><th>Cantos en lados cortos</th><th></th></tr></thead><tbody id="piezas"></tbody></table></div>' +
        '<div id="avisos"></div></section>' +
        '<section class="card"><h2>Herrajes y extras</h2><p class="hint">Cantidades para este trabajo.</p><div class="fields">' +
        HW.map(function (h) {
          return '<div><label for="hw-' + h[0] + '">' + h[1] + '</label><input type="number" inputmode="decimal" min="0" step="any" id="hw-' + h[0] + '" data-hw="' + h[0] + '" value="' + vc(q.data.hw[h[0]]) + '"></div>';
        }).join('') + '</div></section>' + tarjetaMO(q) + '</div>' +
        '<aside class="side"><section class="card"><h2>Resumen de costos</h2><div id="planchas"></div><div class="lines" id="lineas" style="margin-top:10px"></div>' +
        '<div class="total"><small>Precio al cliente</small><strong id="total">S/ 0.00</strong><div class="per" id="info"></div></div><div id="precios-nota"></div>' +
        '<div class="stack" style="margin-top:14px">' +
        '<label class="check"><input type="checkbox" id="completas"' + (q.data.completas ? ' checked' : '') + '> Cobrar planchas completas</label>' +
        '<label class="check"><input type="checkbox" id="rotar"' + (q.data.rotar ? ' checked' : '') + '> Permitir girar piezas de color uniforme</label>' +
        '<label class="check"><input type="checkbox" id="igv"' + (q.data.igv ? ' checked' : '') + '> Incluir IGV (18%)</label></div>' +
        '<div class="actions"><button type="button" class="primary" id="guardar"' + (puedeGuardar ? '' : ' disabled') + '>' + (q.id ? 'Guardar cambios' : 'Guardar cotización') + '</button>' +
        '<button type="button" id="copiar">Copiar para WhatsApp</button><button type="button" id="prop">Propuesta para el cliente</button><button type="button" id="corte">Hoja de corte</button></div>' +
        (puedeGuardar ? '' : '<p class="note">Tu prueba terminó: activa tu cuenta para guardar.</p>') +
        '<div class="msg" id="msg" aria-live="polite"></div><textarea id="fb" rows="7" hidden style="width:100%;margin-top:8px"></textarea>' +
        '</section></aside></div>';
      shell('nueva', inner);
      pintarPiezas();
      recalc();
      enlazar();
    }

    function pintarPiezas() {
      S.q.data.pieces = S.q.data.pieces.map(Calc.normPieza);
      var c = ctx(S.q.data), ids = c.P.melaminas.map(function (m) { return m.id; });
      S.q.data.pieces.forEach(function (p) { if (ids.indexOf(p.m) < 0) p.m = ids[0]; });
      $('#piezas').innerHTML = S.q.data.pieces.map(function (p, i) {
        return '<tr data-i="' + i + '">' +
          '<td><input type="text" data-f="n" value="' + esc(p.n) + '" aria-label="Nombre de la pieza"></td>' +
          '<td><select data-f="m" aria-label="Melamina">' + opcionesMel(c.P.melaminas, p.m) + '</select></td>' +
          '<td><input type="number" inputmode="numeric" min="0" step="1" data-f="q" value="' + vc(p.q) + '" aria-label="Cantidad"></td>' +
          '<td><input type="number" inputmode="decimal" min="0" step="any" data-f="l" placeholder="mm" value="' + vc(p.l) + '" aria-label="Largo en mm"></td>' +
          '<td><input type="number" inputmode="decimal" min="0" step="any" data-f="w" placeholder="mm" value="' + vc(p.w) + '" aria-label="Ancho en mm"></td>' +
          '<td><select data-lado="l" aria-label="Cantos en lados largos">' + selectLados(p.cl, p.clg) + '</select></td>' +
          '<td><select data-lado="a" aria-label="Cantos en lados cortos">' + selectLados(p.ca, p.cag) + '</select></td>' +
          '<td class="x"><button type="button" class="del" data-del="' + i + '" aria-label="Quitar pieza">✕</button></td></tr>';
      }).join('');
    }

    var ultimo = { r: null, texto: '' };
    function recalc() {
      var q = S.q, c = ctx(q.data), r = Calc.calcular(q.data, c.P, c.Sx);
      ultimo.r = r;
      $('#avisos').innerHTML = r.avisos.map(function (a) { return '<div class="warnbox">' + esc(a) + '</div>'; }).join('');
      var pl = '';
      if (r.plates.length) {
        pl = '<div class="plates"><div class="plates-title">Despiece: uso de cada plancha</div>' +
          r.plates.map(function (pl, i) {
            return '<div class="plate"><span>Plancha ' + (i + 1) + ' · ' + esc(pl.nombre) + '</span><div class="bar"><i style="width:' + pl.pct.toFixed(0) + '%"></i></div><span>' + pl.pct.toFixed(0) + '%</span></div>';
          }).join('') +
          '<div class="plates-sum">Piezas: ' + r.areaM2.toFixed(2) + ' m² · Sobrante: ' + r.sobranteM2.toFixed(2) + ' m²</div></div>';
      }
      $('#planchas').innerHTML = pl;
      var h = r.items.map(function (it) { return '<div class="line"><span>' + esc(it[0]) + '</span><span>' + money(it[1]) + '</span></div>'; }).join('');
      h += '<div class="line strong"><span>Material</span><span>' + money(r.material) + '</span></div>';
      if (r.manoLineas) h += r.manoLineas.map(function (l) { return '<div class="line"><span>' + esc(l[0]) + '</span><span>' + money(l[1]) + '</span></div>'; }).join('');
      else if (r.modo !== 'ninguna') h += '<div class="line"><span>' + esc(r.manoLabel) + '</span><span>' + money(r.mano) + '</span></div>';
      h += '<div class="line"><span>Margen (' + num(c.Sx.margen) + '%)</span><span>' + money(r.ganancia) + '</span></div>';
      if (q.data.igv) h += '<div class="line"><span>IGV (18%)</span><span>' + money(r.igv) + '</span></div>';
      $('#lineas').innerHTML = h;
      $('#total').textContent = money(r.total);
      $('#precios-nota').innerHTML = c.fijo
        ? '<p class="note" style="margin:10px 0 0">Esta cotización usa los precios del ' + esc(new Date(q.data.snap.fecha || Date.now()).toLocaleDateString('es-PE')) + ', aunque hoy hayas cambiado tus precios. <button type="button" id="precios-hoy">Usar precios de hoy</button></p>' : '';
      $('#info').textContent = r.areaM2.toFixed(2) + ' m² de piezas · compras ' + r.planchas + (r.planchas === 1 ? ' plancha' : ' planchas');
      var hw = q.data.hw;
      ultimo.texto = 'Cotización: ' + (q.furniture || 'Mueble de melamina') + '\n' + (q.client ? 'Cliente: ' + q.client + '\n' : '') +
        'Incluye: fabricación en melamina 18 mm' +
        (num(hw.bisagra) > 0 || num(hw.corredera) > 0 || num(hw.jalador) > 0 ? ', herrajes' : '') +
        (num(hw.led) > 0 ? ', iluminación LED' : '') + (num(hw.acrilico) > 0 ? ', detalles en acrílico' : '') +
        ' e instalación.\nPrecio total: ' + money(r.total) + (q.data.igv ? ' (incluye IGV)' : '');
    }

    function enlazar() {
      var q = S.q;
      if (offEditor) offEditor();
      root.addEventListener('input', onInput);
      root.addEventListener('change', onChange);
      offEditor = function () {
        root.removeEventListener('input', onInput);
        root.removeEventListener('change', onChange);
        offEditor = null;
      };
      function onChange(e) {
        var t = e.target;
        if (ruta().name !== 'nueva') return;
        if (t.tagName === 'SELECT' && t.dataset.lado && t.closest('#piezas')) {
          var pz = q.data.pieces[parseInt(t.closest('tr').dataset.i, 10)], par = t.value.split(',');
          if (t.dataset.lado === 'l') { pz.cl = num(par[0]); pz.clg = num(par[1]); } else { pz.ca = num(par[0]); pz.cag = num(par[1]); }
          recalc();
        } else if (t.tagName === 'SELECT' && t.dataset.f && t.closest('#piezas')) {
          q.data.pieces[parseInt(t.closest('tr').dataset.i, 10)][t.dataset.f] = t.dataset.f === 'm' ? t.value : num(t.value);
          recalc();
        } else if (t.id === 'mo-modo') {
          q.data.mo_modo = t.value;
          $('#mo-extra').innerHTML = moExtra(q);
          recalc();
        }
      }
      function onInput(e) {
        if (ruta().name !== 'nueva') return;
        var t = e.target;
        if (t.id === 'cli') q.client = t.value;
        else if (t.id === 'mue') q.furniture = t.value;
        else if (t.dataset.hw) q.data.hw[t.dataset.hw] = num(t.value);
        else if (t.id === 'mo-monto') q.data.mo_monto = num(t.value);
        else if (t.id === 'mo-dias') q.data.mo_dias = num(t.value);
        else if (t.dataset.f && t.closest('#piezas')) {
          var i = parseInt(t.closest('tr').dataset.i, 10), f = t.dataset.f;
          q.data.pieces[i][f] = f === 'n' ? t.value : num(t.value);
        } else if (t.id === 'igv' || t.id === 'completas' || t.id === 'rotar') q.data[t.id] = t.checked;
        else return;
        recalc();
      }
      $('#piezas').addEventListener('click', function (e) {
        var b = e.target.closest('button');
        if (!b || b.dataset.del === undefined) return;
        q.data.pieces.splice(parseInt(b.dataset.del, 10), 1);
        pintarPiezas(); recalc();
      });
      $('#add').addEventListener('click', function () {
        var prev = q.data.pieces[q.data.pieces.length - 1];
        q.data.pieces.push({ n: 'Pieza ' + (q.data.pieces.length + 1), m: prev ? prev.m : primeraMel(q.data), l: 0, w: 0, q: 1, cl: 0, ca: 0, clg: 0, cag: 0 });
        pintarPiezas(); recalc();
        var f = $('#piezas').lastElementChild; if (f) f.querySelector('input').focus();
      });
      var Pl = window.Plantillas, plTipo = 'closet';
      function plLeer() {
        return { a: $('#pl-a').value, h: $('#pl-h').value, f: $('#pl-f').value, p: $('#pl-p').value, r: $('#pl-r').value, z: $('#pl-z').value,
          c: $('#pl-c').value, hc: $('#pl-hc').value, gr: $('#pl-gr').value, fondo: $('#pl-fondo').value, cuerpo: $('#pl-cuerpo').value, puerta: $('#pl-puerta').value };
      }
      var plC = null;
      function plPal() {
        var own = S.prices.melaminas.filter(function (m) { return m.h; }).map(function (m) { return { n: m.n, h: m.h }; });
        return own.length ? own : Pl.COLORES;
      }
      function plColor() {
        var pal = plPal();
        if (!plC) plC = { cuerpo: pal[0], frente: pal[Math.min(pal.length - 1, 7)] };
        $('#pl-paleta').textContent = pal === Pl.COLORES ? 'Tip: en Mis precios puedes poner el color de cada una de tus melaminas y aparecerán aquí.' : 'Colores de tus melaminas (se editan en Mis precios).';
        $('#pl-vista').innerHTML = Pl.dibujoColor(plTipo, plLeer(), { cuerpo: plC.cuerpo.h, frente: plC.frente.h });
        ['cuerpo', 'frente'].forEach(function (k) {
          $('#sw-' + k).innerHTML = pal.map(function (c, i) {
            return '<button type="button" data-k="' + k + '" data-i="' + i + '" title="' + c.n + '" aria-label="' + c.n + '" aria-pressed="' + (plC[k].h === c.h) + '" style="background:' + c.h + '"></button>';
          }).join('') + '<input type="color" data-k="' + k + '" value="' + plC[k].h + '" aria-label="Otro color">';
        });
        $('#pl-colnom').textContent = 'Cuerpo: ' + plC.cuerpo.n + ' · Puertas y cajones: ' + plC.frente.n;
      }
      function plPng() {
        var svg = Pl.dibujoColor(plTipo, plLeer(), { cuerpo: plC.cuerpo.h, frente: plC.frente.h });
        var cv = document.createElement('canvas'); cv.width = 960; cv.height = 1180;
        var g = cv.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height);
        var img = new Image();
        return new Promise(function (res, rej) {
          img.onload = function () {
            g.drawImage(img, 0, 100, 960, 900);
            g.fillStyle = '#222'; g.textAlign = 'center';
            g.font = 'bold 40px sans-serif'; g.fillText(($('#mue').value || Pl.PLANTILLAS[plTipo].nombre), 480, 64);
            g.font = '30px sans-serif'; g.fillText('Cuerpo: ' + plC.cuerpo.n + '  ·  Puertas y cajones: ' + plC.frente.n, 480, 1050);
            g.fillStyle = '#777'; g.font = '24px sans-serif'; g.fillText('Colores referenciales', 480, 1120);
            cv.toBlob(function (b) { b ? res(b) : rej(new Error('png')); }, 'image/png');
          };
          img.onerror = rej;
          img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        });
      }
      function plActualizar() {
        var def = Pl.PLANTILLAS[plTipo];
        root.querySelectorAll('#plantilla [data-solo]').forEach(function (el) {
          el.hidden = !el.dataset.solo.split(' ').some(function (k) { return def[k]; });
        });
        var lc = root.querySelector('label[for="pl-c"]'); if (lc) lc.textContent = def.grande ? 'Cajones chicos' : 'Cajones';
        $('#pl-dib').innerHTML = Pl.dibujo(plTipo, plLeer());
        plColor();
        var L = Pl.layout(plTipo, plLeer()), av = $('#pl-av');
        av.hidden = !(L && L.avisos.length); av.textContent = L ? L.avisos.join(' ') : '';
      }
      function plRelleno() {
        var def = Pl.PLANTILLAS[plTipo];
        $('#pl-a').value = def.a; $('#pl-h').value = def.h; $('#pl-f').value = def.f; $('#pl-p').value = def.p || ''; $('#pl-r').value = def.r || '';
        $('#pl-z').value = def.z || ''; $('#pl-c').value = def.c || ''; $('#pl-hc').value = def.hc; $('#pl-gr').value = def.gr || '';
        root.querySelectorAll('#pl-tipos button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.tipo === plTipo)); });
        plActualizar();
      }
      $('#pl-tipos').addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        plTipo = b.dataset.tipo; plRelleno();
      });
      $('#plantilla').addEventListener('click', function (e) {
        var b = e.target.closest('.pl-sw button'); if (!b) return;
        plC[b.dataset.k] = plPal()[+b.dataset.i]; plColor();
      });
      $('#plantilla').addEventListener('input', function (e) {
        var c = e.target.closest('.pl-sw input'); if (!c) return;
        plC[c.dataset.k] = { n: 'Color a elección', h: c.value };
        $('#pl-vista').innerHTML = Pl.dibujoColor(plTipo, plLeer(), { cuerpo: plC.cuerpo.h, frente: plC.frente.h });
        $('#pl-colnom').textContent = 'Cuerpo: ' + plC.cuerpo.n + ' · Puertas y cajones: ' + plC.frente.n;
      });
      $('#pl-img').addEventListener('click', function () {
        plPng().then(function (b) {
          var f = new File([b], 'mueble-colores.png', { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [f] })) return navigator.share({ files: [f], title: 'Mueble en colores' }).catch(function (e) { if (e && e.name !== 'AbortError') throw e; });
          var u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = 'mueble-colores.png'; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
        }).catch(function () { setMsg($('#msg'), 'No se pudo crear la imagen.', 'err'); });
      });
      $('#plantilla').addEventListener('input', plActualizar);
      $('#plantilla').addEventListener('toggle', plActualizar);
      plActualizar();
      $('#pl-armar').addEventListener('click', function () {
        var b = this, msg = $('#pl-msg');
        var hay = q.data.pieces.some(function (p) { return num(p.l) > 0 && num(p.w) > 0; });
        if (hay && b.dataset.armed !== '1') {
          b.dataset.armed = '1'; b.textContent = 'Reemplazar las piezas actuales: toca otra vez';
          setTimeout(function () { if (b.isConnected) { b.dataset.armed = ''; b.textContent = 'Armar piezas'; } }, 3500);
          return;
        }
        b.dataset.armed = ''; b.textContent = 'Armar piezas';
        var res = Pl.generar(plTipo, plLeer());
        if (!res || !res.pieces.length) return setMsg(msg, 'Revisa las medidas: ancho, alto y fondo deben ser mayores que cero.', 'err');
        q.data.pieces = res.pieces;
        ['bisagra', 'jalador', 'corredera', 'garrucha', 'chapa'].forEach(function (k) { q.data.hw[k] = res.hw[k] || 0; $('#hw-' + k).value = res.hw[k] || ''; });
        if (!q.furniture.trim()) { q.furniture = res.nombre; $('#mue').value = res.nombre; }
        pintarPiezas(); recalc();
        setMsg(msg, res.avisos.length ? 'Piezas armadas, pero revisa el aviso del esquema.' : 'Listo. Revisa y ajusta las medidas si hace falta.', res.avisos.length ? 'err' : 'ok');
      });
      $('#prop').addEventListener('click', function () { go('propuesta'); });
      $('#corte').addEventListener('click', function () { go('corte'); });
      root.addEventListener('click', function (e) {
        if (e.target.id !== 'precios-hoy' || !q.data.snap) return;
        delete q.data.snap; pintarPiezas(); recalc();
        setMsg($('#msg'), 'Ahora se usan tus precios de hoy. Al guardar quedarán fijos en esta cotización.', 'ok');
      });
      $('#copiar').addEventListener('click', function () {
        var msg = $('#msg');
        function manual() {
          var ta = $('#fb'); ta.hidden = false; ta.value = ultimo.texto; ta.focus(); ta.select();
          setMsg(msg, 'Selecciona el texto y cópialo manualmente.', 'err');
        }
        try {
          navigator.clipboard.writeText(ultimo.texto).then(function () {
            $('#fb').hidden = true; setMsg(msg, 'Cotización copiada. Pégala en WhatsApp.', 'ok');
          }, manual);
        } catch (err) { manual(); }
      });
      $('#guardar').addEventListener('click', function () {
        var msg = $('#msg'), btn = $('#guardar');
        if (!cuentaActiva()) return setMsg(msg, errText({ message: 'row-level security' }), 'err');
        var total = ultimo.r ? ultimo.r.total : 0;
        if (!q.data.snap) q.data.snap = hacerSnap();
        var fila = { user_id: S.session.user.id, client: q.client.trim(), furniture: q.furniture.trim(), data: q.data, total: Math.round(total * 100) / 100 };
        btn.disabled = true; setMsg(msg, 'Guardando…');
        var op = q.id ? sb.from('quotes').update(fila).eq('id', q.id).select('id').maybeSingle() : sb.from('quotes').insert(fila).select('id').maybeSingle();
        op.then(function (r) {
          btn.disabled = false;
          if (r.error) return setMsg(msg, errText(r.error), 'err');
          if (r.data && r.data.id) q.id = r.data.id;
          btn.textContent = 'Guardar cambios';
          setMsg(msg, 'Guardado.', 'ok');
          cargarCotizaciones();
        });
      });
    }

    if (S.keep && S.q && ((id && S.q.id === id) || (!id && !S.q.id))) { S.keep = false; return montar(); }
    S.keep = false;
    if (id) {
      sb.from('quotes').select('*').eq('id', id).maybeSingle().then(function (r) {
        if (!r.data) { S.q = nuevaCotizacion(); return montar(); }
        var d = r.data.data || {};
        S.q = {
          id: r.data.id, client: r.data.client || '', furniture: r.data.furniture || '',
          data: {
            pieces: d.pieces && d.pieces.length ? d.pieces : [{ n: 'Pieza 1', m: ctx(d).P.melaminas[0].id, l: 0, w: 0, q: 1, cl: 0, ca: 0 }],
            hw: Object.assign({}, Calc.DEFAULT_HW, d.hw || {}), igv: !!d.igv, completas: !!d.completas, rotar: !!d.rotar,
            mo_modo: d.mo_modo || '', mo_monto: num(d.mo_monto), mo_dias: d.mo_dias != null ? num(d.mo_dias) : 1,
            snap: d.snap || undefined
          }
        };
        montar();
      });
    } else {
      if (!S.q || S.q.id) S.q = nuevaCotizacion();
      montar();
    }
  }

  // ---------- pantalla: mis precios ----------
  var EXTRAS = [
    ['bisagra', 'Bisagra', 'S/ cada una'], ['corredera', 'Corredera', 'S/ por par'], ['jalador', 'Jalador', 'S/ cada uno'],
    ['garrucha', 'Garrucha', 'S/ cada una'], ['chapa', 'Chapa', 'S/ cada una'],
    ['led', 'Tira LED', 'S/ por metro'], ['fuente', 'Fuente LED', 'S/ cada una'], ['acrilico', 'Acrílico', 'S/ por m²']
  ];
  var TALLER = [
    ['pl', 'Largo de plancha (mm)'], ['pw', 'Ancho de plancha (mm)'], ['desp', 'Desperdicio de cortes (%)'], ['margen', 'Margen de ganancia (%)']
  ];
  var PROPUESTA = [['adelanto', 'Adelanto para iniciar (%)'], ['validez', 'Validez de la propuesta (días)']];
  var MANO = [
    ['mo', 'Porcentaje del material (%)'], ['mo_m2', 'Tarifa por m² de piezas (S/)'], ['mo_dia', 'Tarifa por día de trabajo (S/)'], ['mo_canteo', 'Canteado: tarifa por metro (S/)'], ['mo_corte', 'Corte: tarifa por plancha (S/)']
  ];
  function vistaPrecios() {
    function campo(g, k, label, unit, val) {
      return '<div><label for="' + g + '-' + k + '">' + esc(label) + (unit ? ' <span style="font-weight:400">(' + esc(unit) + ')</span>' : '') +
        '</label><input type="number" inputmode="decimal" min="0" step="any" id="' + g + '-' + k + '" data-g="' + g + '" data-k="' + k + '" value="' + vc(val) + '"></div>';
    }
    function grupo(titulo, lista, g, datos) {
      return '<h2 style="margin-top:18px">' + titulo + '</h2><div class="fields" style="margin-top:12px">' +
        lista.map(function (x) { return campo(g, x[0], x[1], x[2] || '', datos[x[0]]); }).join('') + '</div>';
    }
    var inner =
      '<section class="card"><h2>Mis precios</h2><p class="hint">Se guardan en tu cuenta y se usan en todas tus cotizaciones.</p>' +
      '<h2 style="margin-top:6px">Mis melaminas</h2><p class="hint" style="margin-top:4px">Agrega cada color o marca que trabajas, con su precio de plancha y de tapacanto. En la cotización eliges cuál lleva cada pieza. Marca "con vetas" si las piezas no se deben girar.</p>' +
      '<div id="mel-lista" class="mel-lista"></div><div class="actions" style="margin-top:8px"><button type="button" id="mel-add">+ Agregar melamina</button></div>' +
      grupo('Herrajes y extras', EXTRAS, 'p', S.prices) +
      grupo('Plancha y taller', TALLER, 's', S.set) +
      '<p class="note">Desperdicio de cortes: material que se pierde en el corte y en recortes inservibles. Con buen acomodo suele estar entre 5 y 15%.</p>' +
      '<h2 style="margin-top:18px">Mano de obra</h2>' +
      '<div style="margin-top:12px;max-width:340px"><label for="s-mo_modo">Forma de cobrar por defecto</label><select id="s-mo_modo">' +
      MODOS.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === (S.set.mo_modo || 'porc') ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="fields" style="margin-top:12px">' + MANO.map(function (x) { return campo('s', x[0], x[1], '', S.set[x[0]]); }).join('') + '</div>' +
      '<div style="margin-top:12px;max-width:340px"><label for="s-canteo_red">Cómo se cuenta cada lado canteado (solo corte y canteado)</label><select id="s-canteo_red">' +
      [['1', 'Al metro completo (70 cm cuenta como 1 m)'], ['0.5', 'Al medio metro'], ['0', 'Metros exactos']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === String(S.set.canteo_red == null ? '1' : S.set.canteo_red) ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>' +
      '<p class="note">En cada cotización puedes cambiar la forma de cobrar. Por mueble o por días, el monto se escribe en la cotización.</p>' +
      '<h2 style="margin-top:18px">Datos del taller</h2><p class="hint">Salen en la propuesta para el cliente y en el probador de colores.</p>' +
      '<div class="row2"><div><label for="t-nombre">Nombre del taller</label><input type="text" id="t-nombre" value="' + esc(S.set.taller_nombre || '') + '"></div>' +
      '<div><label for="t-tel">Teléfono o WhatsApp</label><input type="text" id="t-tel" inputmode="tel" value="' + esc(S.set.taller_tel || '') + '"></div></div>' +
      '<div style="margin-top:12px"><label for="t-cond">Condiciones de la propuesta</label><textarea id="t-cond" rows="4" placeholder="Ej: Se inicia con el adelanto. Entrega en 15 días hábiles. Garantía de 6 meses.">' + esc(S.set.condiciones || '') + '</textarea></div>' +
      '<div style="margin-top:12px"><label for="t-logo">Logo (PNG o JPG)</label><input type="file" id="t-logo" accept="image/*"><div id="t-logo-prev" style="margin-top:8px"></div></div>' +
      '<div class="fields" style="margin-top:12px">' + PROPUESTA.map(function (x) { return campo('s', x[0], x[1], '', S.set[x[0]]); }).join('') + '</div>' +
      '<div class="actions"><button type="button" class="primary" id="g-precios">Guardar precios</button></div><div class="msg" id="m-pre" aria-live="polite"></div></section>';
    shell('precios', inner);
    function filaMel(m) {
      return '<div class="mel-fila" data-id="' + esc(m.id) + '"><div class="mel-nombre"><label>Nombre</label><input type="text" data-mf="n" value="' + esc(m.n) + '" placeholder="Ej: Roble Sonoma"></div>' +
        '<div><label>Plancha <span style="font-weight:400">(S/)</span></label><input type="number" inputmode="decimal" min="0" step="any" data-mf="plancha" value="' + vc(m.plancha) + '"></div>' +
        '<div><label>Canto delgado <span style="font-weight:400">(S/ m)</span></label><input type="number" inputmode="decimal" min="0" step="any" data-mf="cd" value="' + vc(m.cd) + '"></div>' +
        '<div><label>Canto grueso <span style="font-weight:400">(S/ m)</span></label><input type="number" inputmode="decimal" min="0" step="any" data-mf="cg" value="' + vc(m.cg) + '"></div>' +
        '<div><label>Color en el probador</label><input type="color" data-mf="h" data-set="' + (m.h ? 1 : 0) + '" value="' + (m.h || '#c9a06b') + '"></div>' +
        '<label class="check mel-veta"><input type="checkbox" data-mf="veta"' + (m.veta ? ' checked' : '') + '> Con vetas (no se gira)</label>' +
        '<button type="button" class="del" data-melquitar aria-label="Quitar melamina">✕</button></div>';
    }
    $('#mel-lista').innerHTML = S.prices.melaminas.map(filaMel).join('');
    $('#mel-lista').addEventListener('input', function (e) { if (e.target.dataset.mf === 'h') e.target.dataset.set = '1'; });
    $('#mel-add').addEventListener('click', function () {
      $('#mel-lista').insertAdjacentHTML('beforeend', filaMel({ id: 'm' + Date.now().toString(36), n: '', plancha: 0, cd: 0, cg: 0, veta: false }));
      var f = $('#mel-lista').lastElementChild; if (f) f.querySelector('input').focus();
    });
    $('#mel-lista').addEventListener('click', function (e) {
      var b = e.target.closest('[data-melquitar]'); if (!b) return;
      if ($('#mel-lista').children.length <= 1) return setMsg($('#m-pre'), 'Debe quedar al menos una melamina.', 'err');
      b.closest('.mel-fila').remove();
    });
    var logoTmp = S.set.logo || '';
    function pintarLogo() {
      $('#t-logo-prev').innerHTML = logoTmp ? '<img src="' + esc(logoTmp) + '" alt="Logo" style="max-height:64px;max-width:200px;display:block"><button type="button" class="link" id="t-logo-quitar" style="margin-top:6px">Quitar logo</button>' : '';
      var q = $('#t-logo-quitar'); if (q) q.addEventListener('click', function () { logoTmp = ''; pintarLogo(); });
    }
    pintarLogo();
    $('#t-logo').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      window.Extras.procesarImagen(f, 240, 80000).then(function (r) { logoTmp = r.url; pintarLogo(); },
        function (err) { setMsg($('#m-pre'), err.message, 'err'); });
    });
    $('#g-precios').addEventListener('click', function () {
      var p = {}, s = {};
      root.querySelectorAll('input[data-g]').forEach(function (i) {
        (i.dataset.g === 'p' ? p : s)[i.dataset.k] = num(i.value);
      });
      p.melaminas = Array.prototype.map.call(root.querySelectorAll('.mel-fila'), function (f, i) {
        function v(k) { return f.querySelector('[data-mf="' + k + '"]'); }
        return { id: f.dataset.id, n: v('n').value.trim() || ('Melamina ' + (i + 1)), plancha: num(v('plancha').value), cd: num(v('cd').value), cg: num(v('cg').value), veta: v('veta').checked, h: v('h').dataset.set === '1' ? v('h').value : '' };
      });
      s.mo_modo = $('#s-mo_modo').value; s.canteo_red = $('#s-canteo_red').value;
      s.taller_nombre = $('#t-nombre').value.trim(); s.taller_tel = $('#t-tel').value.trim();
      s.condiciones = $('#t-cond').value.trim(); s.logo = logoTmp;
      var msg = $('#m-pre'); setMsg(msg, 'Guardando…');
      sb.from('settings').upsert({ user_id: S.session.user.id, prices: p, settings: s, updated_at: new Date().toISOString() }).then(function (r) {
        if (r.error) return setMsg(msg, errText(r.error), 'err');
        S.prices = Calc.normPrices(p); S.set = Object.assign({}, Calc.DEFAULT_SET, s);
        setMsg(msg, 'Precios guardados.', 'ok');
      });
    });
  }

  // ---------- pantalla: mi cuenta ----------
  // ---------- instalar como app ----------
  var promptInstalar = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); promptInstalar = e;
    var b = document.getElementById('instalar'); if (b) b.hidden = false;
  });
  window.addEventListener('appinstalled', function () { promptInstalar = null; var b = document.getElementById('instalar'); if (b) b.hidden = true; });
  function bloqueInstalar() {
    var ya = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone;
    if (ya) return '<p class="hint" style="margin:0">Ya estás usando la app instalada.</p>';
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    return '<h2 style="margin-top:8px">Instalar en tu celular</h2>' +
      '<p class="hint" style="margin:0">' + (ios
        ? 'En iPhone: toca el botón Compartir de Safari y elige "Agregar a pantalla de inicio".'
        : 'Instálala para abrirla desde un ícono, como cualquier app. Si no ves el botón, abre el menú del navegador (los tres puntos) y elige "Instalar app" o "Agregar a pantalla de inicio".') + '</p>' +
      '<div class="actions" style="margin:0"><button type="button" class="primary" id="instalar"' + (promptInstalar ? '' : ' hidden') + '>Instalar app</button></div>';
  }
  function enlazarInstalar() {
    var b = document.getElementById('instalar'); if (!b) return;
    b.addEventListener('click', function () {
      if (!promptInstalar) return;
      promptInstalar.prompt(); promptInstalar.userChoice.then(function () { promptInstalar = null; b.hidden = true; });
    });
  }

  // Cuenta vencida: no se ve nada más que cómo pagar.
  function vistaVencida() {
    var wa = 'https://wa.me/' + encodeURIComponent(C.WHATSAPP_SOPORTE) + '?text=' + encodeURIComponent('Hola, ya pagué mi suscripción del ' + C.NOMBRE_APP + '. Mi correo es ' + S.session.user.email);
    root.innerHTML = '<div class="card narrow stack"><h1>' + esc(C.NOMBRE_APP) + '</h1>' +
      '<p style="margin:0"><strong>Tu cuenta está vencida.</strong> Para seguir cotizando, renueva tu suscripción mensual de <strong>' + esc(C.PRECIO_MENSUAL) + '</strong>.</p>' +
      '<p class="hint" style="margin:0">' + esc(C.INSTRUCCIONES_PAGO) + '</p>' +
      '<p class="hint" style="margin:0">Tus cotizaciones y precios siguen guardados. Se activan de nuevo apenas confirmemos tu pago.</p>' +
      '<div class="actions" style="margin:0"><a class="btn primary" href="' + wa + '" target="_blank" rel="noopener">Avisar mi pago por WhatsApp</a>' +
      '<button type="button" id="revisar">Ya me activaron: revisar</button><button type="button" id="salir">Cerrar sesión</button></div>' +
      '<div class="msg" id="v-msg" aria-live="polite"></div></div>' + pie();
    $('#salir').addEventListener('click', function () { sb.auth.signOut(); });
    $('#revisar').addEventListener('click', function () {
      setMsg($('#v-msg'), 'Revisando…');
      cargarPerfilYAjustes().then(function () {
        if (cuentaActiva()) { go('cotizaciones'); pintar(); } else setMsg($('#v-msg'), 'Todavía no está activa. Si ya pagaste, avísanos por WhatsApp.', 'err');
      }, function () { setMsg($('#v-msg'), 'No se pudo revisar. Intenta de nuevo.', 'err'); });
    });
  }

  function vistaCuenta() {
    var p = S.profile || {};
    var estado;
    if (p.paid_until && new Date(p.paid_until).getTime() > Date.now()) estado = 'Cuenta activa hasta el ' + new Date(p.paid_until).toLocaleDateString('es-PE') + '.';
    else if (cuentaActiva()) estado = 'Prueba gratis: te quedan ' + diasRestantes() + ' días.';
    else estado = 'Tu prueba gratis terminó.';
    var wa = 'https://wa.me/' + encodeURIComponent(C.WHATSAPP_SOPORTE) + '?text=' + encodeURIComponent('Hola, quiero activar mi cuenta del ' + C.NOMBRE_APP + '. Mi correo es ' + S.session.user.email);
    var inner =
      '<section class="card stack"><h2>Mi cuenta</h2>' +
      '<div class="line"><span>Correo</span><span>' + esc(S.session.user.email) + '</span></div>' +
      '<div class="line"><span>Estado</span><span>' + esc(estado) + '</span></div>' +
      '<h2 style="margin-top:8px">Activar o renovar</h2>' +
      '<p style="margin:0">Suscripción mensual: <strong>' + esc(C.PRECIO_MENSUAL) + '</strong></p>' +
      '<p class="hint" style="margin:0">' + esc(C.INSTRUCCIONES_PAGO) + '</p>' +
      '<div class="actions" style="margin:0"><a class="btn primary" href="' + wa + '" target="_blank" rel="noopener">Avisar mi pago por WhatsApp</a>' +
      '<button type="button" id="salir">Cerrar sesión</button></div>' + bloqueInstalar() + '</section>';
    shell('cuenta', inner);
    enlazarInstalar();
    $('#salir').addEventListener('click', function () { sb.auth.signOut(); });
  }

  // ---------- enrutador ----------
  function pintar() {
    if (!sb) { root.innerHTML = '<div class="card narrow"><h1>Falta configurar</h1><p>Abre <code>config.js</code> y escribe la dirección y la clave de tu proyecto de Supabase.</p></div>'; return; }
    var r0 = ruta();
    if (r0.name === 'ver') return window.Extras.vistaVer(r0.id);
    if (r0.name === 'terminos') return vistaTerminos();
    if (!S.session) return vistaEntrar();
    if (S.profile && !cuentaActiva()) return vistaVencida();
    var r = ruta();
    if (r.name === 'nueva') return vistaEditor(r.id);
    if (r.name === 'precios') return vistaPrecios();
    if (r.name === 'cuenta') return vistaCuenta();
    if (r.name === 'probadores') return window.Extras.vistaProbadores();
    if (r.name === 'propuesta') return window.Extras.vistaPropuesta(r.id);
    if (r.name === 'corte') return window.Extras.vistaCorte(r.id);
    if (r.name !== 'cotizaciones') return go('cotizaciones');
    return vistaLista();
  }

  function entrar(session) {
    S.session = session;
    if (!session) { S.profile = null; S.quotes = []; S.q = null; return pintar(); }
    Promise.all([cargarPerfilYAjustes(), cargarCotizaciones()]).then(pintar, pintar);
  }

  document.addEventListener('focusin', function (e) {
    var t = e.target;
    if (t && t.tagName === 'INPUT' && t.type === 'number') { try { t.select(); } catch (err) {} }
  });
  window.App = { ctx: ctx,
    S: S, sb: sb, root: root, esc: esc, money: money, num: num, $: $, setMsg: setMsg, go: go,
    errText: errText, cuentaActiva: cuentaActiva, shell: shell
  };
  window.addEventListener('hashchange', function () { var n = ruta().name; if (S.session || n === 'ver' || n === 'terminos' || (n === '' && !S.session)) pintar(); });
  if (!sb) return pintar();
  sb.auth.getSession().then(function (r) { entrar(r.data.session); });
  sb.auth.onAuthStateChange(function (ev, session) {
    if (ev === 'SIGNED_IN' && S.session && session && S.session.user.id === session.user.id) return;
    if (ev === 'INITIAL_SESSION') return;
    entrar(session);
  });
})();
