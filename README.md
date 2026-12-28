# English Lab

Plataforma para aprender inglés británico de A1 a C1. Proyecto privado: el código es público por GitHub Pages, pero el acceso, los datos y el contenido del curso se protegen en el servidor (Supabase, desde el MVP 2).

## Desarrollo

```bash
npm install
npm run dev      # servidor local
npm test         # pruebas
npm run build    # versión para publicar (carpeta dist)
```

Variables del repositorio (públicas): `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`. Cada push a `main` pasa las pruebas y publica la app en GitHub Pages con `.github/workflows/deploy.yml`.

## Estructura

- `src/` código de la app (sin framework).
- `public/illustrations/` ilustraciones aprobadas (Open Peeps, CC0).
- `supabase/` migraciones (estructura, RLS, código de acceso, rol de copias), plantillas de correo y pruebas de seguridad.
- El contenido del curso está en el repositorio privado `english-lab-content` y se sirve desde Supabase solo con sesión iniciada.
- `scripts/optimize-svg.mjs` reduce el peso de las ilustraciones.

Decisiones funcionales: documento «MASTER ENGLISH SYLLABUS — English Lab», pestaña ARQUITECTURA FUNCIONAL.
