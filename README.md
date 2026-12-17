# Portal de Reportes · MDA Inmobiliaria (Administración & Finanzas)

Aplicación web interna para revisar reportes en línea. El equipo sube los Excel exportados desde
Manager o desde planillas propias; la app los lee **en el navegador** (SheetJS), guarda la base en
un almacenamiento compartido (todo el equipo ve la misma versión) y muestra para cada informe dos
pestañas: **Informes** (tablas y gráficos) y **Base de datos** (tabla completa con filtros).

Es un **sitio estático en HTML + CSS + JavaScript**, sin compilación ni dependencias de npm:
`index.html`, `css/styles.css` y los scripts de `js/`. SheetJS va incluido en `js/vendor/`; Supabase
se carga desde CDN solo si está configurado. Tema claro/oscuro con variables CSS.

## Módulos

| Menú | Archivo JS | Excel | Carga |
|---|---|---|---|
| Tesorería › Pagos | `js/modules/pagos.js` | `Registro_Pagos_*.xlsx` (hoja “Informe Pago”) | un archivo |
| Contabilidad › Cuentas Relacionadas | `js/modules/cuentas-relacionadas.js` | `110712_al_dd.mm.xlsx`, `210502_…`, `210503_…` | 1 a 3 archivos; cada uno reemplaza solo su cuenta |
| Contabilidad › Análisis Proveedores | `js/modules/proveedores.js` | `210401_al_dd-mm.xlsx` (Proveedores), `110702_…` (Anticipo proveedores), `210302_…` (Honorarios por pagar), `110707_…` (Anticipo honorarios) | 1 a 4 archivos, por separado; cada uno reemplaza solo su cuenta |
| Tesorería › Facturación y Cobranza | `js/modules/facturacion.js` | `Contratos_Ltda_V*.xlsm` (hoja “Base”) | un archivo |
| Tesorería › Cierre de Saldos | `js/modules/cierre-saldos.js` | `NN._Informe_de_Cierre_Saldos_<Mes>_<Año>.xlsx` | varios archivos; histórico acumulativo |
| Finanzas › Garantías | `js/modules/garantias.js` | `NN.-_Informe_Garantías_AAAA.xlsx` (hoja “POLIZAS”: tablas VIGENTES y EN GESTION) | un archivo; reemplaza la base. La base es el historial completo (una línea por endoso, numeradas por garantía); el informe muestra lo vigente |
| Control de Gestión › Balance Inmobiliario | `js/modules/balance.js` | `AAAA_MM_Balance_Inmobiliario_MDA_Bancos.xlsx` (hoja “Balance Inmobiliario”) | uno o varios cierres; histórico mensual (el mes sale del nombre) |
| Control de Gestión › Informe de Ventas | `js/modules/ventas.js` | `AA.MM.DD_Informe_Ventas.xlsm` (hoja “Resumen”, valores calculados) | un archivo diario; reemplaza al anterior. Sin pestaña de base de datos (módulo sin `base`) |

Los demás ítems del menú muestran “Pronto”.

### Balance Inmobiliario

Estado financiero y de construcción de cada proyecto al cierre de cada mes. Cada Excel es un cierre;
el mes se toma del nombre (`2026_11_…`) y se acumula en el histórico (subir un mes de nuevo lo
reemplaza). Las columnas se leen por su encabezado (grupo › título › subtítulo), así que un socio
nuevo en “Estructura Societaria” o columnas desplazadas no rompen la lectura.

- **Filtros:**
  - **Período:** último cierre, últimos 3 / 6 / 12 meses, cada trimestre (Q1–Q4) y año cargados, todo el histórico o personalizado (desde / hasta).
    Los gráficos muestran los meses del período. Las variaciones se miden contra el cierre anterior al inicio; por ejemplo, Q3 2026 se compara contra junio 2026.
  - **Empresa (inmobiliaria), estado y proyecto,** según el cierre final del período.
  - **UF / unidades.**
- **Informe:**
  - indicadores con su variación;
  - ventas netas y escrituras de cada mes (variación contra el cierre anterior);
  - promesas por escriturar y stock disponible;
  - deuda vigente por mes (terreno + construcción) y variación de deuda por proyecto;
  - avance físico vs avance financiero (líneas por proyecto en obra);
  - avance de ventas y recaudación por proyecto;
  - cuadro comparativo.
- **Base de datos:** las mismas columnas del Excel, en el mismo orden, más el mes de cierre.

Los gráficos usan `js/charts.js` (SVG/HTML sin dependencias), reutilizable en otros informes.

### Análisis Proveedores

Reúne toda obligación con terceros con documento tributario. Proveedores (factura, 210401) y
honorarios (boleta, 210302) tienen la misma naturaleza; se separan porque el documento es distinto.
Los anticipos (110702 y 110707) son fondos entregados antes del documento y rebajan la deuda:
**deuda neta = deuda documentada − anticipos**. El informe muestra:

