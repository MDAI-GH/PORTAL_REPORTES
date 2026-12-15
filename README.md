# Portal de Reportes · MDA Inmobiliaria (Administración & Finanzas)

Aplicación web interna para revisar reportes en línea. El equipo sube los Excel exportados desde
Manager o desde planillas propias; la app los lee **en el navegador** (SheetJS), guarda la base en
un almacenamiento compartido (todo el equipo ve la misma versión) y muestra para cada informe dos
pestañas: **Informes** (tablas y gráficos) y **Base de datos** (tabla completa con filtros).

Stack: React 19 + Vite + TypeScript · CSS propio con variables (tema claro/oscuro) · SheetJS ·
Supabase (Postgres + Auth) · Vitest.

## Módulos

| Menú | Módulo | Archivo | Carga |
|---|---|---|---|
| Tesorería › Proveedores | `src/modules/proveedores` | `Informe_Proveedores_dd.mm.xlsx` (hoja “Cuenta corriente”) | un archivo |
| Tesorería › Pagos | `src/modules/pagos` | `Registro_Pagos_*.xlsx` (hoja “Informe Pago”) | un archivo |
| Contabilidad › Cuentas Relacionadas | `src/modules/cuentas-relacionadas` | `110712_al_dd.mm.xlsx`, `210502_…`, `210503_…` | 1 a 3 archivos; cada uno reemplaza solo su cuenta |
| Tesorería › Facturación y Cobranza | `src/modules/facturacion` | `Contratos_Ltda_V*.xlsm` (hoja “Base”) | un archivo |
| Tesorería › Cierre de Saldos | `src/modules/cierre-saldos` | `NN._Informe_de_Cierre_Saldos_<Mes>_<Año>.xlsx` | varios archivos; histórico acumulativo |

Los demás ítems del menú muestran “Pronto”.

## Correr en local

Requiere Node 20 o superior.

```bash
npm install
```

```bash
npm run dev
```

Sin variables de entorno la app funciona en **modo local**: no pide inicio de sesión, el usuario es
editor y las bases se guardan solo en ese navegador (IndexedDB). Sirve para probar y desarrollar.

Pruebas (los parsers leen los Excel de `muestras/` y verifican las cifras de control):

```bash
npm test
```

Compilar para producción (genera `dist/`, sitio estático):

```bash
npm run build
```

## Configurar Supabase (almacenamiento compartido y usuarios)

1. Crear un proyecto en Supabase.
2. En **SQL Editor**, ejecutar `supabase/migrations/0001_portal_reportes.sql`. Crea:
   - `perfiles` (rol `lector` o `editor`; se crea solo al primer ingreso),
   - `reportes_metadata` (por módulo: fecha de corte, archivo, fecha/hora de carga, usuario, n° de registros y datos extra),
   - `reportes_bloques` (las filas del módulo como JSONB, en bloques de 500),
   - `reportes_cargas` (historial de cargas),
   - la función `guardar_base()` (reemplaza la base de un módulo en una sola transacción y exige rol editor),
   - políticas RLS: **lectura** para todo usuario autenticado, **escritura** solo para editores,
   - publicación en tiempo real de `reportes_metadata` (cuando alguien carga una base, la leyenda se actualiza para todos).
3. Opcional: restringir el dominio de correo en el servidor:
   `insert into public.configuracion values ('dominio_correo', 'miempresa.cl');`
4. En **Authentication → URL Configuration**, agregar la URL donde se publique la app (para el enlace mágico).
5. Copiar `.env.example` a `.env.local` y completar:

   | Variable | Descripción |
   |---|---|
   | `VITE_SUPABASE_URL` | URL del proyecto (Settings → API) |
   | `VITE_SUPABASE_ANON_KEY` | clave pública *anon* |
   | `VITE_DOMINIO_CORREO` | dominio permitido en la pantalla de ingreso (ej. `miempresa.cl`); vacío = cualquiera |

6. Dar rol editor a quienes cargan bases:
   `update public.perfiles set rol = 'editor' where email = 'persona@miempresa.cl';`

El ingreso es con **enlace mágico** al correo corporativo. Los lectores ven todo; el botón
“Cargar base actualizada” aparece deshabilitado para ellos.

## Desplegar

