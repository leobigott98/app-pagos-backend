import knex from 'knex';
import dotenv from 'dotenv';

dotenv.config();

// En producción, estas variables vendrán de Google Secret Manager o env vars de Cloud Run
const config = {
  client: 'mysql2',
  connection: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'user',
    password: process.env.DB_PASSWORD || 'password',
    database: process.env.DB_NAME || 'pos_db',
    // Importante para Google Cloud SQL
    socketPath: process.env.DB_SOCKET_PATH 
  },
  pool: {
    min: 2,
    max: 10, // Ajustaremos esto según la carga en Cloud Run
  },
};

const db = knex(config);

export default db;