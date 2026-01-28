import axios, { AxiosInstance } from "axios";
import { format } from "date-fns";
import {
  IBankAdapter,
  PaymentRequestDTO,
  PaymentResponseDTO,
  VerifyPaymentDTO,
  PayerDTO,
} from "./IBankAdapter";
import { cryptoService } from "@shared/utils/crypto.service";
import { env } from "@shared/config/env";

export class PlazaAdapter implements IBankAdapter {
  readonly providerName = "PLAZA";
  private readonly client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: env.BCO_PLAZA_URL,
      headers: {
        "Content-Type": "application/json",
        "api-key": env.BCO_PLAZA_API_KEY,
      },
      timeout: 25000, // 25s
    });

    // INTERCEPTOR: Firma automática de cada petición
    this.client.interceptors.request.use((config) => {
      const nonce = Date.now() * 1000;

      // Axios a veces pone '/' al final o al inicio, normalizamos para la firma
      // Plaza requiere el path relativo exacto, sin el host (ej: /v0/pagos/c2p)
      const apiPath = config.url?.replace(config.baseURL || "", "") || "";

      // Si es GET, el body es vacío para la firma
      const signaturePayload = config.method?.toLowerCase() === 'get' ? {} : config.data;

      const signature = cryptoService.generatePlazaSignature(
        apiPath,
        nonce,
        signaturePayload, 
        env.BCO_PLAZA_API_SECRET
      );

      config.headers["nonce"] = nonce;
      config.headers["api-signature"] = signature;

      // Logs para debug (borrar en prod o usar logger level debug)
      console.log(
        `📡 [Plaza Request] ${config.method?.toUpperCase()} ${apiPath}`,
      );

      return config;
    });
  }

