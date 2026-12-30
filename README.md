# Vibe

A simple vibration meter for your phone. Lay it on a washing machine, a table or a train seat and see how strongly and how fast it shakes. Works offline, no account. English and Italian.

**Open it:** https://rb-gith.github.io/vibe/ → in Chrome, ⋮ → Install app.

## How it works

- Tap **Start**, lay the phone flat and take your hands off. It waits 2 seconds, so your tap isn't measured.
- See the strength in words (Still, Light, Moderate, Strong) and in m/s², with a graph of the last 3 seconds.
- **Rhythm** is how many times per second it shakes, also shown as turns per minute from 3 per second.
- Tap **Stop**: the average of the whole measurement stays on screen. The last second is left out, because the tap shakes the phone.
- **Save picture** keeps the graph and the numbers as an image, if you want.

## About the numbers

- Approximate values: good for comparing with the same phone in the same spot. Not for official measurements, or where safety depends on it.
- The words are a rough guide: Still under 0.05 m/s², Light under 0.3, Moderate under 1, Strong from 1.
- Browsers give about 60 readings per second, so it can't follow shaking faster than about 27 times per second.
- Some machines shake more than once per turn: then the turns per minute are too high.

## Privacy

Nothing is sent. Only the language is stored on the phone (`vibe-settings`), and a picture only if you save one. The sensors are off when you stop or leave the app.

## Files

`index.html`, `styles.css`, `lang.js` (words in EN/IT), `shake.js` (strength and rhythm), `app.js`, `sw.js` (offline helper), `manifest.webmanifest`, `icons/`.

---

# Vibe (italiano)

Un semplice misuratore di vibrazioni per il telefono. Appoggialo sulla lavatrice, su un tavolo o sul sedile del treno e guarda quanto forte e quanto veloce vibra. Funziona offline, senza account.

- Tocca **Inizia**, appoggia il telefono in piano e togli le mani.
- Vedi la forza (Fermo, Leggero, Moderato, Forte), il grafico degli ultimi 3 secondi e il ritmo, anche in giri al minuto.
- Tocca **Stop**: la media di tutta la misura resta sullo schermo. **Salva immagine** la conserva, se vuoi.
- I valori sono approssimativi: vanno bene per confrontare con lo stesso telefono, non dove è in gioco la sicurezza.
- Niente viene inviato.

made by gionzana · ☕ [buy me a coffee](https://buymeacoffee.com/gionzana) — find more [apps by me](https://rb-gith.github.io/)
