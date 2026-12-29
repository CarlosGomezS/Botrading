# Resultados experimentales — Rama `cerebro-prueba` (sobre `#791` `4fdbdce`)

> **Regla de seguridad:** ni `main`, ni `runner/hl-real.mjs`, ni `.github/workflows/*` se han tocado. Ningún cambio está activo en producción ni recomendado para activar tal cual; todo queda aislado aquí para revisión independiente.

---

## 1. Control de correlación + beta a BTC (`runner/cartera-riesgo.mjs`) sobre los **26 métodos reales** (`42vmv0` + resto del podio + `esperaNota`) frente a **veto al azar emparejado (`B = 100`)**

Comando reproducible:
```bash
node runner/prueba-correlacion-podio.mjs
```
Mismas reglas que `caza-lab.mjs` con `PARIDAD=1` (`#790`: filtro volumen/financiación `cara`, `corteProhibido`, `salidaReal`, `pesoVol`, `esc` de cada método). El control al azar bloquea al azar la misma fracción `pBloq` y aplica el mismo multiplicador medio `multMed` a la misma fracción `pRed` en 100 semillas por método.

### Resultado en el podio actual (`podioTr`)

| Método | Tramo | Base (`#791`) | Con correlación | Azar emparejado (`B=100`, mediana) | Corr > Azar (Cal / Sh) |
|---|---|---|---|---|---|
| **`42vmv0`** (n.º 1 real) | Antes (sin secretas) | `+1020,8 %` · DD `17,3 %` · **Cal `8,22`** · Sh `2,79` | `+296,3 %` · DD `13,4 %` · **Cal `4,88`** · Sh `2,24` (`bloq=373 red=235`) | `+293,9 %` · DD `14,2 %` · **Cal `4,73`** · Sh `2,35` | `58 %` / `30 %` |
| **`42vmv0`** (n.º 1 real) | 90 días ocultos | `+31,4 %` · DD `14,6 %` · **Cal `13,83`** | `+19,9 %` · DD `10,2 %` · **Cal `10,64`** | Cal `5,34` | `85 %` |
| **`1k4ocg8`** (n.º 2) | Antes (sin secretas) | `+379,7 %` · DD `18,7 %` · **Cal `4,13`** · Sh `2,16` | `+140,2 %` · DD `10,1 %` · **Cal `3,75`** · Sh `2,04` (`bloq=234 red=132`) | `+118,8 %` · DD `14,4 %` · **Cal `2,29`** · Sh `1,62` | `97 %` / `97 %` |
| **`1k4ocg8`** (n.º 2) | 90 días ocultos | `+51,6 %` · DD `9,5 %` · **Cal `46,27`** | `+25,9 %` · DD `7,9 %` · **Cal `19,70`** | Cal `9,86` | `88 %` |
| **`10rxqbz`** (n.º 3) | Antes (sin secretas) | `+450,9 %` · DD `16,9 %` · **Cal `5,12`** · Sh `2,29` | `+214,7 %` · DD `12,6 %` · **Cal `4,13`** · Sh `1,94` (`bloq=266 red=217`) | `+159,6 %` · DD `13,1 %` · **Cal `3,17`** · Sh `1,82` | `87 %` / `65 %` |
| **`10rxqbz`** (n.º 3) | 90 días ocultos | `+3,3 %` · DD `12,0 %` · **Cal `1,17`** | `−0,0 %` · DD `7,2 %` · **Cal `−0,01`** | Cal `−0,25` | `56 %` |

### Resumen agregado en los **26 métodos** (3 podio + 23 `esperaNota`)

| Métrica | Antes del examen (sin secretas) | 90 días ocultos |
|---|---|---|
| Mejora **Calmar** frente a Base | **2 / 26** (mediana ΔCalmar `−0,57`) | **3 / 26** (mediana ΔCalmar `−5,17`) |
| Baja **DD** frente a Base | **26 / 26** (mediana ΔDD `−6,4 pp`) | **26 / 26** (mediana ΔDD `−1,7 pp`) |
| **Supera al azar emparejado en Calmar** | **13 / 26** (mediana ΔCalmar `+0,06`; `>75 %` semillas: `7/26`) | **14 / 26** (mediana ΔCalmar `+0,55`; `>75 %` semillas: `8/26`) |
| **Supera al azar emparejado en Sharpe** | **10 / 26** (mediana ΔSharpe `−0,08`) | **13 / 26** (mediana ΔSharpe `+0,03`) |
| **Supera al azar emparejado en DD menor** | **19 / 26** (mediana ΔDD `−0,8 pp`) | **13 / 26** (mediana ΔDD `+0,3 pp`) |

