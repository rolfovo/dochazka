# Docházka

Jednoduchá webová evidence docházky se serverovým uložením do souboru přes PHP a měsíčním reportem pro klienta.

## Spuštění

Stačí PHP hosting. Soubory nahraj na web a otevři `index.html`.

Pro lokální spuštění můžeš použít vestavěný PHP server:

```powershell
php -S localhost:8000
```

Potom otevři `http://localhost:8000`.

## Použití

- Po otevření aplikace se přihlaš heslem `cecky`.
- V zobrazení `Týden` nebo `Den` táhni myší v kalendáři přes čas, který chceš zapsat.
- Existující blok práce posuneš tažením za jeho vnitřek; horním nebo dolním úchytem změníš začátek nebo konec po 15 minutách.
- Při novém záznamu se po puštění myši otevře dialog, kde lze upravit datum, čas, projekt a krátký popis práce.
- Záznamy se ukládají na server přes `api/records.php` do `data/records.json`.
- Tlačítko `CSV` vyexportuje všechny uložené záznamy do souboru.
- Tlačítko `PDF report` otevře měsíční report pro klienta Slavia pojišťovna a.s.; v prohlížeči zvol `Uložit jako PDF`.

## Nasazení na PHP hosting

- Hosting musí podporovat PHP.
- Složka `data` musí být zapisovatelná pro PHP.
- Soubor `data/.htaccess` blokuje přímé stažení uložených dat na Apache hostingu.
- Serverová data chrání PHP session přihlášení; heslo je uložené jako hash v `api/auth_lib.php`.
- Node.js ani `npm install` nejsou potřeba.
