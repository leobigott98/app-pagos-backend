import { z } from 'zod';

// 1. Esquema de entrada (lo que envía el POS)
export const LoginSchema = z.object({
  username: z.string().min(3, "Usuario requerido"),
  password: z.string().min(6, "Contraseña requerida"),
  terminalId: z.string().optional(), // Útil para auditoría
});

export type LoginDTO = z.infer<typeof LoginSchema>;

// 2. Respuesta del Auth Server (Estructura estándar OAuth2)
export interface AuthServerResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  token_type: string;
}

// 3. Extender Express Request para incluir el usuario (TypeScript)
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        username: string;
        roles: string[];
        // Agrega aquí lo que traiga tu JWT
      };
    }
  }
}