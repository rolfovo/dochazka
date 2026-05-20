# Docházka

Jednoduchá webová evidence docházky se serverovým uložením do souboru a měsíčním reportem pro klienta.

## Spuštění

```powershell
npm start
```

Potom otevři `http://localhost:3000`.

## Použití

- V zobrazení `Týden` nebo `Den` táhni myší v kalendáři přes čas, který chceš zapsat.
- Po puštění myši se otevře dialog, kde lze upravit datum, čas, projekt a krátký popis práce.
- Záznamy se ukládají na server do `data/records.json`.
- Tlačítko `CSV` vyexportuje všechny uložené záznamy do souboru.
- Tlačítko `PDF report` otevře měsíční report pro klienta Slavia pojišťovna a.s.; v prohlížeči zvol `Uložit jako PDF`.

## Nasazení na doménu

Aplikace potřebuje hosting s Node.js. Server poslouchá na portu z proměnné `PORT`, nebo na `3000`.
