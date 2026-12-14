# Lumen en Cloudflare Workers

El directorio raíz del repositorio contiene wrangler.jsonc y worker.mjs. Configura Workers Builds con la rama main, directorio raíz del proyecto, sin compilación adicional y comando de despliegue `npx wrangler deploy`. El único directorio de recursos estáticos es public. La API y la web deben usar el mismo dominio HTTPS. Evita la opción de publicar únicamente recursos estáticos.

La primera implementación crea un Durable Object de SQLite mediante la migración lumen-sql-v1. Conserva su nombre de clase, su namespace y el identificador de la instalación en futuras versiones. Esta versión comparte un objeto entre empresas y limita las solicitudes normales a 1 900 000 bytes. Es adecuada para proyectos pequeños. No importa bases de datos del repositorio ni de un equipo local.

## Activar

Abre /desarrolladores y selecciona la llave privada LUMEN-CLOUD-ACTIVAR.txt que corresponde a la huella SHA-256 de esta instalación. Elige una contraseña nueva y única. Genera una invitación y usa el código de empresa y la clave en Registrar empresa. Si instalas tu propia copia, genera 32 bytes aleatorios, guarda su representación base64url sin relleno en un archivo privado fuera del repositorio y reemplaza LUMEN_ACTIVATION_SHA256 por el SHA-256 hexadecimal del texto sin salto de línea antes de desplegar.

Para recuperar un panel activado, el propietario debe generar 16 bytes aleatorios nuevos en formato hexadecimal y configurar el resultado como secreto LUMEN_RECOVERY_CODE del Worker. Tras desplegar el secreto, abre /desarrolladores y usa Olvidé mi contraseña. El código caduca diez minutos después de que el objeto lo registre. Retira el secreto de Cloudflare al terminar. Nunca reutilices códigos.

## Seguridad y pruebas

No subas bases, archivos WAL, copias de respaldo ni llaves a GitHub. En cada clon activa la protección local con `git config core.hooksPath .githooks`. La protección no afecta a las cargas desde la web de GitHub. .gitignore no retira archivos rastreados. Si ya publicaste datos, restringe el acceso al repositorio, sustituye credenciales y trata por separado el historial y las copias locales.

Para comprobar el despliegue, GET /api/session debe devolver JSON con session igual a null sin sesión. GET /api/desarrollo/directorio debe rechazar a quien no se haya autenticado.

Para probar en una carpeta de desarrollo con Node 24 o superior, ejecuta `npm install --no-save wrangler@4.173.1 miniflare@5.20261208.1`, después `npx wrangler deploy --dry-run --outdir dist` y `node smoke.mjs`. La prueba usa una base efímera y credenciales aleatorias. La aplicación local se inicia con INICIAR-LUMEN.cmd y usa su propia base. Descarga únicamente el código limpio para una instalación nueva.

