# PURA GAME — Mapa de Efectos Visuales e Identidad Sonora (A4)

**Versión:** 1.0 · **Alcance:** E1 (Web Audio procedural + subtítulos accesibles) → E2 (stems WAV/OGG/MP3 licenciados)  
**Regla de propiedad:** Workstream **A** es dueño de `sfx.ui.*`, `sfx.character.*`, `sfx.combo.*`, `sfx.power.*`, `sfx.aura.*` y `music.*`. Workstream **B** es dueño de las familias sonoras alimentarias `sfx.food.*` (referenciadas aquí por contrato sin duplicar lógica).

---

## 1. Principios Audiovisuales y Accesibilidad

1. **Desbloqueo tras interacción:** El `AudioContext` solo se inicializa/reanuda tras un gesto explícito del usuario (`pointerdown` o `keydown`). Nunca reproducir audio automático al abrir la app.
2. **Mezclador por canales (`CAP-09`):** Canales independientes `master` (0–1), `sfx` (0–1) y `music` (0–1), con botón de mute rápido por canal persistido en IndexedDB.
3. **Nunca audio-only:** Todo aviso sonoro con carga informativa (racha ×2, Aura baja, rescate, error educativo, Emma, Delivery) se acompaña obligatoriamente de un **subtítulo/burbuja textual visible** (`DialogueToast` con `aria-live`) y un indicador visual no cromático.
4. **Sin flashes peligrosos:** Ningún efecto visual supera `2 Hz` ni usa parpadeos de pantalla completa; con `prefers-reduced-motion: reduce`, las partículas y sacudidas se sustituyen por cambios estáticos de insignia o borde.
5. **Cero voces clonadas ni música protegida:** En E1 la síntesis procedural Web Audio y los silencios/cues están libres de derechos. Para E2 se detallan briefs para composición original o licenciada.

---

## 2. Tabla Maestra de Cues (`GameEvent` → FX + Audio)

