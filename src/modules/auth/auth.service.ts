import axios from 'axios';
import { env } from '@shared/config/env';
import { LoginDTO, AuthServerResponse } from './auth.dto';

export class AuthService {
  private readonly authClient;

  constructor() {
    // Instancia de axios pre-configurada
    this.authClient = axios.create({
      baseURL: env.AUTH_SERVER_URL,
      timeout: 5000, // Fail fast si el Auth Server está caído
      headers: { 'Content-Type': 'application/json' }
    });
  }

  /**
   * Proxy Login: Recibe credenciales del POS, las firma con CLIENT_SECRET
   * y las envía al Auth Server.
   */
  async loginProxy(credentials: LoginDTO): Promise<AuthServerResponse> {
    try {
      // Construimos el body según el estándar OAuth2 Password Grant
      const payload = {
        grant_type: 'password',
        client_id: env.AUTH_CLIENT_ID,
        client_secret: env.AUTH_CLIENT_SECRET, // Aquí está la seguridad del Proxy
        username: credentials.username,
        password: credentials.password,
        scope: 'pos_access' // O el scope que use tu Auth Server
      };

      const response = await this.authClient.post<AuthServerResponse>('/oauth/token', payload);
      
      return response.data;

    } catch (error) {
      if (axios.isAxiosError(error)) {
        const status = error.response?.status || 500;
        const message = error.response?.data?.error_description || 'Authentication failed';
        
        console.warn(`🔐 Auth Proxy Failed [${credentials.username}]: ${message}`);
        
        // Relanzamos error controlado para el controller
        throw { status, message };
      }
      throw { status: 500, message: 'Internal Auth Proxy Error' };
    }
  }
}

export const authService = new AuthService();