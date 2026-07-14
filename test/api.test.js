import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Los managers leen la carpeta de datos desde DATA_DIR al importarse. Se apunta a
// una carpeta temporal para que los tests no toquen los datos reales del proyecto.
const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cafe-aurora-pe5-'));
process.env.DATA_DIR = dataDir;
process.env.PORT = process.env.PORT || '8080';
process.env.NODE_ENV = process.env.NODE_ENV || 'test';

// Datos de servicios de referencia para partir cada corrida en un estado conocido
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serviciosSemilla = JSON.parse(
  await fs.readFile(path.join(__dirname, '..', 'src', 'data', 'services.json'), 'utf-8')
);

before(async () => {
  await fs.writeFile(
    path.join(dataDir, 'services.json'),
    JSON.stringify(serviciosSemilla, null, 2)
  );
  await fs.writeFile(path.join(dataDir, 'bookings.json'), '[]');
});

after(async () => {
  await fs.rm(dataDir, { recursive: true, force: true });
});

// La app se importa después de fijar DATA_DIR
const { default: app } = await import('../src/app.js');
const { default: request } = await import('supertest');

test('GET /api/services devuelve todos los servicios', async () => {
  const res = await request(app).get('/api/services');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'success');
  assert.ok(Array.isArray(res.body.payload));
  assert.ok(res.body.payload.length >= 3);
});

test('GET /api/services?category filtra por categoría', async () => {
  const res = await request(app).get('/api/services?category=Talleres');
  assert.equal(res.status, 200);
  assert.ok(res.body.payload.every((s) => s.category === 'Talleres'));
});

test('GET /api/services/:sid devuelve un servicio existente', async () => {
  const res = await request(app).get('/api/services/1');
  assert.equal(res.status, 200);
  assert.equal(res.body.payload.id, 1);
});

test('GET /api/services/:sid responde 404 si no existe', async () => {
  const res = await request(app).get('/api/services/9999');
  assert.equal(res.status, 404);
  assert.equal(res.body.status, 'error');
});

test('POST /api/services crea un servicio con id autogenerado', async () => {
  const nuevo = {
    name: 'Cata nocturna',
    description: 'Cata bajo la luna',
    duration: 75,
    price: 18000,
    category: 'Experiencias',
    available: true,
  };
  const res = await request(app).post('/api/services').send(nuevo);
  assert.equal(res.status, 201);
  assert.ok(typeof res.body.payload.id === 'number');
  assert.equal(res.body.payload.name, 'Cata nocturna');
});

test('POST /api/services responde 400 si faltan campos', async () => {
  const res = await request(app).post('/api/services').send({ name: 'x' });
  assert.equal(res.status, 400);
  assert.equal(res.body.status, 'error');
});

test('POST /api/services ignora un id enviado desde afuera', async () => {
  const res = await request(app)
    .post('/api/services')
    .send({
      id: 999,
      name: 'Servicio con id externo',
      description: 'no debería respetar el id',
      duration: 30,
      price: 5000,
      category: 'Experiencias',
      available: true,
    });
  assert.equal(res.status, 201);
  assert.notEqual(res.body.payload.id, 999);
});

test('PUT /api/services/:sid actualiza sin cambiar el id', async () => {
  const res = await request(app)
    .put('/api/services/1')
    .send({ id: 500, price: 16000 });
  assert.equal(res.status, 200);
  assert.equal(res.body.payload.id, 1);
  assert.equal(res.body.payload.price, 16000);
});

test('PUT /api/services/:sid responde 404 si no existe', async () => {
  const res = await request(app).put('/api/services/9999').send({ price: 1 });
  assert.equal(res.status, 404);
});

test('DELETE /api/services/:sid elimina un servicio', async () => {
  const creado = await request(app).post('/api/services').send({
    name: 'Temporal',
    description: 'para borrar',
    duration: 10,
    price: 1000,
    category: 'Experiencias',
    available: true,
  });
  const id = creado.body.payload.id;
  const res = await request(app).delete(`/api/services/${id}`);
  assert.equal(res.status, 200);
  const verificar = await request(app).get(`/api/services/${id}`);
  assert.equal(verificar.status, 404);
});

test('POST /api/bookings crea una reserva con services vacío', async () => {
  const res = await request(app).post('/api/bookings').send({
    clientName: 'Camila Rojas',
    clientEmail: 'camila@example.cl',
    date: '2026-08-01',
    time: '16:00',
  });
  assert.equal(res.status, 201);
  assert.deepEqual(res.body.payload.services, []);
  assert.equal(res.body.payload.status, 'pending');
});

