import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '@shared/config/env';

export const validateToken = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({ error: 'No token provided' });
  }

  // Formato esperado: "Bearer <token>"
  const [type, token] = authHeader.split(' ');

  if (type !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Invalid token format. Use Bearer strategy' });
  }

  try {
    // Verificación RS256 usando la Clave Pública
    const decoded = jwt.verify(token, env.AUTH_PUBLIC_KEY, {
      algorithms: ['RS256'] // Forzamos el algoritmo por seguridad
    });

    // Inyectamos el usuario en la request
    req.user = decoded as any; 
    
    return next();
  } catch (error) {
    // Diferenciamos token expirado de token inválido
    if (error instanceof jwt.TokenExpiredError) {
      return res.status(401).json({ error: 'Token expired', code: 'TOKEN_EXPIRED' });
    }
    console.error('⚠️ Invalid Token Attempt:', error);
    return res.status(403).json({ error: 'Invalid token signature' });
  }
};