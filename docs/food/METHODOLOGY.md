# Metodología de Inteligencia Alimentaria y Evidencia — PURA GAME

**Versión:** 1.0 (E1 Demo)  
**Ámbito:** Workstream B (`docs/food/`, `content/food/`, `content/i18n/food/`, `assets/food/`)  
**Última actualización:** 2026-12-05

---

## 1. Propósito y principios no negociables

El catálogo educativo de PURA GAME enseña a identificar escenarios alimentarios cotidianos en Uruguay respecto de la presencia de gluten, el contacto cruzado y la necesidad de verificar información antes de consumir. Para garantizar rigor educativo, seguridad comunicacional y compatibilidad técnica con el motor (`packages/game-core`, `packages/content`), rigen cuatro principios absolutos:

1. **Sin afirmaciones médicas ni clínicas:** El recurso visible **Aura** es una mecánica arcade ficticia. Ninguna ficha, explicación, pista o diálogo afirma prevención, diagnóstico, tratamiento ni tolerancia clínica. No se solicita ni almacena información médica o condición celíaca de quienes juegan.
2. **Sin generalización nutricional sobre el gluten:** Nunca se equipara el gluten con comida universalmente insalubre. Alimentos como el pan de trigo, la empanada tradicional o el brownie de trigo son habituales para la población sin restricción alimentaria; en el juego se clasifican únicamente según si contienen gluten o presentan riesgo de contacto cruzado en el escenario planteado.
3. **La incertidumbre nunca penaliza la prudencia:** Cuando la evidencia es incompleta o contradictoria (`insufficient_info`), el diseño educativo premia verificar o abstenerse (`verify`), nunca adivinar a ciegas si un producto es apto o no.
4. **Lenguaje neutral y glosario PURA:** En los 9 locales se evita toda marca de género hacia quien juega. Se respeta el glosario oficial (por ejemplo, **"sin gluten"** en lugar de "libre de gluten" en español de Uruguay, y prohibición explícita de usar **"masa madre"** conforme a la decisión `D-24` hasta confirmación del dueño).

---

## 2. Separación estricta: `FoodEntity` vs. `FoodCase`

Para evitar contar variantes de preparación o distintas imágenes como productos nuevos, el modelo separa identidad y escenario:

- **`FoodEntity` (`contracts/schemas/food-entity.schema.json`):** Representa un alimento genérico (`generic`), un plato de PURA (`pura_dish`) o un producto envasado de mercado (`market_sku`) en Uruguay (`market: "UY"`). Contiene `id`, `kind`, `category`, `nameKey`, `sourceIds`, `identityStatus` (`confirmed` | `draft`), `imageAssetId` y campos opcionales (`brand`, `variant`, `gtin`).
- **`FoodCase` (`contracts/schemas/food-case.schema.json`):** Representa un escenario específico de juego vinculado por `foodId`. Un mismo producto conceptual puede dar lugar a casos contrastantes (por ejemplo, brownie con harina de trigo frente a brownie con receta sin gluten verificada), sin duplicar innecesariamente la entidad cuando corresponde al mismo alimento base, o usando entidades distintas cuando cambia su naturaleza comercial/receta base.

---

## 3. Taxonomía de clasificación y reglas de coherencia

Cada `FoodCase` declara una terna coherente entre `class`, `reasonCode`, `mode` y `correctAction`:

| `class` | `reasonCode` permitidos | `mode` en E1 | `correctAction` | Criterio educativo |
|---|---|---|---|---|
| `safe_in_scenario` | `natural`, `verified_recipe`, `verified_label` | `falling` o `verification` | `collect` | Alimento naturalmente sin gluten con manipulación limpia, o receta/rótulo verificado dentro del escenario. |
| `contains_gluten` | `gluten_ingredient`, `explicit_cross_contact` | `falling` o `verification` | `avoid` | Contiene trigo, cebada, centeno o derivados con gluten, o presenta contacto cruzado explícito confirmado (ej. aceite compartido). |
| `insufficient_info` | `missing_info`, `conflicting_evidence` | `falling` o `verification` | `verify` | Falta información esencial de ingredientes/proceso o la evidencia es contradictoria. Exige verificar; nunca exige elegir apto/no apto sin datos. |

### Regla para contacto cruzado potencial vs. confirmado
- Si el escenario establece **contacto cruzado explícito y confirmado** (p. ej., papas fritas cocidas en el mismo aceite donde se frieron milanesas empanadas con pan de trigo), se clasifica como `contains_gluten` con `reasonCode: "explicit_cross_contact"` y `correctAction: "avoid"`.
- Si existe **sospecha no confirmada**, falta de rotulado o contradicción entre etiquetas/vendedores, se clasifica obligatoriamente como `insufficient_info` (`missing_info` o `conflicting_evidence`) con `correctAction: "verify"`.

---

## 4. Modelo de fuentes y trazabilidad (`sources.json`)

Cada entidad y cada caso referencia uno o más registros en `content/food/sources.json` (`contracts/schemas/sources.schema.json`). Los tipos admitidos son:

- `official_guideline`: Guías y criterios bromatológicos o normativos oficiales (ej. guías generales sobre cereales con gluten y rotulado en Uruguay/Mercosur).
- `manufacturer_label`: Referencia a rotulado de fabricante o esquema de verificación de etiqueta (en E1 demo se registra como referencia de plantilla/escenario, sin inventar GTIN reales no auditados).
- `pura_internal_reference`: Documentación interna en solo lectura proveniente de `pura-restaurant/` y `PURA-CONTEXT.md`.
- `educational_scenario`: Escenario hipotético declarado explícitamente para enseñanza de contraste o incertidumbre en demo privada (`isDemo: true`).

Cada fuente declara honestamente `limitations` y `rightsStatus` (`approved`, `pending`, `public_reference`). Nunca se fabrican consultas web inexistentes ni se atribuyen certificaciones oficiales a productos de demostración.

---

## 5. Ciclo de vida editorial y política para E1

Todo `FoodCase` posee `status` (`draft` | `reviewed` | `published` | `retired`), `reviewedAt`, `reviewer` e `isDemo`:

- **En E1 (demo privada):** Los 18 casos llevan obligatoriamente `"isDemo": true`, `"status": "draft"`, `"reviewedAt": null` y `"reviewer": null`.
- **Prohibición de simulación:** Nunca se marcan casos como `reviewed` o `published` sin revisión humana competente documentada y permisos de activos verificados.
- **Filtrado futuro:** En etapas públicas (`E2+`), el cargador deberá excluir todo caso con `isDemo: true` o `status !== "published"`.
