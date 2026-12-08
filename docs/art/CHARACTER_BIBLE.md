# PURA GAME — Biblia de Personajes, Avatares y Storyboards (A3)

**Versión:** 1.0 · **Estilo provisional:** Premium Cartoon Arcade 2D (placeholders vectoriales SVG en E1, sustituibles 1:1 en E2)  
**Reglas inviolables:** `P-02` (cero género), `P-06` (Martín, **Caroina**, Diego, Emma; conservar ortografía exacta `Caroina`), Emma siempre segura sin daño ni angustia, Delivery D 100 % ficticio.

---

## 1. Sistema de Proporciones, Pivotes y Turnarounds

Todos los personajes comparten lenguaje de contornos limpios (`stroke` `#300A03` / `#080808`), sombreado suave en dos tonos, ojos expresivos legibles a escala de celular (`360×640`) y paleta alineada con **Brand v2** (`#781808`, `#F8E8D8`, `#F8F8F8`, `#080808`).

### 1.1 Estándar de Lienzo y Pivotes
- **Placeholders SVG E1:** ViewBox cuadrado `256 × 256` (personajes y avatares) o `320 × 200` (`delivery-d.svg`), fondo transparente, sin texto traducible incrustado.
- **Objetivo sprites E2:** Ficha turnaround `3072 × 2048` (frente, 3/4, perfil, dorso, paleta y expresiones); aislado `1024 × 1024`; retrato `512 × 512`.
- **Pivote normalizado (`0–1`):**
  - Personajes de pie / avatar en carril: `{ "x": 0.5, "y": 0.88 }` (anclado a la planta del pie / base de suelo) o `{ "x": 0.5, "y": 0.5 }` para cameos centrados según tabla de cada asset.
  - **Invariante de colisión:** La hitbox del avatar pertenece exclusivamente al simulador lógico (`packages/game-core`), nunca al tamaño del SVG/PNG. Cambiar entre `avatar.01..04` no altera colisiones ni velocidad.

### 1.2 Regla de No-Oclusión y Seguridad Visual
- Ningún cameo lateral (Caroina, Diego, Martín, Emma) puede cubrir los carriles centrales (`x: 110, 270, 430`) por debajo de `y = 240` mientras haya alimentos cayendo cerca.
- **Cero flashes peligrosos:** Ningún evento supera 2 Hz ni usa destellos de pantalla completa.
- **Sincronía pura:** Ninguna animación modifica puntaje, Aura o colisiones; toda animación escucha un `GameEvent` emitido por `game-core`.

---

## 2. Elenco Oficial (4 Personajes + Delivery D + 4 Avatares)

### 2.1 Martín — El camarero torpe (`martin`)
- **Rol narrativo:** Energía cómica del mostrador; representa el ajetreo cotidiano sin ser un villano.
- **Insumos reales:** Pendiente de fotografías autorizadas de PURA (E1 usa placeholder neutral).
- **Proporciones y Turnaround:** 4,5 cabezas de altura; silueta ágil ligeramente inclinada hacia adelante; frente, 3/4, perfil derecho e izquierdo y dorso manteniendo delantal bordó `#781808` atado atrás.
- **Vestuario y Props:** Camisa hueso `#F8F8F8`, delantal bordó `#781808` con bolsillo crema `#F8E8D8`, bandeja metálica ligera.
- **Assets E1:**
  - `character.martin.idle` (`assets/characters/martin.svg`, `256×256`, pivote `0.5, 0.90`): De pie con bandeja equilibrada, sonrisa optimista.
  - `character.martin.trip` (`assets/characters/martin-trip.svg`, `256×256`, pivote `0.5, 0.90`): Tropiezo cómico con inclinación `18°`, bandeja inclinada y utensilios/servilletas flotando en arco seguro.
- **Expresiones / Poses E2:** Reposo, caminar con bandeja, tropiezo, sorpresa cómica, celebración.

