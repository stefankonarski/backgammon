# Backgammon

[Online spielen](https://bg.rski.org/) · [English](README.md) · [Installation](#start) · [Versionshinweise](CHANGELOG.md)

Spiele im Browser gegen GNU Backgammon. Wähle eine freie Partie, ein Match auf 1, 3, 5, 7, 9, 11 oder 15 Punkte oder ein K.-o.-Turnier mit acht Teilnehmern. Der Live-Trainer und die Matchanalyse helfen dir, schwierige Entscheidungen zu üben.

[![Eröffnungswurf 6 und 4 auf dem Walnussbrett](docs/screenshots/walnut.jpg)](https://bg.rski.org/)

## Start

Du brauchst Git und Docker mit dem Compose-Plugin. Beim ersten Start lädt Docker die benötigten Pakete über das Internet und führt die Tests aus.

```sh
git clone https://github.com/stefankonarski/backgammon.git
cd backgammon
docker compose up -d --build
```

Öffne [das lokale Spiel](http://127.0.0.1:8096/). Mit `docker compose logs -f backgammon` siehst du die Protokolle. Mit `docker compose down` beendest du den Dienst.

Für den Zugriff im eigenen WLAN trägst du etwa `BACKGAMMON_BIND=192.168.1.20` in die lokale Datei `.env` ein. Ersetze die Beispieladresse durch die LAN-Adresse deines Rechners und führe `docker compose up -d` erneut aus. Öffne diese Adresse am Handy auf Port 8096. Beachte bei öffentlichem Betrieb die [Sicherheitshinweise](SECURITY.md).

## Erste Partie

Das Spiel startet bei deutscher Browsersprache auf Deutsch, sonst auf Englisch. Über **EN** und **DE** wechselst du die Sprache. Die Seite lädt neu und setzt die gespeicherte Partie fort.

Ziehe einen Stein mit der Maus oder dem Finger auf ein markiertes Ziel. Du kannst Stein und Ziel auch nacheinander antippen. Bei Pasch zeigt die Zahl am Ziel die Anzahl der Teilzüge an. Goldene Punkte zeigen einzelne Teilzüge. Ein türkisfarbenes **+** zeigt zwei Teilzüge mit demselben Stein an, sofern das Ergebnis eindeutig ist. Beim Eröffnungswurf 6 und 4 kannst du von Feld 24 auf 18, 20 oder direkt auf 14 ziehen. Bei unterschiedlichen Schlagmöglichkeiten wählst du das Zwischenfeld selbst.

Mit „Vorschau“ spielst du deinen Zug vor der Bestätigung noch einmal ab. Bei reduzierter Bewegung gehst du mit „Weiter“ schrittweise vor. Unter „Neues Spiel“ oder „?“ findest du die Einstellungen für das Tempo der Computerzüge und die optionale Automatik für eindeutige Züge. Du bestätigst weiterhin selbst und kannst jeden Schritt zurücknehmen.

Mit „Aufgabe anbieten“ siehst du vor deinem ersten Teilzug, wie viele Punkte du mit dem aktuellen Verdopplungswürfel verlieren würdest. Der Computer nimmt an, wenn du die höchste mögliche Punktzahl anbietest oder er damit das Match gewinnt. Bei Ablehnung bleibt dein Wurf erhalten.

Der Browser speichert die laufende Partie samt Teilzügen und offenen Angeboten unter `backgammon.v1` in localStorage. Zum Fortsetzen dieselbe Adresse und dasselbe Browserprofil verwenden.

Unter „Neues Spiel“ wählst du Weiß oder Schwarz für das gesamte Match oder Turnier. Mit Schwarz spielst du von oben links nach unten links, mit Weiß von oben rechts nach unten rechts. Dein Würfel liegt beim Eröffnungswurf links. Wer höher würfelt, beginnt mit beiden Zahlen. Bei Gleichstand würfelt ihr erneut.

Mit „3D“ wechselst du auch mitten im Zug oder in einer Übung zwischen der Draufsicht und dem Walnussbrett. Unter dem geneigten Brett wählst du zwischen Gentleman’s Club, Mediterran, Midnight Gold und Lederkoffer. Der Browser merkt sich Ansicht und Design lokal. Die 3D-Ansicht lädt Three.js bei Bedarf vom Spielserver. Ohne WebGL 2 zeigt der Browser das geneigte Brett mit CSS-Spielsteinen. Die Systemeinstellung für reduzierte Bewegung schaltet die 3D-Animationen ab.

| Klassisch | Mediterran |
| --- | --- |
| ![Klassisches Brett](docs/screenshots/classic.jpg) | ![Mediterranes Brett](docs/screenshots/olive.jpg) |
| **Midnight Gold** | **Lederkoffer** |
| ![Midnight Gold](docs/screenshots/gold.jpg) | ![Lederkoffer](docs/screenshots/leather.jpg) |

## Archiv und Statistik

„Verlauf & Archiv“ → „Archiv & Statistik“ zeigt die abgeschlossenen Partien. Tippe auf ein Match und dann auf eine Partie, um sie ohne Engine-Anfrage nachzuspielen. Mit **← →** wechselst du den Teilzug, mit **« »** den Wurf. Über den Schieberegler springst du zu einer beliebigen Stellung. Die automatische Wiedergabe lässt sich pausieren. Am Ende siehst du Ergebnis und Punktestand. Die Statistik zählt jede Partie, jedes beendete Match und jeden Turniersieg oder jedes Ausscheiden einmal. Freie Spiele zählen als Partien. Bei den Verdopplungen steht die Aktion jeweils bei der Person, die angeboten, angenommen oder abgelehnt hat.

Das Archiv liest ältere Partien aus `backgammon.v1.<Partie-ID>` und speichert neue Partien in IndexedDB. Alte Protokolle ohne Gegnerprofil zählen für Mika auf Mittel. Das Archiv bleibt im Browserprofil. Für Computerzüge und Analysen sendet das Spiel Stellungen an den Server. Sichere sie vor dem Löschen der Websitedaten über „Exportieren“.

„Importieren“ liest das JSON-Format `backgammon.archive` in Version 1. `games` enthält die abgeschlossenen Partien mit Ereignissen, Ergebnissen und ggf. Turnierständen. Daraus entsteht die Statistik auf jedem Gerät neu. Der Import spielt die Protokolle nach und schreibt neue IDs in einer gemeinsamen Transaktion. Laufende Partien und lokale Analyseergebnisse sind vom Transfer ausgenommen.

## Trainingsmodus

Nach jeder Punkte-Partie startet die Analyse automatisch. „Nachbesprechung“ zeigt bis zu drei eigene Fehler ab 0,5 Prozentpunkten Verlust an Matchgewinnchance. Verschiedene Themen erhalten Vorrang. „Üben“ startet die Stellung erneut, „Vergleich“ zeigt direkt die Bewertung. Trefferwürfe zählen alle 36 gleich wahrscheinlichen Würfelpaare, mit denen mindestens eine vollständige legale Zugfolge einen Stein schlagen kann.

Unter „Neues Spiel“ lässt sich der Live-Trainer für Matches und Turniere einschalten. Ab 2 Prozentpunkten Verlust hält er vor dem Ausführen an. „Zug zeigen“ blendet die Empfehlung ein. „So spielen“ führt die eigene Wahl aus. Nach fünf Sekunden ohne Antwort kannst du ohne Bewertung weiterspielen.

„Archiv & Statistik“ → „Mein Spielstil & Fortschritt“ zählt pro Entscheidung die erste Wahl und lässt erzwungene Züge aus. Endspiel umfasst Rennen und Stellungen mit allen eigenen Steinen im Heimfeld. Übrige Steinzüge zählen je nach offenem Stein in gegnerischer Zugrichtung zu Risiko oder Stellungsspiel. Ab zehn datierten Entscheidungen pro Thema vergleicht das Profil zwei gleich große aufeinanderfolgende Gruppen von jeweils bis zu 20 Entscheidungen. Die Themenübung priorisiert fällige Wiederholungen nach einem Tag bei Fehlern und sieben Tagen bei Erfolg. Übungsversuche bleiben lokal im Browser.

## Würfelglück und Positionseditor

„Würfelglück“ berechnet auf Wunsch für eine Punkte-Partie die geschätzte Gewinnchance nach dem besten Zug des tatsächlichen Wurfs und vergleicht sie mit dem Mittel aller 36 Würfe. Pasche zählen einfach, andere Zahlenpaare doppelt. Beim Eröffnungswurf zählen alle 30 Würfe ohne Gleichstand, einschließlich der Würfe, bei denen die Gegenseite beginnt. Die Berechnung erfolgt aus Sicht der tatsächlich beginnenden Seite. Bei erzwungenem Aussetzen wechselt das Zugrecht auf unverändertem Brett.

Die Differenz mit Vorzeichen zählt bei der würfelnden Person als Glück. Der Entscheidungsverlust zeigt separat, wie viel der gewählte Zug oder die Cube-Entscheidung gekostet hat. Die Summen sind Schätzungen in Prozentpunkten und können über 100 liegen. Jeder fertig ausgewertete Wurf wird lokal gespeichert.

Öffne im Archiv den „Positionseditor“ oder wähle in der Wiedergabe oder im Brettvergleich „Stellung bearbeiten“. Mit „Ausspielen“ legst du einen Stein ins Fach. Wähle eine Farbe und tippe auf ein Feld oder die Bar, um ihn wieder einzusetzen. Stelle Zugrecht, Wurf, Matchstand, Crawford und Cube ein. Lasse beide Würfel frei, um eine Verdopplung zu prüfen. Du übst aus Sicht der Seite am Zug. Laufende Partie, Statistik und Übungsverlauf bleiben unverändert.

| Wiedergabe | Würfelglück | Positionseditor |
| --- | --- | --- |
| [![Wiedergabe](docs/screenshots/playback.jpg)](docs/screenshots/playback.jpg) | [![Wurf und Entscheidung](docs/screenshots/luck.jpg)](docs/screenshots/luck.jpg) | [![Positionseditor](docs/screenshots/editor.jpg)](docs/screenshots/editor.jpg) |

## Analyse und Übungen

Wähle im Archiv ein Punkte-Match und tippe auf „Match analysieren“. Bei laufenden Matches kannst du die abgeschlossenen Partien einzeln im Protokoll ansehen und gemeinsam analysieren. „Fehler üben“ öffnet direkt eine zufällige eigene Fehlentscheidung. In der Rangliste wählst du über „Üben“ eine bestimmte Stellung. Die Übung arbeitet auf einer Kopie und zeigt die Lösung nach deiner Antwort. Im Brettvergleich kannst du zwischen der Ausgangsstellung, dem gespielten Zug und den Alternativen wechseln.

Die blau gestrichelten Pfeile zeigen den gespielten Zug, die grünen durchgezogenen Pfeile die Empfehlung. Die Zahlen geben die Reihenfolge an. Tippe auf eine der beiden Karten und gehe mit **−** und **+** durch die Teilzüge. „Beide“ legt die Wege über die Ausgangsstellung.

| Verlust in Prozentpunkten | Bewertung |
| --- | --- |
| 0 | Optimal |
| Über 0 bis unter 0,5 | Gut |
| 0,5 bis unter 2 | Ungenau |
| 2 bis unter 5 | Fehler |
| Ab 5 | Schwerer Fehler |

Diese Grenzen dienen dem Training. Ab 0,5 Prozentpunkten zählt die Entscheidung im Fehlerprofil, ab 2 greift der Live-Trainer ein. Mit „Tiefenanalyse“ bewertest du alle legalen Steinzüge einer Stellung mit einem oder zwei Halbzügen oder eine Verdopplungsentscheidung mit drei Halbzügen. Die Ansicht zeigt die bisherige und neue Empfehlung sowie die Änderung der Gewinnchance. Die „Schnellanalyse“ bleibt separat gespeichert. Die Berechnung lässt sich abbrechen. Pro Engine-Prozess gilt ein Zeitlimit von 12 Sekunden.

Der Browser rekonstruiert für jede Entscheidung die Stellung und sendet bis zu acht Stellungen pro Anfrage an `POST /analysis`. GNU Backgammon schätzt die Matchgewinnchance für alle legalen Zugergebnisse mit 0 Halbzügen Suchtiefe und für Würfelentscheidungen mit 2 Halbzügen. Bei Angeboten gilt die für die Gegenseite günstigste Antwort. Bei Annahme oder Ablehnung wechselt die Bewertung zur Perspektive der antwortenden Person. Die Differenz zur besten Option erscheint in Prozentpunkten. Abstände unter 0,5 Prozentpunkten gelten als knapp. Das ist eine Anzeigegrenze, kein statistisches Konfidenzintervall. Im freien Spiel gibt es kein Matchziel und damit keine Matchgewinnchance.

Der Browser speichert jedes erfolgreich ausgewertete Paket in IndexedDB. Nach einem Abbruch startest du die Analyse im Archiv erneut. Stimmen Partieprotokoll, Engine-Version, Suchtiefen und Bewertungsformat mit `GET /analysis/config` überein, lädt das Spiel nur die fehlenden Bewertungen nach. Im Profil zählen nur vollständig analysierte Partien.

Der Server bearbeitet bis zu vier Engine-Anfragen gleichzeitig, darunter höchstens zwei Turniersimulationen. Spielzüge haben Vorrang. Nach drei bevorzugten Spielzügen kommt ein wartender Hintergrundauftrag zum Zug. Die Warteschlange hat 24 Plätze, vier davon sind für Spielzüge reserviert. Bei voller Warteschlange oder mehr als 2,5 Sekunden Wartezeit liefert der Server HTTP 503 mit `Retry-After`.

| Matchanalyse | Zugvergleich |
| --- | --- |
| ![Matchanalyse](docs/screenshots/analysis.jpg) | ![Zugvergleich](docs/screenshots/comparison.jpg) |

## Antwortzeiten

Nach einigen Zügen zeigt „?“ unter „Antwortzeiten“ getrennt für Steinzüge und Würfelentscheidungen den Median in Millisekunden und die Anzahl erfolgreicher Anfragen an `/decision` seit dem Laden der Seite. Die Messung umfasst Netzwerk und Verarbeitung bis zur gelesenen Antwort. Denkpausen und Animationen gehen nicht ein.

## K.-o.-Turnier

Unter „Neues Spiel“ → „K.-o.-Turnier“ wählst du die Spielstärke für deine Matches und lost sieben Computergegner aus. Viertel- und Halbfinale gehen bis 5 Punkte, das Finale bis 7. Über den Rundennamen am Spielstand öffnest du den Turnierbaum. Nach einem Matchsieg startest du dort die nächste Runde.

Der Browser speichert Auslosung, Ergebnisse und laufendes Match gemeinsam. GNU Backgammon spielt die übrigen Paarungen im Hintergrund mit 0 Halbzügen Suchtiefe für beide Seiten. Bei einer Unterbrechung wird das noch offene Computerduell mit demselben Zufallsstartwert wiederholt.

| Turnierbaum | Live-Trainer |
| --- | --- |
| ![Turnierbaum](docs/screenshots/tournament.jpg) | ![Live-Trainer](docs/screenshots/coach.jpg) |

## Engine

Der Server nutzt das Debian-Paket GNU Backgammon 1.07.001 als eigenen Prozess pro Entscheidung im Node.js-Container. Damit bleiben Stellungsbewertung, Gewichte und Ausspieldatenbanken zentral. Eine WebAssembly-Variante könnte lokal rechnen, erfordert aber einen Browser-Build, die Übertragung der Engine und Daten sowie einen Worker für die Berechnung.

Das Debian-Paket weist für die Engine GPL-3+ aus. Die Webapp überträgt nur Stellungen und Entscheidungen. Bei Weitergabe des Container-Images oder eines WebAssembly-Builds sind Lizenzhinweise und der Zugang zum zugehörigen Quellcode gemäß GPL zu berücksichtigen. [GPLv3, Abschnitte 0 und 6](https://gcc.gnu.org/onlinedocs/libstdc%2B%2B/manual/appendix_gpl.html)

`POST /decision` erwartet JSON mit `board` (Felder 1–24, Bar des Computers auf 0, eigene Bar auf 25, eigene Steine positiv), `turn` (1 oder −1), `dice`, `target`, `score`, `cube`, `owner` und `crawford`. Bei einem Angebot bleibt der Anbieter am Zug. Ohne Wurf liefert die API `double` und `take` aus derselben Würfelanalyse mit zwei Halbzügen Suchtiefe. Mit zwei Würfeln liefert sie `steps` als Zugfolge aus `from`, `to` und `die`. Das Regelmodul prüft die komplette Folge.

## Computergegner

Unter „Neues Spiel“ werden Charakter und Stärke für das gesamte Match gewählt. Die API erhält die Auswahl im optionalen Feld `opponent` mit `style` und `strength`. Ältere Spielstände und Anfragen verwenden Mika auf Mittel.

- Mika (`balanced`) spielt die erste Empfehlung von GNU Backgammon.
- Juna (`aggressive`) bevorzugt Treffer und danach die höhere Gammon-Chance.
- Theo (`defensive`) minimiert einzelne Steine und bevorzugt bei Gleichstand mehr besetzte Punkte mit mindestens zwei eigenen Steinen im gegnerischen Heimfeld.

Juna und Theo vergleichen bis zu acht Vorschläge mit höchstens 0,035 Equity Abstand zur besten Bewertung. Die Spielstärken Leicht (`easy`), Mittel (`medium`) und Stark (`hard`) verwenden für Steinzüge 0, 1 und 2 Halbzüge Suchtiefe. Leicht verwendet zusätzlich die deterministische Bewertungsstreuung von GNU Backgammon mit 0,01 Standardabweichung. Alle Profile verwenden dieselben Spielregeln, Würfel und Verdopplungsanalysen.

## Lizenz und Mitarbeit

Backgammon steht unter der [GNU General Public License, Version 3 oder höher](LICENSE). Weitere Informationen findest du unter [Drittanbieter](THIRD_PARTY.md), [Mitarbeit](CONTRIBUTING.md) und [Sicherheit](SECURITY.md).
