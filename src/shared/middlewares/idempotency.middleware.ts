import { Request, Response, NextFunction } from 'express';
import redisClient from '../redis/redis.client';

export const idempotencyMiddleware = async (req: Request, res: Response, next: NextFunction) => {
  // 1. Identificamos la transacción única.
  // El frontend POS debe enviar un ID único (UUID v4) generado en el celular por cada intento de pago.
  // Header: x-idempotency-key
  const idempotencyKey = req.headers['x-idempotency-key'];
  const terminalId = req.headers['x-terminal-id']; // Identificador del POS

  if (!idempotencyKey || !terminalId) {
     return res.status(400).json({ 
       error: 'Missing Idempotency-Key or Terminal-ID headers' 
     });
  }

  const key = `idempotency:${terminalId}:${idempotencyKey}`;

  try {
    // 2. Intentamos guardar la key en Redis SOLO SI NO EXISTE (NX)
    // Le damos un tiempo de vida (EX) de 60 segundos. 
    // Si la transacción tarda más de 60s, el banco probablemente ya dio timeout.
    const result = await redisClient.set(key, 'PROCESSING', {
      NX: true, // Fail if exists
      EX: 60    // Expire seconds
    });

    // 3. Si result es null, la key ya existía -> Es un duplicado
    if (!result) {
      console.warn(`⚠️ Duplicated request blocked: ${key}`);
      return res.status(409).json({
        error: 'Conflict: This transaction is already being processed.',
        code: 'DUPLICATED_TRANSACTION'
      });
    }

    // 4. Si pasó, continuamos al controlador real
    // (Opcional: Podríamos guardar el req en locals para usarlo luego)
    return next();

  } catch (error) {
    console.error('Redis Error in Idempotency:', error);
    // En caso de fallo grave de Redis, ¿bloqueamos o dejamos pasar?
    // Para financiera: Mejor fallar seguro (Fail Safe) y no cobrar doble.
    return res.status(500).json({ error: 'Internal Server Error (Idempotency)' });
  }
};