`npm run build` genera un sitio estático en `dist/` (rutas con hash, sin configuración de servidor).
Se puede publicar en Netlify, Vercel, Cloudflare Pages, Azure Static Web Apps o cualquier servidor
web interno. Definir las variables `VITE_*` en el servicio de build.

## Cómo funciona la carga

1. Botón **Cargar base actualizada** o **arrastrar y soltar** el Excel en cualquier parte de la página del informe.
2. Se busca, en las primeras 30 filas, la fila con todas las columnas requeridas (sin mayúsculas ni
   espacios extra); si falta alguna, se informa cuál. Se ignoran filas sin el campo clave (ej. “Total”).
3. Diálogo con resumen (n° de registros y total principal) y **fecha de corte** obligatoria, propuesta
   desde el nombre: `_14.12` → 14/12 del año actual; `Noviembre_2026` → 30/11/2026; si no hay, hoy.
   Las versiones tipo `V4.1` no se confunden con fechas.
4. Al guardar: “Base guardada. Todo el equipo verá esta versión.”

Excel se lee con `raw: true` (sin `cellDates`) y las fechas seriales se convierten con
`XLSX.SSF.parse_date_code`, para evitar desfases por zona horaria.

## Agregar un informe nuevo

1. Crear `src/modules/<id>/` con:
   - `parser.ts`: recibe el `WorkBook` y devuelve `{ rows, resumen }` (usar `findTable` de `src/lib/excel.ts`).
   - `calc.ts`: cálculos puros (fáciles de probar).
   - `Report.tsx`: la vista de informes (recibe `data` y `goBase(filtros)`).
   - `index.tsx`: exporta un `ModuleDef` (ver `src/modules/types.ts`) con filtros, columnas, conteo y modo de carga.
2. Registrarlo en `MODULES` de `src/modules/registry.ts` con el mismo id del menú (deja de mostrar “Pronto”).
3. Agregar pruebas en `tests/<id>.test.ts`.

## Validación con los archivos de ejemplo

`npm test` verifica (con los Excel de `muestras/`):

| Módulo | Resultado |
|---|---|
| Proveedores | 349 documentos; deuda $3.469.980.946 (= fila Total del ERP) ✔ |
| Cuentas Relacionadas | 2.530 documentos; 110712 $10.930.903.459; 210502 −$8.479.595.236; 210503 −$6.565.166.360; neta −$4.113.858.137 ✔ |
| Facturación y Cobranza | 412 cuotas; contrato UF 97.649,10; cobrado 31.822,10; por vencer 50.037,72; vencido 15.789,28; NV 36.389,03; facturado 26.445,76 ✔ (ver nota) |
| Cierre de Saldos | nov-2026 $2.079.711.720 (Gestoras $92.448.125; Inmobiliarias $1.987.263.595); UF 50.186,23; US$ 2.012.066; var. −$266.695.295 (−11,4 %); ago-2026 $3.347.663.884 ✔ |
| Pagos | ver nota |

**Notas**

- **Pagos:** el `Registro_Pagos_v1.xlsx` entregado es una versión posterior a la usada para las cifras de
  control (tiene pagos hasta el 17-12-2026): 3.170 registros, total $37.338.070.171, 15 pendientes por
  $11.239.229. La prueba concilia contra la suma directa de la hoja y contra la celda “TOTAL REGISTRADO”
  del propio archivo (= total pendiente).
- **Facturación:** las sumas exactas son UF 97.649,095 (contrato) y UF 15.789,277 (vencido). Con redondeo
  estándar se muestran como 97.649,10 y 15.789,28; las cifras de control (97.649,09 y 15.789,27) están
  truncadas. La diferencia es de UF 0,01.
- El “Dashboard Gerencia” del Excel no se usa: la app calcula desde la hoja Base con la fecha de corte.

## Estructura

```
src/
  App.tsx                layout, rutas (#modulo / #modulo-base), carga y guardado
  components/            barra lateral, tema, diálogo de carga, base de datos genérica, UI
  config/proyectos.ts    fichas de proyecto (Facturación)
  lib/                   excel (SheetJS), formatos es-CL, fecha de corte, carga
  modules/               un directorio por informe + registry.ts
  storage/               Supabase y modo local (IndexedDB)
supabase/migrations/     esquema, RLS y función de guardado
tests/                   pruebas de cifras de control
muestras/                Excel de ejemplo (no versionados)
```