### 2.2 Caroina — La guardiana (`caroina`)
> **Nota ortográfica obligatoria:** Conservar exactamente **Caroina** (sin letra `l` intercalada, según P-06).
- **Rol narrativo:** Protección, criterio, humor seco rioplatense y orientación educativa. Alerta ante errores o Aura baja y llama a Diego en emergencias.
- **Insumos reales:** Pendiente de fotografías autorizadas de PURA.
- **Proporciones y Turnaround:** 5 cabezas de altura; postura firme y cercana; frente, 3/4, perfil y dorso con pelo recogido/semirrecogido estable en todas las vistas.
- **Vestuario y Props:** Blazer/chaleco bordó `#781808` sobre remera crema `#F8E8D8`, libreta o teléfono de servicio para emergencias culinarias.
- **Assets E1:**
  - `character.caroina.idle` (`assets/characters/caroina.svg`, `256×256`, pivote `0.5, 0.90`): Brazos cruzados o mano en gesto atento, ceja expresiva simpática.
  - `character.caroina.call` (`assets/characters/caroina-call.svg`, `256×256`, pivote `0.5, 0.90`): Sosteniendo teléfono en la oreja con gesto decidido pidiendo refuerzos a Diego.
- **Expresiones / Poses E2:** Aparición lateral, desaprobación cómica, gesto de negar con dedo/mano, atención, llamada, aprobación.

### 2.3 Diego — El chef (`diego`)
- **Rol narrativo:** Protagonista culinario de la cocina de PURA; responde a la llamada de Caroina preparando y lanzando un plato especial de rescate.
- **Insumos reales:** Pendiente de fotografías autorizadas de PURA.
- **Proporciones y Turnaround:** 5 cabezas de altura, hombros anchos y gesto cálido de cocina artesanal; frente, 3/4, perfil y dorso con chaquetilla de chef y delantal.
- **Vestuario y Props:** Chaquetilla blanca `#FFFFFF` con vivo bordó `#781808`, pañuelo/gorro artesanal sutil, batidor o espátula de madera, plato estrella ficticio de rescate.
- **Assets E1:**
  - `character.diego.idle` (`assets/characters/diego.svg`, `256×256`, pivote `0.5, 0.90`): Chef confiado sosteniendo espátula/batidor.
  - `character.diego.throw` (`assets/characters/diego-throw.svg`, `256×256`, pivote `0.5, 0.90`): Pose dinámica preparando y lanzando un plato estrella con estela crema/bordó.
- **Expresiones / Poses E2:** Responder teléfono, emplatar, lanzar plato, celebración, activación de Poder PURA.

### 2.4 Emma — El bebé dorado (`emma`)
> **Regla de seguridad y permisos:** Emma **solo** participa en eventos positivos y seguros (*Milagro de Emma* con canasta dorada). Jamás mostrarla cerca de golpes, caídas, comida peligrosa, enfermedad o angustia. Su representación realista en E2 requiere autorización escrita verificable de sus responsables.
- **Rol narrativo:** Aparición rara y celebratoria en el tramo final que entrega la canasta dorada de bono (`+500 pts`, `ui.emma.basket`).
- **Proporciones y Turnaround:** 2,8 cabezas de altura, proporciones tiernas seguras, manta/enterito crema `#F8E8D8` con detalle dorado suave `#D4A13B` y estrellas cálidas.
- **Assets E1:**
  - `character.emma.peek` (`assets/characters/emma.svg`, `256×256`, pivote `0.5, 0.85`): Asomando alegremente desde nube/canasta segura con sonrisa y saludo.
- **Props asociados:** `ui.emma.basket` (`assets/ui/basket-gold.svg`).
- **Expresiones / Poses E2:** Asomar, sonreír, aplaudir, entregar canasta dorada y despedida luminosa.

### 2.5 Delivery D — Repartidor ficticio (`delivery_d`)
> **Regla de marca:** **Prohibido** imitar colores, tipografía, logos o mochilas de PedidosYa u otras apps reales de reparto, y prohibido sugerir que una marca real vende comida dañina.
- **Rol narrativo:** Evento temporal de tramo 2/3 (5 s) con ráfaga controlada de pedidos válidos por carril.
- **Diseño visual:** Moto/scooter retro estilizada en tonos verde salvia/menta apagado `#3D6B5E`, crema `#F8E8D8` y casco blanco hueso `#F8F8F8` con una simple inicial geométrica **`D`** en caja térmica de reparto.
- **Assets E1:**
  - `character.delivery.pass` (`assets/characters/delivery-d.svg`, `320×200`, pivote `0.5, 0.85`).

