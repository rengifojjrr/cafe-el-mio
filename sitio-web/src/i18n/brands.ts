// Traducciones del área «brands». Claves: el texto en español tal como aparece en t("…").
// en: la versión en inglés. es: correcciones en español para textos que el diseño dejó en inglés
// dentro de las páginas ES (por ejemplo «Privacy Policy» → «Política de privacidad»).
// Cubre la página de marcas y las páginas de cada marca (src/views/brands/*). La cabecera, el menú
// lateral y el pie comparten claves con el área «product» (src/i18n/product.ts); se repiten aquí con
// el mismo valor para que cada vista cubra todas sus claves.
import type { Dict } from './types';

const dict: Dict = {
  en: {
    'Tobacco National Company': 'Tobacco National Company',
    Catalog: 'Catalog',
    Brands: 'Brands',
    Wholesale: 'Wholesale',
    Company: 'Company',
    Contact: 'Contact',
    Account: 'Account',
    'ES / EN': 'ES / EN',
    Search: 'Search',
    'Shopping Cart': 'Shopping cart',
    'Primary Navigation': 'Primary navigation',
    'Footer Navigation': 'Footer navigation',
    'Privacy Policy': 'Privacy Policy',
    'Terms of Service': 'Terms of Service',
    'Cookie Policy': 'Cookie Policy',
    'Phone & Email Support': 'Phone & Email Support',
    'B2B Wholesale Catalog': 'B2B Wholesale Catalog',
    'Wholesale Application': 'Wholesale Application',
    'Abrir menú': 'Open menu',
    'Cerrar menú': 'Close menu',
    'Navegación principal': 'Main navigation',
    Buscar: 'Search',
    Carrito: 'Cart',

    // Encabezado de la página.
    'Directorio B2B · Portafolio Oficial': 'B2B directory · Official portfolio',
    'Directorio Editorial B2B': 'B2B editorial directory',
    'Marcas y colecciones': 'Brands and collections',
    'Líneas de producción artesanal de Hernandez y Moreno, disponibles para distribución mayorista, estancos especializados y programas de hospitalidad.':
      'Artisan production lines from Hernandez and Moreno, available for wholesale distribution, specialty tobacconists and hospitality programs.',
    'Selección oficial de casas productoras y colecciones disponibles para distribución mayorista y cuentas comerciales.':
      'Official selection of producing houses and collections available for wholesale distribution and trade accounts.',
    'Índice de marcas': 'Brand index',
    '1 referencia en catálogo, disponible para distribución mayorista, estancos especializados y programas de hospitalidad.':
      '1 item in the catalog, available for wholesale distribution, specialty tobacconists and hospitality programs.',
    '{n} referencias en catálogo, disponibles para distribución mayorista, estancos especializados y programas de hospitalidad.':
      '{n} items in the catalog, available for wholesale distribution, specialty tobacconists and hospitality programs.',
    '{n} referencias en catálogo, disponibles para distribución mayorista.': '{n} items in the catalog, available for wholesale distribution.',

    // Secciones.
    'Colección {n}': 'Collection {n}',
    '1 SKU': '1 SKU',
    '{n} SKUs': '{n} SKUs',
    'Línea Clásica': 'Classic line',
    'Línea Tradicional': 'Traditional line',
    'Edición Conjunta': 'Joint edition',
    'Colaboración Especial': 'Special collaboration',
    'Consulta comercial': 'Trade inquiry',
    'La línea abarca presentaciones en caja Sunrise (capa Habano en CIG-068), empaques de 5 puros Toro 6 × 52 para rotación rápida en punto de venta, mazos comerciales de 25 unidades y la edición conjunta Dual Edition con Moreno.':
      'The line covers Sunrise box presentations (Habano wrapper in CIG-068), 5-cigar Toro 6 × 52 packs for fast point-of-sale rotation, 25-count trade bundles and the Dual Edition joint release with Moreno.',
    'Selección pensada para puntos de venta que requieren formatos compactos: empaque de 5 puros Toro 6 × 52 con presentación uniforme y fácil reposición, y la edición conjunta Dual Edition con Hernandez Family Cigars.':
      'A selection designed for points of sale that need compact formats: a 5-cigar Toro 6 × 52 pack with a uniform presentation and easy restocking, plus the Dual Edition joint release with Hernandez Family Cigars.',
    'Ver colaboración: {name}': 'View collaboration: {name}',
    'SKU activo': 'Active SKU',
    'SKUs activos': 'Active SKUs',
    'Edición conjunta': 'Joint edition',
    'Selección conjunta de {n} puros {vitola} {measure}': 'Joint selection of {n} {vitola} {measure} cigars',
    'Edición compartida entre Hernandez Family Cigars y Moreno. Reúne 10 puros en formato Toro 6 × 52 dentro de un solo SKU de catálogo, enlazado desde ambas marcas sin duplicar inventario.':
      'A shared edition between Hernandez Family Cigars and Moreno. It brings together 10 Toro 6 × 52 cigars under a single catalog SKU, linked from both brands without duplicating inventory.',
    'Edición colaborativa que reúne ambas casas en formato Toro 6 × 52 para catas comerciales y hospitalidad.':
      'A collaborative edition that brings both houses together in the Toro 6 × 52 format for trade tastings and hospitality.',
    Vitola: 'Vitola',
    'Formato:': 'Format:',
    'Precio Mayorista': 'Wholesale price',
    'Solicitar disponibilidad': 'Request availability',
    'Ver ficha': 'View product',

    // Tarjetas.
    Mayorista: 'Wholesale',
    Nombre: 'Name',
    Categoría: 'Category',
    Capa: 'Wrapper',
    Caja: 'Box',
    '{n} puros': '{n} cigars',
    Mazos: 'Bundles',
    'Puros premium': 'Premium cigars',

    // Pie.
    'Atención comercial mayorista para distribuidores y estancos.': 'Wholesale trade service for distributors and tobacconists.',
    // Galería de cada marca (fotos de Miguel, 14/12/2026)
    'Fotos de la marca': 'Brand photos',
    'Puro Hernandez Family Cigars en la mano, con su anillo a la vista': 'Hernandez Family Cigars cigar in hand, with its band in view',
    'Puro Hernandez Family Cigars sostenido entre los dedos': 'Hernandez Family Cigars cigar held between the fingers',
    'Anillo Hernandez Family Cigars de cerca, en un puro sostenido en la mano': 'Close-up of the Hernandez Family Cigars band on a cigar held in the hand',
    'Puro Hernandez Family Cigars en la mano sobre fondo oscuro': 'Hernandez Family Cigars cigar in hand against a dark background',
    'Lata negra Moreno Limited Edition': 'Black Moreno Limited Edition tin',
    'Lata roja Moreno Limited Edition': 'Red Moreno Limited Edition tin',
    'Tres latas Moreno: blanca, roja y negra': 'Three Moreno tins: white, red and black',
    'Lata blanca Moreno Churchill Connecticut 7 × 50': 'White Moreno Churchill Connecticut 7 × 50 tin',
    'Lata roja Moreno de 10 Toro 6 × 50 con un puro': 'Red Moreno tin of 10 Toro 6 × 50 with a cigar',
    'Latas y empaques de la marca. Las referencias que se pueden pedir están abajo.': 'The brand’s tins and packs. The items you can order are listed below.',
  },
  es: {
    Catalog: 'Catálogo',
    Brands: 'Marcas',
    Wholesale: 'Mayoristas',
    Company: 'Empresa',
    Contact: 'Contacto',
    Account: 'Cuenta',
    Search: 'Buscar',
    'Shopping Cart': 'Cesta',
    'Primary Navigation': 'Navegación principal',
    'Footer Navigation': 'Navegación del pie de página',
    'Privacy Policy': 'Política de privacidad',
    'Terms of Service': 'Términos del servicio',
    'Cookie Policy': 'Política de cookies',
    'Phone & Email Support': 'Atención por teléfono y correo',
    'B2B Wholesale Catalog': 'Catálogo mayorista B2B',
    'Wholesale Application': 'Solicitud mayorista',
  },
};
export default dict;
