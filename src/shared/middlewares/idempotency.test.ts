import request from 'supertest';
import express from 'express';
import { idempotencyMiddleware } from './idempotency.middleware';
import redisClient from '../redis/redis.client';

// Mockeamos Redis para no necesitar una instancia real corriendo durante los tests unitarios
jest.mock('../redis/redis.client');

describe('Idempotency Middleware', () => {
  let app: express.Application;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    // Ruta dummy para probar el middleware
    app.post('/test-idempotency', idempotencyMiddleware, (_req, res) => {
      res.status(200).json({ success: true });
    });
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should block request without Idempotency headers', async () => {
    const res = await request(app).post('/test-idempotency');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/Missing/);
  });

  it('should allow first request (Redis returns OK)', async () => {
    // Simulamos que Redis.set devuelve "OK" (se guardó con éxito)
    (redisClient.set as jest.Mock).mockResolvedValue('OK');

    const res = await request(app)
      .post('/test-idempotency')
      .set('x-idempotency-key', 'uuid-123')
      .set('x-terminal-id', 'pos-01');

    expect(res.status).toBe(200);
  });

  it('should block duplicate request (Redis returns null)', async () => {
    // Simulamos que Redis.set devuelve null (ya existía la llave por NX)
    (redisClient.set as jest.Mock).mockResolvedValue(null);

    const res = await request(app)
      .post('/test-idempotency')
      .set('x-idempotency-key', 'uuid-123')
      .set('x-terminal-id', 'pos-01');

    expect(res.status).toBe(409); // Conflict
    expect(res.body.code).toBe('DUPLICATED_TRANSACTION');
  });
});