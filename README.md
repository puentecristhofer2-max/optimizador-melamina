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

Su cuenta queda activa 30 días más. Para ver quién está en prueba o vencido:

```sql
select email, trial_ends_at, paid_until from public.profiles order by created_at desc;
```

Cuando tengas unos 10 o 15 clientes de pago, conviene automatizar el cobro con Culqi, Niubiz o Mercado Pago. Eso se agrega como una etapa nueva.

## Paso 8. Inicio de sesión con Google (opcional)

El botón ya está en la pantalla, pero Google necesita configurarse: en Supabase, **Authentication**, **Sign In / Providers**, **Google**, y sigue las instrucciones que muestra para crear las credenciales en Google Cloud. Si no lo configuras, el botón avisa que no está activado. Puedes quitarlo borrando el botón "Continuar con Google" en `app.js`.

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
