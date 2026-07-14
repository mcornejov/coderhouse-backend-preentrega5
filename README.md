# Café Aurora · API de Servicios y Reservas (Turnos)

API REST construida con **Node.js + Express** (ES Modules) que gestiona dos recursos —
`services` y `bookings` — del Sistema Backend de Turnos y Reservas de Café Aurora. La
información se persiste en archivos JSON, por lo que no se pierde al reiniciar el servidor.

En esta etapa el proyecto adopta una **arquitectura en capas** completa. El comportamiento
externo de la API no cambia respecto de la entrega anterior: los mismos endpoints siguen
funcionando igual, pero el acceso a los datos queda encapsulado detrás de una capa DAO, lista
para cambiar la fuente de persistencia (por ejemplo a MongoDB) sin tocar la lógica de negocio.

## Descripción

- **services**: las experiencias reservables de Café Aurora (catas, talleres, arriendo de
  espacios). Se pueden listar, consultar, crear, actualizar y eliminar.
- **bookings**: las reservas de los clientes. Se pueden crear, consultar por id y asociarles
  servicios existentes. Cada reserva guarda solo el `id` del servicio y su `quantity`.

## Arquitectura en capas

El flujo de una petición atraviesa cinco capas con responsabilidades bien definidas:

```
router → controller → service → repository → DAO → archivo JSON
```

| Capa           | Responsabilidad                                                              |
|----------------|------------------------------------------------------------------------------|
| **Router**     | Define los endpoints y los conecta con su controller.                        |
| **Controller** | Lee `req`, llama al service y responde con `res`. No tiene reglas de negocio. |
| **Service**    | Concentra las reglas de negocio. No conoce `req`/`res` ni la persistencia.    |
| **Repository** | Ofrece métodos de acceso a datos y desacopla al service de la fuente.         |
| **DAO**        | Lee y escribe directamente en el archivo JSON. Sin reglas de negocio.         |

Decisiones de diseño:

- La **generación del id** y la **escritura atómica y serializada** viven en el DAO
  (`JsonFileStore`), porque son detalles de cómo se persisten los datos.
- La **validación**, la **lista blanca de campos** y la regla de **incrementar `quantity`**
  cuando se repite un servicio en una reserva viven en la capa **service**, porque son reglas
  de negocio.
- El **repository** desacopla al service del DAO: mañana se puede reemplazar el DAO por uno de
  MongoDB sin tocar services ni controllers.

## Requisitos

- Node.js 18 o superior.

## Instalación

```bash
git clone https://github.com/mcornejov/coderhouse-backend-preentrega5.git
cd coderhouse-backend-preentrega5
pnpm install
```

## Variables de entorno

Crea un archivo `.env` en la raíz tomando como referencia `.env.example` (`cp .env.example .env`):

```bash
PORT=8080
NODE_ENV=development
```

| Variable   | Descripción                        | Ejemplo       |
|------------|------------------------------------|---------------|
| `PORT`     | Puerto en el que escucha el server | `8080`        |
| `NODE_ENV` | Entorno de ejecución               | `development` |
| `DATA_DIR` | Carpeta de datos (opcional; por defecto `src/data`). Útil para aislar los tests. | `src/data` |

`PORT` y `NODE_ENV` son obligatorias: si falta alguna, la app no inicia y avisa con un
mensaje claro (patrón Fail-Fast). El `.env` **no** se sube al repositorio.

## Ejecución

```bash
pnpm start       # levanta el servidor (src/server.js)
pnpm dev         # levanta con recarga automática (node --watch)
```

El servidor queda escuchando en `http://localhost:8080`.

## Endpoints

### Recurso `services` — base `/api/services`

| Método   | Ruta                 | Descripción                                         | Códigos       |
|----------|----------------------|-----------------------------------------------------|---------------|
| `GET`    | `/api/services`      | Lista todos los servicios. Filtros por query params.| `200`         |
| `GET`    | `/api/services/:sid` | Devuelve un servicio por id.                        | `200` / `404` |
| `POST`   | `/api/services`      | Crea un servicio (id autogenerado).                 | `201` / `400` |
| `PUT`    | `/api/services/:sid` | Actualiza un servicio. No permite modificar el id.  | `200` / `404` / `400` |
| `DELETE` | `/api/services/:sid` | Elimina un servicio.                                | `200` / `404` |

