import { optional, z } from 'zod';

// Regex de teléfono y RIF venezolano
const PHONE_REGEX = /^(412|414|424|416|426)\d{7}$/; // Ej: 4241234567
const RIF_REGEX = /^([VEJPGvejpg]{1})([0-9]{11})$/; // Ej: V00012345678, J00123456789
const NAME_REGEX = /^[a-zA-ZÀ-ÿ\s]+$/; // Letras y espacios, incluyendo acentos
const ACCOUNT_REGEX = /^\d{20}$/; // 20 dígitos numéricos
const BANK_CODE_REGEX = /^\d{4}$/; // 4 dígitos numéricos
const ORIGIN_REGEX = /^\d{2}$/; // 2 dígitos numéricos
const OTP_REGEX = /^\d{6}$/; // 6 dígitos numéricos

// Schema para los datos del Pagador (El cliente del POS)
const PayerSchema = z.object({
  phone: z.string()
    .length(10, "El teléfono debe tener 10 dígitos (ej: 4241234567)")
    .regex(PHONE_REGEX, "Operadora inválida (use 412, 414, 424, 416, 426)"),
  
  nationalId: z.string()
    .min(12, "Cédula muy corta")
    .max(12, "Cédula muy larga")
    .regex(RIF_REGEX, "Formato inválido (Ej: V00012345678 o J00123456789)"),
  
  bankCode: z.string()
    .length(4, "El código bancario debe ser de 4 dígitos (Ej: 0102)")
    .regex(BANK_CODE_REGEX, "El código bancario debe ser numérico"),

  accountNumber: z.string()
    .length(20, "El número de cuenta debe tener 20 dígitos")
    .regex(ACCOUNT_REGEX, "El número de cuenta debe ser numérico")
    .optional(),
  
  otp: z.string()
    .length(6, "El token debe tener 6 dígitos")
    .regex(OTP_REGEX, "El token debe ser numérico")
    .optional(), // Token C2P (Opcional porque en Débito Inmediato se pide luego)

  name: z.string()
    .min(3, "El nombre del pagador debe tener al menos 3 caracteres")
    .max(35, "El nombre del pagador no puede exceder 35 caracteres")
    .regex(NAME_REGEX, "El nombre del pagador solo puede contener letras y espacios")
    .optional(),
});

// Schema para Metadata (Auditoría)
const MetadataSchema = z.object({
  sucursal: z.string().optional(),
  caja: z.string().optional(),
  cajero: z.string().optional(),
  lote: z.string().optional(),
  ipCliente: z.ipv4().optional(),
});

// --- SCHEMA PRINCIPAL DE PAGO (ENTRADA API) ---
export const CreatePaymentSchema = z.object({
  amount: z.number()
    .positive("El monto debe ser positivo")
    .min(0.01, "El monto mínimo es 0.01"),
  
  currency: z.enum(['VES', 'USD'], {
    error: "Moneda inválida. Use 'VES' o 'USD'" 
  }),

  description: z.string()
    .min(3, "Descripción requerida")
    .max(35, "Máximo 35 caracteres (Restricción Banco Plaza)"), // 
  
  // Datos del pagador
  payer: PayerSchema,
  
  // Datos opcionales
  metadata: MetadataSchema.optional(),
  
  // Multi-Comercio: Si el POS quiere cobrar a nombre de un tercero
  merchantRif: z.string()
    .regex(RIF_REGEX, "RIF de comercio inválido")
    .optional(),

  // Origen/Canal de la transacción (Ej: "07", "10", "11", etc.)
  origin: z.string()
    .length(2, "El origen debe tener 2 caracteres")
    .regex(ORIGIN_REGEX, "El origen debe ser numérico")
    .optional(),

  // Teléfono afiliado (cobrador) -> Para pagos/transferencias
  phone: z.string()
    .length(10, "El teléfono debe tener 10 dígitos (ej: 4241234567)")
    .regex(PHONE_REGEX, "Operadora inválida (use 412, 414, 424, 416, 426)")
    .optional(),

  // Cuenta afiliado (cobrador) -> Para pagos/transferencias
  accountNumber: z.string()
    .length(20, "El número de cuenta debe tener 20 dígitos")
    .regex(ACCOUNT_REGEX, "El número de cuenta debe ser numérico")
    .optional(),
    
  // Tipo de Operación (Para que el controlador sepa qué método del Adapter llamar)
  operationType: z.enum(['C2P', 'DEBITO_INMEDIATO', 'SOLICITAR_TOKEN_DI']), 
}).refine((data) => {
  // Validación Condicional: Si es C2P o DEBITO_INMEDIATO, el OTP es obligatorio
  if ((data.operationType === 'C2P' && !data.payer.otp) || (data.operationType === 'DEBITO_INMEDIATO' && !data.payer.otp)) {
    return false;
  }
  return true;
}, {
  message: "El Token (OTP) es obligatorio para pagos C2P y Débito Inmediato",
  path: ["payer", "otp"] // Apunta el error al campo específico
});

// --- SCHEMA PARA VALIDACIÓN DE PAGOS ---
export const VerifyPaymentSchema = z.object({
  id: z.string()
    .regex(RIF_REGEX, "RIF de comercio inválido"),
  
  origin: z.string()
    .length(2, "El origen debe tener 2 caracteres")
    .regex(ORIGIN_REGEX, "El origen debe ser numérico"),

  action: z.number()
    .int("El action debe ser un número entero")
    .nonnegative("El action no puede ser negativo")
    .max(2, "El action debe ser 0 (Entrantes), 1 (Salientes) o 2 (Todos)")
    .optional(),

  startDate: z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha de inicio debe tener el formato YYYY-MM-DD"),

  endDate: z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha de fin debe tener el formato YYYY-MM-DD"),

  phoneAffiliate: z.string()
    .length(10, "El teléfono del afiliado debe tener 10 dígitos (ej: 4241234567)")
    .regex(PHONE_REGEX, "Operadora inválida (use 412, 414, 424, 416, 426)")
    .optional(),

  phonePayer: z.string()
    .length(10, "El teléfono del pagador debe tener 10 dígitos (ej: 4241234567)")
    .regex(PHONE_REGEX, "Operadora inválida (use 412, 414, 424, 416, 426)"),  

  startTime: z.string()
    .regex(/^\d{6}$/, "La hora de inicio debe tener el formato HHmmss")
    .optional(),

  endTime: z.string()
    .regex(/^\d{6}$/, "La hora de fin debe tener el formato HHmmss")
    .optional(),  
});

// Tipo TypeScript inferido automáticamente
export type CreatePaymentInput = z.infer<typeof CreatePaymentSchema>;