### 2.6 Avatares Genéricos Jugables (`avatar.01` a `avatar.04`)
> **Reglas P-02 y de salud:** Cero género (no "masculino/femenino", no pronombres, no variaciones corporales que sugieran delgadez/musculatura como salud). Misma silueta base y misma caja de colisión; solo varían accesorios neutrales y acentos cromáticos de cocina. Preparados con **zona de cabeza circular (`cx=128, cy=78, r=36`)** para futura inserción opcional de recorte selfie en E3 (`screen.selfie`).

| Asset ID | Archivo | Accesorio neutral | Paleta de acento |
|---|---|---|---|
| `avatar.01.idle` | `assets/characters/avatar-01.svg` | Gorra panadera + delantal crema/bordó | `#781808` + `#F8E8D8` |
| `avatar.02.idle` | `assets/characters/avatar-02.svg` | Gorro tejido suave + delantal blanco/bordó | `#5E1306` + `#FFFFFF` |
| `avatar.03.idle` | `assets/characters/avatar-03.svg` | Pañuelo de cocina + chaleco salvia | `#2F5D46` + `#F8E8D8` |
| `avatar.04.idle` | `assets/characters/avatar-04.svg` | Vincha deportiva neutral + chaqueta terracota | `#9C4A2D` + `#F8F8F8` |

---

## 3. Storyboards, Tiempos, Triggers y Modo Movimiento Reducido

| Secuencia / Evento (`GameEvent.type`) | Personaje | Trigger y prioridad | Duración | Animación normal (60 fps, squash/stretch) | Fallback estático / `prefers-reduced-motion` |
|---|---|---|---|---|---|
| **Cambio de carril del avatar** | `avatar` | `MOVE_LEFT` / `MOVE_RIGHT` / `SET_LANE` (Inmediata) | `110 ms` | Traslación `easeOut` + leve inclinación `±5°` + squash `(1.06, 0.94)` al frenar | Posición instantánea sin inclinación ni squash |
| **Captura válida** | `avatar` | `ITEM_COLLECTED` (Normal) | `220 ms` | Stretch breve `(0.95, 1.07)` + destello cálido en manos | Cambio breve de halo estático alrededor del plato |
| **Error de captura / gluten** | `avatar` + `martin` | `ITEM_GLUTEN_HIT` / `MARTIN_TRIP` (Alta) | `650 ms` | Avatar retrocede `4 px` sin flash agresivo; Martín entra por margen izq (`x=54, y=200`) con `martin.trip` (`18°` tilt) | `martin.trip` aparece estático `650 ms` en margen lateral con diálogo factual |
| **Advertencia de Caroina** | `caroina` | `CAROINA_WARNING` / `AURA_LOW` (Alta, cooldown) | `1400 ms` | Desliza desde borde derecho (`x=486, y=204`, `180 ms easeOut`), leve movimiento de mano, sale al terminar | Aparece y desaparece por opacidad directa (`0 ms`) |
| **Rescate de Diego** | `caroina` → `diego` | `DIEGO_RESCUE_STARTED` (Crítica) | `1600 ms` | 0–600 ms: `caroina.call` en borde izq; 600–1200 ms: `diego.throw` en borde der lanza ítem especial hacia carril seguro; 1200–1600 ms: salida | Snap de retratos `caroina.call` y `diego.throw` en banda superior sin barrido lateral |
| **Delivery D** | `delivery_d` | `DELIVERY_STARTED` (Alta) | `5000 ms` | Pasada inicial horizontal de `delivery-d` sobre la franja superior `y=176` (`900 ms linear`) dejando ráfaga de pedidos válidos | Insignia fija + `delivery-d` estacionado brevemente en margen superior `y=176` |
| **Milagro de Emma** | `emma` | `EMMA_MIRACLE_STARTED` (Crítica positiva) | `2200 ms` | `emma.peek` aparece centrada en banda segura `y=188` con brillo dorado suave (sin flash) y desciende `basket-gold` por carril alcanzable | `emma.peek` estática con marco dorado suave + descenso limpio de canasta |
| **Poder PURA** | `avatar` + HUD | `POWER_PURA_ACTIVATED` (Alta) | `5000 ms` | Borde crema `#F8E8D8` alrededor del campo de juego + tinte cálido suave de cámara lenta (`0.7×`) | Borde estático crema/bordó + contador `5s` sin ondas |
