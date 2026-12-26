'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import Screens from '@/components/Screens';
import film from '@/data/film.json';

// Filme renderizado em blender/phone.py; os quadros (f) são os quadros-chave daquele arquivo.
const DIR = '/story/v6';
const LAST = 523;
const HERO = 30;
// onde está cada rede no quadro HERO [x, y, largura, altura, atraso]: na abertura cada uma flutua no seu ritmo
const NETS = [[0.112, 0.176, 0.18, 0.186, 0], [0.727, 0.173, 0.19, 0.194, 1.7], [0.088, 0.566, 0.194, 0.189, 3.1], [0.733, 0.523, 0.196, 0.191, 4.6]];
const TRAVEL = 1; // alturas de tela entre um capítulo e outro

type Chapter = {
  id: string; f: number; to?: number; hold: number;
  anchor?: string; // âncoras do menu
  copy?: string; // namespace do texto
  feats?: string[];
};

const CHAPTERS: Chapter[] = [
  { id: 'hero', f: HERO, hold: 0.15 },
  { id: 'build', f: 72, to: 116, hold: 1.8, copy: 'whyChoose' },
  { id: 'content', f: 160, to: 185, hold: 1.4, anchor: 'schedule', copy: 'schedule' },
  { id: 'mcp', f: 213, to: 268, hold: 3, anchor: 'mcp', copy: 'mcp', feats: ['s1', 's2', 's3'].map((k) => `mcp.steps.${k}`) },
  {
    id: 'engage', f: 298, to: 333, hold: 2.6, anchor: 'instagram-automation', copy: 'agentsShowcase.automationSection',
    feats: ['agentsShowcase.automations.commentToDm', 'agentsShowcase.automations.requireFollow'],
  },
  {
    id: 'lead', f: 363, to: 393, hold: 2.1, anchor: 'funnel', copy: 'funnel',
    feats: ['agentsShowcase.automations.leadCapture', 'agentsShowcase.automations.funnel'],
  },
  {
    id: 'support', f: 423, to: 458, hold: 2.7, anchor: 'agents-showcase', copy: 'agentsShowcase',
    feats: ['multichannel', 'aimodels', 'leadcapture', 'integrations'].map((k) => `agentsShowcase.agents.${k}`),
  },
  {
    id: 'sale', f: 493, to: LAST, hold: 1.9, anchor: 'crm-showcase', copy: 'crmShowcase',
    feats: ['pipeline', 'leads', 'analytics', 'tasks'].map((k) => `crmShowcase.features.${k}`),
  },
];

// a partir de que quadro cada tela aparece no aparelho
const SCREENS: [string, number][] = [['hero', 0], ['build', 58], ['content', 134], ['mcp', 199], ['engage', 283], ['lead', 348], ['support', 408], ['sale', 476]];

const AGENTS: Record<string, string> = { claude: 'Claude', chatgpt: 'ChatGPT', gemini: 'Gemini', grokbot: 'Grok Bot', hermes: 'Hermes', openclaw: 'OpenClaw' };

// legendas presas aos objetos 3D: quadros em que aparecem
const TAGS: [string, string, number, number][] = [
  ...['content', 'automations', 'funnels', 'support', 'mcp'].map((k, i): [string, string, number, number] => [k, 'tile', 84 + i * 7, 119]),
  ...['QUERO', 'quero', 'QUERO 🙏', 'quero'].map((_, i): [string, string, number, number] => [`say${i}`, 'say', 287, 305 + i * 4]),
  ...Object.keys(AGENTS).map((k, i): [string, string, number, number] => [`agent_${k}`, 'agent', 206 + i * 3, 266]),
  ['col0', 'col', 490, LAST], ['col1', 'col', 490, LAST], ['col2', 'col', 490, LAST],
];

// início e fim de cada parada, em alturas de tela
const STOPS = CHAPTERS.reduce<[number, number][]>((acc, c, i) => {
  const start = i ? acc[i - 1][1] + TRAVEL : 0;
  return [...acc, [start, start + c.hold]];
}, []);
const LENGTH = STOPS[STOPS.length - 1][1];

function frameAt(v: number) {
  for (let i = 0; i < CHAPTERS.length; i++) {
    const c = CHAPTERS[i];
    const [a, b] = STOPS[i];
    const out = c.to ?? c.f;
    if (v <= b) return c.f + (out - c.f) * Math.max(0, (v - a) / (b - a));
    const next = STOPS[i + 1];
    if (next && v < next[0]) return out + (CHAPTERS[i + 1].f - out) * ((v - b) / (next[0] - b));
  }
  return LAST;
}

