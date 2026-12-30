// ensayo de la Escuela con datos de verdad: ejecuta el laboratorio con pocas pruebas y NO guarda nada
import { lab } from "./caza-lab.mjs";
const t0 = Date.now(), o = await lab(); const e = o.escuela || {}; console.log("ENSAYO " + JSON.stringify({ min: Math.round((Date.now() - t0) / 6e4), fu: e.fu, lec: e.lec, L: (e.L || []).map((x) => [x.gr, x.n, x.t0, x.op, Object.keys(x.x.rx || {}).length]) })); process.exit(0);
