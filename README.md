# Cotizador de muebles: guía de instalación

App web para celular donde cada taller de melamina se registra, guarda sus precios y cotiza desde el despiece en milímetros.
No necesitas instalar nada en tu computadora para publicarla: son archivos simples que se suben a internet.

Archivos de esta carpeta:

| Archivo | Para qué sirve |
| --- | --- |
| `index.html`, `style.css` | La página y su diseño |
| `calc.js` | Las reglas de cálculo (planchas, cantos, mano de obra, margen) |
| `app.js` | Las pantallas, el registro de usuarios y el guardado |
| `config.js` | **Tus datos**: dirección de Supabase, precio mensual, datos de pago |
| `schema.sql` | La base de datos, con reglas para que cada usuario vea solo lo suyo |
| `probador.sql` | La tabla del probador de colores (se ejecuta después de `schema.sql`) |
| `plantillas.js` | Plantillas de muebles: closet, mueble bajo y escritorio |
| `tinte.js` | Cambio de color de la imagen del probador |
| `pdf.js` | Arma el PDF de la propuesta (con logo) para enviarlo al cliente |
| `manifest.webmanifest`, `sw.js`, `icono-*.png` | Permiten instalar la página como app en el celular |
| `extras.js` | Pantallas de la propuesta para el cliente y del probador de colores |

## Paso 1. Crea las cuentas (gratis)

1. **GitHub**: https://github.com (guarda el proyecto).
2. **Supabase**: https://supabase.com (cuentas de usuarios y base de datos).
3. **Vercel**: https://vercel.com, entrando con tu cuenta de GitHub (publica la página).

Revisa en cada sitio sus planes y límites actuales antes de depender de ellos.

## Paso 2. Crea la base de datos

1. En Supabase toca **New project**. Ponle un nombre, elige una contraseña y la región más cercana (por ejemplo São Paulo). Guarda la contraseña.
2. Espera a que termine de crearse.
3. En el menú izquierdo abre **SQL Editor**, toca **New query**, pega todo el contenido de `schema.sql` y toca **Run**. Debe decir que terminó sin errores.
4. Si ya lo ejecutaste antes, o tu proyecto ya traía una tabla `profiles`, no pasa nada: el archivo se puede ejecutar de nuevo y reutiliza lo que ya existe.
5. Si al guardar te sale **permission denied for table**, vuelve a ejecutar `schema.sql` (ahora incluye los permisos). Haz lo mismo con `probador.sql` (pegar y **Run**). Crea la tabla del probador de colores. Sin este paso, la pantalla "Probador" no podrá guardar.

## Paso 3. Conecta la app con tu base de datos

1. En Supabase abre **Project Settings**, luego **API**.
2. Copia la **Project URL** y la clave **anon public**.
3. Abre `config.js` y reemplaza `SUPABASE_URL` y `SUPABASE_ANON_KEY` con esos dos valores.
4. En el mismo archivo cambia `PRECIO_MENSUAL`, `INSTRUCCIONES_PAGO` y `WHATSAPP_SOPORTE` por tus datos reales. El número de WhatsApp va con código de país y sin signos, por ejemplo `51987654321`.

La clave `anon` es pública por diseño. **Nunca pegues** la clave `service_role` en estos archivos.

## Paso 4. Configura el registro

En Supabase, menú **Authentication**:

1. **Sign In / Providers**, sección Email: deja activado. Mientras pruebas puedes desactivar "Confirm email" para entrar sin confirmar el correo, y volver a activarlo antes de abrir al público.
2. **URL Configuration**: en **Site URL** pondrás la dirección final de tu página (la tendrás en el paso 6). Para probar en tu computadora puedes poner `http://localhost:8000`.

## Paso 5. Pruébala en tu computadora (opcional)

Si tienes Python instalado, abre una terminal dentro de esta carpeta y ejecuta:

```
python3 -m http.server 8000
```

Abre `http://localhost:8000`, crea una cuenta y prueba: guardar precios, hacer una cotización, guardarla, duplicarla, copiarla para WhatsApp.

## Paso 6. Publícala

1. En GitHub crea un repositorio nuevo y sube todos los archivos de esta carpeta (botón **Add file**, **Upload files**). No subas ninguna clave secreta.
2. En Vercel toca **Add New**, **Project**, elige tu repositorio y toca **Deploy**. No necesita configuración: es una página estática.
3. Vercel te da una dirección como `tu-proyecto.vercel.app`. Cópiala y pégala en Supabase, **Authentication**, **URL Configuration**, **Site URL**.
4. Abre esa dirección desde tu celular y prueba de nuevo.

