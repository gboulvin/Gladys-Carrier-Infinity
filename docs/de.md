# Carrier Infinity

Steuern Sie Ihre **Carrier-Infinity**-, **Bryant-Evolution**- und anderen
Thermostate des Carrier-Cloud-Kontos „Infinity / Côr“ mit Gladys:
Temperaturen, Sollwerte, Systemmodus, Voreinstellungen, Lüfter, Urlaubsmodus
und die verbleibende Filterlebensdauer.

Die Integration kommuniziert mit der **Carrier-Cloud** (dem Dienst hinter den
mobilen Apps von Carrier und Bryant): Sie benötigt eine Internetverbindung
und Ihr Carrier-Konto. Carrier vertreibt diese Systeme in den **USA und
Kanada**; sie haben keine lokale API.

## Voraussetzungen

- Ihr Thermostat (zum Beispiel das SYSTXCCWIC01-B) funktioniert in der
  mobilen App von Carrier oder Bryant.
- Sie kennen E-Mail-Adresse und Passwort dieses Kontos. Ein eigenes, aus der
  App geteiltes Konto funktioniert ebenfalls.
- Gladys 5.3 oder neuer.

## Konfiguration

1. Öffnen Sie den Reiter **Konfiguration** der Integration.
2. Geben Sie **E-Mail-Adresse** und **Passwort** Ihres Carrier-Kontos ein.
3. Passen Sie bei Bedarf an:
   - **Aktualisierungsintervall** — wie oft die Carrier-Cloud gelesen wird
     (standardmäßig 2 Minuten, mindestens 1 Minute). Eine einzige Anfrage
     liest das ganze Konto.
   - **Änderungen aus Gladys** — ein in Gladys geänderter Sollwert oder eine
     Voreinstellung hält die Zone **bis Sie den Zeitplan fortsetzen**
     (Standard) oder **bis zur nächsten Aktivität des Zeitplans**, wie das
     Thermostat.
   - **Filter-Warnschwelle** — verbleibende Filterlebensdauer (%), unter der
     der Szenenauslöser _Filter fast verbraucht_ auslöst (standardmäßig 10 %).
4. Speichern Sie und klicken Sie auf **Carrier-Verbindung testen**: Die
   Anzahl der gefundenen Systeme und Zonen wird angezeigt.
5. Öffnen Sie den Reiter **Erkennung** und fügen Sie die Geräte hinzu.

## Geräte

Für jedes Carrier-System erhalten Sie:

- ein **System**-Gerät: Außentemperatur, verbleibende Filterlebensdauer (und
  die des Befeuchterpads und der UV-Lampe, falls vorhanden) sowie den
  **Urlaubs**-Schalter;
- ein **Zonen**-Gerät pro aktiver Zone, als Thermostat dargestellt:
  - Temperatur und Luftfeuchtigkeit der Zone;
  - **Heiz-** und **Kühlsollwert** — eine Änderung schreibt die Aktivität
    _Manuell_ und hält die Zone darauf, wie das Thermostat selbst. Der
    Kühlsollwert bleibt über dem Heizsollwert;
  - **Systemmodus** (aus, heizen, kühlen, auto) — systemweit: Er ändert
    alle Zonen. Der Modus „nur Lüfter“ wird als aus gelesen;
  - **Betriebszustand** — ruhend, heizt oder kühlt gerade;
  - **Voreinstellung** — _Zeitplan_ (dem Zeitplan folgen), _Zuhause_,
    _Abwesend_ oder _Schlafen_. Das Halten auf _Aufwachen_ und _Manuell_ hat
    keine Entsprechung in Gladys: Das Widget zeigt es an;
  - **Lüfterstufe** — auto, niedrig, mittel oder hoch, für die aktuelle
    Aktivität.

Die Sollwerte sind in der Einheit Ihres Thermostats (°F oder °C).

## Aktionen

