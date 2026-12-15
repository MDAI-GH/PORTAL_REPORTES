/*
 * Configuración del portal. Completa estos valores para usar Supabase (almacenamiento
 * compartido y usuarios). Si se dejan vacíos, el portal funciona en "modo local":
 * las bases se guardan solo en este navegador (IndexedDB) y no se comparten.
 * La clave "anon" de Supabase es pública por diseño: la seguridad la dan las políticas RLS.
 */
window.MDA_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: '',
  // Dominio de correo permitido en la pantalla de ingreso (ej: 'miempresa.cl'). Vacío = cualquiera.
  dominioCorreo: '',
}
