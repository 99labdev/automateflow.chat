import { useFormatter, useTranslations } from 'next-intl';
import {
  Book, Bookmark, Bot, CalendarClock, Camera, Check, ChevronLeft, CircleDashed, Clapperboard, Headset, Heart, House, Images, Link2, Lock,
  MessageCircle, Mic, MoreHorizontal, Phone, Play, Plus, Search, Send, Video, VolumeX, X, Zap,
} from 'lucide-react';

// Telas do iPhone, em pontos (440x956). Nada aqui usa relógio: o Story escreve --p (0 a 1)
// em cada tela conforme a rolagem, e o CSS monta as peças a partir dele.
//   back  = atrás do filme, dentro do vidro
//   front = na frente do filme: as peças voam de fora do aparelho até a tela

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;
type FlyProps = { a: number; b?: number; from?: [number, number, number]; className?: string; children?: React.ReactNode };

/** Peça que voa até o lugar quando p passa de `a` (e sai quando passa de `b`). from = x, y, giro. */
function Fly({ a, b = 9, from = [-260, 160, -16], className = '', children }: FlyProps) {
  const style: Vars = { '--a': a, '--b': b, '--x': `${from[0]}px`, '--y': `${from[1]}px`, '--r': `${from[2]}deg` };
  return <div className={`fly ${className}`} style={style}>{children}</div>;
}

const RIGHT: [number, number, number] = [280, 140, 16];

function Them({ a, b, text, buttons }: { a: number; b?: number; text: string; buttons?: string[] }) {
  return (
    <Fly a={a} b={b} className={`msg them ${buttons ? 'with-buttons' : ''}`}>
      <span>{text}</span>
      {buttons?.map((x) => <b key={x}>{x}</b>)}
    </Fly>
  );
}
const Me = ({ a, b, text }: { a: number; b?: number; text: string }) => <Fly a={a} b={b} from={RIGHT} className="msg me">{text}</Fly>;

type CommentProps = { a: number; user: string; text: string; now: string; reply: string; avatar: React.ReactNode; from?: [number, number, number]; className?: string };

function Comment({ a, user, text, now, reply, avatar, from, className = '' }: CommentProps) {
  return (
    <Fly a={a} b={0.33} from={from} className={`comment ${className}`}>
      {avatar}
      <div><strong>{user} <small>{now}</small></strong><span>{text}</span><small>{reply}</small></div>
      <Heart size={16} />
    </Fly>
  );
}

function Dm({ status, placeholder }: { status: string; placeholder: string }) {
  return (
    <>
      <div className="s-head">
        <ChevronLeft size={32} />
        <img src="/logo.png" alt="" />
        <div><strong>automateflow</strong><span>{status}</span></div>
        <Phone size={25} /><Video size={28} />
      </div>
      <div className="s-input"><i><Camera size={22} /></i><span>{placeholder}</span><Mic size={24} /><Images size={24} /></div>
    </>
  );
}

const THUMBS = [Clapperboard, Images, CircleDashed, Clapperboard];
const MONEY = ['R$ 3.200', 'R$ 2.500', 'R$ 8.500', 'R$ 7.500'];

