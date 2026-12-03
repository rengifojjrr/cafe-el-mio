// Datos de contacto aprobados (únicos en todo el sitio).
export const SITE = {
  brand: 'Tobacco National Company',
  legalName: 'TOBACCO NATIONAL & COMPANY LLC',
  street: '2705 NW 108th Ave',
  city: 'Doral',
  region: 'FL',
  zip: '33172',
  country: { es: 'Estados Unidos', en: 'United States' },
  phoneDisplay: '+1 (786) 478-9441',
  phoneHref: 'tel:+17864789441',
  email: 'info@tobacconationalcompany.com',
  emailHref: 'mailto:info@tobacconationalcompany.com',
  /** El mapa abre la dirección exacta (enlace; no se incrusta un servicio externo en la página). */
  mapHref: 'https://www.google.com/maps/search/?api=1&query=2705+NW+108th+Ave%2C+Doral%2C+FL+33172%2C+USA',
  /** App de gestión del equipo (GitHub Pages). Pide correo y contraseña; no está en buscadores. */
  teamAppUrl: 'https://rengifojjrr.github.io/cafe-el-mio/gestion/',
} as const;

export function addressLine(lang: 'es' | 'en'): string {
  return `${SITE.street}, ${SITE.city}, ${SITE.region} ${SITE.zip}, ${SITE.country[lang]}`;
}
