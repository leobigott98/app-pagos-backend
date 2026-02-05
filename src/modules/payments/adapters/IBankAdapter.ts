export interface PayerDTO {
  phone: string; // 4240000000
  nationalId: string; // V00012345678
  bankCode: string; // 0138
  accountNumber?: string; // 12345678901234567890
  otp?: string; // Token SMS (Clave dinámica)
  name?: string; // Nombre del pagador
}

export interface PaymentMetadata {
  sucursal?: string;
  cajero?: string; // ID usuario
  caja?: string; // ID terminal
  lote?: string;
  ipCliente?: string; // Obligatorio en algunos endpoints de Plaza
  ubicacion?: LocationMetadata;
}

export interface LocationMetadata {
  longitud?: number;
  latitud?: number;
  precision?: number;
}

export interface PaymentRequestDTO {
  amount: number; // Siempre manejar enteros o decimales controlados (Big.js recomendado a futuro)
  currency: "VES" | "USD";
  description: string;
  payer: PayerDTO;
  origin?: string; // canal u origen de la transacción. "07", "10", "11", etc.
  phone?: string; // Teléfono afiliado (cobrador) -> Para pagos/transferencias
  accountNumber?: string; // Cuenta afiliado (cobrador) -> Para pagos/transferencias
  externalReference?: string; // Nuestra referencia única de la transacción
  metadata?: PaymentMetadata;
  merchantRif?: string; // Para soporte Multi-Comercio
}

export interface VerifyPaymentDTO {
  amount: number; // Monto de la Transacción
  reference: string; // Referencia de la Transacción (Banco)
  id: string; // RIF del comercio (beneficiario)
  origin: string; // canal u origen de la transacción. "07", "10", "11", etc.
  action?: number; // 0 = Entrantes (Recibidos), 1 = Salientes (Enviados), >1 Todos
  startDate: string; // Fecha inicio (YYYY-MM-DD)
  endDate: string; // Fecha fin (YYYY-MM-DD)
  phoneAffiliate?: string; // Teléfono del afiliado
  phonePayer: string; // Teléfono del pagador
  startTime?: string; // Hora inicio (HHmmss)
  endTime?: string; // Hora fin (HHmmss)
}

export interface PaymentResponseDTO {
  success: boolean;
  transactionId: string; // Referencia del banco
  externalReference: string; // Nuestra referencia
  rawResponse: any; // Guardamos la respuesta cruda por auditoría
  message?: string;
  timestamp: Date;
  reversalCode?: string; // Para reversos C2P
}

export interface IBankAdapter {
  /**
   * Nombre del banco para logs y switch case (ej: 'PLAZA', 'BANCARIBE')
   */
  readonly providerName: string;

  // --- COBROS (PULL) ---

  /**
   * Cobro C2P Clásico (Requiere OTP)
   * Endpoint: /v0/pagos/c2p
   */
  collectC2P(request: PaymentRequestDTO): Promise<PaymentResponseDTO>;

  /**
   * Solicitud de Token para Débito Inmediato (Paso 1)
   * Endpoint: /v1/cce/debinm/tokenDI
   */
  requestDebitToken(request: PaymentRequestDTO): Promise<PaymentResponseDTO>;

  /**
   * Ejecución de Débito Inmediato (Paso 2)
   * Endpoint: /v1/cce/debinm/cobroDI
   */
  collectImmediateDebit(
    request: PaymentRequestDTO,
  ): Promise<PaymentResponseDTO>;

  // --- VERIFICACIÓN (CHECK) ---

  /**
   * Verifica si recibimos un Pago Móvil (P2P)
   * Endpoint: /v1/pagos/p2p/{id} (GET)
   */
  verifyP2P(request: VerifyPaymentDTO): Promise<PaymentResponseDTO>;

  // --- PAGOS/SALIDAS (PUSH) - FASE 2 ---

  sendMobilePayment(request: PaymentRequestDTO): Promise<PaymentResponseDTO>;

  /**
   * Cobro C2P Clásico (Requiere OTP)
   * Endpoint: /v0/pagos/c2p
   */

  sendTransfer?(request: PaymentRequestDTO): Promise<PaymentResponseDTO>;
}
