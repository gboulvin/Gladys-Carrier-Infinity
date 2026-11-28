# Carrier Infinity

Controle desde Gladys sus termostatos **Carrier Infinity**, **Bryant
Evolution** y los demás termostatos de la cuenta en la nube de Carrier
«Infinity / Côr»: temperaturas, consignas, modo del sistema, preajustes,
ventilador, modo Vacaciones y vida restante del filtro.

La integración se comunica con la **nube de Carrier** (el servicio detrás de
las aplicaciones móviles de Carrier y Bryant): necesita una conexión a
internet y su cuenta Carrier. Carrier comercializa estos sistemas en **Estados
Unidos y Canadá**; no tienen API local.

## Antes de empezar

- Su termostato (por ejemplo el SYSTXCCWIC01-B) funciona en la aplicación
  móvil de Carrier o Bryant.
- Conoce el correo y la contraseña de esa cuenta. Una cuenta dedicada,
  compartida desde la aplicación, también funciona.
- Gladys 5.3 o posterior.

## Configuración

1. Abra la pestaña **Configuración** de la integración.
2. Introduzca el **correo** y la **contraseña** de su cuenta Carrier.
3. Si lo desea, ajuste:
   - **Intervalo de actualización** — frecuencia de lectura de la nube de
     Carrier (2 minutos por defecto, 1 minuto como mínimo). Una sola petición
     lee toda la cuenta.
   - **Cambios hechos desde Gladys** — una consigna o un preajuste cambiado
     desde Gladys mantiene la zona **hasta que reanude el programa** (por
     defecto) o **hasta la próxima actividad del programa**, como el
     termostato.
   - **Umbral de alerta del filtro** — vida restante del filtro (%) por
     debajo de la cual se activa el disparador de escena _Filtro casi
     gastado_ (10 % por defecto).
4. Guarde y pulse **Probar la conexión Carrier**: se muestra el número de
   sistemas y zonas encontrados.
5. Abra la pestaña **Descubrimiento** y añada los dispositivos.

## Dispositivos

Para cada sistema Carrier obtiene:

- un dispositivo **sistema**: temperatura exterior, vida restante del filtro
  (y de la almohadilla del humidificador y de la lámpara UV si están
  instaladas), y el interruptor **Vacaciones**;
- un dispositivo **zona** por cada zona activa, mostrado como un termostato:
  - temperatura y humedad de la zona;
  - **consignas de calefacción** y **de refrigeración** — cambiar una escribe
    la actividad _Manual_ y mantiene la zona en ella, como hace el termostato.
    La consigna de refrigeración se mantiene por encima de la de calefacción;
  - **modo del sistema** (apagado, calor, frío, auto) — común a todo el
    sistema: cambia todas las zonas. El modo solo ventilador se lee como
    apagado;
  - **estado de funcionamiento** — en reposo, calentando o enfriando ahora;
  - **preajuste** — _Programa_ (seguir el programa), _En casa_, _Ausente_ o
    _Dormir_. Los mantenimientos _Despertar_ y _Manual_ no tienen equivalente
    en Gladys: el widget los muestra;
  - **velocidad del ventilador** — auto, baja, media o alta, para la
    actividad actual.

Las consignas están en la unidad de su termostato (°F o °C).

## Acciones

- **Probar la conexión Carrier** — lee la cuenta y muestra lo encontrado, o
  por qué falló la conexión.
- **Reanudar el programa de todas las zonas** — anula todos los
  mantenimientos.

## Escenas

La integración añade sus propias tarjetas al editor de escenas, en la
categoría **Integraciones**.

Disparadores:

- **Una zona empieza o deja de calentar/enfriar** — filtrable por zona y por
  el nuevo estado (calentando, enfriando, en reposo). Variables: `state`,
  `zone`, `temperature`.
- **El sistema Carrier se desconecta o se reconecta** — el termostato perdió
  o recuperó su conexión con la nube de Carrier. Variables: `status`,
  `system`.
- **Filtro casi gastado** — la vida restante del filtro bajó del umbral de la
  configuración. Variables: `remaining`, `system`.

Acciones:

- **Cambiar la actividad de una zona** — mantener En casa, Ausente, Dormir,
  Despertar o Manual, o reanudar el programa.
- **Ajustar las consignas de una zona** — consigna de calefacción y/o
  refrigeración, y luego mantenimiento Manual. Devuelve las consignas
  realmente aplicadas.
- **Ajustar el ventilador de una zona** — auto, baja, media, alta.
- **Cambiar el modo del sistema** — apagado, calor, frío, auto o solo
  ventilador.
- **Activar o desactivar Vacaciones** — con las fechas y consignas guardadas
  en el termostato.
- **Reanudar todos los programas** — devuelve el número de zonas reanudadas.

Cada acción devuelve `applied`: falso cuando el dispositivo elegido no
corresponde (un sistema donde se espera una zona, un dispositivo retirado de
la cuenta).

## Panel

- **Resumen Carrier** — temperaturas en directo de las primeras zonas y del
  exterior, conexión, modo, Vacaciones, vida del filtro y lo que hace cada
  zona, con los botones **Actualizar** y **Reanudar programas**.
- **Zona Carrier** — elija una zona en los ajustes del widget: temperatura y
  humedad en directo, consignas, actividad, equipo, modo, ventilador, y los
  botones **En casa**, **Ausente**, **Dormir** y **Programa**.

## Límites

- Solo nube: si la nube de Carrier o su conexión a internet fallan, Gladys no
  puede leer ni controlar el termostato.
- Los cambios pasan por la nube de Carrier y llegan al termostato en unos
  segundos; la integración vuelve a leer la cuenta 20 segundos después de un
  comando.
- Los informes de energía y el editor del programa semanal de la aplicación
  Carrier no están disponibles en Gladys.
- La API de Carrier no es pública: Carrier puede cambiarla sin previo aviso.

## Solución de problemas

- **«Carrier rechazó el correo o la contraseña»** — compruébelos en la
  aplicación Carrier y luego en la configuración.
- **«No se puede acceder a la nube de Carrier»** — temporal: la integración
  lo vuelve a intentar en cada intervalo de actualización.
- La integración registra todo lo que hace (nunca su contraseña): consulte
  los registros de la integración desde Gladys, con `LOG_LEVEL=debug` para
  más detalle.

Gracias a los proyectos [ha_carrier](https://github.com/dahlb/ha_carrier) y
[carrier_api](https://github.com/dahlb/carrier_api), que documentaron el
protocolo de la nube de Carrier.
