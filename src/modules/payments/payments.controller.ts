import { Request, Response } from 'express';
import { CreatePaymentSchema } from './dtos/payment.schema';
import { paymentService } from './services/payment.service'; 

export const processPaymentController = async (req: Request, res: Response) => {
  // 1. VALIDACIÓN
  const validation = CreatePaymentSchema.safeParse(req.body);

  if (!validation.success) {
    // Si falla, devolvemos 400 Bad Request con el detalle exacto
    return res.status(400).json({
      error: 'Validation Error',
      details: validation.error.format()
    });
  }

  // 2. Si pasa, TypeScript ya sabe que 'data' tiene el tipo correcto
  const paymentData = validation.data;

  try {
    // TO DO
    /*

       LLAMAR A LA BDD PARA TRAERSE LOS DATOS DEL COMERCIO
       Y PASARLOS AL SERVICE PARA QUE LOS USE EN LA LLAMADA AL BANCO

    */

    // 2. Ejecución Lógica de Negocio
    const result = await paymentService.process(paymentData);

    // TO DO
    /*

       LLAMAR A LA BDD PARA REGISTRAR LA RESPUESTA? O LOGS? 

    */
    
    // 3. Respuesta Exitosa (200 OK)
    return res.status(200).json(result);

  } catch (error: any) {
    // Manejo de errores controlados (Los que lanzamos desde el Adapter/Service)
    console.error('❌ Payment Controller Error:', error.message);
    
    // Si el error viene con un rawResponse (del banco), lo podemos devolver si es útil
    const errorData = error.rawResponse || {};
    
    // Decidir código HTTP: Si es error de negocio (saldo insuficiente) 402/400, si es crash 500
    const statusCode = error.message.includes('Fondos') ? 402 : 400;

    return res.status(statusCode).json({
      success: false,
      error: error.message || 'Error procesando el pago',
      ...errorData
    });
  }
};