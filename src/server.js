import config from './config/env.config.js';
import app from './app.js';

app.listen(config.port, () => {
  console.log(
    `Servidor de turnos y reservas escuchando en http://localhost:${config.port} (modo ${config.nodeEnv})`
  );
});
