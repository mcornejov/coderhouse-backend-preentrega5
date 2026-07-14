// Helpers de respuesta compartidos por los controllers, para mantener un
// formato de respuesta uniforme en toda la API:
//   éxito -> { status: 'success', payload: ... }
//   error -> { status: 'error', error: ... }

// Respuesta exitosa con un payload (200 por defecto; 201 al crear)
export function responderOk(res, payload, status = 200) {
  return res.status(status).json({ status: 'success', payload });
}

// Respuesta de error del cliente (por ejemplo 400 o 404) con un mensaje claro
export function responderError(res, status, mensaje) {
  return res.status(status).json({ status: 'error', error: mensaje });
}

// Responde un error interno sin filtrar detalles del servidor al cliente
export function responderErrorInterno(res, error) {
  console.error(error);
  return res
    .status(500)
    .json({ status: 'error', error: 'Error interno del servidor' });
}
