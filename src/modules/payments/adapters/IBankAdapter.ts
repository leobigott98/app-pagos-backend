export interface PaymentRequestDTO {
  amount: number; // Siempre manejar enteros o decimales controlados (Big.js recomendado a futuro)
  currency: 'VES' | 'USD';
  description: string;
  clientIp: string;
  // Datos del pagador (móvil, cédula, tarjeta)
  payer: {
    phone?: string;
    nationalId: string; // V12345678
    bankCode?: string; // 0102, 0105...
  };
}

export interface PaymentResponseDTO {
  success: boolean;
  transactionId: string; // Referencia del banco
  externalReference: string; // Nuestra referencia
  rawResponse: any; // Guardamos la respuesta cruda por auditoría
  message?: string;
  timestamp: Date;
}

export interface IBankAdapter {
  /**
   * Nombre del banco para logs y switch case (ej: 'PLAZA', 'BANCARIBE')
   */
  readonly providerName: string;

  /**
   * Procesa un pago (Pago Móvil o Transferencia inmediata)
   */
  processPayment(request: PaymentRequestDTO): Promise<PaymentResponseDTO>;

  /**
   * Verifica el estado de una transacción (crucial para conciliación)
   */
  checkTransactionStatus(reference: string): Promise<PaymentResponseDTO>;
  
  /**
   * Obtiene saldo de nuestra cuenta recaudadora (opcional, para salud del sistema)
   */
  getBalance?(): Promise<number>;
}