export interface PayerDTO {
  phone: string;          // 4240000000
  nationalId: string;     // V12345678
  bankCode: string;       // 0138
  otp?: string;           // Token SMS (Clave dinámica)
}

export interface PaymentMetadata {
  sucursal?: string;
  cajero?: string;        // ID usuario
  caja?: string;          // ID terminal
  lote?: string;
  ipCliente?: string;     // Obligatorio en algunos endpoints de Plaza
}

export interface PaymentRequestDTO {
  amount: number; // Siempre manejar enteros o decimales controlados (Big.js recomendado a futuro)
  currency: 'VES' | 'USD';
  description: string;
  payer: PayerDTO;
  metadata?: PaymentMetadata;
  merchantRif?: string;   // Para soporte Multi-Comercio
}

export interface VerifyPaymentDTO {
  amount: number;
  payerPhone: string;
  reference: string;
  date: Date;             // Fecha de la transacción
  merchantRif?: string;   // Quién recibió el dinero
}

export interface PaymentResponseDTO {
  success: boolean;
  transactionId: string; // Referencia del banco
  externalReference: string; // Nuestra referencia
  rawResponse: any; // Guardamos la respuesta cruda por auditoría
  message?: string;
  timestamp: Date;
  reversalCode?: string;    // Para reversos C2P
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
  requestDebitToken(payer: PayerDTO, merchantRif?: string): Promise<boolean>;

  /**
   * Ejecución de Débito Inmediato (Paso 2)
   * Endpoint: /v1/cce/debinm/cobroDI
   */
  collectImmediateDebit(request: PaymentRequestDTO): Promise<PaymentResponseDTO>;

  // --- VERIFICACIÓN (CHECK) ---

  /**
   * Verifica si recibimos un Pago Móvil (P2P)
   * Endpoint: /v1/pagos/p2p/{id} (GET)
   */
  verifyP2P(request: VerifyPaymentDTO): Promise<PaymentResponseDTO>;

  // --- PAGOS/SALIDAS (PUSH) - FASE 2 ---
  
  sendMobilePayment?(request: PaymentRequestDTO): Promise<PaymentResponseDTO>;
  sendTransfer?(request: PaymentRequestDTO): Promise<PaymentResponseDTO>;
}