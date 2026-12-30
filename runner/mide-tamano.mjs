// ensayo: el laboratorio con pocas pruebas; NO guarda nada
import { lab } from "./caza-lab.mjs"; const o = await lab(); console.log("ENSAYO " + JSON.stringify((o.reserva2 || []).map((x) => [x.l, x.q, x.n.slice(0, 120)]))); process.exit(0);