// A faixa de cor de cada capítulo rola de verdade, atrás do celular parado: é ela que mostra que a página desce.
// A divisa cruza a tela inteira durante a viagem de um capítulo ao outro (a primeira já aparece no rodapé da abertura).
const BANDS = STOPS.map(([a], i) => (i === 0 ? 0 : i === 1 ? 0.94 : a));
const DARK = ['mcp', 'support', 'sale']; // faixas escuras também no tema claro
/** capítulo cuja faixa cobre a altura y da tela (0 = topo, 1 = rodapé) */
const bandAt = (v: number, y: number) => BANDS.reduce((now, top, i) => (v + y >= top ? i : now), 0);
/** quanto do capítulo já passou (0 a 1), começando um pouco antes de ele parar */
const progress = (i: number, v: number) => clamp((v - STOPS[i][0] + 0.35) / (CHAPTERS[i].hold + 0.3));
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => x * x * (3 - 2 * x);
const night = (f: number) => ease(clamp((f - 391) / 30)) * (1 - ease(clamp((f - 461) / 26)));

const anchors = film.a as Record<string, { f: number; p: number[][] }>;
const SIGNUP = 'https://app.automateflow.chat/accounts/signup/';

/** matrix3d que cola um plano de 440x956 na tela do iPhone; null quando ela está de costas */
function pin(f: number, size: number) {
  const m = film.m[f];
  const at = (x: number, y: number) => {
    const w = m[2] * x + m[5] * y + m[11];
    return [(m[0] * x + m[3] * y + m[9]) / w, (m[1] * x + m[4] * y + m[10]) / w];
  };
  const [o, r, d] = [at(0, 0), at(440, 0), at(0, 956)];
  if ((r[0] - o[0]) * (d[1] - o[1]) - (r[1] - o[1]) * (d[0] - o[0]) < 0.004) return null;
  const col = (c: number) => [m[c * 3] * size, m[c * 3 + 1] * size, c === 2 ? 1 : 0, m[c * 3 + 2]];
  return `matrix3d(${[0, 1, 2, 3].flatMap(col).map((x) => +x.toFixed(7)).join()})`;
}

