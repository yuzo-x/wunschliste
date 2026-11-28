# Meine Wunschliste

Eine kleine Wunschliste zu Weihnachten.

- **Lokal (zum Eintragen):** Windows: `start.bat` doppelklicken. Mac: `start.command` doppelklicken. Alternativ `python server.py` ausführen und http://localhost:8000 öffnen. Oben rechts auf **+** drücken, um einen Wunsch einzutragen. Mit **Löschen** entfernst du ihn wieder.
- **Online (zum Anschauen):** GitHub Pages. Dort ist nur die Liste sichtbar, die „+“-Funktion ist ausgeblendet.

Die Wünsche werden in `data/wishes.json` gespeichert. Nach Änderungen die Datei committen und pushen, damit die Online-Version aktualisiert wird:

```powershell
git add data/wishes.json
git commit -m "Wunschliste aktualisiert"
git push
```
