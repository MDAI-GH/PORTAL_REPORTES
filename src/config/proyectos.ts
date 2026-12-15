/**
 * Fichas de proyecto para Facturación y Cobranza. Estos datos no vienen en la Base del Excel:
 * se editan aquí. La clave es el nombre del proyecto en mayúsculas y sin tildes, tal como
 * aparece en la columna PROYECTO. Los logos van en public/logos/.
 */
export interface ProyectoInfo {
  nombre: string
  ubicacion: string
  estado: string
  tipo: string
  descripcion: string
  logo?: string
}

export const PROYECTOS: Record<string, ProyectoInfo> = {
  CUMBRES: {
    nombre: 'Cumbres',
    ubicacion: 'Antofagasta',
    estado: 'En Venta',
    tipo: 'Proyecto privado',
    descripcion: '295 departamentos · 2 torres · Proyecto privado',
    logo: './logos/logo-cumbres.png',
  },
  PILPILEN: {
    nombre: 'Pilpilén',
    ubicacion: 'La Serena',
    estado: 'En Venta',
    tipo: 'Proyecto privado',
    descripcion: '119 departamentos · 12 pisos · A 50 m del mar',
    logo: './logos/logo-pilpilen.png',
  },
}

export const projKey = (p: string) =>
  p
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .trim()

export const projInfo = (p: string): ProyectoInfo | undefined => PROYECTOS[projKey(p)]
export const projName = (p: string) => projInfo(p)?.nombre || (p ? p.charAt(0) + p.slice(1).toLowerCase() : '')