- Neteo por cuenta (cada cuenta por pagar con su anticipo) y por empresa.
- Análisis por tercero (empresa + RUT: un anticipo solo rebaja la deuda en la misma empresa), con su situación:
  - **Anticipo por aplicar**: hay anticipo y documento por pagar → conciliar.
  - **Anticipo sin documento**: hay anticipo y no hay documento → solicitar el documento tributario.
  - **Revisar clasificación**: el anticipo está en proveedores y el documento en honorarios (o al revés) → reclasificar.
  - **Saldo a favor**: la cuenta por pagar queda con saldo deudor (NC o pago en exceso sin aplicar).
  - **Solo deuda**.
- Antigüedad de la deuda (vencimiento o emisión) y de los anticipos (desde la entrega).

La Base de datos muestra los documentos tal como vienen de Manager, con la columna Cuenta.

## Abrir en local

Basta con abrir `index.html` en el navegador (doble clic). También se puede servir la carpeta:

```bash
python3 -m http.server 8080
```

y entrar a `http://localhost:8080`. Sin configurar Supabase la app funciona en **modo local**: no pide
inicio de sesión, el usuario es editor y las bases se guardan solo en ese navegador (IndexedDB).

Pruebas (Node 20 o superior, sin instalar nada; leen los Excel de `muestras/` y verifican las cifras de control):

```bash
npm test
```

## Publicar (GitHub Pages)

El repositorio ya tiene la estructura de un sitio de GitHub Pages (`index.html` en la raíz y
`.nojekyll`). En **Settings → Pages**, elegir *Deploy from a branch*, rama `main`, carpeta `/ (root)`.
Todas las rutas son relativas y la navegación usa `#`, así que también sirve en cualquier servidor
web estático (Netlify, Azure Static Web Apps, IIS, Apache…).

## Configurar acceso compartido con cuentas Microsoft (@mdai.cl)

Sin esta configuración el portal está en **modo local**: cada persona ve solo lo que subió en su
propio navegador. Con ella, todo el equipo entra con su **cuenta Microsoft 365 de MDA** y ve las
mismas bases. No hace falta registrar a nadie: cualquier cuenta **@mdai.cl** del tenant de MDA entra
como *lector* en su primer ingreso; otras cuentas se rechazan (en el portal y en la base de datos).

### 1. Supabase (base de datos compartida)