test('POST /api/bookings responde 400 con email inválido', async () => {
  const res = await request(app).post('/api/bookings').send({
    clientName: 'Camila',
    clientEmail: 'no-es-mail',
    date: '2026-08-01',
    time: '16:00',
  });
  assert.equal(res.status, 400);
});

test('POST /api/bookings/:bid/services/:sid asocia y suma quantity', async () => {
  const reserva = await request(app).post('/api/bookings').send({
    clientName: 'Diego Soto',
    clientEmail: 'diego@example.cl',
    date: '2026-08-02',
    time: '10:00',
  });
  const bid = reserva.body.payload.id;

  await request(app).post(`/api/bookings/${bid}/services/2`);
  const segunda = await request(app).post(`/api/bookings/${bid}/services/2`);

  assert.equal(segunda.status, 200);
  const item = segunda.body.payload.services.find((s) => s.service === 2);
  assert.equal(item.quantity, 2);
});

test('POST asociar servicio inexistente responde 404', async () => {
  const reserva = await request(app).post('/api/bookings').send({
    clientName: 'Ana',
    clientEmail: 'ana@example.cl',
    date: '2026-08-03',
    time: '12:00',
  });
  const bid = reserva.body.payload.id;
  const res = await request(app).post(`/api/bookings/${bid}/services/9999`);
  assert.equal(res.status, 404);
});

test('POST asociar a reserva inexistente responde 404', async () => {
  const res = await request(app).post('/api/bookings/9999/services/2');
  assert.equal(res.status, 404);
});

// --- Cobertura adicional ---

test('GET /api/bookings/:bid devuelve una reserva existente', async () => {
  const reserva = await request(app).post('/api/bookings').send({
    clientName: 'Valentina Núñez',
    clientEmail: 'vale@example.cl',
    date: '2026-08-10',
    time: '09:30',
  });
  const bid = reserva.body.payload.id;
  const res = await request(app).get(`/api/bookings/${bid}`);
  assert.equal(res.status, 200);
  assert.equal(res.body.payload.id, bid);
  assert.equal(res.body.payload.clientName, 'Valentina Núñez');
});

test('GET /api/bookings/:bid responde 404 si no existe', async () => {
  const res = await request(app).get('/api/bookings/9999');
  assert.equal(res.status, 404);
  assert.equal(res.body.status, 'error');
});

test('DELETE /api/services/:sid responde 404 si no existe', async () => {
  const res = await request(app).delete('/api/services/9999');
  assert.equal(res.status, 404);
});

test('GET /api/services?available=true filtra por disponibilidad', async () => {
  const res = await request(app).get('/api/services?available=true');
  assert.equal(res.status, 200);
  assert.ok(res.body.payload.every((s) => s.available === true));
});

test('GET /api/services?category= (vacío) devuelve el catálogo completo', async () => {
  const res = await request(app).get('/api/services?category=');
  assert.equal(res.status, 200);
  assert.ok(res.body.payload.length >= 3);
});

test('POST /api/services descarta campos desconocidos (whitelist)', async () => {
  const res = await request(app)
    .post('/api/services')
    .send({
      name: 'Con extra',
      description: 'trae un campo secreto',
      duration: 30,
      price: 5000,
      category: 'Experiencias',
      available: true,
      secreto: 'no debería persistirse',
    });
  assert.equal(res.status, 201);
  assert.equal(res.body.payload.secreto, undefined);
});

test('POST /api/bookings ignora un status arbitrario y usa pending', async () => {
  const res = await request(app).post('/api/bookings').send({
    clientName: 'Tomás Vera',
    clientEmail: 'tomas@example.cl',
    date: '2026-08-11',
    time: '15:00',
    status: 'estado-inventado',
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.payload.status, 'pending');
});

test('POST asociar dos servicios distintos suma dos ítems', async () => {
  const reserva = await request(app).post('/api/bookings').send({
    clientName: 'Josefa Lagos',
    clientEmail: 'jose@example.cl',
    date: '2026-08-12',
    time: '17:00',
  });
  const bid = reserva.body.payload.id;
  await request(app).post(`/api/bookings/${bid}/services/1`);
  const res = await request(app).post(`/api/bookings/${bid}/services/2`);
  assert.equal(res.status, 200);
  assert.equal(res.body.payload.services.length, 2);
});

test('Body JSON mal formado responde 400', async () => {
  const res = await request(app)
    .post('/api/services')
    .set('Content-Type', 'application/json')
    .send('{ esto no es json valido ');
  assert.equal(res.status, 400);
  assert.equal(res.body.status, 'error');
});

test('Ruta inexistente responde 404', async () => {
  const res = await request(app).get('/no/existe');
  assert.equal(res.status, 404);
  assert.equal(res.body.status, 'error');
});
