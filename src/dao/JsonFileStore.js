import fs from 'fs/promises';
import path from 'path';

// Almacenamiento genérico sobre un archivo JSON. Encapsula la lectura, la
// escritura atómica y la serialización de escrituras, de modo que los DAO de
// cada recurso solo tengan que indicar su archivo y trabajar con registros.
//
// No contiene reglas de negocio: se limita a leer y escribir colecciones de
// objetos con un id numérico autoincremental.
export default class JsonFileStore {
  // Cola interna para serializar las escrituras y evitar condiciones de carrera
  #cola = Promise.resolve();

  constructor(rutaArchivo) {
    this.path = rutaArchivo;
  }

  // Serializa las operaciones de escritura (dos escrituras concurrentes no se pisan)
  #enCola(operacion) {
    const resultado = this.#cola.then(() => operacion());
    // La cola sigue avanzando aunque una operación falle.
    this.#cola = resultado.then(
      () => {},
      () => {}
    );
    return resultado;
  }

  // Lee y parsea el archivo; si no existe todavía, devuelve un arreglo vacío
  async #leerArchivo() {
    try {
      const contenido = await fs.readFile(this.path, 'utf-8');
      return JSON.parse(contenido);
    } catch (error) {
      if (error.code === 'ENOENT') {
        return [];
      }
      throw error;
    }
  }

  // Guarda el arreglo de forma atómica (archivo temporal + rename), para que una
  // lectura concurrente nunca vea el archivo a medio escribir.
  async #guardarArchivo(registros) {
    await fs.mkdir(path.dirname(this.path), { recursive: true });
    const rutaTemporal = `${this.path}.tmp`;
    await fs.writeFile(rutaTemporal, JSON.stringify(registros, null, 2));
    await fs.rename(rutaTemporal, this.path);
  }

  // Devuelve todos los registros
  async getAll() {
    return await this.#leerArchivo();
  }

  // Devuelve un registro por id, o null si no existe
  async getById(id) {
    const registros = await this.#leerArchivo();
    const registro = registros.find((r) => r.id === Number(id));
    return registro ?? null;
  }

  // Crea un registro con id numérico autoincremental
  async create(data) {
    return this.#enCola(async () => {
      const registros = await this.#leerArchivo();
      const nuevoId =
        registros.length > 0 ? Math.max(...registros.map((r) => r.id)) + 1 : 1;

      const nuevo = { id: nuevoId, ...data };
      registros.push(nuevo);
      await this.#guardarArchivo(registros);

      return nuevo;
    });
  }

  // Actualiza un registro combinando sus campos con los recibidos; nunca cambia
  // el id. Devuelve el registro actualizado, o null si no existe.
  async update(id, data) {
    return this.#enCola(async () => {
      const registros = await this.#leerArchivo();
      const indice = registros.findIndex((r) => r.id === Number(id));

      if (indice === -1) {
        return null;
      }

      const { id: _idIgnorado, ...resto } = data ?? {};
      registros[indice] = { ...registros[indice], ...resto };
      await this.#guardarArchivo(registros);

      return registros[indice];
    });
  }

  // Elimina un registro por id; devuelve el eliminado o null si no existe
  async delete(id) {
    return this.#enCola(async () => {
      const registros = await this.#leerArchivo();
      const indice = registros.findIndex((r) => r.id === Number(id));

      if (indice === -1) {
        return null;
      }

      const [eliminado] = registros.splice(indice, 1);
      await this.#guardarArchivo(registros);

      return eliminado;
    });
  }
}
