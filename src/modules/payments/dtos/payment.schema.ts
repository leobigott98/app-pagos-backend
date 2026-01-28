import { z } from 'zod';

// Regex de teléfono y RIF venezolano
const PHONE_REGEX = /^(412|414|424|416|426)\d{7}$/; // Ej: 4241234567
const RIF_REGEX = /^([VEJPGvejpg]{1})([0-9]{11})$/; // Ej: V00012345678, J00123456789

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
    .length(4, "El código bancario debe ser de 4 dígitos (Ej: 0102)"),
  
  otp: z.string().optional(), // Token C2P (Opcional porque en Débito Inmediato se pide luego)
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

// Tipo TypeScript inferido automáticamente
export type CreatePaymentInput = z.infer<typeof CreatePaymentSchema>;