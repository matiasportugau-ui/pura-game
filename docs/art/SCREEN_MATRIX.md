# PURA GAME — Matriz de Pantallas y Estados (A2)

**Versión:** 1.0 · **Alcance:** E1 (`P0` implementable offline) · `P1/P2` diseñadas como evolución futura **no implementada ni simulada en E1**.  
**Regla de honestidad UI:** C no debe mostrar botones muertos ni falsos logins/rankings oficiales en E1. Toda capacidad futura permanece oculta o rotulada explícitamente como local/offline o futura.

---

## 1. Resumen de Inventario (`P0` vs `P1/P2`)

| Screen ID | Nombre | Prioridad | Estado en E1 | Capa principal | Dependencias |
|---|---|---|---|---|---|
| `screen.kiosk` | Atracción del puesto | **P0** | Implementable (local/offline) | DOM + Phaser demo loop | `brand.logo`, `background.pura.main`, récord local |
| `screen.home` | Inicio y navegación | **P0** | Implementable | DOM + fondo Phaser | `i18n` (9 locales), perfil local, estado SW |
| `screen.profile` | Perfil local y avatar | **P0** | Implementable (cero género) | DOM | `avatar.01..04.idle`, IndexedDB |
| `screen.tutorial` | Tutorial interactivo | **P0** | Implementable | Phaser + DOM guía | `game-core` modo guiado, `ui.action.*` |
| `screen.play` | Cuenta regresiva y partida | **P0** | Implementable | Phaser + HUD DOM | `game-core`, `dialogue`, `manifest-art`, `manifest-food` |
| `screen.verification` | Ficha de verificación | **P0** | Implementable | Modal DOM sobre Phaser congelado | `FoodCase` (`verification`), `ui.action.*` |
| `screen.pause` | Pausa de partida | **P0** | Implementable | Modal DOM | `game-core` (`PAUSE`/`RESUME`), ajustes audio |
| `screen.results` | Resultado de ronda | **P0** | Implementable | DOM | `RunResult`, IndexedDB, Web Share / descarga |
| `screen.leaderboard` | Clasificación local | **P0** | Implementable (solo local) | DOM | IndexedDB `runs` (sin ranking oficial ficticio) |
| `screen.collection` | Colección de fichas | **P0** | Implementable | DOM | `FoodCase`, `badge.*`, `unlockedCaseIds` |
| `screen.settings` | Ajustes, idioma y offline | **P0** | Implementable | DOM | `i18n`, `SoundEngine`, SW cache status |
| `screen.auth` | Registro / Login por correo | **P1/P2** | **NO IMPLEMENTADA EN E1** | — | Backend E3, consentimiento comercial separado |
| `screen.qr_pairing` | QR dinámico de turno en local | **P1/P2** | **NO IMPLEMENTADA EN E1** | — | API `POST /kiosk/pair`, sesión de turno |
| `screen.selfie` | Captura/recorte de selfie | **P1/P2** | **NO IMPLEMENTADA EN E1** | — | Cámara WebRTC, máscara sin inferencia de género |
| `screen.pura_club` | PURA CLUB, cupones y Championship | **P1/P2** | **NO IMPLEMENTADA EN E1** | — | Backend E3/E4, validación legal y antifraude |
| `screen.social_seasons` | Retos, temporadas, coop/mando móvil, admin | **P1/P2** | **NO IMPLEMENTADA EN E1** | — | E4/E5, paquetes estacionales y sockets |

---

## 2. Especificaciones Detalladas P0

### 2.1 `screen.kiosk` — Atracción del puesto (P0)
- **Objetivo:** Atraer a quien pasa frente al puesto del local sin exponer datos de la persona anterior y ofreciendo entrada inmediata al juego o vista de QR informativo local.
- **Entradas / Salidas:** Entra al iniciar en modo puesto (`?mode=kiosk` o desde Ajustes) o tras inactividad prolongada en `screen.results`. Sale hacia `screen.home` o directo a `screen.profile`/`screen.play` con sesión limpia.
- **Wireframe (540×960):**
  ```text
  +------------------------------------------+
  | [Logo PURA]    [Idioma v]   [Sin conexión] |  y: 16..84
  |                                          |
  |     [ Demo animada: comida cayendo       |  y: 96..520
  |       y avatar recogiendo en 3 carriles ]|
  |                                          |
  |  +------------------------------------+  |  y: 536..860
  |  | Récord del puesto: 12.400 pts      |  |  (pura-glass-strong)
  |  | "Postres & Panes inclusivos"       |  |
  |  | [        JUGAR AHORA         ]     |  |  (pura-btn-wine 56px)
  |  | [QR local no escaneable / Demo]    |  |  (placeholder rotulado)
  |  +------------------------------------+  |
  |  Privacidad: sin datos de turno previo   |  y: 880..936
  +------------------------------------------+
  ```
