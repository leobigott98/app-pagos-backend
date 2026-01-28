import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.string().default('3000'),
  // Base de Datos
  DB_HOST: z.string(),
  DB_PORT: z.string().default('3306'),
  DB_USER: z.string(),
  DB_PASSWORD: z.string(),
  DB_NAME: z.string(),
  // Redis
  REDIS_HOST: z.string(),
  REDIS_PORT: z.string().default('6379'),
  // Secretos
  JWT_SECRET: z.string(),
  // CONFIGURACIÓN AUTH
  AUTH_SERVER_URL: z.string().url(), // Ej: https://auth.tu-empresa.com
  AUTH_CLIENT_ID: z.string(),
  AUTH_CLIENT_SECRET: z.string(),    // Esto firma la petición al Auth Server
  AUTH_PUBLIC_KEY: z.string(),       // Para validar el JWT (RS256) sin llamar al Auth Server
  // CONFIGURACIÓN BANCO PLAZA
  BCO_PLAZA_URL: z.string().url(),
  BCO_PLAZA_API_KEY: z.string(),
  BCO_PLAZA_API_SECRET: z.string(),
  
  // Datos del Comercio (Nosotros)
  COMMERCE_PHONE: z.string(), // El teléfono afiliado al banco (0424...)
  COMMERCE_ID: z.string(),    // ID del comercio o RIF
  COMMERCE_ACCOUNT: z.string(),    // Cuenta del comercio
});

// Esto lanzará un error y matará el proceso si falta algo. ¡Bien!
const _env = envSchema.safeParse(process.env);

if (!_env.success) {
  console.error('❌ Invalid environment variables:', _env.error.format());
  process.exit(1);
}

export const env = _env.data;