// ==========================================
  // 1. COBRO C2P (Clásico)
  // Documento: Cobros con C2P [cite: 528]
  // ==========================================
  async collectC2P(request: PaymentRequestDTO): Promise<PaymentResponseDTO> {
    const endpoint = this.getEndpoint('/v0/pagos/c2p', request.merchantRif);
    
    const body = {
      banco: request.payer.bankCode,
      id: request.payer.nationalId,
      telefonoCobrador: env.COMMERCE_PHONE,
      telefonoPagador: request.payer.phone,
      monto: request.amount.toFixed(2),
      token: request.payer.otp, // Obligatorio
      motivo: request.description.substring(0, 35),
      origen: "10", // Merchant
      ...this.mapMetadata(request.metadata)
    };

    return this.executePost(endpoint, body, request.payer.nationalId);
  }

  // ==========================================
  // 2. DÉBITO INMEDIATO (Token + Cobro)
  // Documento: Cobro con débito inmediato [cite: 2135]
  // ==========================================
  
  /**
   * Paso 1: Solicitar que el banco le envíe un SMS al cliente con el token
   */
  async requestDebitToken(payer: PayerDTO, merchantRif?: string): Promise<boolean> {
    const endpoint = '/v1/cce/debinm/tokenDI';
    
    const body = {
      moneda: "VES",
      canal: "23", // Botón de Pago
      Tvalidacion_p: "T", // T = Teléfono (Más común para Token)
      identificacion_p: payer.nationalId,
      cuenta_cobrador: "", // Opcional según doc si no es C
      cuenta_pagador: "",
      telefono_pagador: payer.phone,
      cod_banco_p: payer.bankCode,
      monto: 0.00, // En solicitud de token a veces piden monto referencial o 0
      direccion_ip: "127.0.0.1" // Idealmente request.metadata.ipCliente
    };

    try {
      const response = await this.client.post(endpoint, body);
      // Validar 200 Accepted o 204
      return response.status === 200 || response.status === 204;
    } catch (error) {
      console.error('Error solicitando Token DI:', error);
      return false;
    }
  }

  /**
   * Paso 2: Ejecutar el cobro con el token que el cliente nos dicta
   */
  async collectImmediateDebit(request: PaymentRequestDTO): Promise<PaymentResponseDTO> {
    // Si merchantRif existe, usamos la ruta con ID
    const endpoint = this.getEndpoint('/v0/pagos/c2p', request.merchantRif);

    const body = {
      moneda: "VES",
      canal: "23",
      Tvalidacion_p: "T", // Asumimos validación por teléfono/SMS
      identificacion_p: request.payer.nationalId,
      identificacion_b: request.merchantRif || env.COMMERCE_ID, // Beneficiario (Nosotros)
      // En Débito Inmediato la cuenta cobrador (nuestra) suele ser requerida
      cuenta_cobrador: process.env.COMMERCE_ACCOUNT || "", 
      telefono_pagador: request.payer.phone,
      cod_banco_p: request.payer.bankCode,
      nombre_p: "Cliente", // Opcional pero recomendado
      monto: request.amount.toFixed(2),
      concepto: request.description,
      Token_p: request.payer.otp, // El token es VITAL aquí
      direccion_ip: request.metadata?.ipCliente || "127.0.0.1",
      referencia_c: "" // Opcional, el banco genera una
    };

    return this.executePost(endpoint, body, request.payer.nationalId);
  }

  // ==========================================
  // 3. VERIFICACIÓN PAGO MÓVIL (Conciliación)
  // Documento: Comprobación Pago vía Pago Movil 
  // ==========================================
  async verifyP2P(req: VerifyPaymentDTO): Promise<PaymentResponseDTO> {
    // Endpoint: /v1/pagos/p2p/{id} -> Donde {id} es NUESTRO RIF (El beneficiario)
    const myId = req.merchantRif || env.COMMERCE_ID;
    const endpoint = `/v1/pagos/p2p/${myId}`;

    // Parámetros de filtro
    const params = {
      acc: 0, // 0 = Transacciones ENTRANTES (Recibidas)
      fi: format(req.date, 'yyyy-MM-dd'), // Fecha Inicio
      ff: format(req.date, 'yyyy-MM-dd'), // Fecha Fin (Mismo día)
      tlf: req.payerPhone, // Filtramos por quién pagó
    };

    try {
      const response = await this.client.get(endpoint, { params });
      
      // La respuesta trae una lista de "pagos"
      const pagos: any[] = response.data.pagos || [];
      
      // Buscamos coincidencia exacta de monto y referencia (últimos 4 o completa)
      const match = pagos.find(p => {
        const sameAmount = parseFloat(p.monto) === req.amount;
        // A veces la referencia en banco es larga y el cliente da los últimos 4.
        // Hacemos includes para ser flexibles.
        const sameRef = p.referencia.endsWith(req.reference) || req.reference.endsWith(p.referencia);
        return sameAmount && sameRef;
      });

      if (match) {
        return {
          success: true,
          transactionId: match.referencia,
          externalReference: req.reference,
          message: 'Pago encontrado y conciliado',
          timestamp: new Date(),
          rawResponse: match
        };
      }

      throw new Error('Pago no encontrado con esos datos');

    } catch (error: any) {
      return this.handleError(error);
    }
  }

  // ==========================================
  // HELPERS PRIVADOS
  // ==========================================

  private getEndpoint(base: string, merchantRif?: string): string {
    if (merchantRif && merchantRif !== env.COMMERCE_ID) {
      return `${base}/${merchantRif}`;
    }
    return base;
  }

  private mapMetadata(meta?: any) {
    if (!meta) return {};
    return {
      ...(meta.sucursal && { sucursal: meta.sucursal }),
      ...(meta.caja && { caja: meta.caja }),
      ...(meta.cajero && { cajero: meta.cajero }),
      ...(meta.ipCliente && { ipCliente: meta.ipCliente }),
    };
  }

  private async executePost(url: string, body: any, externalRef: string): Promise<PaymentResponseDTO> {
    try {
      const response = await this.client.post(url, body);
      
      // Plaza devuelve info en headers y body
      const headers = response.headers;
      const data = response.data;
      
      // 0000 = Éxito
      const code = headers['codigorespuesta'] || data.codigoRespuesta;
      
      if (code !== '0000') {
        throw new Error(headers['descripcioncliente'] || data.mensaje || 'Error Banco Plaza');
      }

      return {
        success: true,
        transactionId: data.referencia || data.numeroReferencia,
        externalReference: externalRef,
        message: headers['descripcioncliente'] || 'Aprobado',
        timestamp: new Date(),
        reversalCode: data.codigoReverso,
        rawResponse: data
      };

    } catch (error) {
      return this.handleError(error);
    }
  }

  private handleError(error: any): PaymentResponseDTO {
    let message = 'Error de comunicación bancaria';
    let raw = {};

    if (axios.isAxiosError(error) && error.response) {
      const headers = error.response.headers;
      // Plaza manda error en headers 'descripcioncliente'
      message = headers['descripcioncliente'] || error.response.data?.mensaje || message;
      raw = { status: error.response.status, headers, data: error.response.data };
      console.warn(`🔴 Plaza API Error: ${message}`);
    } else {
      message = error.message;
    }

    return {
      success: false,
      transactionId: '',
      externalReference: '',
      message: message,
      timestamp: new Date(),
      rawResponse: raw
    };
  }
}