- **Capas y Componentes:** Phaser fondo demo loop (`background.pura.main`, `avatar.01.idle`); DOM `pura-glass-strong` con `brand.logo`, selector de idioma, badge de estado offline, récord local anónimo y placeholder de QR claramente rotulado como *«QR de demostración (no escaneable en E1)»* cuando no hay URL LAN/servidor activo.
- **Claves i18n:** `kiosk.title`, `kiosk.subtitle`, `kiosk.local_record`, `kiosk.play_cta`, `kiosk.qr_placeholder_note`, `kiosk.offline_badge`.
- **Interacción:** Tocar cualquier punto de CTA / `Enter` / `Space` / Botón A de mando inicia sesión nueva limpia.
- **Estados:** `idle_demo`, `offline_ready`, `no_record_yet` («Estrená el récord local»), `loading`.
- **Accesibilidad / Motion:** `prefers-reduced-motion` reemplaza la caída demo por escena estática; contraste ≥ 4,5:1; cero datos personales previos en pantalla.
- **Criterios de aceptación:** Al resetear turno nunca muestra alias ni puntaje anterior como sesión activa; QR placeholder nunca engaña como código funcional de premios.

---

### 2.2 `screen.home` — Inicio y navegación (P0)
- **Objetivo:** Hub principal en `es-UY` por defecto con acceso claro a jugar, aprender, ver clasificación local, colección, perfil y ajustes.
- **Entradas / Salidas:** Entra desde `BOOT`, `screen.kiosk`, `screen.pause` (salir), `screen.results` (inicio). Sale hacia `screen.play`, `screen.tutorial`, `screen.profile`, `screen.leaderboard`, `screen.collection`, `screen.settings`.
- **Wireframe (540×960):**
  ```text
  +------------------------------------------+
  | [Logo PURA] [PURA GAME]    [Español v]   |  y: 16..84
  | [Estado: Listo sin conexión]             |  y: 92..128
  |                                          |
  |  +------------------------------------+  |  y: 148..420
  |  |  Postres & Panes sin gluten        |  |  Bodoni Moda >= 28px
  |  |  [Avatar actual]  Alias: Invitado  |  |  (sin género)
  |  |  [Cambiar avatar / alias]          |  |
  |  +------------------------------------+  |
  |                                          |
  |  [            JUGAR (90s)             ]  |  y: 448..512 (pura-btn-wine)
  |  [           Cómo jugar               ]  |  y: 528..580 (pura-btn-line)
  |  [ Clasificación local ] [ Colección  ]  |  y: 596..652 (2 cols >=48px)
  |  [              Ajustes               ]  |  y: 668..720
  |                                          |
  |  [Card crema #F8E8D8: Dato educativo]    |  y: 744..910 (texto #080808/#781808)
  +------------------------------------------+
  ```
- **Claves i18n:** `home.title`, `home.subtitle`, `home.play`, `home.tutorial`, `home.leaderboard`, `home.collection`, `home.settings`, `home.profile_edit`, `home.offline_ready`, `home.offline_pending`.
- **Interacción:** Touch en botones ≥ 52 px; teclado `Tab`/`Shift+Tab`, `ArrowUp/Down`, `Enter`; mando D-Pad + A.
- **Estados:** `default`, `offline_ready`, `downloading_pack` (progreso), `error_storage` (aviso si IndexedDB bloqueada, permite jugar en memoria).
- **Responsive:** En `360×640` reduce márgenes verticales manteniendo todos los botones ≥ 48 px sin scroll horizontal ni recortes. En `1440×900` se centra en columna `540 px` con márgenes neutros `#F8F8F8`.
- **Criterios de aceptación:** Español por defecto; selector con los 9 idiomas por autodenominación; cero referencias a género y uso exclusivo del término Aura (P-03).

---

