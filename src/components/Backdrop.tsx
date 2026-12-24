// Cenário atrás do celular: cada capítulo tem o seu, feito só com tons da própria faixa.
// Sobe junto com a página; as peças com --z sobem um pouco mais rápido ou mais devagar e dão profundidade.

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;
// x e y do centro (% da faixa), largura e altura (em --u, ~1% da altura da tela), giro, profundidade (em --u)
type Piece = [x: number, y: number, w: number, h: number, r?: number, z?: number];

const Pieces = ({ kind, list }: { kind: string; list: Piece[] }) => list.map(([x, y, w, h, r = 0, z = 0], i) => {
  const style: Vars = { left: `${x}%`, top: `${y}%`, '--w': w, '--h': h, '--rot': `${r}deg`, '--z': z };
  return <i key={i} className={`bd bd-${kind}`} style={style} />;
});

// blocos soltos no começo da faixa, encaixados no fim
const TILES: Piece[] = [
  [12, 7, 30, 30, -24, 30], [44, 13, 17, 17, 31, -14], [90, 11, 38, 38, 17, 18], [66, 22, 13, 13, -38, 34],
  [28, 28, 22, 22, 14, -10], [4, 38, 26, 26, -12, 20], [94, 36, 24, 24, -21, -12], [47, 41, 20, 20, 9, 16],
  [20, 52, 25, 25, 6, 8], [82, 53, 27, 27, -7, 10],
];

// comentários de todo tamanho, cada vez mais cheios
const BUBBLES: Piece[] = [
  [10, 7, 34, 16, -5, 22], [88, 5, 24, 12, 6, -12], [47, 15, 18, 9, 4, 34], [96, 20, 42, 19, -4, 14], [22, 25, 22, 11, 7, -14],
  [3, 36, 38, 17, 4, 26], [50, 34, 15, 8, -8, -10], [84, 36, 20, 10, 5, 36], [34, 45, 28, 13, -4, 10], [97, 50, 30, 14, 6, -16],
  [9, 56, 20, 10, -6, 34], [49, 58, 22, 11, 6, 20], [80, 62, 36, 17, -5, 8], [24, 68, 40, 18, 4, 18], [2, 79, 24, 12, 8, -12],
  [52, 77, 16, 8, -7, 36], [94, 78, 26, 12, 4, 24], [34, 87, 26, 12, -5, -8], [76, 90, 22, 11, 7, 16], [10, 94, 34, 15, -4, 28],
];

// à esquerda fica o texto: ali só estrelas pequenas
const STARS: Piece[] = [
  [8, 9, 3, 3, 0, 20], [30, 5, 3, 3, 0, -10], [48, 12, 5, 5, 0, 34], [93, 27, 4, 4, 0, -14], [18, 22, 3, 3, 0, -12], [40, 28, 3, 3, 0, 26],
  [5, 35, 3, 3, 0, 12], [86, 40, 8, 8, 0, 30], [26, 43, 3, 3, 0, 8], [50, 47, 3, 3, 0, -10], [12, 54, 3, 3, 0, 32], [96, 55, 5, 5, 0, -12],
  [38, 60, 3, 3, 0, 18], [82, 66, 4, 4, 0, 36], [22, 69, 3, 3, 0, -8], [47, 75, 8, 8, 0, 24], [4, 78, 3, 3, 0, 10], [92, 81, 9, 9, 0, 18],
  [30, 86, 3, 3, 0, -12], [14, 92, 3, 3, 0, 28], [55, 93, 4, 4, 0, 12],
];

// recuo e largura de cada linha de "código" (% da faixa)
const CODE: [number, number, number?][] = [
  [4, 26], [9, 38, 12], [9, 22], [14, 46], [14, 18, 24], [14, 34], [9, 12], [4, 8], [4, 30, 16], [9, 52], [14, 20], [14, 28, 18], [19, 40], [14, 10], [9, 24], [4, 44], [4, 14, 30],
];
const CALENDAR = new Set([2, 8, 11, 15, 17, 23, 26, 28, 34, 37, 39, 45, 47, 50, 54]);

// setas que crescem conforme a venda avança
const ARROWS: Piece[] = [
  [66, 8, 34, 20, 0, 6], [66, 19, 48, 27, 0, 8], [66, 32, 64, 35, 0, 10], [66, 47, 84, 45, 0, 12], [66, 65, 108, 57, 0, 14], [66, 87, 136, 70, 0, 16],
];

export default function Backdrop({ id }: { id: string }) {
  switch (id) {
    case 'build':
      return (
        <>
          <Pieces kind="tile" list={TILES} />
          <div className="bd-grid">{Array.from({ length: 24 }, (_, i) => <i key={i} />)}</div>
        </>
      );
    case 'content':
      return <div className="bd-calendar">{Array.from({ length: 56 }, (_, i) => <i key={i} data-on={CALENDAR.has(i)} />)}</div>;
    case 'engage':
      return <Pieces kind="bubble" list={BUBBLES} />;
    case 'lead':
      return (
        <svg className="bd-path" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d="M-8 6 H72 C104 6 104 24 72 24 H26 C-6 24 -6 43 26 43 H78 C108 43 108 62 78 62 H22 C-8 62 -8 81 22 81 H60 C80 81 82 90 82 104" />
        </svg>
      );
    case 'support':
      return (
        <>
          <i className="bd-moon" />
          <Pieces kind="star" list={STARS} />
        </>
      );
    case 'sale':
      return <Pieces kind="arrow" list={ARROWS} />;
    case 'mcp':
      return (
        <div className="bd-code">
          {CODE.map(([left, w, extra], i) => <div key={i} style={{ paddingLeft: `${left}%` }}><i style={{ width: `${w}%` }} />{extra && <i style={{ width: `${extra}%` }} />}</div>)}
        </div>
      );
    default:
      return null; // a abertura fica limpa
  }
}
