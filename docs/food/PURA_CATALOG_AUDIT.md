# Auditoría del Catálogo PURA para PURA GAME

**Fecha de corte:** 2026-12-05  
**Fuentes auditadas (solo lectura):** `../PURA-CONTEXT.md`, `../pura-restaurant/extensions/pura/ops/data/catalog-whatsapp.php`, `../pura-restaurant/docs/design/BRAND-DECISIONS.md`, `../pura-restaurant/docs/design/IMAGE-PLACEMENT-MAP.md`, `../pura-restaurant/docs/design/FOTOS-FALTANTES.md`, `../pura-restaurant/docs/team/PROJECT-STATE.md`.

---

## 1. Regla crítica de gobernanza: Carta web != Certificación

> **Regla obligatoria:** La presencia de un producto en el sitio web, la carta de WhatsApp o las redes sociales de PURA **no equivale a certificación oficial sin gluten** ni valida por sí sola su aptitud para el juego público.

Para que un plato de PURA pase de escenario demostrativo (`isDemo: true`, `status: "draft"`) a ficha publicada (`status: "published"`), se exige verificación directa por parte del responsable del local sobre:
1. Lista completa y vigente de ingredientes e insumos certificados.
2. Procedimiento de elaboración y prevención de contacto cruzado en la cocina correspondiente (Maldonado / Solanas; y evaluación independiente para Punta Ballena conforme a `D-18` cuando opere).
3. Autorización expresa sobre qué ítems representan fielmente la oferta actual.

---

## 2. Auditoría de los 13 productos publicados en la carta oficial de WhatsApp

De acuerdo con `catalog-whatsapp.php` y `IMAGE-PLACEMENT-MAP.md`, el storefront v1 de PURA publica **13 productos** organizados en tres categorías visibles (**Panes**, **Dulces**, **Tortas**), mientras otras cuatro categorías de la planilla original (**Postres**, **San Sebastián**, **Viandas**, **Cafetería**, hasta completar 47 ítems) permanecen ocultas sin confirmación comercial ni evidencia fotográfica real.

| # | Categoría | Producto (carta) | Precio (`$U`) | Estado fotográfico en `pura-restaurant` | Evidencia de receta / observaciones | Apto para E1 demo |
|---|---|---|---:|---|---|---|
| 1 | Panes | **Pan sarraceno** | 390 | **Foto real probable** (`real/menus/pan-sarraceno.jpg`, asignada por aspecto; pendiente confirmar por dueño) | Conflicto abierto (**B9 / D-24**): la carta mencionaba "masa madre", pero la planilla de costos usa levadura seca. **Prohibido usar "masa madre".** | No incluido en los 18 E1 por conflicto B9 abierto |
| 2 | Panes | **Pan brioche** | 530 | **Solo respaldo IA** (`menus/pan-brioche.*`) — falta foto real (**B4**) | Sin validación bromatológica formal para juego público. | No (espera B4 y receta) |
| 3 | Panes | **Crackers de romero** | 280 | **Sin foto** — falta foto real (**B4**) | Conflicto abierto (**B2**): reemplaza a "Grisines" en el catálogo; pendiente confirmar si son el mismo producto. | No |
| 4 | Panes | **Pan de queso** | 480 | **Solo respaldo IA** — falta foto real (**B4**) | Bolitas congeladas x 10 u. Falta foto real del producto horneado/presentación. | No |
| 5 | Dulces | **Cookies** | 150 | **Solo respaldo IA** en sitio (existe foto real probable P25 sin confirmar) — falta foto real (**B4**) | Conflicto abierto (**B3**): diferencia de precio/presentación entre planilla ($200) y carta ($150 x 2 u.). | No |
| 6 | Dulces | **Banana Bread** | 600 | **Foto real confirmada** (`real/menus/banana-bread.jpg`) | Harina de almendras y nueces; pendiente verificación de trazas/insumos para juego público. | Candidato E2 |
| 7 | Dulces | **Brownie** | 200 | **Solo respaldo IA** — falta foto real (**B4**) | Lingote individual con nueces. Sirve de referencia conceptual para contrastar en E1 (`food.brownie_sg` / `food.plato_estrella_pura` en escenario demo). | Referencia conceptual demo |
| 8 | Dulces | **Alfajor dulce de leche y choco** | 150 | **Foto real probable** (`real/menus/alfajor-dulce-de-leche-y-choco.jpg`, de P47) | Opción manjar de dátiles y cajú. En E1 se contrasta el concepto genérico de alfajor sin rotulado (`food.alfajor_sin_datos`) como caso `insufficient_info`. | Referencia conceptual |
| 9 | Dulces | **Alfajor de maicena** | 150 | **Foto real confirmada** (`real/menus/alfajor-de-maicena.jpg`) | Conflicto abierto (**B1**): $120 en planilla vs. $150 publicado en carta. | Candidato E2 |
| 10 | Dulces | **Coquito** | 320 | **Solo respaldo IA** (parcial en captura de carta) — falta foto real (**B4**) | Con chocolate 75 % x 6 u. Falta foto real. | No |
| 11 | Tortas | **Carrot Cake** | 1.850 | **Foto real confirmada en baja resolución** (`real/menus/carrot-cake.jpg`, `935×701`; se pide ≥ `1200×900`) | Bizcocho de zanahoria, especias, nueces y frosting de cajú. Incluido en E1 **solo como escenario demo** (`food.carrot_cake_pura_demo`, `isDemo: true`, `status: "draft"`). | Sí (demo `food.carrot_cake_pura_demo`) |
| 12 | Tortas | **Torta brownie** | 1.850 | **Foto real confirmada en baja resolución** (`real/menus/torta-brownie.jpg`, `544×408`; se pide ≥ `1200×900`) | Sin gluten y sin lácteos, frosting de cajú y frutos rojos. Representada en E1 como referencia del **plato estrella demo** (`food.plato_estrella_pura`, `isDemo: true`, `status: "draft"`). | Sí (demo `food.plato_estrella_pura`) |
| 13 | Tortas | **Lemon Pie** | 1.850 | **Foto real confirmada en baja resolución** (`real/menus/lemon-pie.jpg`, `936×702`; se pide ≥ `1200×900`) | Base crocante, limón y merengue. Pendiente original en alta y validación de receta para E2. | Candidato E2 |