Más adelante puedes conectar un dominio propio desde Vercel, en **Settings**, **Domains**.

## Paso 7. Cobrar al principio (a mano)

La prueba gratis dura 14 días. Cuando un cliente te pague por Yape o transferencia:

1. En Supabase abre **SQL Editor**.
2. Ejecuta, cambiando el correo del cliente:

```sql
update public.profiles
set paid_until = greatest(coalesce(paid_until, now()), now()) + interval '30 days'
where email = 'cliente@correo.com';
```

Su cuenta queda activa 30 días más. Cuando una cuenta vence, el cliente solo ve la pantalla "Tu cuenta está vencida" con cómo pagar; sus cotizaciones y precios quedan guardados. Para cortar a alguien de inmediato, pon sus dos fechas en el pasado:

```sql
update public.profiles
set trial_ends_at = now() - interval '1 day', paid_until = now() - interval '1 day'
where email = 'cliente@correo.com';
```

También puedes usar **Authentication**, **Users**, **Ban user** en Supabase. Para ver quién está en prueba o vencido:

```sql
select email, trial_ends_at, paid_until from public.profiles order by created_at desc;
```

Cuando tengas unos 10 o 15 clientes de pago, conviene automatizar el cobro con Culqi, Niubiz o Mercado Pago. Eso se agrega como una etapa nueva.

## Paso 8. Inicio de sesión con Google (opcional, no incluido por ahora)

La app entra con correo y contraseña. Si más adelante quieres agregar Google, primero hay que activarlo en Supabase (**Authentication**, **Sign In / Providers**, **Google**) y luego agregar el botón a la pantalla. Pídelo cuando lo necesites.

## Instalarla como app

La página se puede instalar en el celular: en Android, **Mi cuenta**, botón **Instalar app** (o menú del navegador, **Instalar app**); en iPhone, botón Compartir de Safari, **Agregar a pantalla de inicio**. Queda con ícono y abre a pantalla completa. Para subirla a Google Play más adelante se empaqueta esta misma página con PWABuilder (Google cobra una cuota única de cuenta de desarrollador).

## Antes de abrirla al público

- Agrega una página de **términos de uso** y **política de privacidad**, porque la app guarda datos de clientes de los talleres.
- Vuelve a activar la confirmación de correo (paso 4).
- Haz una copia de seguridad: en Supabase revisa en **Database** las opciones de respaldo de tu plan.
- Prueba con 3 o 4 melamineros reales antes de cobrar.

## Cómo está protegido lo de cada usuario

Las reglas están en la base de datos (`schema.sql`), no solo en la pantalla:

- Cada usuario solo puede ver, editar y borrar sus propias cotizaciones y precios.
- Nadie puede cambiar sus propias fechas de prueba o de pago; eso solo lo haces tú desde Supabase.
- Cuando vence la prueba, la base de datos rechaza guardar cotizaciones nuevas, aunque alguien intente saltarse la pantalla.

## Funciones para vender

- **Lista de melaminas propia**: en **Mis precios**, "Mis melaminas", cada taller agrega los colores o marcas que trabaja (por ejemplo Roble Sonoma, Nogal, Blanco) con su precio de plancha y de tapacanto delgado y grueso, y marca si tiene vetas (esas piezas no se giran). En cada pieza se elige la melamina. Los precios de un taller no afectan a otros.
- **Mano de obra opcional**: se puede cobrar por porcentaje del material, monto por mueble, por m², por días de trabajo, **sin cobro** (cuando solo venden material) o **solo corte y canteado** (el cliente trae las planchas). En "solo corte y canteado" se cobra el canteado por metro, contando cada lado canteado completo al metro (una pieza de 70 cm cuenta 1 m; en Mis precios se puede cambiar a medio metro o metros exactos) y, si quieres, el corte por plancha. No se cobran planchas ni tapacanto, y la propuesta dice "Servicio de corte y canteado de melamina".
- **Tapacanto delgado y grueso por lado**: en cada lado largo y corto de la pieza eliges ningún lado, 1 o 2 delgados, 1 o 2 gruesos, o 1 grueso + 1 delgado, y cada metro se cobra con su precio.
- **Precios fijos por cotización**: al guardar una cotización se guardan también los precios de ese día. Si después cambias tus precios, las cotizaciones guardadas no cambian de monto; con el botón "Usar precios de hoy" se recalculan.

