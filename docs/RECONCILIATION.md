# Reconciliación de especificaciones y auditoría

## Fuentes recuperadas vs pendientes

| Elemento del inventario anterior | Estado tras este handoff |
|---|---|
| 1. Master v1.0 | Recuperado íntegro en Markdown y Word |
| 2. Decisiones previas | Tabla P-01…P-08 recuperada en GDD; no sustituye un registro vivo de cambios |
| 3. Contratos paralelos | Recuperados en 00_COORDINACION_Y_CONTRATOS.md; requieren congelación |
| 4. Art & UX | Prompt A original recuperado; arte final pendiente |
| 5. Food Intelligence | Contratos originales + nuevo prompt B; catálogo de 200, investigación y validación aún pendientes |
| 6. Game Engineering | GDD §8–13 + nuevo prompt C; implementación pendiente |
| 7. Diálogos | GDD §5, banco y algoritmo recuperados; traducciones/revisión pendientes |
| 8. Personajes | GDD §4, fichas mecánicas; fotografías, diseño y animación aprobados pendientes |
| 9. Localización | GDD §6, nueve locales y contrato; glosario y traducciones finales pendientes |
| 10. Orquestación | Regla v1.0 recuperada y v1.1 adaptada; perfil real pendiente |
| 11. AGDDP | No recuperado como paquete de investigación ejecutada. Este handoff es parcial y no lo sustituye. |

## Resolver diferencias antes de implementar

- `Pura Game ` es el contenedor real; `game/` es el workspace propuesto. El protocolo v1.1 reemplaza la ubicación de escritura de los documentos históricos; no modifica fuentes.
- Git opción C prevalece sobre el uso de ramas/worktrees del contrato original.
- Adoptar propuesta Phaser+TypeScript+Vite para E1 salvo ADR con evidencia de alternativa superior. CAP-05 (esbuild) es patrón reutilizable, no obligación de cambiar el stack ni duplicar pipelines.
- El contrato FoodEntity/FoodCase del documento 00 conserva identidad vs escenario, incertidumbre, contacto cruzado explícito, fuentes, estados de revisión y niveles 1–5. No reemplazarlo por el esquema reducido de cuatro clases del preflight sin migración: la incertidumbre no es gluten confirmado.
- Mantener bolsa barajada completa (no solo excluir último índice) para 3–6 variantes por grupo; RNG de diálogos independiente del RNG de partida. «¡Farmeando aura a lo grande!» es la frase emblemática del grupo `streak.10`, no la única ni obligatoriamente la primera de cada ronda.
- Mantener hitos 3/5/10/15/20; ×2 a los diez es confirmado; los demás efectos y valores son balance experimental. No fijar ×3/×4 como requisitos aprobados. Usar configuración `slice-01` inicial.
- E1 usa tres carriles y 90 s propuestos; movimiento libre, joystick con más acciones y coop son extensiones, no se cancelan. Todos los controles se diseñan por adaptadores. El QR LAN no equivale a autenticación ni acceso público.
- Caroina se conserva exacto. Emma utiliza evento seguro con canasta; no presentar daños ni tratamiento médico. Aura es un recurso ficticio, no salud real. Sin datos de género; neutral en nueve idiomas.
- Revisión educativa/lingüística humana, hardware real, permisos de fotos, reglas legales de premios y conectividad real siguen pendientes hasta evidencia. No anunciar lanzamiento público ni campeonato oficial basándose en un demo local.

Los documentos de auditoría mencionan rutas locales e infraestructura de la app: privados, no incluirlos en artefactos web. No copiar credenciales ni dependencias de runtime mediante rutas absolutas a otros proyectos.
