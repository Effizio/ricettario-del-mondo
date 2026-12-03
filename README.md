# Il Ricettario del Mondo

**Autore: Davide Miocic**

Ricettario per **Windows** e **Android**: oltre 680 ricette dal mondo, schede di 175 alimenti con valori
nutrizionali, guida alla conservazione dei cibi, virus/batteri/parassiti negli alimenti, i 14 allergeni,
traduttore di ricette straniere, modalità scura, funzionamento offline e aggiornamenti automatici.

## Contenuto del repository

| Percorso | A cosa serve |
|---|---|
| `app/` | Il programma (uguale per Windows e Android) |
| `aggiornamento.json` | Nuove ricette/schede pubblicate online: PC e telefoni le scaricano all'avvio |
| `versione.json` | Ultima versione del programma Windows (per l'avviso di aggiornamento) |
| `android/` | Progetto dell'app Android |
| `.github/workflows/compila-apk.yml` | Compila da solo l'APK (GitHub) e l'AAB (Google Play) e li pubblica in **Releases** |
| `PRIVACY.md` | Informativa sulla privacy (richiesta da Google Play) |
| `Avvia Ricettario.vbs`, `CREA Ricettario.exe.bat`, `Aggiorna programma.bat` | Avvio e aggiornamento su Windows |

## Installare l'app Android
1. Dal telefono apri la pagina **Releases** di questo repository.
2. Scarica il file `Ricettario-del-Mondo-N.apk` e aprilo.
3. La prima volta Android chiede di consentire l'installazione da questa fonte: conferma.
4. Le versioni successive si installano sopra la precedente, senza perdere ricette e preferiti.

## Google Play Store

Il file `Ricettario-del-Mondo-PlayStore-N.aab` nelle Releases è la versione per Google Play: si carica in Play Console e si aggiorna dal Play Store (senza gli avvisi di aggiornamento da GitHub).

## Pubblicare una nuova versione
- Modifica i file in `app/` (o carica quelli nuovi): GitHub compila un nuovo APK in pochi minuti.
- Aggiorna `versione.json` per avvisare i PC Windows.
- Per pubblicare solo nuove ricette basta aggiornare `aggiornamento.json` (cambiando il campo `versione`).

La chiave di firma `android/app/ricettario.p12` è protetta dalla password salvata come segreto
`KEYSTORE_PASSWORD` del repository: conservala, senza di essa gli aggiornamenti dell'app non si installano.

© 2026 Davide Miocic
