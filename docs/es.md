# Garadget

Siga y controle sus controladores de puerta de garaje
[Garadget](https://www.garadget.com/) desde Gladys, a través de la nube
Particle a la que se conectan.

> Desarrollada sin el hardware: sus comentarios son bienvenidos. La integración
> sigue la documentación de la API cloud de Particle y el código del firmware
> Garadget, y se prueba contra una nube Particle simulada.

## Lo que obtiene

Un dispositivo por Garadget, con:

- **Puerta**: sensor de apertura, abierta o cerrada (detenida a medio camino
  cuenta como abierta);
- **Estado de la puerta**: abierta, cerrada, abriéndose, cerrándose, detenida a
  medio camino, sin conexión;
- botones **Abrir** y **Cerrar**, rechazados mientras usted no permita los
  comandos;
- **Reflexión del sensor** (%), **Tiempo en este estado** (minutos), **Señal
  Wi-Fi** (0 a 5) y **En línea**.

Incluye un disparador de escena, una acción de escena y un widget del panel
(Gladys 5.1 o posterior).

## Configuración

1. Instale la integración: **Integraciones → Instalar desde GitHub**, dirección
   `https://github.com/guim31/gladys-garadget`.
2. Introduzca **o bien** un token de acceso de Particle (recomendado,
   obligatorio si su cuenta usa la verificación en dos pasos: créelo con
   `particle token create --never-expires`), **o bien** el correo y la contraseña de su cuenta
   de la aplicación Garadget (la aplicación crea una cuenta Particle).
3. Opcional: **Puertas que mostrar**, nombres o identificadores Particle
   separados por comas (vacío: todos los Garadget de la cuenta). **Probar la
   conexión** los muestra.
4. **Intervalo de actualización**: 30 segundos por defecto (15 a 3600). Cada
   lectura es una solicitud por puerta a la nube Particle.
5. **Permitir comandos**: desactivado por defecto. Una puerta de garaje puede
   herir a alguien o dejarle entrar: actívelo solo si quiere que Gladys la abra
   y la cierre.
6. En **Descubrimiento**, añada sus puertas a Gladys. Solo se leen las puertas
   añadidas.

Los nombres de las funciones siguen el ajuste **Idioma** (francés por defecto)
y se fijan al añadir una puerta.

## Acciones

- **Probar la conexión**: inicia sesión, muestra los Garadget de la cuenta con
  su identificador Particle y su estado, y actualiza la pestaña
  Descubrimiento. Un token rechazado, una cuenta con verificación en dos pasos
  o una cuenta sin Garadget se muestra en rojo.

## Escenas

- Disparador **Puerta de garaje abierta demasiado tiempo**: se activa una vez
  por apertura cuando la puerta lleva abierta (o detenida a medio camino) 5,
  10, 15, 30 minutos, 1, 2 o 4 horas, la duración que usted elija. La escena
  puede leer el nombre de la puerta y los minutos. Una puerta ya abierta al
  iniciar la integración no activa las duraciones ya pasadas.
- Acción **Abrir o cerrar una puerta de garaje**: envía el comando a la puerta
  elegida. Falla (y la escena continúa) mientras **Permitir comandos** esté
  desactivado.

El estado de la puerta también es un estado de dispositivo normal: las escenas
«puerta cerrada» usan el sensor de apertura **Puerta**.

## Panel

Widget **Puerta de garaje**: el estado de una puerta y desde cuándo, su
reflexión y su señal Wi-Fi, y botones **Abrir** / **Cerrar** con confirmación
cuando los comandos están permitidos. Unos ajustes ocultan los detalles o los
botones.

## Límites

- Solo nube: las puertas se leen a través de la nube Particle, nunca en la red
  local. Sin Internet, Gladys no ve nada.
- Particle cuenta las solicitudes: 10 000 cada 5 minutos por dirección IP, y
  Particle desaconseja consultar con demasiada frecuencia. Una puerta leída
  cada 30 segundos son 2880 solicitudes al día. Ante una respuesta 429, la
  integración espera (el tiempo que pide Particle, si no cinco minutos).
- Tras 10 inicios de sesión fallidos, Particle bloquea la dirección IP 30
  minutos: una contraseña rechazada no se reintenta hasta que usted cambie la
  configuración.
- **MQTT local**: los firmwares Garadget recientes también pueden hablar con un
  broker MQTT (temas `garadget/<nombre>/status`, `garadget/<nombre>/command`).
  Esta integración no lo usa; la integración MQTT de Gladys puede leer esos
  temas si usted configuró el broker en el Garadget.
- El «tiempo en este estado» viene del Garadget, que cuenta en segundos, luego
  minutos, horas y días: a partir de dos horas, es preciso a la hora.

## Solución de problemas

- **Particle rechaza las credenciales**: compruebe el token, o el correo y la
  contraseña, y vuelva a guardar la configuración.
- **Verificación en dos pasos**: cree un token de acceso y úselo en lugar de la
  contraseña.
- **Una puerta sigue sin conexión**: el Garadget no está conectado a la nube
  Particle (Wi-Fi, alimentación). La aplicación muestra lo mismo.
- Los registros de la integración indican cuándo una puerta se desconecta o
  vuelve, y por qué Particle rechazó una solicitud.

Sin relación con Garadget ni con Particle.
