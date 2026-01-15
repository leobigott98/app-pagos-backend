import app from './app';
import { env } from '@shared/config/env';
import { connectRedis } from '@shared/redis/redis.client';
import db from '@shared/database/connection';

const startServer = async () => {
  try {
    // 1. Conectar Infraestructura
    await connectRedis();
    // Probamos conexión a BD (Knex hace lazy connect, así que forzamos una query simple)
    await db.raw('SELECT 1'); 
    console.log('✅ Database Connected');

    // 2. Iniciar Servidor HTTP
    const server = app.listen(env.PORT, () => {
      console.log(`🚀 Server running on port ${env.PORT} in ${env.NODE_ENV} mode`);
    });

    // 3. Graceful Shutdown (Opcional pero recomendado para Cloud Run)
    const shutdown = () => {
      console.log('🛑 Shutting down server...');
      server.close(() => {
        console.log('Server closed');
        process.exit(0);
      });
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);

  } catch (error) {
    console.error('❌ Error starting server:', error);
    process.exit(1);
  }
};

startServer();