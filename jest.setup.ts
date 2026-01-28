// jest.setup.ts

// Definimos variables dummy para satisfacer a Zod durante los tests
process.env.NODE_ENV = 'test';
process.env.PORT = '3000';

// Base de Datos (Valores falsos, no se conectará real)
process.env.DB_HOST = 'localhost';
process.env.DB_PORT = '3306';
process.env.DB_USER = 'test_user';
process.env.DB_PASSWORD = 'test_password';
process.env.DB_NAME = 'test_db';

// Redis
process.env.REDIS_HOST = 'localhost';
process.env.REDIS_PORT = '6379';

// Auth / Secretos (IMPORTANTE: Deben cumplir con el formato esperado)
process.env.JWT_SECRET = 'test_super_secret_key_12345';
process.env.AUTH_SERVER_URL = 'https://auth.fake-server.com';
process.env.AUTH_CLIENT_ID = 'test_client_id';
process.env.AUTH_CLIENT_SECRET = 'test_client_secret';

// Clave pública RSA falsa (pero válida en formato string)
process.env.AUTH_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA
-----END PUBLIC KEY-----`;

// CONFIGURACIÓN BANCO PLAZA
process.env.BCO_PLAZA_URL = 'https://plaza-api.test.com';
process.env.BCO_PLAZA_API_KEY = 'test_plaza_api_key';
process.env.BCO_PLAZA_API_SECRET = 'test_plaza_api_secret';

// Datos del Comercio (Nosotros)
process.env.COMMERCE_PHONE = '4241234567'; // El teléfono afiliado al banco (0424...)
process.env.COMMERCE_ID = 'J0012345678';    // ID del comercio o RIF
process.env.COMMERCE_ACCOUNT = '01021234567890123456';    // Cuenta del comercio