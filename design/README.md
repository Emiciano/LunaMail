# LunaMail Logo

Offener Umschlag mit Brief, im Stil von macOS-Symbolen (Verläufe, Licht, weiche Schatten),
in den Farben von AS-Cloud und AS-Management: Creme, Dunkel, Petrol `#568A99`,
Orange `#FF914D`, Koralle `#E85E5E`. Die drei Farbstreifen auf dem Brief sind das AS-Merkmal.

| Datei | Variante |
| --- | --- |
| `brief-creme.svg` | hell (**Standard**, auch Symbol der .exe) |
| `brief-dunkel.svg` | dunkel |
| `brief-petrol.svg` | Petrol mit cremefarbenem Umschlag |

![Vorschau](vorschau.png)

In der App wählbar unter **Einstellungen → Allgemein → App-Symbol** (dazu „Klassisch blau“,
das bisherige Symbol). Gilt für Fenster, Taskleiste, Infobereich, Startmenü,
Desktop-Verknüpfung und Seitenleiste.

- `png/` – Exporte in 1024 und 512 px
- `generate-icons.py` – erzeugt die SVGs neu (`python3 design/generate-icons.py design`)
- App-Dateien: `electron/appicons/*.ico|png` (Fenster, Infobereich, Verknüpfungen; .ico mit 16–256 px
  einzeln gerendert), `public/appicons/*.png` (Auswahl und Seitenleiste), `src-tauri/icons/icon.ico` (Installer/.exe)