export default function Story() {
  const t = useTranslations();
  const root = useRef<HTMLElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [feat, setFeat] = useState(0);

  useEffect(() => {
    const el = root.current!;
    const cv = canvas.current!;
    const ctx = cv.getContext('2d')!;
    const html = document.documentElement;
    const closing = document.querySelector('.closing');
    const planes = [...box.current!.querySelectorAll<HTMLElement>('.plane')];
    const screens = [...box.current!.querySelectorAll<HTMLElement>('.screen')];
    const tags = TAGS.map(([id]) => box.current!.querySelector<HTMLElement>(`[data-tag="${id}"]`)!);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const chapters = CHAPTERS.map((c) => el.querySelector<HTMLElement>(`[data-chapter="${c.id}"]`)!);
    const marks = [...el.querySelectorAll<HTMLElement>('.rail i')];
    const small = Math.min(innerWidth, innerHeight) * devicePixelRatio < 1000 || innerWidth < 700;
    const px = small ? 720 : 1280;
    cv.width = cv.height = px;

    let alive = true;
    let raf = 0;
    let vw = 0, vh = 0, size = 0;
    let drawn = -1;
    // a altura sai da própria seção: no celular, innerHeight muda com a barra do navegador e 100vh não
    const past = () => -el.getBoundingClientRect().top / (el.offsetHeight / (LENGTH + 1));
    const scrolled = () => clamp(past(), 0, LENGTH);
    let intro = calm || scrolled() > 0.1 ? -1 : 0; // -1: já passou
    let at = scrolled(); // rolagem suavizada: o filme e as telas saem dela
    let cur = intro < 0 ? frameAt(at) : 0;
    let last = 0;
    let alivePose = 0, clock = 0; // balanço da abertura: força (0 a 1) e tempo

    // ---- carga: abertura, depois um em cada 10, depois o resto ----
    const blobs: (Blob | undefined)[] = [];
    const maps = new Map<number, ImageBitmap>();
    const busy = new Set<number>();
    const queue = [...new Set(calm
      ? CHAPTERS.flatMap((c) => (c.to ? [c.f, c.to] : [c.f]))
      : [
          ...Array.from({ length: HERO + 1 }, (_, i) => (intro < 0 ? Math.round(cur) : i)),
          ...Array.from({ length: LAST / 10 + 1 }, (_, i) => i * 10),
          ...Array.from({ length: LAST + 1 }, (_, i) => i),
        ])];
    const pull = async () => {
      while (alive && queue.length) {
        const f = queue.shift()!;
        try {
          const r = await fetch(`${DIR}/${small ? 'sm' : 'lg'}/${String(f).padStart(4, '0')}.webp`);
          if (r.ok) blobs[f] = await r.blob();
        } catch { /* sem este quadro: o vizinho mais próximo cobre */ }
        wake();
      }
    };

    const nearest = (f: number, has: (i: number) => boolean) => {
      for (let d = 0; d <= LAST; d++) {
        if (has(f - d)) return f - d;
        if (has(f + d)) return f + d;
      }
      return -1;
    };

    // só a vizinhança do quadro atual fica decodificada na memória
    const decode = (f: number, dir: number) => {
      const near = nearest(f, (i) => !!blobs[i]);
      const want = [near];
      for (let d = 1; d <= 10; d++) want.push(f + d * dir);
      for (let d = 1; d <= 4; d++) want.push(f - d * dir);
      for (const i of want) {
        if (!blobs[i] || maps.has(i) || busy.has(i) || busy.size > 5) continue;
        busy.add(i);
        createImageBitmap(blobs[i]!)
          .then((b) => (alive ? void maps.set(i, b) : b.close()), () => { blobs[i] = undefined; })
          .finally(() => { busy.delete(i); wake(); });
      }
      for (const [i, b] of maps) {
        if (Math.abs(i - f) > 16 && i !== near && i !== drawn) { b.close(); maps.delete(i); }
      }
    };

    const measure = () => {
      vw = html.clientWidth; vh = innerHeight;
      wake();
    };

    // no desktop o palco fica parado à direita; no celular, centralizado e com zoom por capítulo
    const place = (f: number) => {
      const wide = vw > 820;
      const near = (a: number, b: number) => ease(clamp((f - a) / 25)) * (1 - ease(clamp((f - b) / 25)));
      const hero = 1 - ease(clamp((f - 34) / 26)); // no celular o título ocupa meia tela
      size = wide ? Math.min(vh * 0.98, vw * 0.64) : Math.min(vh * 0.74, vw * 1.7) * (1 - 0.27 * hero - 0.34 * near(186, 272) - 0.2 * near(276, 305) - 0.26 * near(468, LAST));
      const cx = vw * (wide ? 0.655 + 0.025 * hero : 0.5); // na abertura, folga entre o título e os ícones
      const cy = vh * (wide ? 0.535 : 0.4 - 0.085 * hero);
      const s = box.current!.style;
      s.width = s.height = `${size}px`;
      const k = alivePose, w = clock;
      s.transform = `translate3d(${cx - size / 2}px, ${cy - size / 2 + k * size * 0.009 * Math.sin(w * 1.25)}px, 0)`
        + (k ? ` perspective(${size * 1.6}px) rotateY(${k * 6 * Math.sin(w * 0.8)}deg) rotateX(${k * 2.2 * Math.sin(w * 1.05 + 1)}deg) rotateZ(${k * 0.7 * Math.sin(w * 0.65)}deg)` : '');
      s.setProperty('--s', `${size}px`);
      // com chão em cena, a sombra passa da borda direita do quadro: dissolve mais largo ali
      const ground = 1 - clamp((f - HERO) / 18);
      s.setProperty('--edge', `${8 + 3 * ground}%`);
    };

    // redesenha o quadro da abertura com cada rede fora do lugar: recorta o ícone e cola deslocado
    const float = () => {
      const img = maps.get(HERO)!;
      ctx.clearRect(0, 0, px, px);
      ctx.drawImage(img, 0, 0, px, px);
      if (!alivePose) return;
      for (const [x, y, w, h] of NETS) ctx.clearRect(x * px, y * px, w * px, h * px);
      for (const [x, y, w, h, d] of NETS) {
        const c = clock + d;
        ctx.save();
        ctx.translate((x + w / 2 + alivePose * 0.006 * Math.sin(c * 0.9)) * px, (y + h / 2 + alivePose * 0.014 * Math.sin(c * 1.5)) * px);
        ctx.rotate(alivePose * 0.06 * Math.sin(c * 1.1 + 1));
        ctx.drawImage(img, x * img.width, y * img.height, w * img.width, h * img.height, -w / 2 * px, -h / 2 * px, w * px, h * px);
        ctx.restore();
      }
    };

    // tudo que é HTML segue o quadro desenhado, para não descolar do filme
    const attach = (f: number, v: number) => {
      const m = pin(f, size);
      for (const p of planes) {
        p.style.visibility = m ? '' : 'hidden';
        if (m) p.style.transform = m;
      }
      const id = SCREENS.reduce((now, [k, from]) => (f >= from ? k : now), 'hero');
      const i = CHAPTERS.findIndex((c) => c.id === id);
      const p = calm ? 1 : id === 'hero' ? clamp((f - 10) / 20) + clamp((f - 36) / 20) : progress(i, v);
      for (const s of screens) {
        const on = s.dataset.screen === id;
        s.dataset.on = String(on);
        const clip = s.querySelector('video');
        if (clip && on && !calm) { if (clip.paused) clip.play().catch(() => {}); } // sem autoplay (modo economia), fica o poster
        else clip?.pause();
        if (on) s.style.setProperty('--p', p.toFixed(4));
      }
      TAGS.forEach(([k, , lo, hi], n) => {
        const on = f >= lo && f <= hi;
        tags[n].dataset.on = String(on);
        if (!on) return;
        const a = anchors[k];
        const q = a.p[clamp(f - a.f, 0, a.p.length - 1)];
        tags[n].style.transform = `translate3d(${q[0] * size}px, ${q[1] * size}px, 0)`;
      });
    };

    const tick = (now: number) => {
      raf = 0;
      const dt = Math.min(64, now - (last || now - 16));
      last = now;
      const v = scrolled();
      if (intro >= 0) {
        if (v > 0.1) intro = -1;
        else if (blobs[HERO] && blobs[Math.min(HERO, Math.ceil(cur) + 3)]) intro += dt / 2300;
        if (intro >= 1) intro = -1;
      }
      const ch = bandAt(v, 0.5);
      setActive(ch);
      // o texto sobe colado na faixa dele; no celular anda menos, para não passar por cima do aparelho
      const wide = vw > 820;
      chapters.forEach((c, i) => {
        const away = v - clamp(v, STOPS[i][0], STOPS[i][1]);
        const seen = 1 - clamp((Math.abs(away) - (wide ? 0.4 : 0.05)) / (wide ? 0.3 : 0.22));
        c.style.visibility = seen ? 'visible' : 'hidden';
        c.style.opacity = String(seen);
        c.style.setProperty('--dy', `${-away * vh * (wide ? 1 : 0.35)}px`);
      });
      marks.forEach((m, i) => { m.style.transform = `scaleY(${clamp((v - BANDS[i + 1] + 0.5) / (CHAPTERS[i + 1].hold + TRAVEL))})`; });
      setFeat(Math.min((CHAPTERS[ch].feats?.length ?? 1) - 1, Math.floor(progress(ch, v) * (CHAPTERS[ch].feats?.length ?? 1))));
      const goal = calm ? STOPS[STOPS.reduce((best, [a], i) => (v >= a - TRAVEL / 2 ? i : best), 0)][0] : v;
      const forward = goal >= at;
      // parado na abertura o celular balança; ao rolar, ele volta ao eixo antes de o filme andar
      const resting = !calm && intro < 0 && goal <= STOPS[0][1] && at <= STOPS[0][1];
      clock += dt / 1000;
      alivePose += ((resting ? 1 : 0) - alivePose) * (1 - Math.exp(-dt / (resting ? 900 : 90)));
      if (!resting && alivePose < 0.02) alivePose = 0;
      const wait = !resting && alivePose > 0.15 && at <= STOPS[0][1];
      at = calm ? goal : wait ? Math.min(goal, STOPS[0][1]) : at + (goal - at) * (1 - Math.exp(-dt / 110));
      if (Math.abs(goal - at) < 0.0005) at = goal;
      cur = intro >= 0 ? HERO * (1 - (1 - intro) ** 3) : frameAt(at);

      const f = Math.round(cur);
      decode(f, forward ? 1 : -1);
      const show = nearest(f, (i) => maps.has(i));
      if (show === HERO) {
        float();
        drawn = show;
      } else if (show >= 0 && show !== drawn) {
        ctx.clearRect(0, 0, px, px);
        ctx.drawImage(maps.get(show)!, 0, 0, px, px);
        drawn = show;
      }
      place(cur);
      if (drawn >= 0) attach(drawn, at);
      stage.current!.dataset.night = String(night(cur) > 0.5);
      stage.current!.dataset.glow = String([0, 1].every((y) => !DARK.includes(CHAPTERS[bandAt(v, y)].id)));
      stage.current!.dataset.ink = DARK.includes(CHAPTERS[ch].id) ? 'light' : 'dark';
      const atClosing = !!closing && closing.getBoundingClientRect().top < 34; // o menu passa sobre o fechamento escuro
      const top = past() < LENGTH + 0.96 ? CHAPTERS[bandAt(v + Math.max(0, past() - LENGTH), 0.04)].id : '';
      if (top) html.dataset.band = top; else delete html.dataset.band;
      if (DARK.includes(top) || atClosing) html.dataset.scene = 'night'; else delete html.dataset.scene;

      if (intro >= 0 || alivePose || resting || at !== goal || (drawn !== f && busy.size)) wake(); else last = 0;
    };
    const wake = () => { if (alive && !raf) raf = requestAnimationFrame(tick); };

    addEventListener('scroll', wake, { passive: true });
    addEventListener('resize', measure);
    measure();
    for (let i = 0; i < 8; i++) pull();

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      removeEventListener('scroll', wake);
      removeEventListener('resize', measure);
      maps.forEach((b) => b.close());
      delete html.dataset.scene;
      delete html.dataset.band;
    };
  }, []);

  const tagText = (id: string, kind: string) =>
    kind === 'tile' ? (id === 'mcp' ? 'MCP' : t(`whyChoose.cards.${id}.title`))
      : kind === 'say' ? t(`agentsShowcase.automationSection.comment${id === 'say2' ? 2 : 1}`)
        : kind === 'agent' ? AGENTS[id.slice(6)]
        : t(`crmShowcase.kanban.${['newLeads', 'negotiating', 'closed'][+id[3]]}`);

  return (
    <section ref={root} className="story" style={{ height: `${(LENGTH + 1) * 100}vh` }}>
      {CHAPTERS.map((c, i) => (
        <div key={c.id} className="band" data-band={c.id} style={{ top: `${BANDS[i] * 100}vh`, height: `${((BANDS[i + 1] ?? LENGTH + 1) - BANDS[i]) * 100}vh` }} aria-hidden="true" />
      ))}
      {CHAPTERS.map((c, i) => i > 0 && (
        <span key={c.id} id={c.anchor ?? c.id} className="story-anchor" style={{ top: `${(STOPS[i][0] + 0.05) * 100}vh` }} />
      ))}

      <div className="stage" ref={stage}>
        <div className="film-mask">
        <div className="film" ref={box} aria-hidden="true">
          <div className="plane plane-back"><Screens layer="back" /></div>
          <canvas ref={canvas} />
          <noscript><img src={`${DIR}/lg/0030.webp`} alt="" /></noscript>
          <div className="plane plane-front"><Screens layer="front" /></div>
          {TAGS.map(([id, kind]) => <div key={id} className={`tag tag-${kind}`} data-tag={id}><span>{tagText(id, kind)}</span></div>)}
        </div>
        </div>

        <div className="chapter chapter-hero" data-chapter="hero">
          <h1>{t('hero.title')} {t('hero.titleHighlight')}</h1>
          <p>{t('hero.subtitle')}</p>
          <div className="chapter-actions">
            <a href={SIGNUP} className="btn btn-primary">{t('hero.cta.trial')}</a>
            <a href="#mcp" className="text-link">{t('hero.cta.mcp')}</a>
          </div>
        </div>

        {CHAPTERS.map((c, i) => c.copy && (
          <div key={c.id} className={`chapter ${c.feats ? 'has-feats' : ''}`} data-chapter={c.id}>
            {t.has(`${c.copy}.step`) && <p className="step">{t(`${c.copy}.step`)}</p>}
            <h2>{t(`${c.copy}.title`)}</h2>
            <p>{t(`${c.copy}.subtitle`)}</p>
            {c.feats && (
              <ul className="feats">
                {c.feats.map((k, n) => (
                  <li key={k} data-on={active === i && feat === n}><strong>{t(`${k}.title`)}</strong><span>{t(`${k}.description`)}</span></li>
                ))}
              </ul>
            )}
            {c.id === 'mcp' && <a href={SIGNUP} className="btn btn-primary">{t('mcp.cta')}</a>}
          </div>
        ))}

        <nav className="rail" aria-label={t('nav.menu')}>
          {CHAPTERS.map((c, i) => c.copy && (
            <a key={c.id} href={`#${c.anchor ?? c.id}`} title={t(`${c.copy}.title`)} aria-label={t(`${c.copy}.title`)} aria-current={active === i ? 'step' : undefined} style={{ flexGrow: c.hold }}><i /></a>
          ))}
        </nav>
      </div>
    </section>
  );
}
