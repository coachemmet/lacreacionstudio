# Operación del Fútbol Fest

## Ensayo

Sirve este repositorio desde un servidor HTTP local y abre `futbol-fest-produccion.html?demo=1`.
El ensayo se guarda en el navegador. Usa las pestañas que abre el panel para ver las salidas con esos mismos datos. La fuente de navegador de OBS tiene almacenamiento aparte y debe usar la base compartida para una prueba integral. Para borrar el ensayo, elimina la clave `futbol-fest-ensayo-v1` del almacenamiento local.

## Activación en lacreacionstudio.com

1. Habilita la Data API en un proyecto de Supabase y ejecuta una vez `sql/futbol-fest.sql` desde el editor SQL.
2. Crea cada operador en Authentication con correo confirmado y contraseña. Con el UUID de la cuenta, ejecuta en el editor SQL:

   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
     || '{"futbol_fest_operator":true}'::jsonb
   where id = 'UUID_DEL_OPERADOR'::uuid;
   ```

3. Coloca la URL del proyecto y la clave **publishable** en `assets/futbol-fest-config.js`. Las claves secretas y contraseñas se administran fuera del repositorio.
4. Publica los cambios en GitHub Pages y prueba una cuenta operadora y una ventana privada antes del evento.
5. Desde el panel de producción copia cada enlace al campo URL de una fuente **Navegador** de OBS. Prueba las salidas en el equipo de transmisión.

## Durante el torneo

- Crea los equipos y asigna nombre de transmisión y dorsal a sus jugadores. Para cada encuentro crea un partido y selecciona **Poner partido al aire**.
- Selecciona cinco jugadores distintos incluyendo al arquero. Ajusta sus posiciones arrastrando cada jugador o usando las flechas del teclado. **Publicar alineación** pone ese partido y el equipo elegido en la salida general. OBS también tiene enlaces fijos para local y visitante.
- **Guardar marcador** cambia el gráfico del partido al aire. **Confirmar resultado final** actualiza las vistas de resultados y clasificación. El cálculo inicial usa una sola clasificación, con 3 puntos por victoria, 1 por empate y desempate por diferencia de goles y goles a favor.
- Pega el enlace de la transmisión y activa **EN VIVO** al comenzar. Desactívalo al terminar. El botón aparece en la portada y en la página del torneo.
- Las vistas de OBS consultan cambios cada tres segundos. La portada y la página del evento los consultan cada diez segundos. La base publica nombres y dorsales de alineaciones confirmadas. Las plantillas completas están disponibles para operadores.
