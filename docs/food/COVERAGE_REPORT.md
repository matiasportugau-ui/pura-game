# Informe de Cobertura del Catálogo — PURA GAME (E1 Demo)

**Fecha:** 2026-12-05  
**Versión de contenido:** `e1-demo-1.0`  
**Estado general:** Demo privada lista para integración (`18` borradores demostrativos, `0` publicados)

---

## 1. Resumen cuantitativo E1

| Métrica | Cantidad | Porcentaje / Notas |
|---|---:|---|
| **Entidades alimentarias (`FoodEntity`)** | **18** | 100 % con ID único `food.<slug>`, `market: "UY"` y `sourceIds` válidos |
| **Casos de juego (`FoodCase`)** | **18** | 100 % vinculados 1:1 a sus entidades en E1 (`isDemo: true`) |
| **Casos `published`** | **0** | `0 %` — prohibido publicar antes de revisión humana competente |
| **Casos `reviewed`** | **0** | `0 %` — sin simulación de revisiones |
| **Casos `draft`** | **18** | `100 %` (`reviewedAt: null`, `reviewer: null`) |
| **Casos `retired`** | **0** | `0 %` |
| **Fuentes documentadas (`sources.json`)** | **6** | Cubren guías oficiales, referencia interna PURA, rótulo demo y escenarios educativos |
| **Idiomas completos (`content/i18n/food/`)** | **9 / 9** | `es-UY`, `en`, `pt-BR`, `fr`, `it`, `de`, `ru`, `zh-Hans`, `uk` (90 claves × 9 = 810 cadenas) |
| **Sprites SVG (`assets/food/`)** | **18 / 18** | 256×256, fondo transparente, 0 texto incrustado, SHA-256 reales en `manifest-food.json` |

---

## 2. Desglose de los 18 casos E1

### 2.1 Por clasificación (`class`) y código de razón (`reasonCode`)

| `class` | `reasonCode` | Cantidad | IDs de caso |
|---|---|---:|---|
| `safe_in_scenario` | `natural` | 3 | `case.manzana.natural`, `case.zanahoria.natural`, `case.maiz.natural` |
| `safe_in_scenario` | `verified_recipe` | 5 | `case.arroz.coccion_limpia`, `case.brownie.verified_gf_recipe`, `case.plato_estrella.pura_demo`, `case.carrot_cake.pura_demo`, `case.empanada.verified_gf_recipe` |
| `safe_in_scenario` | `verified_label` | 1 | `case.polenta.verified_label` |
| `contains_gluten` | `gluten_ingredient` | 5 | `case.pan_trigo.gluten`, `case.empanada.wheat_recipe`, `case.brownie.wheat_recipe`, `case.salsa.wheat_thickener`, `case.milanesa.wheat_breadcrumbs` |
| `contains_gluten` | `explicit_cross_contact` | 1 | `case.papas.shared_oil_cross_contact` |
| `insufficient_info` | `missing_info` | 2 | `case.alfajor.missing_info`, `case.envasado.missing_label` |
| `insufficient_info` | `conflicting_evidence` | 1 | `case.snacks.conflicting_evidence` |

### 2.2 Por modo (`mode`) y acción correcta (`correctAction`)

| `mode` | `correctAction` | Cantidad | Casos |
|---|---|---:|---|
| `falling` | `collect` | 8 | `manzana`, `zanahoria`, `arroz`, `brownie_sg`, `plato_estrella_pura`, `maiz_choclo`, `polenta_certificada`, `carrot_cake_pura_demo` |
| `falling` | `avoid` | 5 | `pan_trigo`, `empanada_trigo`, `brownie_trigo`, `salsa_trigo`, `milanesa_trigo` |
| `falling` | `verify` | 1 | `snacks_sin_rotulo` (caída opcional que dirige a verificar sin sancionar prudencia) |
| `verification` | `verify` | 2 | `alfajor_sin_datos`, `envasado_sin_etiqueta` |
| `verification` | `avoid` | 1 | `papas_aceite_compartido` |
| `verification` | `collect` | 1 | `empanada_sg_demo` |

### 2.3 Por dificultad (`difficulty`)

| Dificultad | Cantidad | Casos |
|---|---:|---|
| **1** (básica) | 6 | `case.manzana.natural`, `case.zanahoria.natural`, `case.arroz.coccion_limpia`, `case.pan_trigo.gluten`, `case.empanada.wheat_recipe`, `case.maiz.natural` |
| **2** (intermedia) | 8 | `case.brownie.wheat_recipe`, `case.brownie.verified_gf_recipe`, `case.alfajor.missing_info`, `case.salsa.wheat_thickener`, `case.plato_estrella.pura_demo`, `case.polenta.verified_label`, `case.milanesa.wheat_breadcrumbs`, `case.empanada.verified_gf_recipe` |
| **3** (avanzada E1) | 4 | `case.papas.shared_oil_cross_contact`, `case.envasado.missing_label`, `case.carrot_cake.pura_demo`, `case.snacks.conflicting_evidence` |
| **4–5** (reservada E2+) | 0 | Reservada para etiquetas complejas, avena certificada/no certificada y auditoría avanzada de ingredientes |

### 2.4 Por tipo de entidad (`kind`) y estado de identidad (`identityStatus`)

| `kind` | `confirmed` | `draft` | Total | Notas |
|---|---:|---:|---:|---|
| `generic` | 9 | 4 | 13 | Alimentos naturales y preparaciones genéricas (4 en `draft` por depender de condiciones específicas de escenario demo) |
| `pura_dish` | 0 | 2 | 2 | `food.plato_estrella_pura` y `food.carrot_cake_pura_demo` (pendientes de validación humana de receta/cocina PURA) |
| `market_sku` | 0 | 3 | 3 | `food.envasado_sin_etiqueta`, `food.polenta_certificada`, `food.snacks_sin_rotulo` (escenarios demo sin GTIN real auditado) |

---

## 3. Brecha hacia el objetivo E2 (200+ entidades distintas)

De acuerdo con `00_COORDINACION_Y_CONTRATOS.md` y `02_PROMPT_FOOD_INTELLIGENCE.md`:
- **Cobertura actual E1:** `18 / 200` entidades mínimas objetivo (**9,0 %** de la meta cuantitativa de E2).
- **Brecha restante para E2:** al menos **182 entidades alimentarias distintas adicionales** (prohibido inflar el conteo duplicando casos, fotos o variantes triviales de un mismo producto).
- **Categorías prioritarias de investigación para E2 en Uruguay:**
  1. Frutas, verduras, legumbres y tubérculos habituales (≥ 25 entidades).
  2. Cereales, pseudocereales, harinas y almidones (arroz, maíz, trigo, cebada, centeno, trigo sarraceno, mandioca, garbanzo, almendra; avena solo tras compuerta específica de revisión bromatológica) (≥ 25 entidades).
  3. Panificados, galletas y pastelería de consumo cotidiano y catálogo PURA validado (≥ 30 entidades).
  4. Lácteos, quesos, yogures y bebidas vegetales (≥ 20 entidades).
  5. Carnes frescas, pescados, huevos, fiambres y embutidos (con contraste por aditivos/almidones) (≥ 25 entidades).
  6. Salsas, caldos, aderezos, condimentos y mezclas comerciales (≥ 20 entidades).
  7. Snacks, golosinas, chocolates, helados y bebidas (≥ 25 entidades).
  8. Preparaciones típicas rioplatenses/uruguayas y platos de carta PURA verificados (≥ 30 entidades).