### 2.3 `screen.profile` — Perfil local y selección de avatar (P0)
- **Objetivo:** Permitir elegir alias opcional y uno de los 4 avatares genéricos neutrales sin pedir ni inferir género ni datos médicos/corporales.
- **Entradas / Salidas:** Entra desde `screen.home` o primer inicio opcional. Sale hacia `screen.home` o `screen.tutorial`.
- **Wireframe:** Header con botón Volver (`>=48px`), campo de texto `Alias (opcional, máx. 16 car.)`, grilla 2×2 con `avatar.01..04.idle` en tarjetas seleccionables (`aria-checked`), botón `Guardar y volver`.
- **Claves i18n:** `profile.title`, `profile.alias_label`, `profile.alias_placeholder`, `profile.avatar_select`, `profile.save`, `profile.privacy_note` (*«Se guarda solo en este dispositivo»*).
- **Estados:** `default`, `editing`, `validation_error` (alias vacío usa «Invitado» neutral o caracteres prohibidos), `saved`.
- **Accesibilidad:** Cero campos de género, pronombres, edad o condición celíaca.

---

### 2.4 `screen.tutorial` — Tutorial interactivo (P0)
- **Objetivo:** Enseñar en entorno seguro (sin desgaste de Aura ni riesgo de derrota) los 4 pilares: moverse entre 3 carriles, **Recoger** lo apto, **Esquivar** gluten/contacto cruzado, **Verificar / dejar pasar** cuando falta información, más el uso de **Aura**, **racha ×2** y **Pausa**.
- **Entradas / Salidas:** Entra desde `screen.home` («Cómo jugar») o primera partida (omitible después de completarlo una vez). Sale hacia `screen.play` o `screen.home`.
- **Flujo en 4 pasos breves:**
  1. Movimiento entre 3 carriles (tocar izq/der o flechas/A-D).
  2. Recoger plato apto (`ui.action.safe` + suma puntos y Aura).
  3. Esquivar alimento con gluten (`ui.action.gluten` + esquiva activa).
  4. Caso con falta de información (`ui.action.verify`: abrir ficha y elegir sin castigar la prudencia) + botón `Saltar tutorial` (siempre accesible si ya se completó o visible de forma discreta).
- **Claves i18n:** `tutorial.step_move`, `tutorial.step_collect`, `tutorial.step_avoid`, `tutorial.step_verify`, `tutorial.skip`, `tutorial.start_play`.
- **Estados:** `step_1..4`, `step_feedback_ok`, `completed`.

---

### 2.5 `screen.play` — Cuenta regresiva y gameplay (P0)
- **Objetivo:** Pantalla principal de juego arcade vertical `540×960` con 3 carriles, 90 s activos, Aura 0–100, hitos 3/5/10/15/20, `×2` al 10, Poder PURA y cameos de personajes sin tapar los alimentos.
- **Entradas / Salidas:** Entra desde `screen.home` o `screen.tutorial`. Pausa hacia `screen.pause` o `screen.verification`; finaliza hacia `screen.results`.
- **Wireframe (540×960):**
  ```text
  +------------------------------------------+
  | [Aura 60/100 ██████----] [01:30] [Pausa] |  y: 16..76  (HUD DOM)
  | Score: 01.450 [×2]   Racha: 10  [Poder]  |  y: 80..136 (HUD DOM)
  +------------------------------------------+
  |  [Caroina/Diego/Emma/Delivery cameo]     |  y: 148..240 (borde lat/top)
  |     |              |              |      |
  |  (L0:110)      (L1:270)      (L2:430)    |  y: 148..760 (Phaser)
  |   [Item]                                 |
  |                 [Item]                   |
  |                                          |
  |                [Avatar]                  |  y: 820 (Phaser)
  +------------------------------------------+
  | [ < Izq ]   [Burbuja diálogo]   [ Der >] |  y: 848..944 (DOM)
  +------------------------------------------+
  ```