### Resumen fotográfico del catálogo oficial (13 ítems)
- **Con foto real confirmada o probable:** 7 productos (`Pan sarraceno` probable, `Banana Bread`, `Alfajor DDL y choco` probable, `Alfajor de maicena`, `Carrot Cake` baja res., `Torta brownie` baja res., `Lemon Pie` baja res.).
- **Solo con respaldo generado por IA (no utilizable como evidencia real):** 5 productos (`Pan brioche`, `Pan de queso`, `Cookies`, `Brownie`, `Coquito`).
- **Sin fotografía:** 1 producto (`Crackers de romero`).
- **Activos ocultos de planilla (34 ítems adicionales en `Viandas`, `Cafetería`, `Postres`, `San Sebastián`):** Descartados para E1 y pendientes de confirmación de venta real en E2.

---

## 3. Regla D-24 — Prohibición explícita de "masa madre"

Conforme a `BRAND-DECISIONS.md` (`D-06` y `D-24`) y `catalog-whatsapp.php`:
- Existe una contradicción documental entre la carta antigua ("masa madre") y la planilla real de costos e insumos (que registra levadura seca).
- **Regla vigente en PURA GAME:** Queda estrictamente prohibido utilizar la expresión **"masa madre"** (y sus equivalentes traducidos en los 9 idiomas: *sourdough*, *fermentação natural*, *levain*, *lievito madre*, *Sauerteig*, *закваска*, *酸面团 / 天然酵母*, *закваска*) en entidades, casos, pistas, explicaciones, UI o diálogos hasta que el dueño resuelva el bloqueo `B9`.

---

## 4. Bloqueos abiertos del dueño (`B1`–`B9` y `D-18`) relevantes para Food Intelligence

| Código | Descripción del bloqueo (fuente: `PROJECT-STATE.md` / `BRAND-DECISIONS.md`) | Impacto en PURA GAME |
|---|---|---|
| **B1** | Alfajor de maicena: confirmar precio ($120 vs. $150). | No afecta mecánicas de E1; bloquea ficha comercial informativa en E2+. |
| **B2** | Grisines vs. crackers de romero: confirmar si son el mismo producto. | Impide consolidar entidad única hasta confirmación. |
| **B3** | Cookies: confirmar si $200 correspondía a otra presentación ($150 x 2 u.). | Impide publicar ficha de SKU/plato PURA en E2. |
| **B4** | Faltan fotos reales originales de pan brioche, crackers, pan de queso, cookies, brownie y coquitos. | Prohibido usar imágenes IA como foto real; en E1 se usan sprites SVG propios del juego. |
| **B5** | Logo original vectorial o PNG transparente y variante blanca. | Resuelto en juego mediante assets vectoriales propios / coordinación con Workstream A. |
| **B6** | Dirección exacta en Solanas (Maldonado) y foto real del local. | No requerido para casos alimentarios E1; relevante para contexto de local en E2+. |
| **B7** | Confirmación formal de la bajada oficial *"Postres & Panes inclusivos"* (`D-23`). | Afecta textos de marca, no la taxonomía bromatológica. |
| **B8** | Email oficial de contacto y administración. | Sin impacto en catálogo offline E1. |
| **B9** | Pan de sarraceno: confirmar si lleva levadura o masa madre. | **Bloqueante para `Pan sarraceno`:** obliga a mantener la prohibición `D-24` en todo el proyecto. |
| **D-18** | Cocina propia de Punta Ballena (*PURA Café Cantina*, próximamente). | Cuando abra, deberá auditarse por separado antes de asociar cualquier plato al claim "sin gluten". |
