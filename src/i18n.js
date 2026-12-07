// -----------------------------------------------------------------------------
// Every text the container produces, in the four languages of the Gladys
// interface. German says "du", Spanish "usted". Brand names stay as they are.
// -----------------------------------------------------------------------------

/** Feature names (frozen at the device creation in Gladys). */
export const NAMES = {
  en: {
    door: 'Door',
    state: 'Door state',
    open: 'Open',
    close: 'Close',
    reflection: 'Sensor reflection',
    time_in_state: 'Time in this state',
    signal: 'Wi-Fi signal',
    online: 'Online',
  },
  fr: {
    door: 'Porte',
    state: 'État de la porte',
    open: 'Ouvrir',
    close: 'Fermer',
    reflection: 'Réflexion du capteur',
    time_in_state: 'Durée dans cet état',
    signal: 'Signal Wi-Fi',
    online: 'En ligne',
  },
  de: {
    door: 'Tor',
    state: 'Torzustand',
    open: 'Öffnen',
    close: 'Schließen',
    reflection: 'Sensorreflexion',
    time_in_state: 'Dauer in diesem Zustand',
    signal: 'WLAN-Signal',
    online: 'Online',
  },
  es: {
    door: 'Puerta',
    state: 'Estado de la puerta',
    open: 'Abrir',
    close: 'Cerrar',
    reflection: 'Reflexión del sensor',
    time_in_state: 'Tiempo en este estado',
    signal: 'Señal Wi-Fi',
    online: 'En línea',
  },
};

/** The door states of the firmware, as shown in the `state` feature and the widget. */
export const STATES = {
  en: {
    open: 'Open',
    closed: 'Closed',
    opening: 'Opening',
    closing: 'Closing',
    stopped: 'Stopped part way',
    offline: 'Offline',
  },
  fr: {
    open: 'Ouverte',
    closed: 'Fermée',
    opening: 'En ouverture',
    closing: 'En fermeture',
    stopped: 'Arrêtée à mi-course',
    offline: 'Hors ligne',
  },
  de: {
    open: 'Offen',
    closed: 'Geschlossen',
    opening: 'Öffnet',
    closing: 'Schließt',
    stopped: 'Auf halbem Weg gestoppt',
    offline: 'Offline',
  },
  es: {
    open: 'Abierta',
    closed: 'Cerrada',
    opening: 'Abriéndose',
    closing: 'Cerrándose',
    stopped: 'Detenida a medio camino',
    offline: 'Sin conexión',
  },
};

/** Connection status of the configuration screen (whole multi-language objects). */
export const STATUS = {
  noCredentials: {
    en: 'Enter a Particle access token, or the email and password of your Garadget account.',
    fr: "Saisissez un jeton d'accès Particle, ou l'e-mail et le mot de passe de votre compte Garadget.",
    de: 'Gib ein Particle-Zugriffstoken ein, oder die E-Mail und das Passwort deines Garadget-Kontos.',
    es: 'Introduzca un token de acceso de Particle, o el correo y la contraseña de su cuenta Garadget.',
  },
  auth: {
    en: 'Particle refused the credentials: check the access token, or the email and password.',
    fr: "Particle refuse les identifiants : vérifiez le jeton d'accès, ou l'e-mail et le mot de passe.",
    de: 'Particle lehnt die Zugangsdaten ab: prüfe das Zugriffstoken, oder E-Mail und Passwort.',
    es: 'Particle rechaza las credenciales: compruebe el token de acceso, o el correo y la contraseña.',
  },
  mfa: {
    en: 'The Particle account uses two-step verification: create an access token and enter it instead.',
    fr: "Le compte Particle utilise la double authentification : créez un jeton d'accès et saisissez-le.",
    de: 'Das Particle-Konto nutzt die Zwei-Faktor-Anmeldung: erstelle ein Zugriffstoken und gib es ein.',
    es: 'La cuenta Particle usa la verificación en dos pasos: cree un token de acceso e introdúzcalo.',
  },
  rateLimited: {
    en: 'Particle limits the requests for now: the integration waits before reading again.',
    fr: "Particle limite les requêtes pour l'instant : l'intégration attend avant de relire.",
    de: 'Particle begrenzt gerade die Anfragen: die Integration wartet, bevor sie wieder liest.',
    es: 'Particle limita las solicitudes por ahora: la integración espera antes de volver a leer.',
  },
  unreachable: {
    en: 'The Particle cloud cannot be reached: check the Internet access of Gladys.',
    fr: "Le cloud Particle est injoignable : vérifiez l'accès à Internet de Gladys.",
    de: 'Die Particle-Cloud ist nicht erreichbar: prüfe den Internetzugang von Gladys.',
    es: 'No se puede acceder a la nube de Particle: compruebe el acceso a Internet de Gladys.',
  },
  noDoor: {
    en: 'Connected, but no Garadget was found on the Particle account.',
    fr: 'Connecté, mais aucun Garadget sur le compte Particle.',
    de: 'Verbunden, aber auf dem Particle-Konto wurde kein Garadget gefunden.',
    es: 'Conectado, pero no se encontró ningún Garadget en la cuenta Particle.',
  },
};

