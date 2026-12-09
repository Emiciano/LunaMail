# LunaMail Logo

Neues App-Symbol in der Richtung von AS-Cloud und AS-Management: gleiche Farben
(Creme `#F7E2B4`, Dunkel `#1E1E20`, Petrol `#568A99`, Orange `#FF914D`, Koralle `#E85E5E`),
flache Formen, abgerundetes Quadrat.

| Datei | Motiv |
| --- | --- |
| `brief-creme.svg` | Brief mit zwei Streifen-Winkeln, hell (**Standard**, auch Symbol der .exe) |
| `brief-dunkel.svg` | Brief, dunkel |
| `mond-creme.svg` | Mondsichel mit kleinem Brief („Luna“ + „Mail“), hell |
| `mond-dunkel.svg` | Mondsichel, dunkel |

![Vorschau](vorschau.png)

In der App wählbar unter **Einstellungen → Allgemein → App-Symbol** (dazu noch „Klassisch blau“,
das bisherige Symbol). Die Auswahl gilt für Fenster, Taskleiste, Infobereich, Startmenü,
Desktop-Verknüpfung und Seitenleiste.

- `png/` – 512-px-Exporte
- `generate-icons.py` – erzeugt die SVGs neu (`python3 design/generate-icons.py design`)
- App-Dateien: `electron/appicons/*.ico|png` (Fenster, Infobereich, Verknüpfungen),
  `public/appicons/*.png` (Auswahl und Seitenleiste), `src-tauri/icons/icon.ico` (Installer/.exe)
