/*
 * Configuración del portal.
 *
 * Para que todo el equipo vea las mismas bases, completa supabaseUrl y supabaseAnonKey
 * (Supabase → Project Settings → API). Si se dejan vacíos, el portal funciona en "modo local":
 * las bases se guardan solo en este navegador y nadie más las ve.
 *
 * La clave "anon" de Supabase es pública por diseño: la seguridad la dan el ingreso con
 * Microsoft y las políticas RLS de la base de datos (solo usuarios @mdai.cl).
 */
window.MDA_CONFIG = {
  supabaseUrl: 'https://zweixscjzgmhakcrxjbk.supabase.co',
  // Pendiente: clave pública anon / publishable (Supabase → Project Settings → API). Mientras esté vacía, modo local.
  supabaseAnonKey: '',
  // Forma de ingreso: 'microsoft' (cuentas Microsoft 365 / Entra ID de la empresa) o 'correo' (enlace mágico).
  ingreso: 'microsoft',
  // Dominio de correo permitido. Se valida también en la base de datos.
  dominioCorreo: 'mdai.cl',
}