**Conclusión honesta:** aunque funcionó muy bien en Tendencia lenta 20/100 (DD `55,7 % → 39,4 %`, Calmar `+50 %`), **sobre los 26 métodos del podio actual NO supera a la base en Calmar (`2/26` antes, `3/26` en 90d) y contra el azar emparejado empata (`13/26` en Calmar, `10/26` en Sharpe)**. En métodos que ya llevan `pesoVol` y filtros de régimen, las oleadas sincronizadas de varias criptos son parte de su ganancia: recortarlas baja la caída a costa de perder más rentabilidad proporcionalmente. **No debe activarse sobre el podio actual.**

---

## 2. Transparencia total sobre `Cerebro ML` (`runner/cerebro.mjs`)

- **Versiones y configuraciones probadas en total:** **2 arquitecturas, 9 ejecuciones totales** (ningún barrido masivo de hiperparámetros):
  - **`v1`** (objetivo 72 h, Ridge + Logit + Meta-Labeler): **5 configuraciones** (`kTr=3`, 1-tramo/2-tramos, sin/con corr, `pct88`/`pct93`).
  - **`v2`** (dos cerebros asimétricos Largo/Corto sobre payoff real de trailing con embargo `720 h = MAX_DUR`): **4 configuraciones** (`kTr=3` sin/con corr `ev0.5%`/`ev0.8%`, `kTr=2.5` con corr).
- **¿Se cambió algo tras ver los 90 días ocultos?**
  - **Sí se vieron los números de los 90 días ocultos al terminar `v1`** (ya impresos en la salida del primer benchmark).
  - El motivo de pasar de `v1` a `v2` fue que **`v1` perdía en el periodo previo (`−12,3 %` a `−26,9 %` en 2024–2025)** por desajuste entre el horizonte objetivo de `72 h` y el trailing de hasta `30 días` — NO por los 90 días ocultos (donde `v1` ya ganaba `+8,6 %` a `+12,4 %`).
  - Aun así, al haberse observado ya los 90 días ocultos, **ese tramo ha perdido su carácter virgen** y cualquier validación real futura tendría que hacerse en papel hacia delante.
- **Resultado honesto de `Cerebro v1` y `v2` (100 % walk-forward sobre 178 monedas, 1.100 días):**
  - `v1` mejor (`CON corr, pct88`): **Antes/Todo `−12,3 %`**, Secretas `−11,7 %`, 90d ocultos `+8,6 %` (`DD 6,8 %`).
  - `v2` (`CON corr, ev0.8%`): **Antes `−49,4 %`**, Todo `−16,4 %`, Secretas `−61,7 %`, 90d ocultos `+18,2 %` (`DD 9,7 %`).
  - **Veredicto:** **NO APRUEBA.** Aunque ambos ganan en los últimos 90 días bajistas, pierden con claridad en 2024–2025 (`Antes`) y en las criptos secretas porque los modelos lineales globales con rasgos macro (`btc_trend`, `mkt_breadth`) intentan predecir giros de Bitcoin con retraso. **No debe pasar a producción ni al podio.**

---

## 3. Trailing en 2 tramos (`salidaDosTramos`)

- Probado en Tendencia lenta 20/100 y en `Cerebro v1`: en 3 años **empeoró** Tendencia lenta (`+36,1 % → +5,0 %`, y a costes `2×` pasó a `−8,5 %`) al cortar las grandes colas derechas. **Descartado.**

---

## 4. `runner/aprendizaje-vivo.mjs` (Empirical Bayes desde liga + Asignador Bayesiano)

- Código limpio y probado unitariamente (`tests/cerebro-prueba-792.test.mjs`, `6/6` pasan).
- Sobre la liga real de hoy (`origin/caza-lab`), `pesosDesdeLiga` frena `🤖 IA` (`×0,69` con 11 casos, media `−1,81 %`) y refuerza `Ruptura de volatilidad` (`×1,26` con 6 casos, media `+1,96 %`).
- **Ojo metodológico:** como bien se señaló en revisión, cualquier aprendizaje desde la liga viva solo puede usarse en **rondas futuras hacia delante** (nunca dentro de backtests históricos ni tocando el examen de los 90 días).