/** Messages of the actions (configuration screen, scenes, widget). */
export const MESSAGES = {
  commandsDisabled: {
    en: 'Commands are disabled: enable "Allow commands" in the configuration first.',
    fr: "Les commandes sont désactivées : activez d'abord « Autoriser les commandes » dans la configuration.",
    de: 'Befehle sind deaktiviert: aktiviere zuerst „Befehle erlauben“ in der Konfiguration.',
    es: 'Los comandos están desactivados: active primero «Permitir comandos» en la configuración.',
  },
  unknownDoor: {
    en: 'This door is unknown: search the doors again in the Discovery tab.',
    fr: "Porte inconnue : relancez la recherche dans l'onglet Découverte.",
    de: 'Unbekanntes Tor: suche im Tab Erkennung erneut.',
    es: 'Puerta desconocida: vuelva a buscar en la pestaña Descubrimiento.',
  },
  unknownCommand: {
    en: 'Unknown command: choose open or close.',
    fr: 'Commande inconnue : choisissez ouvrir ou fermer.',
    de: 'Unbekannter Befehl: wähle Öffnen oder Schließen.',
    es: 'Comando desconocido: elija abrir o cerrar.',
  },
  offline: {
    en: 'The Garadget is offline: the command was not sent.',
    fr: "Le Garadget est hors ligne : la commande n'a pas été envoyée.",
    de: 'Das Garadget ist offline: der Befehl wurde nicht gesendet.',
    es: 'El Garadget está sin conexión: el comando no se envió.',
  },
  refused: {
    en: 'The Garadget refused the command.',
    fr: 'Le Garadget a refusé la commande.',
    de: 'Das Garadget hat den Befehl abgelehnt.',
    es: 'El Garadget rechazó el comando.',
  },
  failed: {
    en: 'The Particle cloud did not deliver the command: try again later.',
    fr: "Le cloud Particle n'a pas transmis la commande : réessayez plus tard.",
    de: 'Die Particle-Cloud hat den Befehl nicht zugestellt: versuche es später erneut.',
    es: 'La nube de Particle no entregó el comando: inténtelo más tarde.',
  },
  opening: {
    en: 'Opening command sent.',
    fr: "Commande d'ouverture envoyée.",
    de: 'Öffnen-Befehl gesendet.',
    es: 'Orden de apertura enviada.',
  },
  closing: {
    en: 'Closing command sent.',
    fr: 'Commande de fermeture envoyée.',
    de: 'Schließen-Befehl gesendet.',
    es: 'Orden de cierre enviada.',
  },
};

/** Report of the "Test the connection" action: one line per door. */
export const REPORT = {
  en: { found: (n) => `${n} Garadget found:`, offline: 'offline', colon: ': ' },
  fr: { found: (n) => `${n} Garadget trouvé(s) :`, offline: 'hors ligne', colon: ' : ' },
  de: { found: (n) => `${n} Garadget gefunden:`, offline: 'offline', colon: ': ' },
  es: { found: (n) => `${n} Garadget encontrado(s):`, offline: 'sin conexión', colon: ': ' },
};

/** Widget texts. */
export const WIDGET_TEXT = {
  en: {
    state: 'State',
    since: 'Since',
    reflection: 'Reflection',
    signal: 'Wi-Fi signal',
    open: 'Open',
    close: 'Close',
    pick: 'Choose a Garadget in the widget settings.',
    noData: 'No reading yet',
  },
  fr: {
    state: 'État',
    since: 'Depuis',
    reflection: 'Réflexion',
    signal: 'Signal Wi-Fi',
    open: 'Ouvrir',
    close: 'Fermer',
    pick: 'Choisissez un Garadget dans les réglages du widget.',
    noData: 'Pas encore de lecture',
  },
  de: {
    state: 'Zustand',
    since: 'Seit',
    reflection: 'Reflexion',
    signal: 'WLAN-Signal',
    open: 'Öffnen',
    close: 'Schließen',
    pick: 'Wähle ein Garadget in den Widget-Einstellungen.',
    noData: 'Noch keine Messung',
  },
  es: {
    state: 'Estado',
    since: 'Desde hace',
    reflection: 'Reflexión',
    signal: 'Señal Wi-Fi',
    open: 'Abrir',
    close: 'Cerrar',
    pick: 'Elija un Garadget en los ajustes del widget.',
    noData: 'Aún sin lectura',
  },
};

const DAY = { en: 'd', fr: 'j', de: 'T', es: 'd' };

/** `95` (minutes) -> `'1 h 35 min'`; days past 48 hours (`'3 j'` in French). */
export function formatMinutes(minutes, language = 'en') {
  if (minutes < 60) {
    return `${minutes} min`;
  }
  if (minutes < 48 * 60) {
    const rest = minutes % 60;
    return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${minutes / 60} h`;
  }
  return `${Math.floor(minutes / 1440)} ${DAY[language] ?? DAY.en}`;
}

/** Thrown by an action that failed: Gladys shows the message in red. */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}
