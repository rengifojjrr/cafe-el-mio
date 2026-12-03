// Validación compartida (navegador y servidor) de los formularios: mayoristas, consulta de producto,
// contacto y compra. Los errores salen como códigos; cada vista los muestra con su texto del diseño.
import { z } from 'zod';

export type FieldError = 'required' | 'email' | 'too_long' | 'invalid' | 'underage' | 'destination';
export type FieldErrors = Record<string, FieldError>;

const req = (max: number) => z.string({ required_error: 'required' }).trim().min(1).max(max);
const opt = (max: number) => z.string().trim().max(max).optional().default('');
const email = z.string({ required_error: 'required' }).trim().min(1).max(160).email();
const phoneOpt = z
  .string()
  .trim()
  .max(30)
  .optional()
  .default('')
  .refine((v) => !v || /^[+()\d][\d\s()+.-]{6,29}$/.test(v), { message: 'invalid' });

export const INTERESTS = ['mazos', 'premium', 'ambos'] as const;

export const wholesaleSchema = z.object({
  name: req(120),
  company: req(160),
  businessType: req(80),
  email,
  region: req(120),
  /** Opcional (antes era obligatorio en el diseño móvil). */
  phone: phoneOpt,
  /** Línea de interés: obligatoria. */
  interest: z.enum(INTERESTS, { required_error: 'required', invalid_type_error: 'required' }),
  message: opt(2000),
});

export const productInquirySchema = z.object({
  sku: z.string().trim().min(3).max(20),
  company: req(160),
  email,
  notes: opt(2000),
});

export const contactSchema = z.object({
  topic: req(80),
  sku: opt(20),
  name: req(160),
  email,
  message: req(2000),
});

export const REQUEST_SCHEMAS = { wholesale: wholesaleSchema, product: productInquirySchema, contact: contactSchema } as const;
export type RequestKind = keyof typeof REQUEST_SCHEMAS;
export type RequestData<K extends RequestKind> = z.infer<(typeof REQUEST_SCHEMAS)[K]>;

export const checkoutSchema = z.object({
  name: req(120),
  email,
  phone: phoneOpt,
  line1: req(160),
  line2: opt(160),
  city: req(80),
  state: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/),
  zip: z.string().trim().regex(/^\d{5}(-\d{4})?$/),
  /** Fecha de nacimiento (AAAA-MM-DD): la compra comprueba la edad mínima configurada. */
  dob: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  ageConfirm: z.literal(true, { errorMap: () => ({ message: 'required' }) }),
});
export type CheckoutData = z.infer<typeof checkoutSchema>;

function codeOf(issue: z.ZodIssue): FieldError {
  if (issue.message === 'invalid') return 'invalid';
  if (issue.code === 'too_big') return 'too_long';
  if (issue.code === 'invalid_string' && issue.validation === 'email') return 'email';
  if (issue.code === 'too_small' || issue.code === 'invalid_type' || issue.message === 'required') return 'required';
  if (issue.code === 'invalid_enum_value' || issue.code === 'invalid_literal') return 'required';
  return 'invalid';
}

export function validate<S extends z.ZodTypeAny>(schema: S, data: unknown): { ok: true; data: z.infer<S> } | { ok: false; errors: FieldErrors } {
  const r = schema.safeParse(data);
  if (r.success) return { ok: true, data: r.data };
  const errors: FieldErrors = {};
  for (const i of r.error.issues) {
    const k = String(i.path[0] ?? '_');
    if (!errors[k]) errors[k] = codeOf(i);
  }
  return { ok: false, errors };
}

/** Años cumplidos en una fecha (por calendario, sin husos). */
export function ageOn(dob: string, today: Date): number {
  const [y, m, d] = dob.split('-').map(Number) as [number, number, number];
  let age = today.getUTCFullYear() - y;
  const mm = today.getUTCMonth() + 1;
  if (mm < m || (mm === m && today.getUTCDate() < d)) age--;
  return age;
}

export const US_STATES: [string, string][] = [
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'], ['CO', 'Colorado'],
  ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'District of Columbia'], ['FL', 'Florida'], ['GA', 'Georgia'],
  ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'], ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'],
  ['KY', 'Kentucky'], ['LA', 'Louisiana'], ['ME', 'Maine'], ['MD', 'Maryland'], ['MA', 'Massachusetts'], ['MI', 'Michigan'],
  ['MN', 'Minnesota'], ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'], ['NV', 'Nevada'],
  ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'], ['NC', 'North Carolina'],
  ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'], ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'],
  ['SC', 'South Carolina'], ['SD', 'South Dakota'], ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'], ['VT', 'Vermont'],
  ['VA', 'Virginia'], ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming'],
];
