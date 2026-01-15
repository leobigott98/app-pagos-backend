import request from 'supertest';
import app from '../../app'; // Asegúrate de exportar 'app' en app.ts pero NO hacer app.listen() ahí
import { authService } from './auth.service';

// Mockeamos el servicio para no llamar al Auth Server real cada vez que corremos tests
jest.mock('./auth.service');

describe('Auth Module', () => {
  
  // Limpiamos mocks antes de cada test
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /auth/login', () => {
    
    it('should return 200 and tokens when credentials are valid', async () => {
      // 1. Simulamos que el servicio responde bien
      (authService.loginProxy as jest.Mock).mockResolvedValue({
        access_token: 'fake-jwt-token',
        refresh_token: 'fake-refresh-token',
        expires_in: 3600,
        token_type: 'Bearer'
      });

      // 2. Hacemos la petición real a la API
      const response = await request(app)
        .post('/auth/login')
        .send({
          username: 'admin',
          password: 'securePassword123'
        });

      // 3. Validamos
      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('access_token', 'fake-jwt-token');
    });

    it('should return 401 when service fails', async () => {
      // 1. Simulamos error del Auth Server
      (authService.loginProxy as jest.Mock).mockRejectedValue({
        status: 401,
        message: 'Invalid credentials'
      });

      const response = await request(app)
        .post('/auth/login')
        .send({
          username: 'admin',
          password: 'wrongPassword'
        });

      expect(response.status).toBe(401);
      expect(response.body).toHaveProperty('error', 'Invalid credentials');
    });

    it('should validate input types (Zod)', async () => {
      const response = await request(app)
        .post('/auth/login')
        .send({
          username: 'ad' // Muy corto
          // falta password
        });

      expect(response.status).toBe(400); // Bad Request
    });

  });
});