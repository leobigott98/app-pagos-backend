import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import authRoutes from '@modules/auth/auth.routes';
// import { idempotencyMiddleware } from '@shared/middlewares/idempotency.middleware'; // Lo usaremos luego en rutas de pago

const app: Application = express();

// 1. Middlewares Globales
app.use(helmet());
app.use(cors());
app.use(compression());
app.use(express.json());

// 2. Rutas
app.use('/auth', authRoutes);

// Health Check (Vital para Cloud Run)
app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'OK', timestamp: new Date() });
});

export default app;