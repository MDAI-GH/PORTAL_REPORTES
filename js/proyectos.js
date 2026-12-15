/*
 * Fichas de proyecto para Facturación y Cobranza. Estos datos no vienen en la Base del Excel:
 * se editan aquí. La clave es el nombre del proyecto en mayúsculas y sin tildes, tal como
 * aparece en la columna PROYECTO. Los logos van en assets/logos/ (si falta, se muestra el nombre).
 */
;(function (MDA) {
  const PROYECTOS = {
    CUMBRES: {
      nombre: 'Cumbres',
      ubicacion: 'Antofagasta',
      estado: 'En Venta',
      tipo: 'Proyecto privado',
      descripcion: '295 departamentos · 2 torres · Proyecto privado',
      logo: 'assets/logos/logo-cumbres.png',
    },
    PILPILEN: {
      nombre: 'Pilpilén',
      ubicacion: 'La Serena',
      estado: 'En Venta',
      tipo: 'Proyecto privado',
      descripcion: '119 departamentos · 12 pisos · A 50 m del mar',
      logo: 'assets/logos/logo-pilpilen.png',
    },
  }

  const projKey = (p) =>
    String(p ?? '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toUpperCase()
      .trim()
  const projInfo = (p) => PROYECTOS[projKey(p)]
  const projName = (p) => {
    const i = projInfo(p)
    return (i && i.nombre) || (p ? p.charAt(0) + p.slice(1).toLowerCase() : '')
  }

  MDA.PROYECTOS = PROYECTOS
  MDA.proyectos = { projKey, projInfo, projName }
})((window.MDA = window.MDA || {}))
