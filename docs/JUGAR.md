# Cómo jugar

Abrí [https://matiasportugau-ui.github.io/pura-game/](https://matiasportugau-ui.github.io/pura-game/).

La primera vez la página tiene que cargar con red. El service worker guarda la partida después de esa visita.

## Empezar

En el inicio hay dos botones:

- **Jugar en carriles.** El personaje salta de un carril a otro.
- **Jugar libre.** El personaje se mueve en horizontal. La comida sigue cayendo en tres carriles. Lo mismo hace `?look=open`.

Si el tutorial todavía no se completó, el juego abre el tutorial antes de la cuenta regresiva. **Empezar partida** guarda que ya lo viste y arranca la ronda.

## La ronda

Dura 90 segundos de tiempo activo. El HUD muestra Puntos, Aura, Tiempo, Tramo y Racha. A los 10 aciertos seguidos el multiplicador pasa a ×2.

En carriles:

- Flechas o `A` / `D` cambian de carril.
- Un toque en la mitad izquierda o derecha de la cancha también cambia de carril.
- Un arrastre horizontal de unos 28 px cuenta como un paso.

En juego libre, mantener pulsada la mitad izquierda o derecha mueve al personaje.

`Espacio` o `E` activa el poder cuando está listo. `P` o `Escape` pausan y reanudan. El botón **Pausa** hace lo mismo: congela la ronda y no corta la frase que ya está sonando.

**Silenciar audio** (en la pausa o en Ajustes) corta la voz. Bajar el volumen general o el de efectos a cero también la corta.

## Después de jugar

El resultado queda en este navegador. No se envía a un servidor. El ranking de la pantalla es local.

`?qa=1` muestra botones para disparar los eventos de demostración. No cambia las reglas de una partida normal si no los usás.
