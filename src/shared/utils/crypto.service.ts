import * as crypto from 'crypto';

export class CryptoService {
  /**
   * Genera la firma HMAC-SHA384 requerida por Banco Plaza
   * Formato Payload: apiPath + nonce + bodyJson
   */
  generatePlazaSignature(
    apiPath: string,
    nonce: number,
    body: any,
    apiSecret: string
  ): string {
    // Si hay body, se stringify. Si es GET y no hay body, cadena vacía.
    const bodyString = body && Object.keys(body).length > 0 ? JSON.stringify(body) : '';
    const payload = `${apiPath}${nonce}${bodyString}`;

    return crypto
      .createHmac('sha384', apiSecret)
      .update(payload)
      .digest('hex');
  }
}

export const cryptoService = new CryptoService();