- **Estados de Gameplay:**
  - `COUNTDOWN` (`3 · 2 · 1 · ¡A cocinar!` centrado con `countdownOverlay`, reloj detenido).
  - `NORMAL` (tramo 1/2/3).
  - `STREAK_3 / 5 / 10 / 15 / 20` (en `10` se ilumina pill `×2` y sale frase aleatoria del grupo `streak.10`, ej. *«¡Farmeando aura a lo grande!»*).
  - `AURA_LOW` (`Aura <= 20`: borde de barra `#B01C18` + ícono alerta + aviso Caroina sin ocultar carriles).
  - `POWER_PURA_READY` / `POWER_PURA_ACTIVE` (botón `Poder PURA` habilitado al alcanzar 15 aciertos; al activar, tint cálido sutil de cámara lenta `0.7×` durante 5 s).
  - `SPECIAL_EVENTS`: `MARTIN_TRIP`, `CAROINA_WARNING`, `DIEGO_RESCUE`, `DELIVERY_D`, `EMMA_MIRACLE` (nunca dos simultáneos; Emma segura con canasta dorada).
  - `STAGE_TRANSITION` (anuncio breve entre tramos 1→2→3).
- **Interacción:** Touch izquierda/derecha o swipe/tap en carril; teclado `ArrowLeft`/`ArrowRight`, `A`/`D`, `Space` (Poder PURA), `Escape`/`P` (Pausa); Gamepad D-Pad/Stick + A/Start.
- **Criterios de aceptación:** Controles táctiles no tapan avatar ni ítems; HUD nunca invade `y >= 148`; desgaste y reloj se detienen en `COUNTDOWN`, `PAUSED` y `VERIFYING`.

---

### 2.6 `screen.verification` — Ficha de verificación (P0)
- **Objetivo:** Pausar la caída, el reloj y el desgaste de Aura para analizar un alimento con ingredientes, preparación y pista textual, y elegir una de las 3 decisiones educativas sin penalizar la prudencia.
- **Entradas / Salidas:** Se dispara entre tramos (2 por ronda de 90 s). Al confirmar feedback vuelve a `screen.play`.
- **Wireframe (Modal DOM `max-w: 492px` sobre escena oscurecida):**
  - Encabezado: «Momento de verificar» + badge de dificultad.
  - Imagen del alimento (`96×96`) + nombre localizado.
  - Bloque crema `#F8E8D8` (texto `#080808` / `#781808`, **nunca `#6B6B6B`**): *Ingredientes*, *Preparación*, *Pista del escenario*.
  - 3 botones apilados (`min-h: 52px`, doble codificación ícono + texto):
    1. `[ui.action.safe]` **Recoger** (apto en este escenario)
    2. `[ui.action.gluten]` **Esquivar** (contiene gluten o contacto cruzado)
    3. `[ui.action.verify]` **Falta información** (prudencia ante datos insuficientes)
  - Estado de feedback: explicación factual breve + botón «Continuar».
- **Estados:** `answering`, `feedback_correct` (`+200 pts`), `feedback_incorrect` (reinicia racha, **no** simula ingestión ni quita Aura), `loading`.
- **Accesibilidad:** `role="dialog"`, `aria-modal="true"`, foco automático al título/primera opción, atajos `1`, `2`, `3` y `Enter`.

---

### 2.7 `screen.pause` — Pausa (P0)
- **Objetivo:** Detener simulación, reloj y desgaste de Aura; ofrecer reanudar, reiniciar, ajustar sonido/movimiento reducido, cambiar idioma (sin reiniciar ronda ni alterar semilla) o volver a Inicio.
- **Componentes:** Modal `pura-glass-strong` con botones `Reanudar` (`pura-btn-wine`), `Reiniciar ronda`, `Sonido / Música`, `Movimiento reducido`, `Cambiar idioma`, `Salir al inicio`.
- **Regla crítica:** Si la pestaña pasa a segundo plano (`visibilitychange`), la partida práctica pasa automáticamente a `screen.pause`.

---

### 2.8 `screen.results` — Resultado de ronda (P0)
- **Objetivo:** Celebrar el cierre positivo de la ronda (`time_up`, `aura_depleted` o `new_record`), mostrar métricas transparentes y reforzar un aprendizaje educativo concreto.
- **Componentes:**
  - Cabecera con razón de cierre y badge «¡Nuevo récord local!» cuando corresponda.
  - Grilla de métricas `tabular-nums`: Puntuación, Récord local, Racha máxima, Aciertos, Esquivas activas, Verificaciones correctas.
  - Tarjeta crema `#F8E8D8`: **Aprendizaje de la ronda** (1 ficha destacada desbloqueada o repasada).
  - Acciones: `Volver a jugar` (`pura-btn-wine`), `Ver colección`, `Compartir resultado` (voluntario: `navigator.share` si existe, o fallback `Descargar tarjeta` / `Copiar resumen`), `Inicio`.