| Evento (`GameEvent.type`) | Prioridad | Cooldown | Duración FX | Intensidad / Anclaje | `audioCueId` | Propiedad | Con `reduced-motion` | Agrupación |
|---|---|---|---|---|---|---|---|---|
| `COUNTDOWN_FINISHED` | Alta | `0 ms` | `400 ms` | Centro `270, 440` (texto `3·2·1·¡Vamos!`) | `sfx.ui.countdown_go` | A | Muestra `¡Vamos!` sin escala zoom | No se agrupa |
| `ITEM_COLLECTED` (simple/difícil) | Normal | `80 ms` | `260 ms` | Anclado al avatar `(playerX, 740)` · pop `+100/+250` + 4 chispas | `sfx.food.collect` *(B)* | B (audio) / A (FX) | Solo texto flotante estático `+N` | Agrupa visual si `<120ms` |
| `ITEM_COLLECTED` (`food.pura`) | Media-Alta | `150 ms` | `420 ms` | Anclado al avatar · anillo crema `#F8E8D8` + `+350` | `sfx.food.pura` *(B)* | B / A | Anillo estático sin rotación | No |
| `ITEM_AVOIDED_ACTIVE` | Normal | `120 ms` | `220 ms` | Anclado en carril del ítem evitado · badge `+25` | `sfx.food.avoid` *(B)* | B / A | Badge estático breve | Agrupa por carril |
| `ITEM_GLUTEN_HIT` | Alta | `200 ms` | `450 ms` | Anclado al avatar · borde alerta `#B01C18` + `ui.action.gluten` | `sfx.food.error` *(B)* | B / A | Borde `#B01C18` estático, cero vibración | Cancela combo FX |
| `STREAK_MILESTONE` (3 / 5 / 15 / 20) | Media-Alta | `600 ms` | `700 ms` | HUD `StreakBadge` + toast `streak.{n}` | `sfx.combo.milestone` | A | Badge iluminado sin salto | Agrupa en el mayor si coinciden |
| `MULTIPLIER_CHANGED` (`×2` al 10) | **Crítica** | `1000 ms` | `900 ms` | HUD `ScoreCounter` + `ui.combo.x2` + frase `streak.10` | `sfx.combo.10` | A | Pill `×2` dorado `#FFF4CC` estática | Prioriza sobre `3/5` |
| `AURA_LOW` (`Aura <= 20`) | **Crítica** | `4000 ms` | Continuo | HUD `AuraMeter` borde `#B01C18` + ícono alerta | `sfx.aura.low` | A | Borde fijo `#B01C18` sin pulso | Suprime chimes suaves |
| `AURA_RECOVERED` | Media | `1500 ms` | `500 ms` | HUD `AuraMeter` halo `#1D6B44` | `sfx.aura.recovered` | A | Cambio directo de color + texto | No |
| `POWER_PURA_READY` | Media | `0 ms` | `400 ms` | Botón `PowerPuraButton` en HUD | `sfx.power.ready` | A | Borde sólido `#F8E8D8` | No |
| `POWER_PURA_ACTIVATED` | Alta | `0 ms` | `5000 ms` | Marco cálido sutil en el borde del campo | `sfx.power.pura` | A | Marco estático sin onda | Pausa música o baja filtro LP |
| `MARTIN_TRIP` | Media | `2500 ms` | `650 ms` | Cameo margen izquierdo `(54, 200)` | `sfx.character.martin.trip` | A | Sprite `martin.trip` estático | Descarta si hay rescate activo |
| `CAROINA_WARNING` | Alta | `5000 ms` | `1400 ms` | Cameo margen derecho `(486, 204)` + toast | `sfx.character.caroina.warn` | A | Aparición por opacidad | Respeta cooldown 5s |
| `DIEGO_RESCUE_STARTED` | **Crítica** | Ronda | `1600 ms` | Banda segura `caroina.call` → `diego.throw` | `sfx.character.diego.rescue` | A | Retratos estáticos + plato especial | Interrumpe cameos menores |
| `DELIVERY_STARTED` | Alta | Ronda | `5000 ms` | Banda `y=176` `delivery-d` + badge | `sfx.character.delivery` | A | Icono estático + banner | Bloquea otros eventos especiales |
| `EMMA_MIRACLE_STARTED` | **Crítica** | Ronda | `2200 ms` | Banda segura `y=188` `emma.peek` + brillos dorados | `sfx.character.emma.miracle` | A | `emma.peek` estática con marco dorado | Bloquea otros eventos especiales |
| `VERIFICATION_OPENED` | Alta | `0 ms` | `220 ms` | Modal DOM `screen.verification` | `sfx.ui.verify_open` | A | Apertura instantánea `0ms` | Atenúa música `-6 dB` |
| `VERIFICATION_RESOLVED` | Alta | `0 ms` | `300 ms` | Feedback en modal | `sfx.ui.verify_ok` / `sfx.ui.verify_retry` | A | Cambio de estado sin animación | Restaura música |
| `ROUND_ENDED` | **Crítica** | `0 ms` | `800 ms` | Transición a `screen.results` | `sfx.ui.round_end` / `sfx.ui.new_record` | A | Transición directa | Silencia loop gameplay |
| UI Navegación (`click` / `focus`) | Baja | `50 ms` | `120 ms` | Botones DOM | `sfx.ui.tap` / `sfx.ui.confirm` | A | Sin sonido extra en hover | Cooldown estricto |

---

## 3. Dirección Musical y Brief para Producción E2

### 3.1 Estructura de Música (`music.*`)
- **`music.menu.warm` (Home / Colección / Ajustes):** 96 BPM, guitarra acústica cálida rioplatense + marimba suave en tono mayor, loop continuo de 32 compases sin fatiga auditiva.
- **`music.arcade.main` (Tramos 1–3):**
  - *Tramo 1 (0–30 s):* 116 BPM, bajo pizzicato, percusión ligera de cocina (cucharas/chasquidos suaves), melodía alegre.
  - *Tramo 2 (30–60 s):* 122 BPM, añade piano eléctrico cálido y contramelodía rítmica.
  - *Tramo 3 (60–90 s):* 128 BPM, energía arcade alta manteniendo timbre limpio que no tape los avisos `sfx.*`.
- **Modulación en Poder PURA:** Filtro pasa-bajos suave (`cutoff ~900 Hz`) durante 5 s para reforzar la sensación de cámara lenta.
- **Stingers (1–2 s):** `music.stinger.new_record` (fanfarria breve cálida), `music.stinger.emma` (arpegio celesta dorado), `music.stinger.rescue` (acorde heroico corto).

### 3.2 Implementación E1 vs E2
- **E1 (Incluido):** Sintetizador Web Audio autocontenido y determinista (`apps/web/src/audio/SoundEngine.ts` bajo propiedad de Workstream C siguiendo exactamente los IDs de esta tabla). Cero archivos MP3 pesados en el bundle inicial; presupuesto de audio externo = `0 bytes` en E1.
- **E2 (Pendiente de producción/licencia):** Entregar masters `WAV 48kHz / 24-bit` y exportaciones `OGG Vorbis` + `MP3` normalizadas a `-14 LUFS` (música) y `-10 LUFS` (SFX), con registro de licencia en `manifest-art.json` (`rightsStatus: "approved"`).
