import request from 'supertest';
import app from '../../app';
import { paymentService } from './services/payment.service';
import jwt from 'jsonwebtoken';
// import { env } from '@shared/config/env';

// 1. Mockeamos el servicio para no llamar al Banco Plaza real en los tests
// Queremos probar el Controller, las Rutas y la Validación Zod.
jest.mock('./services/payment.service');

// 2. Mockeamos JWT para saltarnos la criptografía real en tests de integración
jest.mock('jsonwebtoken');

// 3. Mock del Middleware de Idempotencia
// Esto es clave: Le decimos a Jest que reemplace el middleware real (que usa Redis)
// por una función que solo deja pasar (next).
jest.mock('@shared/middlewares/idempotency.middleware', () => ({
  idempotencyMiddleware: (_req: any, _res: any, next: any) => next(),
}));

describe('Payments Module Integration', () => {
  //let validToken: string;

  beforeAll(() => {
    // No usamos jwt.sign(). Como mockeamos jwt.verify abajo, 
    // cualquier string funcionará como token.
    (jwt.verify as jest.Mock).mockReturnValue({
      id: 'user-test-123',
      role: 'admin'
    });
  });
  
  beforeEach(() => {
    jest.clearAllMocks();
    // Re-aplicamos el mock de verify
    (jwt.verify as jest.Mock).mockReturnValue({
      id: 'user-test-123',
      role: 'admin'
    });
  });

  describe('POST /payments', () => {
    
    // CASO 1: Solicitar Token (Paso 1)
    it('should process SOLICITAR_TOKEN_DI successfully without OTP', async () => {
      // Simulamos que el servicio responde éxito
      (paymentService.process as jest.Mock).mockResolvedValue({
        success: true,
        message: 'Token enviado'
      });

      const response = await request(app)
        .post('/payments')
        .set('Authorization', `Bearer token_dummy_seguro`) // Token Auth
        .set('x-idempotency-key', 'uuid-test-1')      // Idempotencia
        .set('x-terminal-id', 'pos-01')
        .send({
          operationType: 'SOLICITAR_TOKEN_DI', // <-- El tipo nuevo
          amount: 100.00,
          currency: 'VES',
          description: 'Prueba Token',
          payer: {
            phone: '4241234567',
            nationalId: 'V00012345678',
            bankCode: '0102'
            // NO enviamos OTP
          }
        });

        // Debug: Si vuelve a fallar, esto nos dirá qué error exacto devolvió el backend
      if (response.status === 500) {
        console.error('SERVER ERROR RESPONSE:', response.body);
      }

      expect(response.status).toBe(200);
      expect(paymentService.process).toHaveBeenCalledWith(expect.objectContaining({
        operationType: 'SOLICITAR_TOKEN_DI'
      }));
    });

    // CASO 2: Validación Zod (Falta OTP en Débito)
    it('should fail DEBITO_INMEDIATO if OTP is missing', async () => {
      const response = await request(app)
        .post('/payments')
        .set('Authorization', `Bearer token_dummy_seguro`)
        .set('x-idempotency-key', 'uuid-test-2')
        .set('x-terminal-id', 'pos-01')
        .send({
          operationType: 'DEBITO_INMEDIATO', // <-- Requiere OTP
          amount: 100.00,
          currency: 'VES',
          description: 'Cobro sin token',
          payer: {
            phone: '4241234567',
            nationalId: 'V00012345678',
            bankCode: '0102'
            // Falta OTP
          }
        });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('Validation Error');
      // Verificamos que el error apunte al campo OTP
      expect(JSON.stringify(response.body)).toContain('OTP'); 
    });

    // CASO 3: Cobro Exitoso
    it('should process DEBITO_INMEDIATO successfully with OTP', async () => {
      (paymentService.process as jest.Mock).mockResolvedValue({
        success: true,
        transactionId: 'REF-123',
        message: 'Aprobado'
      });

      const response = await request(app)
        .post('/payments')
        .set('Authorization', `Bearer token_dummy_seguro`)
        .set('x-idempotency-key', 'uuid-test-3')
        .set('x-terminal-id', 'pos-01')
        .send({
          operationType: 'DEBITO_INMEDIATO',
          amount: 50.00,
          currency: 'VES',
          description: 'Cobro Real',
          payer: {
            phone: '4241234567',
            nationalId: 'V00012345678',
            bankCode: '0102',
            otp: '123456' // <-- Con OTP
          }
        });

      expect(response.status).toBe(200);
      expect(response.body.transactionId).toBe('REF-123');
    });
  });
});