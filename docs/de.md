# Garadget

Überwache und steuere deine [Garadget](https://www.garadget.com/)
Garagentor-Steuerungen aus Gladys, über die Particle-Cloud, mit der sie
verbunden sind.

> Ohne die Hardware entwickelt: Rückmeldungen willkommen. Die Integration folgt
> der Dokumentation der Particle Cloud API und dem Quellcode der
> Garadget-Firmware und wird gegen eine simulierte Particle-Cloud getestet.

## Was du bekommst

Ein Gerät pro Garadget, mit:

- **Tor**: Kontaktsensor, offen oder geschlossen (auf halbem Weg gestoppt zählt
  als offen);
- **Torzustand**: offen, geschlossen, öffnet, schließt, auf halbem Weg
  gestoppt, offline;
- Tasten **Öffnen** und **Schließen**, abgelehnt, bis du Befehle erlaubst;
- **Sensorreflexion** (%), **Dauer in diesem Zustand** (Minuten),
  **WLAN-Signal** (0 bis 5) und **Online**.

Dazu kommen ein Szenenauslöser, eine Szenenaktion und ein Dashboard-Widget
(Gladys 5.1 oder neuer).

## Konfiguration

1. Installiere die Integration: **Integrationen → Von GitHub installieren**,
   Adresse `https://github.com/guim31/gladys-garadget`.
2. Gib **entweder** ein Particle-Zugriffstoken ein (empfohlen, nötig, wenn dein
   Konto die Zwei-Faktor-Anmeldung nutzt: erstelle es mit
   `particle token create --never-expires`), **oder** die E-Mail und das Passwort deines
   Kontos der Garadget-App (die App erstellt ein Particle-Konto).
3. Optional: **Anzuzeigende Tore**, Namen oder Particle-IDs durch Kommas
   getrennt (leer: alle Garadget des Kontos). **Verbindung testen** listet sie
   auf.
4. **Aktualisierungsintervall**: standardmäßig 30 Sekunden (15 bis 3600). Jede
   Abfrage ist eine Anfrage pro Tor an die Particle-Cloud.
5. **Befehle erlauben**: standardmäßig aus. Ein Garagentor kann jemanden
   verletzen oder hereinlassen: schalte es nur ein, wenn Gladys es öffnen und
   schließen soll.
6. Füge deine Tore unter **Erkennung** zu Gladys hinzu. Nur hinzugefügte Tore
   werden gelesen.

Die Namen der Funktionen folgen der Einstellung **Sprache** (standardmäßig
Französisch) und werden beim Hinzufügen eines Tors festgelegt.

## Aktionen

- **Verbindung testen**: meldet sich an, listet die Garadget des Kontos mit
  ihrer Particle-ID und ihrem Zustand und aktualisiert den Tab Erkennung. Ein
  abgelehntes Token, ein Konto mit Zwei-Faktor-Anmeldung oder ein Konto ohne
  Garadget wird rot angezeigt.

## Szenen

- Auslöser **Garagentor zu lange offen**: löst einmal pro Öffnung aus, wenn das
  Tor seit 5, 10, 15, 30 Minuten, 1, 2 oder 4 Stunden offen (oder auf halbem
  Weg gestoppt) ist, je nach gewählter Dauer. Die Szene kann den Namen des Tors
  und die Minuten lesen. Ein Tor, das beim Start der Integration schon offen
  ist, löst die bereits vergangenen Dauern nicht aus.
- Aktion **Ein Garagentor öffnen oder schließen**: sendet den Befehl an das
  gewählte Tor. Die Aktion schlägt fehl (und die Szene läuft weiter), solange
  **Befehle erlauben** aus ist.

Der Torzustand ist auch ein normaler Gerätezustand: Szenen „Tor geschlossen“
nutzen den Kontaktsensor **Tor**.

## Dashboard

Widget **Garagentor**: der Zustand eines Tors und seit wann, seine Reflexion
und sein WLAN-Signal, und Tasten **Öffnen** / **Schließen** mit Bestätigung,
wenn Befehle erlaubt sind. Einstellungen blenden die Details oder die Tasten
aus.

## Grenzen

- Nur Cloud: die Tore werden über die Particle-Cloud gelesen, nie im lokalen
  Netz. Ohne Internet sieht Gladys nichts.
- Particle zählt die Anfragen: 10.000 pro 5 Minuten und IP-Adresse, und
  Particle rät von zu häufigen Abfragen ab. Ein Tor alle 30 Sekunden sind 2.880
  Anfragen pro Tag. Bei einer Antwort 429 wartet die Integration (so lange, wie
  Particle verlangt, sonst fünf Minuten).
- Nach 10 fehlgeschlagenen Anmeldungen sperrt Particle die IP-Adresse für 30
  Minuten: ein abgelehntes Passwort wird erst nach einer Änderung der
  Konfiguration erneut versucht.
- **Lokales MQTT**: neuere Garadget-Firmware kann auch mit einem MQTT-Broker
  sprechen (Topics `garadget/<Name>/status`, `garadget/<Name>/command`). Diese
  Integration nutzt das nicht; die MQTT-Integration von Gladys kann diese
  Topics lesen, wenn du den Broker im Garadget eingestellt hast.
- Die „Dauer in diesem Zustand“ kommt vom Garadget, das in Sekunden, dann
  Minuten, Stunden und Tagen zählt: über zwei Stunden ist sie auf die Stunde
  genau.

## Fehlerbehebung

- **Particle lehnt die Zugangsdaten ab**: prüfe das Token, oder E-Mail und
  Passwort, und speichere die Konfiguration erneut.
- **Zwei-Faktor-Anmeldung**: erstelle ein Zugriffstoken und nutze es statt des
  Passworts.
- **Ein Tor bleibt offline**: das Garadget ist nicht mit der Particle-Cloud
  verbunden (WLAN, Strom). Die App zeigt dasselbe.
- Die Logs der Integration zeigen, wann ein Tor offline geht oder zurückkommt
  und warum Particle eine Anfrage abgelehnt hat.

Nicht mit Garadget oder Particle verbunden.
