import path from 'path';
import { fileURLToPath } from 'url';
import JsonFileStore from './JsonFileStore.js';

// Reconstrucción de __dirname en ES Modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Archivo JSON donde se persisten las reservas
const RUTA_ARCHIVO = path.join(__dirname, '..', 'data', 'bookings.json');

// El DAO lee y escribe directamente en el archivo JSON de reservas. No conoce
// reglas de negocio: solo expone operaciones de acceso a datos.
class BookingsDao {
  #store = new JsonFileStore(RUTA_ARCHIVO);

  getById(id) {
    return this.#store.getById(id);
  }

  create(data) {
    return this.#store.create(data);
  }

  update(id, data) {
    return this.#store.update(id, data);
  }
}

export default new BookingsDao();
