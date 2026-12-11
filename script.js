// la pagina riparte sempre dall'inizio quando si ricarica
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
scrollTo(0, 0);

// ---------- regia dell'apertura ----------
// Tempi in millisecondi: si cambiano qui.
const TEMPI = {
  carica: 2000,       // la barra si riempie (con la percentuale)
  trasforma: 800,     // la barra si trasforma in una rotella bianca (parte mentre la barra finisce di riempirsi)
  raggio: 1200,       // (era 2000, -40%) la rotella si irradia fino a riempire lo schermo di bianco
  dissolvenza: 300,   // il bianco si dissolve e compare la home (brevissimo: il bianco resta poco)
};

(() => {
  const v = document.getElementById('v');
  const intro = document.getElementById('intro');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const body = document.body;

  // il file è già rallentato (0,4x) e a 60 fotogrammi: un ulteriore 0,85 lo rende ancora un po' più lento senza scatti
  if (v) v.defaultPlaybackRate = v.playbackRate = 0.85;

  // chi ha "riduci movimento" nel sistema: niente apertura animata, né video in movimento
  if (reduce) {
    if (v) { v.removeAttribute('autoplay'); v.pause(); }
    if (intro) intro.remove();
    body.classList.add('pronto');
    return;
  }
  if (!intro) { body.classList.add('pronto'); return; }

  document.documentElement.style.setProperty('--dissolvenza', TEMPI.dissolvenza + 'ms');
  if (v) { v.pause(); v.currentTime = 0; }   // il video parte da zero solo quando la home compare

  const barra = intro.querySelector('.barra'), riempi = barra.querySelector('i');
  const pct = intro.querySelector('.pct'), alone = intro.querySelector('.alone'), grana = intro.querySelector('.grana');

  // curve identiche a quelle CSS (cubic-bezier), così tutto il movimento ha la stessa "mano"
  function bez(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const X = t => ((ax * t + bx) * t + cx) * t, Y = t => ((ay * t + by) * t + cy) * t;
    return x => {
      if (x <= 0) return 0; if (x >= 1) return 1;
      let lo = 0, hi = 1, t = x;
      for (let i = 0; i < 24; i++) { const d = X(t) - x; if (Math.abs(d) < 1e-5) break; d > 0 ? hi = t : lo = t; t = (lo + hi) / 2; }
      return Y(t);
    };
  }
  const easeCarica = bez(.4, 0, .2, 1);       // la barra
  const easeIos = bez(.32, .72, 0, 1);        // dissolvenza: partenza decisa, arrivo morbido
  const easeMorph = bez(.45, 0, .15, 1);      // barra → rotella: parte dolce (nessuno strappo di velocità dalla barra) e si posa piano
  const clamp = x => Math.min(1, Math.max(0, x));
  const lerp = (a, b, k) => a + (b - a) * k;

  // misure dell'alone: dimensione fissa, cresce solo con la scala (transform)
  const w = innerWidth, h = innerHeight;
  const D = Math.max(w, h);
  alone.style.width = alone.style.height = D + 'px';
  const s0 = 220 / D;                                        // l'alone nasce da 220 px: il suo centro pieno è grande come la rotella (20 px)
  const angolo = Math.hypot(w, h) / 2;
  const s1 = (angolo / 0.06) / (D / 2);                      // a fine corsa anche l'angolo è bianco pieno (nessuno scatto finale)
  const k = Math.log(s1 / s0);
  const W0 = barra.getBoundingClientRect().width;

  // la trasformazione parte quando la barra è piena al 98%: i due movimenti si fondono, senza fermarsi tra una forma e l'altra
  let lo = 0, hi = 1;
  for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; easeCarica(mid) < .98 ? lo = mid : hi = mid; }
  const tMorph = hi * TEMPI.carica;
  // l'alone si apre dietro la rotella mentre questa finisce di formarsi
  const tRaggio = tMorph + TEMPI.trasforma - 300;
  const tFine = tRaggio + TEMPI.raggio;

  let raf = 0, finito = false;
  const inizio = performance.now();

  function frame(ora) {
    if (finito) return;
    const t = ora - inizio;

    // 1) barra + percentuale
    const e1 = easeCarica(clamp(t / TEMPI.carica));
    riempi.style.transform = `scaleX(${e1})`;
    pct.textContent = String(Math.round(e1 * 100)).padStart(3, '0');

    // 2) la pillola diventa cerchio
    const m = easeMorph(clamp((t - tMorph) / TEMPI.trasforma));
    barra.style.width = lerp(W0, 20, m) + 'px';
    barra.style.height = lerp(4, 20, m) + 'px';
    barra.style.background = `rgba(255,255,255,${.2 + .8 * m})`;
    pct.style.opacity = 1 - clamp(m * 2);

    // 3) l'alone: crescita esponenziale (l'espansione sembra a velocità costante), partenza e arrivo morbidi, mai indietro
    const p = clamp((t - tRaggio) / TEMPI.raggio);
    const e = p * p * (3 - 2 * p);
    const passaggio = clamp((t - tRaggio) / 700);              // l'alone sboccia dietro la rotella, che resta come nucleo bianco: nessuna dissolvenza tra le due forme
    alone.style.opacity = easeIos(passaggio);
    alone.style.transform = `translate(-50%,-50%) scale(${s0 * Math.exp(k * e)})`;
    grana.style.opacity = .07 * (1 - clamp((t - tRaggio) / 900));

    // 4) il fondo sale piano dal nero al bianco nell'ultimo quarto: niente scatto quando l'alone finisce
    const f = clamp((p - .7) / .3), fs = f * f * (3 - 2 * f), c = Math.round(5 + 250 * fs);
    intro.style.background = `rgb(${c},${Math.min(255, Math.round(7 + 248 * fs))},${Math.min(255, Math.round(9 + 246 * fs))})`;

    if (t >= tFine) { pronto(); return; }
    raf = requestAnimationFrame(frame);
  }

  function pronto() {
    if (finito) return;
    finito = true;
    cancelAnimationFrame(raf);
    body.classList.add('pronto');
    if (v) { v.currentTime = 0; v.play().catch(() => {}); }
    intro.style.background = '#fff';
    alone.style.opacity = '0';
    barra.style.opacity = '0';
    pct.style.opacity = '0';
    intro.classList.add('esce');
    setTimeout(() => intro.remove(), TEMPI.dissolvenza + 100);
  }

  raf = requestAnimationFrame(frame);
  intro.addEventListener('click', pronto);   // un clic salta l'apertura
})();

