# hercfit-metrics

Recolección y reporte automático de las métricas del MVP de HercFit.

El repositorio no contiene lógica del producto: solo lee el tablero de ClickUp, los Pull Requests de GitHub y el reporte de pruebas del backend, y produce un reporte semanal con el estado de cada indicador.

El documento normativo de las métricas vive en [`docs/Metricas.md`](docs/Metricas.md) y es la fuente de verdad de las fórmulas y los umbrales que aplica este colector. Ante cualquier discrepancia entre el código y ese documento, el documento manda y el código se corrige.

## Métricas cubiertas

| Métrica | Fuente | Automatización |
| --- | --- | --- |
| 1.1 Cycle Time por HU | ClickUp + commits de GitHub | Completa, con snapshot diario y respaldo por primer commit |
| 1.2 Tasa de revisión de PRs | GitHub | Completa |
| 2.1 Cobertura de reglas de negocio | Reporte JSON de Vitest | Completa |
| 2.2 Eficiencia operativa (UX) | Medición manual E2E | Manual por decisión del SPMP |
| 3.1 Throughput semanal | ClickUp | Completa |
| 3.2 Lead Time | GitHub | Completa, con merge a `develop` |
| 3.3 Cumplimiento de SP | ClickUp + plan de proyecto | Completa, con HU esperadas por semana |

## Cómo se obtiene cada dato

**Cycle Time.** ClickUp no expone el historial de transiciones en el plan del equipo
(`/task/{id}/time_in_status` responde 403), así que el colector guarda un snapshot diario del
estado de cada tarjeta en `state/snapshots/`. La transición a `in progress` se reconstruye por
diferencia entre snapshots; la finalización usa el `date_closed` exacto de ClickUp. Si una HU no
tiene un snapshot en `in progress`, se usa el primer commit de su PR/rama como inicio de respaldo
(`config/hu-starts.json`); es una aproximación que incluye planificación y análisis.

**Lead Time.** Arranca en el pase a `ready to do` y termina cuando la historia se integra en
`develop`. La fecha sale del Pull Request mergeado a esa rama que declara la historia en su cuerpo:

```
HU: 8
Reglas: RN-17, RN-22
```

Si un PR integra varias historias, las declara en la misma línea: `HU: 20, 21`.

Si una historia toca los dos repositorios, la integración se completa con el merge más tardío.
Los días se cuentan **activos**, según `config/calendario.json`: las semanas 4 a 7 del cronograma son
pausas programadas por indisponibilidad del equipo y no suman.

**Throughput.** Es un promedio, no una cuota semanal: se promedian las HUs completadas en las
semanas de desarrollo ya cerradas y el resultado debe ser **mayor a 9**. Las semanas de
planificación y las semanas sin actividad quedan fuera de la muestra, y la semana en curso se
informa pero no se promedia.

**Cumplimiento de SP.** Compara los Story Points planificados de cada semana de desarrollo contra
los SP de las HUs planificadas que alcanzaron `complete` hasta el cierre de esa semana. Las HU de
cada semana salen de `config/hu-plan.json`: la semana 9 incluye el arrastre que quedó pendiente de
la semana 8. Si una semana enumera sus historias, se suman sus SP; si solo declara la cantidad, el
SP del backlog se reparte en proporción. El umbral es **≥ 80 % en cada semana**. El total usa el
backlog único, así que el arrastre no se cuenta dos veces.

**Cobertura de reglas.** Cada test declara las reglas que verifica en su nombre:

```ts
it('[RN-09] no permite planes con fechas solapadas', () => { ... });
```

El colector lee el reporte JSON de Vitest, extrae los tags de los tests que pasaron y los cruza
contra `rules/reglas.json` (36 reglas vigentes; RN-13, RN-19 y RN-20 fueron retiradas del documento
normativo, y RN-36, RN-37 y RN-38 quedaron fuera del alcance del MVP).

**Tasa de revisión.** Cuenta como revisada una PR mergeada a `develop` con al menos **dos aprobaciones de
personas distintas**, excluyendo al autor y a los bots. Se usa el último estado de cada revisor:
un `CHANGES_REQUESTED` posterior invalida un `APPROVED` anterior. El reporte informa la tasa de la
semana y la acumulada del proyecto.

## Configuración

Copiar `.env.example` a `.env` y completar:

| Variable | Obligatoria | Uso |
| --- | --- | --- |
| `CLICKUP_TOKEN` | Sí | Leer el tablero |
| `CLICKUP_LIST_ID` | No | Lista del proyecto (por defecto `901717994296`) |
| `GH_PAT` | Para 1.2 | Leer PRs y reviews de ambos repositorios |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` | No | Alertas |
| `VITEST_RESULTS` | Para 2.1 | Ruta al reporte JSON de Vitest |

En GitHub Actions las mismas variables se cargan como secrets del repositorio.

## Comandos

```bash
yarn install
yarn start            # snapshot + métricas + reporte + Telegram
yarn report --as-of YYYY-MM-DD   # reporte con fecha de corte (el cierre usa la fecha fin del cronograma)
yarn dashboard        # regenera dashboard/index.html desde reports/W*.json
yarn snapshot         # solo snapshot diario
yarn typecheck
yarn rules -- .vitest-results.json                      # reporta cobertura
yarn rules -- .vitest-results.json --story HU-1 --map rules/implemented.json   # gate por HU
yarn rules -- .vitest-results.json --all                # gate final: exige 100 %
```

## Gate de cobertura de reglas

El SPMP exige el **100 % de las reglas del dominio** antes del despliegue final, y que ninguna HU
se considere terminada si una regla que implementa carece de test.

Para que eso sea usable durante el desarrollo, el gate corre **por historia**:

1. `rules/implemented.json` declara qué reglas implementa cada HU.
2. En CI, el paso de la PR ejecuta `yarn rules -- <reporte> --story <HU> --map rules/implemented.json`.
   Si alguna regla declarada no tiene test que pase, el build falla.
3. Antes del despliegue final se ejecuta `--all`, que exige el 100 % de las 36 reglas vigentes.

## Dashboard

`yarn start` también regenera `dashboard/index.html`: un tablero autocontenido con las métricas de
la semana, la comparación semanal/acumulada de revisión de PRs, el historial de reportes y las
alertas. Se arma desde `reports/W*.json`, no necesita servidor y se puede publicar con GitHub Pages.

![Vista del dashboard](dashboard/preview.png)

Publicado en GitHub Pages: <https://prog-avanzada-e-ing-de-software-2026.github.io/hercfit-metrics/dashboard/>

## Limitaciones conocidas

- El inicio del Cycle Time tiene precisión de un día, porque se observa por snapshot diario. Si una HU no pasó por `In Progress` en ninguna corrida, se usa el primer commit de su PR/rama como respaldo (`config/hu-starts.json`); esa fecha es una aproximación e incluye planificación/análisis.
- El Lead Time requiere que el Pull Request declare las historias (`HU: <n>` o `HU: 20, 21`) y que se integren a `develop`. Sin esa declaración la historia no es medible. Además, el pase a `Ready to do` se observa por snapshot diario: una historia que no pasó por ese estado en ninguna corrida tampoco es medible.
- Los snapshots se versionan en el repositorio: sin ellos se pierde el historial de transiciones.
- El Cumplimiento de SP reparte el SP planificado en proporción a las HU esperadas cuando el plan no enumera las historias de cada semana (`config/hu-plan.json`). Si el plan asigna historias concretas, conviene declararlas con `historias` para usar sus SP reales.
- El colector no publica reportes nuevos desde `calendar.fin`: el reporte de cierre se genera con `yarn report --as-of <fecha de fin>`.
