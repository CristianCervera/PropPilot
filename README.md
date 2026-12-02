# PropPilot · CRM inmobiliario con IA (frontend)

Aplicación Angular de PropPilot: gestión de inmuebles, clientes y visitas con IA integrada (Claude).
La API (NestJS) está en [PropPilot-back](https://github.com/CristianCervera/PropPilot-back); allí se
documentan la configuración del servidor, la seguridad y la base de datos.

> El proyecto está dividido en dos repositorios. Para trabajar en local, clónalos uno junto al otro:
>
> ```bash
> git clone git@github.com:CristianCervera/PropPilot.git frontend
> git clone git@github.com:CristianCervera/PropPilot-back.git backend
> ```

Tecnología: Angular 22 (standalone + signals), Tailwind CSS v4, Leaflet y Angular CDK.

## Funciones de IA

- **Copiloto** (Ctrl+K desde cualquier pantalla): agente con herramientas sobre el CRM. Busca inmuebles y clientes, cruza la cartera, revisa la agenda, agenda visitas y actualiza estados. Respuestas en streaming y conversaciones guardadas.
- **Búsqueda en lenguaje natural**: «ático con terraza en Madrid por menos de 1M» se convierte en filtros.
- **Autocompletar ficha**: pegas las notas de captación o el email del propietario y la IA rellena el formulario.
- **Generador de anuncios** con análisis de fotos (visión), varios tonos e idiomas, y post para redes.
- **Valoración** a partir de comparables de la cartera, con rango, factores y recomendación.
- **Análisis de lead**: puntuación, temperatura, siguiente acción y mensaje de WhatsApp listo para enviar.
- **Matching** cliente ↔ inmueble y mensajes personalizados por WhatsApp o email.
- **Briefing diario** en el panel de inicio.

## Puesta en marcha

Arranca primero la API (ver su README), y después:

```bash
npm install
npm start                   # http://localhost:4200  (en WSL sobre /mnt/c: npm run start:wsl)
```

`proxy.conf.json` reenvía `/api` y `/uploads` a `http://localhost:3000`, así que la app y la API
comparten origen. En producción, sírvelas también bajo el mismo dominio y por HTTPS.

Acceso de demostración: **admin@proppilot.dev / proppilot**.

## Sesión y seguridad

- La sesión vive en **cookies `httpOnly`** que pone la API: el JavaScript de la página no puede leer
  el token. En `localStorage` solo se guarda el perfil (nombre, email, rol) para pintar la interfaz.
- El token de acceso dura minutos. Ante un 401, `authInterceptor` (y el stream del copiloto) piden
  `/api/auth/refresh` **una sola vez** aunque fallen varias peticiones a la vez, y repiten la petición.
  Si no se puede renovar, se vuelve a `/login`.
- Todas las peticiones llevan `X-Requested-With: PropPilot` (protección CSRF) y `X-Lang`.
- **Content Security Policy**: `src/index.html` fija una política para imágenes, estilos, fuentes y
  conexiones, y la build de producción añade la de scripts con hashes de los scripts en línea
  (`security.autoCsp` en `angular.json`). Si añades un recurso externo (otra CDN, otro servidor de
  teselas…), añádelo a la política o el navegador lo bloqueará.

## Idiomas (español / inglés)

El selector **ES | EN** (barra lateral y pantalla de login) cambia el idioma al instante, sin recargar.
Se recuerda en el navegador y, la primera vez, se usa el idioma del navegador.

- `src/app/core/i18n.ts` (servicio, pipes `t`, `td` y `d`) y los diccionarios `core/i18n/es.ts` /
  `en.ts`. `en.ts` está tipado contra `es.ts` y las plantillas usan `strictTemplates`, así que una
  clave que falte o esté mal escrita rompe la compilación.
- La API responde (errores, matching, IA) en el idioma de la cabecera `X-Lang`. El anuncio generado
  usa el idioma elegido en su propio selector.
- Los datos que introduce la agencia (títulos, descripciones, notas) no se traducen. Lo que la IA ya
  guardó (valoraciones, resúmenes de clientes) queda en el idioma en que se generó.

Para añadir un idioma: crea `core/i18n/<código>.ts` con las mismas claves, añádelo a `LANGS` y
`LOCALES` en `i18n.ts` y registra su `locale` de Angular.

## Tests

```bash
npm run test:ci       # Vitest + jsdom (npm test lo deja en modo watch)
npm run build
```

La CI (GitHub Actions) ejecuta los tests y la build en cada push y pull request.

## Estructura

```
src/app
  core/          API, sesión (auth), modelos, formato, i18n
  shared/        iconos, tarjetas, modal, markdown, toasts
  layout/        shell con barra lateral y panel del copiloto
  features/      dashboard, properties, clients, agenda, copilot, login
```