- **Plantillas con esquema**: en "Nueva", abre "Plantilla", elige el mueble (armario o closet, mueble bajo, mueble alto, escritorio o mesa) y escribe ancho (A), alto (H) y fondo (F). El esquema se dibuja solo, de frente y de lado, con las medidas y las puertas y cajones. Se pueden poner puertas, repisas, zócalo, cajones (con el alto de su frente) y el material del fondo (por ejemplo Hardboard 3 mm). De abajo hacia arriba el frente lleva zócalo, cajones y puertas, y el alto de las puertas se descuenta de los dos. Las puertas y frentes van sobrepuestos. Es un punto de partida: revisa y ajusta.
- **Hoja de corte**: botón "Hoja de corte" en la cotización (o "Corte" en la lista). Para el taller y el operario, sin precios: por cada melamina, la tabla de piezas con medidas y cantos (delgado o grueso), un dibujo de cómo acomodar las piezas en cada plancha y el resumen de tapacanto y herrajes. Se imprime o se guarda como PDF desde la ventana de impresión. El acomodo es una guía, no un cálculo de optimización perfecto.
- **Propuesta para el cliente**: botón "Propuesta para el cliente" en la cotización (o "Propuesta" en la lista). Muestra logo, datos del taller, lo que incluye, precio, adelanto y condiciones, sin costos internos. Con **Compartir PDF** se envía el archivo (con el logo del taller) por WhatsApp desde el celular; **Descargar PDF** lo guarda, e **Imprimir** abre la ventana de impresión. Los datos del taller se llenan en **Mis precios**, sección "Datos del taller".
- **Probador de colores**: en "Probador" el taller sube la foto o imagen del mueble. Con la **varita** toca el mueble y se marca en verde la parte que cambia de color (todo lo parecido); con el **pincel** y el **borrador** corrige. Lo que no se marca queda como está, así que la foto puede tener paredes, piso u otros objetos. Después prueba los colores sobre la imagen, elige los colores y obtiene un enlace. El cliente final lo abre sin crear cuenta, cambia el color y pide la cotización por WhatsApp. El tinte conserva luces y sombras; funciona bien con colores lisos y no reproduce la textura de la veta.

### Privacidad del probador

Cada enlace lleva un código largo imposible de adivinar. Nadie puede ver la lista de probadores de otros talleres: la base de datos solo entrega un probador a quien conoce su código. Quien tenga el enlace puede verlo, así que compártelo solo con tus clientes.

## Términos, ayuda y avisos
- Página pública `#/terminos` (términos de uso y privacidad, 8 secciones); enlazada en el pie de la pantalla de entrada y de la app. El texto es una base: conviene que lo revise un abogado antes de lanzar a más gente.
- Pie con botón de ayuda por WhatsApp (`WHATSAPP_SOPORTE` en config.js, con mensaje prellenado).
- Avisos: durante la prueba muestra los días restantes; con suscripción pagada avisa cuando faltan 5 días o menos para vencer.

## Probador de colores (nuevo)
Dentro de "Plantilla" del editor: se dibuja el mueble (frente y lado) y se eligen colores del cuerpo y de las puertas/cajones (12 colores + selector libre). "Compartir imagen" genera un PNG con el nombre del mueble y los colores (se comparte por WhatsApp o se descarga). No guarda nada en la base de datos. El probador con fotos quedó oculto del menú (el código sigue en extras.js y probador.sql, ruta `#/probadores`).

## Cajonera móvil y accesorios
- Nueva plantilla "Cajonera móvil" (400 × 630 × 450 mm por defecto): sin zócalo, con listones, cajones chicos + un cajón grande (alto del frente configurable). Los frentes chicos se reparten solos el alto que sobra. Suma 4 garruchas, 1 chapa y una corredera y jalador por cajón.
- Nuevos accesorios "Garruchas" y "Chapas" (en el editor, en Mis precios y en la propuesta/hoja de corte). Precios por defecto: S/ 6 y S/ 12, editables.

## Seguimiento de trabajos y colores propios
- Cada cotización tiene un estado (Cotizado, Aprobado, En fabricación, Entregado, Cobrado) que se cambia desde la lista; se guarda dentro de `data.estado` (no requiere SQL nuevo). Hay filtros por estado y un resumen: cotizado, cerrado y cobrado de este mes, y por cobrar (todas las fechas).
- En "Mis precios", cada melamina puede tener un "Color en el probador". Si hay colores puestos, el probador de colores usa solo los de las melaminas del taller; si no, usa la lista base.

## Campos numéricos sin "0"
Los campos de medidas, cantidades, herrajes y precios salen vacíos cuando valen 0 (las piezas nuevas muestran "mm" como pista). Al tocar un campo con número, se selecciona todo para escribir encima sin borrar.