// ---------- scorrimento + cilindro del portfolio ----------
// Tempi in millisecondi: si cambiano qui.
const CILINDRO = {
  giro: 2100,        // il cilindro gira accelerando (era 3000: -30%)
  velocitaMax: 700,  // gradi al secondo a fine accelerazione (era 1080: ora più lento)
  apertura: 1700,    // posizionamento dei pannelli, più morbido    // i pannelli vengono "lanciati" nella disposizione del disegno 2
  decadimento: 5,    // il cilindro non si blocca mai: dopo il giro la rotazione si spegne piano (potenza della curva: più alta = si spegne prima, ma sempre senza scatti)
  scalaGiro: 1.2,     // durante il giro le strisce sono più grandi (+20%)
  larghezzaGiro: 0.5, // durante il giro ogni pannello è una striscia: larghezza = metà di quella piena, quindi si vede solo metà del video
  altezzaGiro: 1.7,   // altezza della striscia, in larghezze piene di pannello (alta e stretta)
  scalaFinale: 1.2,  // dimensione a fine apertura: +20%
  anticipo: 350,     // i pannelli partono mentre il cilindro gira ancora: nessuna "pausa" tra i due movimenti
  velaturaGiro: 0.6, // quanto si vede il video durante il giro (1 = pieno)
};

