import axios, { AxiosInstance } from "axios";
import { format } from "date-fns";
import {
  IBankAdapter,
  PaymentRequestDTO,
  PaymentResponseDTO,
  VerifyPaymentDTO,
} from "./IBankAdapter";
import { cryptoService } from "@shared/utils/crypto.service";
import { env } from "@shared/config/env";

type debInmHeaders = {
  direccion_ip: string;
};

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
  // Documento: Cobros con C2P
  // ==========================================
  async collectC2P(request: PaymentRequestDTO): Promise<PaymentResponseDTO> {
    const endpoint = this.getEndpoint('/v0/pagos/c2p', request.merchantRif);
    
    const body = {
      rif: request.merchantRif || '', // Beneficiario
      banco: request.payer.bankCode,
      id: request.payer.nationalId, 
      telefonoCobrador: request.phone, 
      telefonoPagador: request.payer.phone,
      monto: request.amount.toFixed(2),
      token: request.payer.otp, // Obligatorio
      motivo: request.description.substring(0, 35),
      origen: request.origin || "07", // POS. Las opciones son: 07=POS, 10=Merchant, 11=VPOS, 12=BOTON DE PAGO
      moneda: request.currency || "VES",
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
  async requestDebitToken(request: PaymentRequestDTO): Promise<PaymentResponseDTO> {
    const endpoint = this.getEndpoint('/v1/cce/debinm/tokenDI', request.merchantRif);
    
    const body = {
      moneda: request.currency || "VES",
      canal: request.origin || "23", // Botón de Pago
      Tvalidacion_p: "T", // T = Teléfono (Más común para Token)
      identificacion_p: request.payer.nationalId,
      cuenta_cobrador: request.accountNumber, // Cuenta del cobrador
      cuenta_pagador: "", // Opcional según doc si no es C
      telefono_pagador: "0" + request.payer.phone,
      cod_banco_p: request.payer.bankCode,
      monto: request.amount.toFixed(2), // Cantidad de dinero que se quiere cobrar
      direccion_ip: request.metadata?.ipCliente || "127.0.0.1" 
    };

    if(request.metadata?.ipCliente) {
      const requestHeaders: debInmHeaders = {
        direccion_ip: request.metadata.ipCliente
      };
      return this.executePost(endpoint, body, request.payer.nationalId, requestHeaders);
    }

    return this.executePost(endpoint, body, request.payer.nationalId);
    /* try {
      const response = await this.executePost(endpoint, body, request.payer.nationalId);
      // Validar 200 Accepted o 204
      return response.status === 200 || response.status === 204;
    } catch (error) {
      console.error('Error solicitando Token DI:', error);
      return false;
    } */
  }

  /**
   * Paso 2: Ejecutar el cobro con el token que el cliente nos dicta
   */
  async collectImmediateDebit(request: PaymentRequestDTO): Promise<PaymentResponseDTO> {
    // Si merchantRif existe, usamos la ruta con ID
    const endpoint = this.getEndpoint('/v0/pagos/c2p', request.merchantRif);

    const body = {
      moneda: request.currency || "VES",
      canal: request.origin || "23", // Botón de Pago
      Tvalidacion_p: "T", // Asumimos validación por teléfono/SMS
      identificacion_p: request.payer.nationalId,
      cuenta_cobrador: request.accountNumber, // Cuenta del cobrador 
      cuenta_pagador: request.payer.accountNumber || '', // Cuenta del pagador
      telefono_pagador: "0" + request.payer.phone,
      cod_banco_p: request.payer.bankCode,
      nombre_p: "Cliente", // Opcional pero recomendado
      monto: request.amount.toFixed(2),
      concepto: request.description,
      Token_p: request.payer.otp, // El token es VITAL aquí
      direccion_ip: request.metadata?.ipCliente || "127.0.0.1",
      referencia_c: "" // Opcional, el banco genera una
    };

    if(request.metadata?.ipCliente) {
      const requestHeaders: debInmHeaders = {
        direccion_ip: request.metadata.ipCliente
      };
      return this.executePost(endpoint, body, request.payer.nationalId, requestHeaders);
    }

    return this.executePost(endpoint, body, request.payer.nationalId);
  }

  // ==========================================
  // 3. VERIFICACIÓN PAGO MÓVIL (Conciliación)
  // Documento: Comprobación Pago vía Pago Movil 
  // ==========================================
  async verifyP2P(request: VerifyPaymentDTO): Promise<PaymentResponseDTO> {
    const endpoint = this.getEndpoint(`/v1/pagos/p2p/`, request.id);

    // Parámetros de filtro
    const params = {
      id: request.id, // RIF del comercio (beneficiario)
      canal: request.origin || "23", // canal u origen de la transacción. 20 -> POS, 21 -> Merchant, 22 -> VPOS, 23 -> BOTON DE PAGO, 24 -> BILLTERA DIGITAL
      acc: request.action || 0, // 0 = Transacciones ENTRANTES (Recibidas)
      fi: format(request.startDate, 'yyyy-MM-dd'), // Fecha Inicio
      ff: format(request.endDate, 'yyyy-MM-dd'), // Fecha Fin (Mismo día)
      tlf: request.phonePayer, // Filtramos por quién pagó
      tlfa: request.phoneAffiliate || '', // Teléfono del afiliado (cobrador)
      hIni: request.startTime || '', // Hora inicio (HHmmss)
      hFin: request.endTime || ''  // Hora fin (HHmmss)
    };

    try {
      const response = await this.client.get(endpoint, { params });
      
      // La respuesta trae una lista de "pagos"
      const pagos: any[] = response.data.pagos || [];
      
      // Buscamos coincidencia exacta de monto y referencia (últimos 4 o completa)
      const match = pagos.find(p => {
        const sameAmount = parseFloat(p.monto) === request.amount;
        // A veces la referencia en banco es larga y el cliente da los últimos 4.
        // Hacemos includes para ser flexibles.
        const sameRef = p.referencia.endsWith(request.reference) || request.reference.endsWith(p.referencia);
        return sameAmount && sameRef;
      });

      if (match) {
        return {
          success: true,
          transactionId: match.referencia,
          externalReference: request.reference,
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
  // 4. ENVÍO PAGO MÓVIL (P2P/P2C) - "VUELTOS"
  // Documento: Envío Pagos vía Pago Movil
  // ==========================================
  async sendMobilePayment(request: PaymentRequestDTO): Promise<PaymentResponseDTO> {
    const endpoint = this.getEndpoint('/v1/pagos/p2p', request.merchantRif);

    // Validación específica para P2P (Banco destino es requerido)
    if (!request.payer.bankCode) {
      throw new Error('El código de banco destino es requerido para enviar un Pago Móvil');
    }

    const body = {
      banco: request.payer.bankCode,          // Banco destino (0102, etc)
      idBeneficiario: request.payer.nationalId, // Cédula beneficiario
      telefono: request.payer.phone,          // Teléfono beneficiario
      monto: request.amount.toFixed(2),
      motivo: request.description.substring(0, 35),
      
      // Canal "23" = Botón de Pago según la documentación 
      canal: request.origin || "23", // opciones: 20=POS, 21=Merchant, 22=VPOS, 23=BOTON DE PAGO 24=BILLTERA DIGITAL ...
      
      // Campos opcionales pero recomendados
      telefonoAfiliado: request.phone || '',   // Nuestro teléfono origen
      
      // IMPORTANTE: Aquí usamos UUID para evitar duplicados en el banco
      "id-externo": request.externalReference || crypto.randomUUID(), 
      
      // Geolocalización opcional
      ...(request.metadata?.ubicacion && {
        latitud: request.metadata.ubicacion.latitud,
        longitud: request.metadata.ubicacion.longitud,
        precision: request.metadata.ubicacion.precision
      }),
      
      ipCliente: request.metadata?.ipCliente || "127.0.0.1"
    };

    try {
      const response = await this.client.post(endpoint, body);
      const data = response.data;
      const headers = response.headers;

      // Validación de respuesta "0000" = TRANSACCIÓN EXITOSA
      // Nota: El PDF dice que 0000 devuelve HTTP 201 Created
      const code = headers['codigorespuesta'] || data.codigoRespuesta;

      if (code !== '0000') {
         throw new Error(headers['descripcioncliente'] || 'Error en envío P2P');
      }

      return {
        success: true,
        // El banco devuelve "numeroReferencia" en el body
        transactionId: data.numeroReferencia, 
        externalReference: request.externalReference || body['id-externo'],
        message: headers['descripcioncliente'] || 'Pago Enviado',
        timestamp: new Date(),
        rawResponse: data
      };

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

  private async executePost(url: string, body: any, externalRef: string, requestHeaders?: debInmHeaders): Promise<PaymentResponseDTO> {
    try {
      const response = await this.client.post(url, body, requestHeaders ? { headers: requestHeaders } : undefined);
      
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