1. Crear un proyecto en [supabase.com](https://supabase.com) (región sugerida: São Paulo).
2. En **SQL Editor**, ejecutar en orden:
   - `supabase/migrations/0001_portal_reportes.sql` (tablas, permisos y función de guardado),
   - `supabase/migrations/0002_ingreso_microsoft.sql` (solo @mdai.cl, nombre desde Microsoft, editores),
   - `supabase/migrations/0003_permisos.sql` (permisos explícitos: sin sesión no hay acceso).
3. Definir quiénes pueden **cargar bases** (editores); el resto solo consulta:

   ```sql
   insert into public.configuracion (clave, valor) values ('editores', 'persona1@mdai.cl, persona2@mdai.cl')
     on conflict (clave) do update set valor = excluded.valor;
   update public.perfiles set rol = 'editor' where public.es_editor_configurado(email);
   ```

### 2. Microsoft Entra ID (lo hace un administrador de Microsoft 365 de MDA)

1. [portal.azure.com](https://portal.azure.com) → **Microsoft Entra ID → App registrations → New registration**.
   - Nombre: `Portal de Reportes MDA`.
   - Tipos de cuenta: **Accounts in this organizational directory only (single tenant)**.
   - Redirect URI (Web): `https://<proyecto>.supabase.co/auth/v1/callback`
     (la URL exacta aparece en Supabase → Authentication → Providers → Azure).
2. Copiar **Application (client) ID** y **Directory (tenant) ID** (pantalla *Overview*).
3. **Certificates & secrets → New client secret**: copiar el **Value** (se muestra una sola vez).
4. **Token configuration → Add optional claim → ID**: marcar `email` y `xms_edov`.

### 3. Conectar Microsoft en Supabase

1. **Authentication → Sign In / Providers → Azure**: activar y pegar *Client ID* y *Secret*.
   En **Azure Tenant URL** poner `https://login.microsoftonline.com/<tenant-id>` (así solo entran
   cuentas del directorio de MDA).
2. **Authentication → Sign In / Providers → Email**: desactivar, para que el único ingreso sea Microsoft.
3. **Authentication → URL Configuration**: en *Site URL* y *Redirect URLs* poner la dirección donde
   está publicado el portal (por ejemplo la de GitHub Pages).

### 4. Portal

Completar `js/config.js` con la URL del proyecto y la clave pública *anon*
(Supabase → Project Settings → API) y publicar:

| Campo | Valor |
|---|---|
| `supabaseUrl` | `https://<proyecto>.supabase.co` |
| `supabaseAnonKey` | clave *anon* (es pública por diseño; la seguridad la dan Microsoft y las políticas RLS) |
| `ingreso` | `'microsoft'` (o `'correo'` para enlace mágico) |
| `dominioCorreo` | `'mdai.cl'` |

Las bases que se hayan cargado en **modo local** quedan solo en ese navegador: hay que volver a
cargarlas una vez configurado Supabase.

### Seguridad

- Ingreso con Microsoft (incluye MFA y las políticas de acceso condicional de MDA).
- Solo cuentas del tenant de MDA (Tenant URL) y del dominio @mdai.cl: se valida en el portal, al crear
  el usuario (trigger) y en cada lectura y escritura (políticas RLS con `es_del_dominio()`).
- Lectores solo consultan; solo editores cargan bases (`guardar_base()` lo verifica en el servidor).
- Los Excel nunca salen del navegador: se guardan las filas ya leídas en Supabase.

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

1. Crear `js/modules/<id>.js` siguiendo uno existente. El archivo llama a `MDA.registerModule({...})` con:
   - `id` (el mismo del menú en `js/app.js`; deja de mostrar “Pronto”), `label`, `hint` y `upload` (`single`, `accounts` o `history`),
   - `parse(wb, nombreArchivo)`: devuelve `{ rows, resumen }` (usar `MDA.X.findTable`),
   - `report: { init(), render(data, estado), onChange?, actions? }`: la vista de informes como HTML.
     Los controles se conectan con atributos: `data-k` (campo del estado), `data-v` (valor de un botón),
     `data-go` (fila que abre la base filtrada) y `data-act` (acción),
   - `base`: filtros, columnas, conteo y orden de la pestaña Base de datos.
2. Agregar `<script src="js/modules/<id>.js"></script>` en `index.html` (antes de `js/app.js`).
3. Agregar pruebas en `tests/<id>.test.mjs`.

## Validación con los archivos de ejemplo

`npm test` (o `node --test tests/*.test.mjs`) verifica (con los Excel de `muestras/`):

| Módulo | Resultado |
|---|---|
| Análisis Proveedores | 1.272 documentos; 210401 $5.138.578.710; 110702 $2.606.215.792; 210302 $42.255.067; 110707 $12.734.863; deuda neta $2.561.883.122; 3 anticipos a revisar clasificación ✔ |
| Cuentas Relacionadas | 2.530 documentos; 110712 $10.930.903.459; 210502 −$8.479.595.236; 210503 −$6.565.166.360; neta −$4.113.858.137 ✔ |
| Facturación y Cobranza | 412 cuotas; contrato UF 97.649,10; cobrado 31.822,10; por vencer 50.037,72; vencido 15.789,28; NV 36.389,03; facturado 26.445,76 ✔ (ver nota) |
| Cierre de Saldos | nov-2026 $2.079.711.720 (Gestoras $92.448.125; Inmobiliarias $1.987.263.595); UF 50.186,23; US$ 2.012.066; var. −$266.695.295 (−11,4 %); ago-2026 $3.347.663.884 ✔ |
| Balance Inmobiliario | 17 cierres jul-2025 a nov-2026; nov-2026: ventas UF 5.917.777, escrituradas 2.759 un., promesas 112 un., stock 308 un., deuda UF 88.025 (jul-2025: UF 527.377) ✔ |
| Informe de Ventas | 26.12.16 (informe al 15/12/2026): stock inicial 1.040, vendidas 509, reservas 5, pre reservas 9, stock final 531; viviendas 654 / 346 / 308; 4 proyectos; 15 días en el gráfico ✔ |
| Garantías | 66 líneas de historial, 31 garantías; 9 vigentes por UF 87.530 (crédito de enlace 74.100; fiel cumplimiento 13.430; Avla 44.340); en gestión UF 352.179,6 ✔ |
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
index.html               página única; carga los scripts en orden
css/styles.css           estilos y tema claro/oscuro
js/config.js             Supabase, forma de ingreso y dominio (vacía = modo local)
js/vendor/               SheetJS (xlsx.full.min.js)
js/lib/                  formatos es-CL, lectura de Excel, fecha de corte
js/ui.js                 piezas de interfaz (tarjetas, KPI, barras, tablas), avisos
js/storage.js            Supabase y modo local (IndexedDB)
js/upload.js             lectura de archivos y armado de la base
js/base-view.js          pestaña Base de datos (filtros, orden, páginas, copiar a Excel)
js/proyectos.js          fichas de proyecto (Facturación)
js/modules/              un archivo por informe
js/app.js                menú, rutas (#modulo / #modulo-base), sesión, carga y guardado
assets/                  logo y logos de proyectos
supabase/migrations/     esquema, RLS y función de guardado
tests/                   pruebas de cifras de control (node --test)
muestras/                Excel de ejemplo (no versionados)
```

## Publicar cambios (caché del navegador)

`index.html` carga `css/styles.css` y cada `js/*.js` con `?v=AAAAMMDD`. Al publicar cambios en CSS o JS, actualiza
ese número en todas las líneas (por ejemplo `sed -i 's/?v=[0-9]*/?v=20261217/g' index.html`): así los navegadores
descargan los archivos nuevos y no mezclan una hoja de estilos antigua con código nuevo (síntoma típico: gráficos en negro).