(() => {
  const body = document.body;
  const sezione = document.getElementById('lavori');
  if (!sezione) return;
  const stage = sezione.querySelector('.stage');
  const cil = sezione.querySelector('.cil');
  const testa = sezione.querySelector('.lav-testa');
  const pan = [...cil.querySelectorAll('.pan')];
  const video = pan.map(p => p.querySelector('video'));
  const vid = pan.map(p => p.querySelector('.vid'));
  // luce dietro al cilindro + guide grafiche 3D (due anelli, alto e basso, e l'asse): si vedono solo mentre gira
  const luce = document.createElement('div'); luce.className = 'luce'; luce.setAttribute('aria-hidden', 'true'); stage.insertBefore(luce, cil);
  const guide = ['anello su', 'anello giu', 'asse'].map(c => { const d = document.createElement('div'); d.className = c; d.setAttribute('aria-hidden', 'true'); cil.appendChild(d); return d; });
  let visCil = 1;
  const velo = document.querySelector('.velo');
  const hero = document.querySelector('.page');
  const bgv = document.querySelector('.bg video, .bg img');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mouseFine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const N = pan.length;
  const clamp = x => Math.min(1, Math.max(0, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const rad = d => d * Math.PI / 180;
  const easeIos = x => 1 - Math.pow(1 - clamp(x), 4);
  const dolceSeno = x => 0.5 - 0.5 * Math.cos(Math.PI * clamp(x));              // partenza e arrivo morbidi, senza il "fermo" iniziale della curva a 5 gradi
  const dolce = x => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10); };
  const a1 = CILINDRO.velocitaMax * CILINDRO.giro / 3000;          // angolo a fine accelerazione
  const E = CILINDRO.velocitaMax * CILINDRO.apertura / (1000 * CILINDRO.decadimento);   // angolo extra mentre la rotazione si spegne (la velocità parte da quella massima: nessuno scatto)
  const totale = a1 + E;
  const fineTutto = CILINDRO.giro + CILINDRO.apertura;

  // ----- misure e disposizione finale (disegno 2: pannelli sfalsati su e giù) -----
  let pw, R, fin = [], altezza, verticale = false, cy0 = 0;
  function misura() {
    const w = stage.clientWidth, vh = innerHeight;
    verticale = w < vh * 0.9 || w < 700;
    pw = verticale ? Math.min(w * 0.62, 340) : Math.min(Math.max(w * 0.2, 200), 320);
    const ph = pw * CILINDRO.scalaFinale * 9 / 16 + 60;
    R = (pw * CILINDRO.larghezzaGiro * CILINDRO.scalaGiro * 0.5) / Math.tan(Math.PI / N) * 1.05;   // strisce strette, molto vicine tra loro sul cilindro
    const scala = [.88, 1.08, .95, 1.12, .92].map(x => x * CILINDRO.scalaFinale);
    fin = [];
    if (!verticale) {
      altezza = Math.max(vh * 1.05, ph * 3.4);
      const passo = Math.min((w - pw * 1.3) / (N - 1), pw * 1.3);
      const su = [-.17, .17, -.12, .19, -.15];
      for (let i = 0; i < N; i++)
        fin.push({ x: (i - (N - 1) / 2) * passo, y: su[i] * altezza, z: i % 2 ? 80 : -90, ry: (i - (N - 1) / 2) * -7, s: scala[i] });
    } else {
      const passo = ph * 1.05;
      altezza = passo * (N - 1) + ph * 1.7;
      for (let i = 0; i < N; i++)
        fin.push({ x: (i % 2 ? 1 : -1) * w * 0.1, y: (i - (N - 1) / 2) * passo, z: i % 2 ? 40 : -50, ry: (i % 2 ? -1 : 1) * 6, s: scala[i] * .78 });
    }
    stage.style.height = altezza + 'px';
    // su telefono la sezione è alta: il cilindro gira in alto (circa al 30% dello schermo), non al centro della sezione
    cy0 = verticale ? -altezza / 2 + pw * CILINDRO.altezzaGiro * CILINDRO.scalaGiro / 2 + 70 : 0;   // su telefono: il cilindro sta subito SOTTO il titolo "Lavori selezionati"; gira solo da lì in poi
    const H = pw * CILINDRO.altezzaGiro * CILINDRO.scalaGiro;        // altezza apparente delle strisce
    luce.style.cssText = `width:${(pw * 3.4).toFixed(0)}px;height:${(H * 1.5).toFixed(0)}px;top:${(altezza / 2 + cy0).toFixed(1)}px`;
    const an = (el, y) => { el.style.cssText = `width:${(2 * R).toFixed(1)}px;height:${(2 * R).toFixed(1)}px;margin:${(-R).toFixed(1)}px 0 0 ${(-R).toFixed(1)}px;transform:translate3d(0,${y.toFixed(1)}px,${(-R).toFixed(1)}px) rotateX(90deg)`; };
    an(guide[0], cy0 - H / 2); an(guide[1], cy0 + H / 2);
    guide[2].style.cssText = `height:${(H * 1.2).toFixed(1)}px;margin-top:${(-H * 0.6).toFixed(1)}px;transform:translate3d(0,${cy0.toFixed(1)}px,${(-R).toFixed(1)}px)`;
    sezione.style.setProperty('--pw', pw + 'px');
    sezione.style.setProperty('--vh', (pw * 9 / 16).toFixed(1) + 'px');   // il pannello ha SEMPRE la misura finale: durante l'apertura cambia solo ciò che si vede (ritaglio e ingrandimento), niente ricalcolo di layout
  }

  // ----- risposta al mouse: ogni pannello segue il puntatore quando gli si avvicina -----
  const mouse = { x: -9999, y: -9999, dentro: false };
  const hov = pan.map(() => ({ k: 0, dx: 0, dy: 0, mx: .5, my: .5 }));
  if (mouseFine && !reduce) {
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.dentro = true; } }, { passive: true });
    document.addEventListener('pointerleave', () => { mouse.dentro = false; });
  }
  function leggiMouse(attivo) {
    for (let i = 0; i < N; i++) {
      const h = hov[i];
      let k = 0, dx = 0, dy = 0, mx = h.mx, my = h.my;
      if (attivo && mouse.dentro) {
        const r = pan[i].getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        dx = (mouse.x - cx) / (r.width / 2); dy = (mouse.y - cy) / (r.height / 2);
        const dist = Math.hypot(dx, dy);
        k = dolce(1 - clamp((dist - 0.9) / 1.6));                 // pieno sopra il pannello, sfuma entro ~2,5 metà-larghezze
        dx = Math.max(-1.6, Math.min(1.6, dx)); dy = Math.max(-1.6, Math.min(1.6, dy));
        mx = clamp((mouse.x - r.left) / r.width); my = clamp((mouse.y - r.top) / r.height);
      }
      h.k += (k - h.k) * 0.12;
      h.dx += (dx - h.dx) * 0.14; h.dy += (dy - h.dy) * 0.14;
      h.mx += (mx - h.mx) * 0.25; h.my += (my - h.my) * 0.25;
    }
  }

  // ----- animazione: t=0 quando il cilindro entra in vista -----
  let fase = 'attesa', t0 = 0, raf = 0, visibile = false;

  function angolo(t) {
    if (t < CILINDRO.giro) { const u = t / CILINDRO.giro; return a1 * u * u * u; }   // accelera: la velocità finale è quella massima
    const u = clamp((t - CILINDRO.giro) / CILINDRO.apertura);
    return a1 + E * (1 - Math.pow(1 - u, CILINDRO.decadimento));                    // si spegne piano, senza fermarsi di colpo
  }

  function disegna(t, ora) {
    const A = angolo(t);
    const u = clamp((t - CILINDRO.giro) / CILINDRO.apertura);
    const fatto = fase === 'fatto';
    const um = clamp((t - (CILINDRO.giro - CILINDRO.anticipo)) / (CILINDRO.apertura + CILINDRO.anticipo));   // avanzamento dell'apertura (in anticipo sul giro)
    // su telefono il cilindro resta ancorato alla pagina (si muove con lo scorrimento in modo nativo, senza ritardi: prima lo tenevo fermo
    // sullo schermo con il codice e su iPhone tremava perché gli eventi di scorrimento arrivano in ritardo)
    const cy = verticale ? cy0 : 0;
    leggiMouse(fatto || (fase === 'apri' && u > .85));
    const vo = lerp(CILINDRO.velaturaGiro, 1, dolceSeno(um * 1.4));
    const gu = clamp(t / CILINDRO.giro), spento = 1 - dolceSeno(um * 1.15);
    luce.style.opacity = (visCil * (0.2 + 0.8 * gu * gu) * spento).toFixed(3);     // retroilluminazione: cresce con la velocità, svanisce quando i pannelli si aprono
    cil.style.setProperty('--an', (spento * clamp(t / 500)).toFixed(3));
    if (verticale) stage.style.perspectiveOrigin = `50% ${(altezza / 2 + lerp(cy, 0, dolce(u))).toFixed(1)}px`;
    else stage.style.perspectiveOrigin = '';
    for (let i = 0; i < N; i++) {
      const base = i * 360 / N;
      const th = base + A;
      const m = dolceSeno(clamp((um - i * 0.03) / (1 - (N - 1) * 0.03)));   // apertura a ventaglio, un pannello dopo l'altro; parte un attimo prima della fine del giro
      const f = fin[i], h = hov[i];
      const fine = base + totale;
      const tgt = fine + (f.ry - (((fine + 180) % 360 + 360) % 360 - 180));     // orientamento finale, via più breve
      const cx = R * Math.sin(rad(th)), cz = R * Math.cos(rad(th)) - R;
      let x = lerp(cx, f.x, m), y = lerp(cy, f.y, m), z = lerp(cz, f.z, m);
      let ry = lerp(th, tgt, m);
      const s = lerp(CILINDRO.scalaGiro, f.s, m);
      let rx = 0;
      if (fatto || (fase === 'apri' && u > .6)) {
        const k = fatto ? 1 : (u - .6) / .4;
        const q = ora / 1000 + i * 1.7;
        y += Math.sin(q * 0.9) * 4 * k;
        x += Math.sin(q * 0.6 + 1) * 1.5 * k;
        rx = Math.sin(q * 0.5) * 0.7 * k;
        // il pannello si inclina verso il mouse, si sposta un poco verso di lui e si avvicina
        ry += h.dx * 4 * h.k;
        rx += -h.dy * 3 * h.k;
        x += h.dx * 5 * h.k; y += h.dy * 3 * h.k;
        z += 25 * h.k;
      }
      const el = pan[i];
      // da striscia alta e stretta a pannello 16:9: il pannello ha sempre la misura finale; si cambiano solo il ritaglio (clip-path) e
      // l'ingrandimento del video (transform), cioè niente layout: è questo che rende il movimento fluido
      if (m < 1 || !h.ferma) {
        const boxH = pw * 9 / 16, stripH = pw * CILINDRO.altezzaGiro, stripW = pw * CILINDRO.larghezzaGiro;
        const sv = lerp(stripH / boxH, 1, m);
        const ty = lerp(-(stripH - boxH) / 2, 0, m), tx = lerp((pw - stripW) / 2, 0, m), rr = lerp(stripW * 0.2, 12, m);
        vid[i].style.clipPath = m >= 1 ? 'none' : `inset(${ty.toFixed(2)}px ${tx.toFixed(2)}px ${ty.toFixed(2)}px ${tx.toFixed(2)}px round ${rr.toFixed(1)}px)`;
        video[i].style.transform = m >= 1 ? '' : `scale(${sv.toFixed(4)})`;
      }
      if (um < 1 || !h.ferma) {
        const fronte = 0.5 + 0.5 * Math.cos(rad(th));                       // 1 = di fronte, 0 = di lato: le strisce laterali sono più scure (profondità)
        el.style.setProperty('--vo', (vo * lerp(0.4 + 0.6 * fronte, 1, m)).toFixed(3));
        el.style.setProperty('--co', easeIos((um - .15) * 1.6).toFixed(3));
        el.style.setProperty('--sh', clamp((um - .6) / .35).toFixed(3));
      }
      el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,${z.toFixed(2)}px) rotateY(${ry.toFixed(3)}deg) rotateX(${rx.toFixed(3)}deg) scale(${s.toFixed(4)}) translate(-50%,-50%)`;
      // aggiorna alone/bagliore solo se cambiano davvero (meno lavoro per frame quando i pannelli sono fermi)
      const kk = h.k.toFixed(3), mm = (h.mx * 100).toFixed(1) + '%', yy = (h.my * 100).toFixed(1) + '%';
      if (kk !== h.kk) { el.style.setProperty('--k', kk); h.kk = kk; }
      if (h.k > 0.004 && (mm !== h.mm || yy !== h.yy)) { el.style.setProperty('--mx', mm); el.style.setProperty('--my', yy); h.mm = mm; h.yy = yy; }
      h.ferma = um >= 1;
    }
  }

  function ciclo(ora) {
    raf = 0;
    if (!visibile) return;
    const t = ora - t0;
    if (fase === 'gira' && t >= CILINDRO.giro) fase = 'apri';
    if (fase === 'apri' && t >= fineTutto) fase = 'fatto';
    disegna(fase === 'fatto' ? fineTutto : t, ora);
    raf = requestAnimationFrame(ciclo);
  }
  function avvia() { if (!raf && visibile && fase !== 'attesa') raf = requestAnimationFrame(ciclo); }
  function suona(si) { video.forEach(v => { if (si) v.play().catch(() => {}); else v.pause(); }); }

  misura();
  disegna(0, 0);
  if (reduce) {
    fase = 'fatto';
    disegna(fineTutto, 0);
  } else {
    new IntersectionObserver(es => {
      const e = es[0];
      visibile = e.isIntersecting;
      suona(visibile);                                            // video e ciclo fermi quando la sezione non si vede
      if (!verticale && e.intersectionRatio >= 0.35 && fase === 'attesa') { fase = 'gira'; t0 = performance.now(); }
      avvia();
    }, { threshold: [0, 0.35] }).observe(stage);
  }
  addEventListener('resize', () => { misura(); disegna(fase === 'attesa' ? 0 : fineTutto, performance.now()); });

  // ----- scorrimento: transizione tra home e lavori, legata alla posizione -----
  let tick = 0;
  function scorri() {
    tick = 0;
    controllaPartenza();
    const p = clamp(scrollY / innerHeight);
    const e = dolce(verticale ? clamp(p * 2.5) : p);        // su telefono la home sparisce prima: il cilindro può partire appena la sezione si affaccia
    if (velo) velo.style.opacity = (e * 0.9).toFixed(3);
    if (hero) {
      hero.style.opacity = (1 - e).toFixed(3);                    // la home si dissolve mentre sale
      hero.style.transform = `translate3d(0,${(e * 40).toFixed(1)}px,0) scale(${(1 - e * 0.05).toFixed(4)})`;
    }
    if (bgv && !reduce) bgv.style.transform = `scale(${(1 + e * 0.09).toFixed(4)})`;   // il video si avvicina piano
    if (verticale) { visCil = clamp((innerHeight * 0.8 - stage.getBoundingClientRect().top) / (innerHeight * 0.2)); cil.style.opacity = visCil.toFixed(3); }
    if (testa) {
      const q = easeIos(1 - sezione.getBoundingClientRect().top / (innerHeight * 0.85));
      testa.style.opacity = q.toFixed(3);
      testa.style.transform = `translate3d(0,${((1 - q) * 28).toFixed(1)}px,0)`;
    }
  }
  // su telefono l'animazione parte quando il cilindro (in alto nella sezione) arriva quasi a metà schermo
  function controllaPartenza() {
    if (fase !== 'attesa' || !verticale || reduce) return;
    const r = stage.getBoundingClientRect();
    if (r.top + altezza / 2 + cy0 < innerHeight * 0.62 && r.bottom > 0) { fase = 'gira'; t0 = performance.now(); visibile = true; suona(true); avvia(); }
  }
  const chiedi = () => { if (!tick) tick = requestAnimationFrame(scorri); };
  addEventListener('scroll', chiedi, { passive: true });
  scorri();

  // ----- rotella del mouse con inerzia (solo con mouse: su iPad/telefono resta lo scorrimento nativo) -----
  if (mouseFine && !reduce) {
    document.documentElement.style.scrollBehavior = 'auto';
    let cur = scrollY, tgt = scrollY, anim = 0, ultimo = 0;
    const max = () => document.documentElement.scrollHeight - innerHeight;
    function passo(ora) {
      const dt = Math.min(48, ora - ultimo || 16); ultimo = ora;
      const d = tgt - cur;
      if (Math.abs(d) < 0.3) { cur = tgt; scrollTo({ top: cur, behavior: 'instant' }); anim = 0; return; }
      cur += d * (1 - Math.exp(-dt / 120));                       // ~120 ms di "scia": morbido ma pronto
      scrollTo({ top: cur, behavior: 'instant' });
      anim = requestAnimationFrame(passo);
    }
    function vai(y) { tgt = Math.min(max(), Math.max(0, y)); if (!anim) { cur = scrollY; ultimo = performance.now(); anim = requestAnimationFrame(passo); } }
    addEventListener('wheel', e => {
      if (e.ctrlKey || !body.classList.contains('pronto')) return;
      e.preventDefault();
      vai((anim ? tgt : scrollY) + e.deltaY * (e.deltaMode === 1 ? 34 : 1));
    }, { passive: false });
    // tastiera, barra di scorrimento: si allinea e prosegue da lì
    addEventListener('scroll', () => { if (!anim) { cur = tgt = scrollY; } }, { passive: true });
    document.querySelectorAll('a[href="#lavori"]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); vai(sezione.offsetTop); }));
  }
})();
