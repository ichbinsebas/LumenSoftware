# LUMEN multiempresa

## Iniciar en Windows

1. En el Explorador de Windows selecciona **Extraer todo** para descomprimir el ZIP en una carpeta con permiso de escritura. Necesitas Node.js 24 o superior. El iniciador busca `node.exe` en las carpetas habituales de Windows y en el `PATH`.
2. Abre la carpeta `lumen` extraída y ejecuta `INICIAR-LUMEN.cmd` junto a `server.mjs`. Se abrirá LUMEN en el navegador. También puedes ejecutar `node server.mjs` y abrir la dirección que muestra la consola.
3. Mantén la consola abierta mientras uses LUMEN. Usa `Ctrl+C` para detenerlo.

Si aparece `Cannot find module ... server.mjs` con una ruta en `AppData\Local\Temp`, el iniciador se ejecutó desde la vista del ZIP. Abre el iniciador desde la carpeta extraída. Si ya tienes una instalación con datos, usa el iniciador de esa instalación para seguir trabajando con su base.

En el arranque local, LUMEN reutiliza la instancia abierta de la misma instalación. Si el puerto habitual 8787 está ocupado, usa otro disponible con la misma base de datos. La consola muestra la dirección correcta. El ajuste `LUMEN_PORT` fija un puerto para las instalaciones que lo requieren.

## Probar compras y activación por navegador

1. En el paquete de la demo, abre `ABRIR DEMO DE COMPRAS.cmd` desde la carpeta extraída. Dentro de la subcarpeta `lumen`, puedes usar `INICIAR-LUMEN.cmd` o `INICIAR-LUMEN-COMPRAS-DEMO.cmd`. Mantén abierta la consola que muestra **Tienda de prueba**.
2. Elige **Básico** o **Profesional** y continúa al pago de prueba. Puedes simular un pago aprobado o rechazado. El precio mostrado es el del catálogo en lempiras y la prueba tiene un cobro real de L 0.00.
3. Con el pago aprobado, selecciona **Crear mi empresa**, registra su nombre y código y configura tu cuenta Admin. Después puedes iniciar sesión y agregar usuarios.

La compra aprobada se activa una vez desde el navegador que la inició. Para hacer otra prueba, vuelve a **Planes** y crea una compra nueva. En **Empresa** puedes ver el plan. Básico incluye facturación, cotizaciones de venta, inventario, clientes, cajas y respaldos. Profesional agrega cuentas por cobrar y pagar, compras, contabilidad y bancos. Los perfiles Admin y Ventas conservan sus permisos dentro del plan.

La demostración guarda empresas, usuarios y licencias en `datos/lumen-compras-demo.sqlite`. Se ejecuta en `127.0.0.1`, en una sesión separada de la instalación habitual. El archivo `MODO-DEMO-COMPRAS.flag` identifica el paquete de demostración. En una instalación habitual, el iniciador estándar mantiene desactivados los pagos de prueba.

Para comercializar por internet, publica LUMEN en un servidor con HTTPS y conecta la pasarela que elijas. Esa integración deberá confirmar cada pago en el servidor antes de habilitar el alta, como lo representa el simulador. Esta entrega permite probar el recorrido sin una cuenta de comercio ni credenciales de pago.

## Empresas, usuarios y permisos

1. Pide al equipo de desarrollo el código de empresa y la contraseña de registro. En **Registrar empresa** escribe esos datos, el nombre y el RTN si lo utilizas.
2. Selecciona **Continuar** y crea la primera cuenta **Admin**. Su contraseña personal se usa para iniciar sesión. La contraseña de registro se consume al completar el alta.
3. Desde **Usuarios** puedes crear otras cuentas, elegir su perfil y cambiar o desactivar su acceso. Cada persona ingresa con **código de empresa, usuario y contraseña individual**. Para ingresar en otra empresa, usa **Salir / cambiar empresa**.

| Perfil | Acceso |
| --- | --- |
| Admin | Todos los módulos, administración de usuarios, datos de empresa y respaldos. |
| Ventas | Consulta de productos, existencias y precios de venta. Emite y consulta facturas, crea cotizaciones de venta y las convierte en facturas. |

Las cotizaciones de venta mantienen el precio ofrecido y no reservan inventario. Al facturar, LUMEN verifica y descuenta las existencias y registra la salida. El perfil Admin conserva el módulo de cotizaciones de compra y la gestión de facturas, incluyendo modificaciones y anulaciones. Los comprobantes de facturación conservan su carácter no fiscal.

Cada usuario puede cambiar su nombre visible, contraseña, tema, color de acento y pantalla inicial en **Mi perfil**. El nombre y RTN configurados en **Empresa** aparecen en facturas y cotizaciones de venta impresas.

## Emitir contraseñas de registro

El equipo de desarrollo ejecuta `GENERAR-CLAVE-REGISTRO.cmd` en la misma carpeta y con la misma configuración de base de datos que usa el servidor. Escribe el código de la empresa y entrega el código y la contraseña que muestra la consola a la persona que creará la cuenta Admin. También puedes ejecutar `node emitir-registro.mjs mi-empresa`.

La contraseña es válida para el código de empresa indicado y se usa una vez. Si generas otra para el mismo código antes de completar el alta, la anterior deja de funcionar. El generador y la base de datos deben quedar bajo control del equipo que opera el servidor.

Al actualizar una instalación que ya está en uso, reinicia el servidor para activar el requisito. Las empresas y cuentas existentes siguen ingresando con sus credenciales habituales.

## Trasladar los datos de LUMEN V12

En el HTML original, usa **Inicio → Respaldo JSON**. Registra una empresa nueva en esta versión y selecciona **Empresa → Importar JSON** antes de registrar operaciones. Podrás crear usuarios por separado y exportar un respaldo de los datos de negocio desde el mismo módulo.

La base completa se guarda en `datos/lumen.sqlite`. Para copiarla a otro equipo o respaldar empresas, cuentas y operaciones juntas, detén LUMEN y copia la carpeta `datos`. Si la trasladas, vuelve a iniciar LUMEN desde la carpeta que contiene esa base.

## Acceso desde otros equipos

Todos los usuarios que compartan una empresa deben conectarse a la misma instalación. La instalación local usa `127.0.0.1`. Para dar acceso desde una red, el servidor admite HTTPS con un certificado válido para el nombre que usarán los equipos. Este ejemplo se ejecuta en PowerShell desde la carpeta de LUMEN.

```powershell
$env:LUMEN_HOST = '0.0.0.0'
$env:LUMEN_TLS_CERT = 'C:\certificados\certificado.pem'
$env:LUMEN_TLS_KEY = 'C:\certificados\llave-privada.pem'
$env:LUMEN_PORT = '8787'
node server.mjs
```

Usa `https://nombre-del-servidor:8787/` en los equipos y permite conexiones en ese puerto desde la red que corresponda. `LUMEN_DB` permite configurar otra ubicación para la base de datos.