export default function Screens({ layer }: { layer: 'back' | 'front' }) {
  const format = useFormatter();
  const h = useTranslations('hero');
  const s = useTranslations('schedule');
  const g = useTranslations('agentsShowcase');
  const f = useTranslations('funnel');
  const c = useTranslations('crmShowcase');
  const m = useTranslations('mcp');
  const a = (k: string) => g(`automationSection.${k}`);
  const flow = (k: string) => g(`automationSection.flow.${k}`);
  const ag = (k: string) => g(`agents.${k}`);
  const demo = (k: string) => m(`demo.scenes.${k}`);
  const back = layer === 'back';
  const form = (['name', 'email', 'phone'] as const).map((k) => [flow(`capture.${k}Label`), flow(`values.${k}`)]);

  const screens: Record<string, React.ReactNode> = {
    hero: back ? <Dm status={h('chatDemo.status')} placeholder={a('dmPlaceholder')} /> : (
      <div className="thread">
        <Them a={0} b={1.1} text={h('conversations.c1.greeting')} />
        <Me a={0.2} b={1.22} text={h('conversations.c1.userMessage')} />
        <Them a={0.4} b={1.34} text={h('conversations.c1.response')} buttons={[h('chatDemo.button')]} />
        <Them a={0.6} b={1.46} text={h('conversations.c2.greeting')} />
        <Me a={0.75} b={1.58} text={h('conversations.c2.userMessage')} />
        <Them a={0.88} b={1.7} text={h('conversations.c2.response')} />
      </div>
    ),

    build: null, // os módulos 3D pousam aqui

    content: back ? (
      <>
        <div className="s-title"><strong>{s('calendar.title')}</strong><span>{s('calendar.week')}</span></div>
        <div className="week">
          {(s.raw('calendar.days') as string[]).map((d, i) => (
            <span key={d} className={i > 0 && i < 5 ? 'has' : ''}>{d}<i style={{ '--a': 0.42 + (i - 1) * 0.13 } as Vars} /></span>
          ))}
        </div>
      </>
    ) : (
      <div className="stack at-week">
        {THUMBS.map((Icon, i) => (
          <Fly key={i} a={0.3 + i * 0.13} from={[i % 2 ? 320 : -320, 60, i % 2 ? 18 : -18]} className="card post">
            <i className={`thumb thumb-${i}`}><Icon size={26} /></i>
            <div><strong>{s(`calendar.posts.p${i + 1}.kind`)}</strong><span>{(s.raw('calendar.days') as string[])[i + 1]} · {s(`calendar.posts.p${i + 1}.time`)}</span></div>
            <em>{s('card.status')}</em>
          </Fly>
        ))}
        <Fly a={0.86} from={[0, 300, 0]} className="card detail">
          <strong>{s('card.name')}</strong>
          <span><CalendarClock size={18} />{s('card.when')}</span>
          <span><Zap size={18} />{s('card.automation')}</span>
        </Fly>
      </div>
    ),

    engage: back ? (
      <>
        <div className="page out-left" style={{ '--b': 0.36 } as Vars}>
          <div className="ig-nav"><ChevronLeft size={32} /><strong>{a('postLabel')}</strong></div>
          <div className="ig-head"><i className="ig-ring"><img src="/logo.png" alt="" /></i><strong>automateflow</strong><MoreHorizontal size={24} /></div>
          <div className="ig-media">
            {/* criadora fictícia, gerada por IA; o Story dá o play quando a tela entra */}
            <video src="/ugc/creator-v1.mp4" poster="/ugc/creator-v1.webp" muted loop playsInline preload="none" />
            <b><span>{a('postText')}</span></b>
            <i><VolumeX size={16} /></i>
          </div>
          <div className="ig-actions">
            <Heart size={28} fill="#ff3040" color="#ff3040" /><span>{format.number(1234)}</span>
            <MessageCircle size={27} className="flip" /><span>87</span>
            <Send size={25} /><span>42</span>
            <Bookmark size={27} />
          </div>
          <p className="ig-caption"><strong>automateflow</strong> {flow('caption')}</p>
          <div className="ig-tabs"><House size={29} /><Clapperboard size={28} /><Send size={27} /><Search size={29} /><img src="/logo.png" alt="" /></div>
          <div className="ig-sheet" style={{ '--a': 0.1 } as Vars}>
            <strong>{a('commentsTitle')}</strong>
            <div className="ig-emojis">{['❤️', '🙌', '🔥', '👏', '😢', '😍', '😮', '😂'].map((e) => <span key={e}>{e}</span>)}</div>
            <div className="ig-field"><i>M</i><span>{a('commentPlaceholder')}</span></div>
          </div>
        </div>
        <div className="page in-right" style={{ '--a': 0.33 } as Vars}><Dm status={a('dmActive')} placeholder={a('dmPlaceholder')} /></div>
      </>
    ) : (
      <>
        <div className="stack at-comments">
          <Comment a={0.14} user="joao.dev" text={a('comment2')} now={a('now')} reply={flow('reply')} avatar={<i>J</i>} />
          <Comment a={0.18} user="maria.silva" text={a('comment1').toUpperCase()} now={a('now')} reply={flow('reply')} avatar={<i className="alt">M</i>} from={RIGHT} />
          <Comment a={0.22} user="automateflow" text={a('commentReply')} now={a('now')} reply={flow('reply')} avatar={<img src="/logo.png" alt="" />} className="reply" />
        </div>
        <div className="thread">
          <Them a={0.42} text={flow('dmMessage')} buttons={[flow('followButton')]} />
          <Me a={0.54} text={flow('followButton')} />
          <Them a={0.63} text={flow('notFollowing')} />
          <Me a={0.73} text={flow('followButton')} />
          <Them a={0.83} text={flow('delivered')} buttons={g.raw('automationSection.flow.buttons') as string[]} />
        </div>
      </>
    ),

    lead: back ? (
      <>
        <div className="page web out-left" style={{ '--b': 0.42 } as Vars}>
          <div className="web-bar"><X size={26} /><div><strong>{flow('browserTitle')}</strong><span><Lock size={12} /> app.automateflow.chat</span></div><MoreHorizontal size={24} /></div>
          <div className="form">
            <h4>{flow('capture.title')}</h4>
            <p>{flow('capture.description')}</p>
            {form.map(([label, value], i) => (
              <label key={label}>{label}<span><b style={{ '--a': 0.06 + i * 0.09 } as Vars}>{value}</b></span></label>
            ))}
            <u style={{ '--a': 0.32 } as Vars}>{flow('capture.submit')}</u>
          </div>
        </div>
        <div className="page web in-right out-left" style={{ '--a': 0.39, '--b': 0.72 } as Vars}>
          <div className="web-bar"><X size={26} /><div><strong>{f('vsl.label')}</strong><span><Lock size={12} /> app.automateflow.chat</span></div><MoreHorizontal size={24} /></div>
        </div>
        <div className="page web in-right links-page" style={{ '--a': 0.69 } as Vars}>
          <div className="web-bar"><X size={26} /><div><strong>{f('links.label')}</strong><span><Lock size={12} /> app.automateflow.chat</span></div><MoreHorizontal size={24} /></div>
        </div>
      </>
    ) : (
      <>
        <div className="stack at-web">
          <Fly a={0.46} b={0.69} from={[-300, 40, -14]} className="video"><Play size={40} fill="#fff" /><span>{f('vsl.duration')}</span></Fly>
          <Fly a={0.52} b={0.69} from={[0, 260, 0]} className="vsl-title">{f('vsl.title')}</Fly>
          <Fly a={0.58} b={0.69} from={RIGHT} className="cta">{f('vsl.button')}</Fly>
        </div>
        <div className="stack at-web">
          <Fly a={0.76} from={[0, -200, 0]} className="handle"><img src="/logo.png" alt="" />{f('links.handle')}</Fly>
          {(f.raw('links.items') as string[]).map((x, i) => (
            <Fly key={x} a={0.8 + i * 0.05} from={i % 2 ? RIGHT : undefined} className="card link"><Link2 size={22} />{x}</Fly>
          ))}
        </div>
      </>
    ),

    support: back ? <Dm status={g('phone.agentName')} placeholder={g('phone.message')} /> : (
      <>
        <div className="thread">
          <Them a={0.02} b={0.46} text={ag('multichannel.multichannelMsg1')} />
          <Me a={0.1} b={0.46} text={ag('multichannel.multichannelMsg2')} />
          <Them a={0.17} b={0.46} text={ag('multichannel.multichannelMsg3')} buttons={[g('phone.followupButton')]} />
          <Me a={0.26} b={0.46} text={ag('aimodels.aimodelsMsg2')} />
          <Them a={0.34} b={0.46} text={ag('aimodels.aimodelsMsg3')} />
        </div>
        <div className="thread">
          <Me a={0.5} text={ag('leadcapture.leadcaptureMsg2')} />
          <Fly a={0.56} from={[-420, 0, -20]} className="pill"><Book size={18} />{ag('leadcapture.title')}</Fly>
          <Them a={0.62} text={ag('leadcapture.leadcaptureMsg3')} />
          <Them a={0.72} text={ag('integrations.integrationsMsg1')} />
          <Me a={0.79} text={ag('integrations.integrationsMsg2')} />
          <Fly a={0.84} from={[420, 0, 20]} className="pill human"><Headset size={18} />{ag('integrations.title')}</Fly>
          <Them a={0.89} text={ag('integrations.integrationsMsg3')} />
        </div>
      </>
    ),

    sale: back ? <div className="s-title"><strong>{c('kanban.title')}</strong><span>{c('features.analytics.title')}</span></div> : (
      <div className="stack at-title">
        <div className="kpis">
          <Fly a={0} className="card"><strong>4</strong><span>{c('kanban.totalDeals')}</span></Fly>
          <Fly a={0.07} from={RIGHT} className="card"><strong>R$ 21.700</strong><span>{c('kanban.totalValue')}</span></Fly>
        </div>
        <Fly a={0.14} from={[0, 260, 0]} className="card totals">
          {([['newLeads', 5700], ['negotiating', 8500], ['closed', 7500]] as const).map(([k, v], i) => (
            <div key={k}><span>{c(`kanban.${k}`)}</span><b>R$ {v.toLocaleString('pt-BR')}</b><i style={{ '--w': v / 8500, '--a': 0.24 + i * 0.06 } as Vars} /></div>
          ))}
        </Fly>
        {['ecommerceSetup', 'apiIntegration', 'digitalConsulting', 'crmSystem'].map((k, i) => (
          <Fly key={k} a={0.4 + i * 0.12} from={i % 2 ? RIGHT : undefined} className={`card deal ${k === 'crmSystem' ? 'won' : ''}`}>
            <div><strong>{c(`kanban.cards.${k}`)}</strong><span>{c(`kanban.${i < 2 ? 'newLeads' : i === 2 ? 'negotiating' : 'won'}`)}</span></div><b>{MONEY[i]}</b>
          </Fly>
        ))}
      </div>
    ),

    mcp: back ? (
      <>
        <div className="s-title small"><ChevronLeft size={30} /><strong>AutomateFlow MCP</strong><MoreHorizontal size={24} /></div>
        <div className="s-input"><i className="plain"><Plus size={24} /></i><span>{m('demo.chatgpt.placeholder')}</span><Mic size={24} /></div>
      </>
    ) : (
      <div className="thread">
        <Me a={0.05} text={demo('s1.prompt')} />
        <Fly a={0.24} className="card tool"><Check size={20} />{demo('s1.tools.t1')}</Fly>
        <Fly a={0.33} className="card tool"><Check size={20} />{demo('s1.tools.t2')}</Fly>
        <Fly a={0.44} className="answer"><Bot size={26} /><span>{demo('s1.answer')}</span></Fly>
        <Me a={0.64} text={demo('s3.prompt')} />
        <Fly a={0.78} className="card tool"><Check size={20} />{demo('s3.tools.t1')}</Fly>
        <Fly a={0.86} className="card tool"><Check size={20} />{demo('s3.tools.t2')}</Fly>
      </div>
    ),
  };

  return Object.entries(screens).map(([id, node]) => (
    <div key={id} className={`screen screen-${id}`} data-screen={id}>
      {back && <div className="s-status"><span>9:41</span><i /></div>}
      {node}
    </div>
  ));
}