Filtros de `GET /api/services`: `?category=Talleres` y `?available=true`.

### Recurso `bookings` — base `/api/bookings`

| Método | Ruta                                | Descripción                                            | Códigos       |
|--------|-------------------------------------|--------------------------------------------------------|---------------|
| `POST` | `/api/bookings`                     | Crea una reserva (puede iniciar con `services` vacío). | `201` / `400` |
| `GET`  | `/api/bookings/:bid`                | Devuelve una reserva por id.                           | `200` / `404` |
| `POST` | `/api/bookings/:bid/services/:sid`  | Asocia un servicio existente a la reserva.             | `200` / `404` |

Las respuestas siguen el formato `{ "status": "success" | "error", "payload" | "error": ... }`.

## Recursos

### `service`

```json
{
  "id": 1,
  "name": "Cata de café de especialidad",
  "description": "Degustación guiada de cinco orígenes.",
  "duration": 60,
  "price": 15000,
  "category": "Experiencias",
  "available": true
}
```

### `booking`

```json
{
  "id": 1,
  "clientName": "Camila Rojas",
  "clientEmail": "camila@example.cl",
  "date": "2026-08-01",
  "time": "16:00",
  "status": "pending",
  "services": [
    { "service": 2, "quantity": 1 }
  ]
}
```

**Relación con `services`:** la reserva guarda únicamente el `id` del servicio y su
`quantity`, no el objeto completo. Si se agrega el mismo servicio otra vez, se incrementa
`quantity` en lugar de duplicarlo.

## Cómo probar la API

Con el servidor corriendo (`pnpm start`), en otra terminal:

```bash
# Crear una reserva (services vacío)
curl -X POST http://localhost:8080/api/bookings \
  -H "Content-Type: application/json" \
  -d '{"clientName":"Camila Rojas","clientEmail":"camila@example.cl","date":"2026-08-01","time":"16:00"}'

# Asociar el servicio 2 a la reserva 1 (repetir incrementa quantity)
curl -X POST http://localhost:8080/api/bookings/1/services/2

# Consultar la reserva
curl http://localhost:8080/api/bookings/1
```

## Pruebas automatizadas

El proyecto incluye una suite de tests de integración sobre los endpoints, escrita con el
runner nativo de Node (`node:test`) y **supertest**, que cubre casos de éxito y de error de
cada ruta (200/201/400/404, filtros, id autogenerado, inmutabilidad del id, `quantity`, etc.).

```bash
pnpm test
```

Los tests corren sobre una carpeta de datos temporal (variable `DATA_DIR`, leída por la capa
DAO), por lo que **no modifican** los archivos JSON del proyecto.

## Estructura del proyecto

```
src/
  config/
    env.config.js               # Carga y valida variables de entorno (Fail-Fast)
  controllers/
    services.controller.js      # Recibe la request, llama al service y responde
    bookings.controller.js
  services/
    services.service.js         # Reglas de negocio de servicios
    bookings.service.js         # Reglas de negocio de reservas (incrementa quantity)
  repositories/
    services.repository.js      # Acceso a datos desacoplado de la fuente
    bookings.repository.js
  dao/
    JsonFileStore.js            # Almacenamiento JSON: lectura, escritura atómica y serializada
    services.dao.js             # DAO del recurso services
    bookings.dao.js             # DAO del recurso bookings
  routes/
    services.router.js          # Endpoints del recurso services (sin lógica)
    bookings.router.js
  utils/
    errors.util.js              # ValidationError (400) y NotFoundError (404)
    responses.util.js           # Helpers de respuesta compartidos
  data/
    services.json               # Persistencia de servicios
    bookings.json               # Persistencia de reservas
  app.js                        # Configuración de Express (middlewares + routers)
  server.js                     # Punto de entrada: levanta el servidor
.env.example
.gitignore
package.json
README.md
```