- **Criterios de aceptación:** Sin datos personales ni género; el compartir nunca es automático ni obligatorio.

---

### 2.9 `screen.leaderboard` — Clasificación local (P0)
- **Objetivo:** Mostrar las mejores marcas guardadas localmente en IndexedDB (`runs`) sin fingir ranking global ni oficial.
- **Componentes:** Aviso visible *«Clasificación local de este dispositivo · Sin conexión»*, tabla ordenada (Posición, Alias, Avatar, Puntos, Racha máx., Fecha local, Versión de reglas), botón `Borrar historial local` (con confirmación).
- **Estados:** `populated`, `empty` («Todavía no hay partidas guardadas. ¡Jugá la primera!»), `storage_unavailable`.

---

### 2.10 `screen.collection` — Colección de fichas educativas (P0)
- **Objetivo:** Explorar los casos educativos (`12–18` demo en E1) con filtros accesibles (`CAP-15`: `aria-pressed` + `aria-live`), distinguir fichas desbloqueadas de bloqueadas y repasar explicaciones.
- **Componentes:** Barra de filtros por categoría (`Todos`, `Aptos`, `Con gluten`, `Falta información`), tarjetas con `DietaryChip` (siempre ícono + texto), estado `unlocked` / `locked`, detalle expandible con fuente y advertencia de estado demo (`isDemo: true`).

---

### 2.11 `screen.settings` — Ajustes, idioma y estado offline (P0)
- **Objetivo:** Centralizar idioma (9 autodenominaciones), mezclador de volumen (`Maestro`, `Efectos`, `Música`, mute por canal), `Movimiento reducido`, `Transparencia reducida`, selector de controles, privacidad/borrado de datos locales, modo puesto y estado PWA offline.
- **Componentes:**
  - Selector de 9 idiomas (`Español`, `English`, `Português`, `Français`, `Italiano`, `Deutsch`, `Русский`, `简体中文`, `Українська`).
  - Sliders/toggles accesibles de audio + toggle `Movimiento reducido`.
  - Panel de estado offline: *«Listo sin conexión»* / *«Actualizar paquete»* + bloque de QR local LAN (`CAP-07`, solo cuando hay host accesible; en otro caso rotulado como acceso local).
  - Botón `Créditos y avisos educativos` (aclara que Aura y rescate son mecánicas lúdicas, no consejo médico).

---

## 3. Pantallas Futuras P1 / P2 (Solo Diseño — NO Implementadas en E1)

> **Directiva estricta:** En E1 estas pantallas **no existen** como flujo interactivo ni tienen botones engañosos en `screen.home` o `screen.settings`. Se documentan aquí para continuidad hacia E3–E5.

1. **`screen.auth` (P1/P2 · E3):** Registro/inicio de sesión por correo o proveedor aprobado, verificación de casilla, recuperación de sesión, consentimiento comercial separado y opcional (nunca requerido para jugar), política de edad. Sin campos de género ni datos médicos.
2. **`screen.qr_pairing` (P1/P2 · E3):** QR público de acceso y QR dinámico temporal de un solo uso para vincular el celular al puesto del local, autorización explícita para mostrar alias/avatar en pantalla del local, cierre automático de turno y borrado de datos visibles al finalizar.
3. **`screen.selfie` (P1/P2 · E3):** Captura voluntaria de selfie con vista previa, recorte circular para encajar en la máscara de cabeza de los avatares reutilizables, alternativa sin foto y borrado inmediato. Prohibido reconocimiento facial o inferencia de género.
4. **`screen.pura_club` (P1/P2 · E3/E4):** Beneficios PURA CLUB, cupones canjeables (`POST /rewards/redeem`), historial, ranking global y *PURA Championship* con estados de validación de replay (`pending`, `received`, `accepted`, `rejected`), reglas antifraude y términos legales aprobados.
5. **`screen.social_seasons` (P2 · E4/E5):** Tarjetas sociales compartibles con desafío entre amistades, paquetes temáticos estacionales (Navidad, Reyes, vacaciones de verano, invierno), modos cooperativo/versus local, celular como mando vía WebSocket/LAN y panel de administración de catálogo (`admin`).
