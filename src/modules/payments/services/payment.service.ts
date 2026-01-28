import { PlazaAdapter } from "../adapters/plaza.adapter";
import {
  IBankAdapter,
  PaymentRequestDTO,
  PaymentResponseDTO,
} from "../adapters/IBankAdapter";
import { CreatePaymentInput } from "../dtos/payment.schema";

export class PaymentService {
  // Inyección de dependencias manual (en un futuro podríamos usar containers)
  private bankAdapter: IBankAdapter;

  constructor() {
    // Por ahora instanciamos Plaza directo.
    // En V3 esto podría ser una Factory que elija entre Plaza/Bancaribe según el input.
    this.bankAdapter = new PlazaAdapter();
  }

  /**
   * Orquestador principal de pagos
   */
  async process(data: CreatePaymentInput): Promise<PaymentResponseDTO> {
    // 1. Convertir el Input de Zod al DTO del Adapter
    // (A veces son iguales, pero es buena práctica separarlos por si la API pública cambia)
    const requestDTO: PaymentRequestDTO = {
      amount: data.amount,
      currency: data.currency,
      description: data.description,
      merchantRif: data.merchantRif,
      payer: {
        phone: data.payer.phone,
        nationalId: data.payer.nationalId,
        bankCode: data.payer.bankCode,
        otp: data.payer.otp,
      },
      metadata: data.metadata,
    };

    console.log(
      `🚀 Iniciando operación: ${data.operationType} para ${data.payer.nationalId}`,
    );

    // 2. Decidir el flujo según el tipo de operación
    switch (data.operationType) {
      // CASO COBRO DEBITO INMEDITADO: PASO 1 (Pedir el SMS)
      case "SOLICITAR_TOKEN_DI":
        const tokenSent = await this.bankAdapter.requestDebitToken(
          requestDTO.payer,
          requestDTO.merchantRif,
        );

        if (!tokenSent) {
          throw new Error(
            "El banco no pudo enviar el Token SMS. Verifique los datos.",
          );
        }

        // Devolvemos una respuesta "falsa" de pago, indicando éxito en el proceso
        return {
          success: true,
          transactionId: "PENDING_OTP",
          externalReference: "",
          message:
            "Token SMS enviado al cliente. Ingrese el código para continuar.",
          timestamp: new Date(),
          rawResponse: { step: "TOKEN_REQUESTED" },
        };

        // PASO 2 (Ya tiene el token y cobra)
      case "DEBITO_INMEDIATO":
        // Flujo: Débito Inmediato 
        console.log(
          `🔄 Processing Immediate Debit for ${data.payer.nationalId}`,
        );
        return await this.bankAdapter.collectImmediateDebit(requestDTO);

      case "C2P":
        // Flujo: Cobro a Personas (Requiere OTP enviado por el cliente)
        console.log(`🔄 Processing C2P for ${data.payer.nationalId}`);
        return await this.bankAdapter.collectC2P(requestDTO);

      default:
        throw new Error("Tipo de operación no soportada");
    }
  }

}

export const paymentService = new PaymentService();
