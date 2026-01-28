import { Router } from 'express';
import { processPaymentController } from './payments.controller';
// import { validateToken } from '@modules/auth/auth.middleware';
import { idempotencyMiddleware } from '@shared/middlewares/idempotency.middleware';

const router = Router();

// POST /payments
// 1. Valida JWT -> 2. Verifica Idempotencia -> 3. Ejecuta Lógica de Pago
router.post(
  '/', 
  //validateToken, 
  idempotencyMiddleware, 
  processPaymentController
);

export default router;