- **Carrier-Verbindung testen** — liest das Konto und zeigt, was gefunden
  wurde, oder warum die Verbindung fehlschlug.
- **Zeitplan aller Zonen fortsetzen** — hebt jedes Halten auf.

## Szenen

Die Integration fügt dem Szeneneditor eigene Karten hinzu, in der Kategorie
**Integrationen**.

Auslöser:

- **Zone beginnt oder beendet Heizen/Kühlen** — optional nach Zone und
  neuem Zustand (heizt, kühlt, ruhend) gefiltert. Variablen: `state`, `zone`,
  `temperature`.
- **Carrier-System geht offline oder online** — das Thermostat hat die
  Verbindung zur Carrier-Cloud verloren oder wiederhergestellt. Variablen:
  `status`, `system`.
- **Filter fast verbraucht** — die verbleibende Filterlebensdauer ist unter
  die Schwelle der Konfiguration gefallen. Variablen: `remaining`, `system`.

Aktionen:

- **Aktivität einer Zone festlegen** — Zuhause, Abwesend, Schlafen,
  Aufwachen oder Manuell halten, oder den Zeitplan fortsetzen.
- **Sollwerte einer Zone einstellen** — Heiz- und/oder Kühlsollwert, dann
  Halten auf Manuell. Gibt die tatsächlich angewendeten Sollwerte zurück.
- **Lüfter einer Zone einstellen** — auto, niedrig, mittel, hoch.
- **Systemmodus einstellen** — aus, heizen, kühlen, auto oder nur Lüfter.
- **Urlaub ein- oder ausschalten** — mit den im Thermostat gespeicherten
  Daten und Sollwerten.
- **Alle Zeitpläne fortsetzen** — gibt die Anzahl der fortgesetzten Zonen
  zurück.

Jede Aktion gibt `applied` zurück: falsch, wenn das gewählte Gerät nicht
passt (ein System, wo eine Zone erwartet wird, ein aus dem Konto entferntes
Gerät).

## Dashboard

- **Carrier-Übersicht** — Live-Temperaturen der ersten Zonen und außen,
  Verbindung, Modus, Urlaub, Filterlebensdauer und was jede Zone tut, mit
  den Schaltflächen **Aktualisieren** und **Zeitpläne fortsetzen**.
- **Carrier-Zone** — wählen Sie eine Zone in den Widget-Einstellungen:
  Live-Temperatur und -Feuchtigkeit, Sollwerte, Aktivität, Anlage, Modus,
  Lüfter und die Schaltflächen **Zuhause**, **Abwesend**, **Schlafen** und
  **Zeitplan**.

## Einschränkungen

- Nur Cloud: Ist die Carrier-Cloud oder Ihre Internetverbindung gestört,
  kann Gladys das Thermostat weder lesen noch steuern.
- Änderungen laufen über die Carrier-Cloud und erreichen das Thermostat nach
  einigen Sekunden; die Integration liest das Konto 20 Sekunden nach einem
  Befehl erneut.
- Die Energieberichte und der Wochenplan-Editor der Carrier-App sind in
  Gladys nicht verfügbar.
- Die Carrier-API ist nicht öffentlich: Carrier kann sie ohne Vorankündigung
  ändern.

## Fehlerbehebung

- **„Carrier hat E-Mail oder Passwort abgelehnt“** — prüfen Sie sie in der
  Carrier-App, dann in der Konfiguration.
- **„Die Carrier-Cloud ist nicht erreichbar“** — vorübergehend: Die
  Integration versucht es bei jedem Aktualisierungsintervall erneut.
- Die Integration protokolliert alles, was sie tut (niemals Ihr Passwort):
  Lesen Sie die Protokolle der Integration in Gladys, mit `LOG_LEVEL=debug`
  für Details.

Dank an die Projekte [ha_carrier](https://github.com/dahlb/ha_carrier) und
[carrier_api](https://github.com/dahlb/carrier_api), die das Protokoll der
Carrier-Cloud dokumentiert haben.
