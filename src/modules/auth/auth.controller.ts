import { Request, Response } from 'express';
import { LoginSchema } from './auth.dto';
import { authService } from './auth.service';

export const loginController = async (req: Request, res: Response) => {
  // 1. Validación de entrada (Zod)
  const validation = LoginSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({ 
      error: 'Invalid input', 
      details: validation.error.format() 
    });
  }

  try {
    // 2. Llamada al servicio
    const tokens = await authService.loginProxy(validation.data);
    
    // 3. Respuesta exitosa al POS
    return res.json(tokens);

  } catch (err: any) {
    // Manejo de errores que vienen del servicio
    const status = err.status || 500;
    return res.status(status).json({ error: err.message });
  }
};