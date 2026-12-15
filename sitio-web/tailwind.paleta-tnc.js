// Paleta del logo de Tobacco National Company (archivo de Illustrator que mandó Miguel el 14/12/2026).
// Reemplaza el crema y café del diseño de Stitch: las vistas siguen usando los mismos nombres de color
// (primary, surface, on-surface…), y aquí se decide qué color del logo es cada uno. Hay dos juegos:
//  - CLARO: el de toda la página (fondo blanco y gris muy claro, textos en azul marino).
//  - MARINO: el de la barra superior y el pie (clase `tema-marino`): fondo azul marino, textos claros.
// Todo texto cumple contraste AA (4,5:1) sobre los fondos donde se usa: lo comprueba
// tests/unit/paleta.test.ts.

/** Los colores exactos del logo. */
const MARCA = {
  marino: '#0C1C2E', // fondo del logo: barra superior, pie y títulos
  azul: '#172A49', // azul del emblema: enlaces, bordes y botones secundarios
  rojo: '#A91E22', // botón principal, acentos
  rojoHover: '#B82728', // el botón principal al pasar el ratón
  blanco: '#FFFFFF',
  claro: '#F7F8F9', // fondo de las secciones
  casiNegro: '#040505',
};

/** Tonos derivados del marino, para textos secundarios, bordes y fondos suaves. */
const GRIS = {
  texto: '#3F4B5B', // texto secundario (8,3:1 sobre el fondo claro)
  linea: '#5F6B7A', // bordes de los campos y texto tenue (4,5:1 o más sobre los fondos claros)
  borde: '#D3DAE3', // bordes decorativos de tarjetas y separadores
  fondo1: '#EFF2F5',
  fondo2: '#E7EBF0',
  fondo3: '#DFE4EA',
  fondo4: '#D6DCE3',
};

const CLARO = {
  primary: MARCA.azul,
  'on-primary': MARCA.blanco,
  'primary-container': MARCA.rojo,
  'on-primary-container': MARCA.blanco,
  'primary-hover': MARCA.rojoHover,
  'primary-fixed': '#FBE3E4',
  'primary-fixed-dim': '#F4B9BB',
  'on-primary-fixed': '#5A0E11',
  'on-primary-fixed-variant': '#7E1519',
  'inverse-primary': '#C9D7EE',
  'surface-tint': MARCA.azul,

  secondary: MARCA.rojo,
  'on-secondary': MARCA.blanco,
  'secondary-container': '#F6DADB',
  'on-secondary-container': '#7E1519',
  'secondary-fixed': '#F6DADB',
  'secondary-fixed-dim': '#EDB5B7',
  'on-secondary-fixed': '#410507',
  'on-secondary-fixed-variant': '#7E1519',

  tertiary: MARCA.casiNegro,
  'on-tertiary': MARCA.blanco,
  'tertiary-container': MARCA.marino,
  'on-tertiary-container': '#C9D3DF',
  'tertiary-fixed': GRIS.fondo2,
  'tertiary-fixed-dim': GRIS.fondo4,
  'on-tertiary-fixed': MARCA.casiNegro,
  'on-tertiary-fixed-variant': '#2E3D52',

  background: MARCA.blanco,
  'on-background': MARCA.marino,
  surface: MARCA.blanco,
  'surface-bright': MARCA.blanco,
  'surface-dim': GRIS.fondo4,
  'surface-container-lowest': MARCA.blanco,
  'surface-container-low': MARCA.claro,
  'surface-container': GRIS.fondo1,
  'surface-container-high': GRIS.fondo2,
  'surface-container-highest': GRIS.fondo3,
  'surface-variant': GRIS.fondo3,
  'on-surface': MARCA.marino,
  'on-surface-variant': GRIS.texto,
  'inverse-surface': MARCA.marino,
  'inverse-on-surface': MARCA.claro,
  outline: GRIS.linea,
  'outline-variant': GRIS.borde,

  error: '#BA1A1A',
  'on-error': MARCA.blanco,
  'error-container': '#FFDAD6',
  'on-error-container': '#93000A',
};

/** Barra superior y pie: el mismo juego de nombres sobre azul marino. */
const MARINO = {
  ...CLARO,
  primary: MARCA.blanco,
  // En la barra y el pie «primary» solo es color de texto; «on-primary» va sobre el rojo (globito de la cesta).
  'on-primary': MARCA.blanco,
  'inverse-primary': MARCA.azul,
  secondary: '#F0A9AB',
  tertiary: MARCA.blanco,
  background: MARCA.marino,
  'on-background': MARCA.blanco,
  surface: MARCA.marino,
  'surface-bright': MARCA.marino,
  'surface-dim': MARCA.marino,
  'surface-container-lowest': MARCA.marino,
  'surface-container-low': MARCA.marino,
  'surface-container': '#13263D',
  'surface-container-high': '#1A2F4A',
  'surface-container-highest': '#1A2F4A',
  'surface-variant': '#1A2F4A',
  'on-surface': MARCA.blanco,
  'on-surface-variant': '#C9D3DF',
  'inverse-surface': MARCA.claro,
  'inverse-on-surface': MARCA.marino,
  outline: '#8D9BB0',
  'outline-variant': '#2C4262',
  error: '#FFB4AB',
};

/** «#A91E22» → «169 30 34», para usarlo con opacidad (`bg-primary/40`). */
function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

function variables(juego) {
  return Object.fromEntries(Object.entries(juego).map(([k, v]) => [`--c-${k}`, rgb(v)]));
}

/** Los colores de Tailwind: cada nombre lee su variable, así la barra y el pie pueden cambiarla. */
const colores = Object.fromEntries(Object.keys(CLARO).map((k) => [k, `rgb(var(--c-${k}) / <alpha-value>)`]));

/** Plugin: las variables del juego claro en :root y las del marino en `.tema-marino`. */
function plugin({ addBase }) {
  addBase({
    ':root': variables(CLARO),
    '.tema-marino': { ...variables(MARINO), 'background-color': MARCA.marino, color: MARCA.blanco },
  });
}

module.exports = { MARCA, GRIS, CLARO, MARINO, colores, plugin };
