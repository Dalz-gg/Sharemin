/**
 * ノートに貼る「形のシール」（マスキングテープ・ハート・リボン など）を SVG で描く
 * 絵文字は使わず、落ち着いた色の図形で描いています。
 */
import { useId } from 'react';
import Svg, { Circle, ClipPath, Defs, G, Line, Path, Polygon, Rect } from 'react-native-svg';

import { mix } from '@/constants/theme';
import { shapeRatio } from '@/lib/note-design';

function starPoints(points: number, outer: number, inner: number, cx: number, cy: number): string {
  const list: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    list.push(`${(cx + Math.cos(a) * radius).toFixed(2)},${(cy + Math.sin(a) * radius).toFixed(2)}`);
  }
  return list.join(' ');
}

const TAPE_PATH =
  'M2 0 L98 0 L100 4 L97 8 L100 12 L97 16 L100 20 L97 24 L99 28 L1 28 L3 24 L0 20 L3 16 L0 12 L3 8 L0 4 Z';

function Tape({ pattern, color }: { pattern: string; color: string }) {
  const clipId = `tape${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const light = '#FFFFFF';
  return (
    <>
      <Defs>
        <ClipPath id={clipId}>
          <Path d={TAPE_PATH} />
        </ClipPath>
      </Defs>
      <Path d={TAPE_PATH} fill={color} opacity={0.72} />
      <G clipPath={`url(#${clipId})`}>
        {pattern === 'stripe' &&
          Array.from({ length: 14 }, (_, i) => (
            <Line key={i} x1={i * 9 - 10} y1={30} x2={i * 9 + 8} y2={-2} stroke={light} strokeWidth={3} opacity={0.5} />
          ))}
        {pattern === 'dot' &&
          Array.from({ length: 24 }, (_, i) => (
            <Circle key={i} cx={6 + (i % 12) * 8.2 + (Math.floor(i / 12) % 2) * 4} cy={8 + Math.floor(i / 12) * 12} r={2} fill={light} opacity={0.7} />
          ))}
        {pattern === 'check' && (
          <>
            {Array.from({ length: 9 }, (_, i) => (
              <Rect key={`v${i}`} x={i * 12} y={0} width={6} height={28} fill={light} opacity={0.3} />
            ))}
            {Array.from({ length: 3 }, (_, i) => (
              <Rect key={`h${i}`} x={0} y={i * 12} width={100} height={6} fill={light} opacity={0.3} />
            ))}
          </>
        )}
        {pattern === 'grid' && (
          <>
            {Array.from({ length: 14 }, (_, i) => (
              <Line key={`v${i}`} x1={i * 7.5} y1={0} x2={i * 7.5} y2={28} stroke={light} strokeWidth={0.8} opacity={0.6} />
            ))}
            {Array.from({ length: 4 }, (_, i) => (
              <Line key={`h${i}`} x1={0} y1={i * 7.5 + 2} x2={100} y2={i * 7.5 + 2} stroke={light} strokeWidth={0.8} opacity={0.6} />
            ))}
          </>
        )}
      </G>
    </>
  );
}

function ShapeBody({ shape, color }: { shape: string; color: string }) {
  const light = mix(color, '#FFFFFF', 0.45);
  const dark = mix(color, '#000000', 0.2);
  const stroke = { stroke: color, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  switch (shape) {
    case 'tape-plain':
      return <Tape pattern="plain" color={color} />;
    case 'tape-stripe':
      return <Tape pattern="stripe" color={color} />;
    case 'tape-dot':
      return <Tape pattern="dot" color={color} />;
    case 'tape-check':
      return <Tape pattern="check" color={color} />;
    case 'tape-grid':
      return <Tape pattern="grid" color={color} />;
    case 'heart':
      return (
        <Path
          d="M50 88 C20 66 4 48 4 30 C4 16 15 6 28 6 C38 6 46 12 50 20 C54 12 62 6 72 6 C85 6 96 16 96 30 C96 48 80 66 50 88 Z"
          fill={color}
        />
      );
    case 'star':
      return <Polygon points={starPoints(5, 48, 20, 50, 51)} fill={color} strokeLinejoin="round" stroke={color} strokeWidth={4} />;
    case 'sparkle':
      return <Path d="M50 0 C54 34 66 46 100 50 C66 54 54 66 50 100 C46 66 34 54 0 50 C34 46 46 34 50 0 Z" fill={color} />;
    case 'burst':
      return (
        <>
          <Polygon points={starPoints(14, 50, 39, 50, 50)} fill={color} />
          <Circle cx={50} cy={50} r={30} fill="none" stroke={light} strokeWidth={2} strokeDasharray="4 4" />
        </>
      );
    case 'flower':
      return (
        <>
          {Array.from({ length: 5 }, (_, i) => {
            const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
            return <Circle key={i} cx={50 + Math.cos(a) * 25} cy={50 + Math.sin(a) * 25} r={22} fill={color} />;
          })}
          <Circle cx={50} cy={50} r={14} fill={light} />
        </>
      );
    case 'cloud':
      return (
        <Path
          d="M22 58 C8 58 4 44 14 38 C12 24 28 18 36 26 C40 10 64 8 70 24 C82 18 96 28 90 42 C100 48 96 60 84 58 Z"
          fill={color}
          stroke={dark}
          strokeWidth={2}
          strokeLinejoin="round"
        />
      );
    case 'garland':
      return (
        <>
          <Path d="M0 4 Q50 22 100 4" {...stroke} stroke={dark} strokeWidth={1.4} />
          {Array.from({ length: 7 }, (_, i) => {
            const t = 0.08 + (i / 6) * 0.84;
            const x = t * 100;
            const y = 4 + 18 * 2 * t * (1 - t) * 1.0;
            return (
              <Polygon
                key={i}
                points={`${x - 5.5},${y} ${x + 5.5},${y} ${x},${y + 14}`}
                fill={i % 2 === 0 ? color : light}
              />
            );
          })}
        </>
      );
    case 'ribbon':
      return (
        <>
          <Path d="M46 30 L34 58 L40 56 L42 62 Z" fill={dark} />
          <Path d="M54 30 L66 58 L60 56 L58 62 Z" fill={dark} />
          <Path d="M50 28 C38 10 12 4 10 18 C8 32 34 40 50 30 Z" fill={color} />
          <Path d="M50 28 C62 10 88 4 90 18 C92 32 66 40 50 30 Z" fill={color} />
          <Circle cx={50} cy={29} r={7} fill={dark} />
        </>
      );
    case 'wave':
      return <Path d="M2 11 Q14 1 26 11 T50 11 T74 11 T98 11" {...stroke} strokeWidth={4} />;
    case 'arrow':
      return (
        <>
          <Path d="M6 50 C26 10 62 56 88 18" {...stroke} strokeWidth={4} />
          <Path d="M74 14 L89 17 L86 32" {...stroke} strokeWidth={4} />
        </>
      );
    case 'scribble':
      return (
        <Path
          d="M18 34 C14 12 82 4 90 28 C96 50 22 62 10 38 C4 24 40 8 72 12"
          {...stroke}
          strokeWidth={3}
        />
      );
    case 'underline':
      return <Path d="M3 12 C25 4 45 17 65 8 S90 11 97 6" {...stroke} strokeWidth={4} />;
    case 'confetti':
      return (
        <>
          {[
            [10, 14, 0], [28, 40, 1], [46, 10, 2], [64, 34, 0], [84, 12, 1], [18, 58, 2], [52, 56, 1], [78, 58, 0], [92, 40, 2],
          ].map(([x, y, kind], i) =>
            kind === 0 ? (
              <Circle key={i} cx={x} cy={y} r={4} fill={color} />
            ) : kind === 1 ? (
              <Rect key={i} x={x - 4} y={y - 2} width={8} height={4} rx={1} fill={light} transform={`rotate(${i * 25} ${x} ${y})`} />
            ) : (
              <Polygon key={i} points={`${x},${y - 5} ${x + 5},${y + 4} ${x - 5},${y + 4}`} fill={dark} />
            ),
          )}
        </>
      );
    case 'dotline':
      return (
        <>
          {Array.from({ length: 10 }, (_, i) => (
            <Circle key={i} cx={5 + i * 10} cy={4} r={2.6} fill={color} />
          ))}
        </>
      );
    case 'frame':
      return (
        <>
          <Rect x={3} y={3} width={94} height={69} rx={4} fill="none" stroke={color} strokeWidth={3} />
          <Rect x={9} y={9} width={82} height={57} rx={2} fill="none" stroke={color} strokeWidth={1} strokeDasharray="3 3" />
        </>
      );
    case 'branch':
      return (
        <>
          <Path d="M4 44 C30 36 60 24 96 6" {...stroke} stroke={dark} strokeWidth={2} />
          {[0.2, 0.4, 0.6, 0.8].map((t, i) => {
            const x = 4 + 92 * t;
            const y = 44 - 38 * t;
            return (
              <G key={i}>
                <Path d={`M${x} ${y} C${x - 4} ${y - 14} ${x + 8} ${y - 18} ${x + 6} ${y - 4} Z`} fill={color} />
                <Path d={`M${x} ${y} C${x + 6} ${y + 10} ${x + 18} ${y + 6} ${x + 12} ${y - 2} Z`} fill={light} />
              </G>
            );
          })}
        </>
      );
    case 'circle':
      return (
        <>
          <Circle cx={50} cy={50} r={46} fill="none" stroke={color} strokeWidth={4} />
          <Circle cx={50} cy={50} r={38} fill="none" stroke={color} strokeWidth={1.5} strokeDasharray="4 3" />
          <Circle cx={50} cy={50} r={8} fill={color} />
        </>
      );
    case 'corner':
      return (
        <>
          <Path d="M8 92 L8 8 L92 8" {...stroke} strokeWidth={3} />
          <Path d="M18 80 L18 18 L80 18" {...stroke} strokeWidth={1.4} />
          <Circle cx={8} cy={8} r={6} fill={color} />
          <Path d="M30 30 C30 22 40 22 40 30 C40 36 32 36 32 32" {...stroke} strokeWidth={2} />
        </>
      );
    case 'ticket':
      return (
        <>
          <Path d="M0 0 H100 V17 A5.5 5.5 0 0 0 100 28 V45 H0 V28 A5.5 5.5 0 0 0 0 17 Z" fill={color} />
          <Line x1={74} y1={4} x2={74} y2={41} stroke={light} strokeWidth={1.5} strokeDasharray="3 3" />
          <Rect x={8} y={8} width={60} height={29} rx={2} fill="none" stroke={light} strokeWidth={1.2} />
        </>
      );
    case 'speech':
      return (
        <Path
          d="M14 4 H86 Q96 4 96 14 V52 Q96 62 86 62 H44 L24 78 L28 62 H14 Q4 62 4 52 V14 Q4 4 14 4 Z"
          fill={color}
          stroke={dark}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
      );
    case 'label':
      return (
        <>
          <Path d="M0 0 H86 L100 21 L86 42 H0 Z" fill={color} />
          <Circle cx={84} cy={21} r={4} fill={light} />
          <Line x1={8} y1={6} x2={8} y2={36} stroke={light} strokeWidth={1.2} strokeDasharray="2 3" />
        </>
      );
    case 'stamp':
      return (
        <>
          <Circle cx={50} cy={50} r={46} {...stroke} strokeWidth={4} />
          <Circle cx={50} cy={50} r={38} {...stroke} strokeWidth={1.5} />
          <Polygon points={starPoints(5, 18, 8, 50, 52)} fill={color} />
          <Line x1={24} y1={26} x2={76} y2={26} stroke={color} strokeWidth={1.5} strokeDasharray="3 4" />
          <Line x1={24} y1={76} x2={76} y2={76} stroke={color} strokeWidth={1.5} strokeDasharray="3 4" />
        </>
      );
    case 'crown':
      return (
        <>
          <Path d="M8 62 L4 16 L28 38 L50 6 L72 38 L96 16 L92 62 Z" fill={color} stroke={dark} strokeWidth={2} strokeLinejoin="round" />
          <Rect x={8} y={56} width={84} height={10} fill={dark} />
          <Circle cx={50} cy={40} r={5} fill={light} />
          <Circle cx={28} cy={46} r={3.5} fill={light} />
          <Circle cx={72} cy={46} r={3.5} fill={light} />
        </>
      );
    case 'moon':
      return <Path d="M60 6 A44 44 0 1 0 94 70 A36 36 0 1 1 60 6 Z" fill={color} />;
    case 'leaf':
      return (
        <>
          <Path d="M4 56 C10 20 50 0 96 4 C92 40 60 60 4 56 Z" fill={color} />
          <Path d="M8 52 C34 38 60 22 88 10" stroke={light} strokeWidth={2} fill="none" strokeLinecap="round" />
        </>
      );
    case 'hearts':
      return (
        <>
          {[
            [18, 30, 14],
            [50, 22, 20],
            [82, 32, 13],
            [34, 46, 9],
            [68, 48, 8],
          ].map(([cx, cy, r], i) => (
            <Path
              key={i}
              d={`M${cx} ${cy + r * 0.9} C${cx - r * 1.2} ${cy + r * 0.1} ${cx - r} ${cy - r * 0.9} ${cx} ${cy - r * 0.35} C${cx + r} ${cy - r * 0.9} ${cx + r * 1.2} ${cy + r * 0.1} ${cx} ${cy + r * 0.9} Z`}
              fill={i % 2 ? light : color}
            />
          ))}
        </>
      );
    case 'bunting':
      return (
        <>
          <Path d="M0 4 Q50 14 100 4" {...stroke} strokeWidth={1.5} />
          {Array.from({ length: 6 }, (_, i) => {
            const x = 4 + i * 16;
            const y = 5 + Math.sin(((i + 0.5) / 6) * Math.PI) * 5;
            return <Polygon key={i} points={`${x},${y} ${x + 14},${y} ${x + 7},${y + 24}`} fill={i % 2 ? light : color} />;
          })}
        </>
      );
    case 'memo':
      return (
        <>
          <Path d="M6 6 H94 V78 L78 94 H6 Z" fill={light} stroke={color} strokeWidth={2} strokeLinejoin="round" />
          <Path d="M94 78 H78 V94" fill={color} />
          {[30, 46, 62].map((y) => (
            <Line key={y} x1={16} y1={y} x2={84} y2={y} stroke={color} strokeWidth={1.2} opacity={0.6} />
          ))}
          <Rect x={36} y={0} width={28} height={10} fill={color} opacity={0.7} />
        </>
      );
    case 'rainbow':
      return (
        <>
          {[46, 38, 30, 22].map((r, i) => (
            <Path
              key={r}
              d={`M${50 - r} 54 A${r} ${r} 0 0 1 ${50 + r} 54`}
              fill="none"
              stroke={mix(color, '#FFFFFF', i * 0.22)}
              strokeWidth={7}
            />
          ))}
        </>
      );
    default:
      return <Circle cx={50} cy={50} r={40} fill={color} />;
  }
}

/** 形のシールを幅 width で描く（高さは形ごとの比率で決まる） */
export function ShapeSticker({ shape, color, width }: { shape: string; color: string; width: number }) {
  const ratio = shapeRatio(shape);
  return (
    <Svg width={width} height={width * ratio} viewBox={`0 0 100 ${100 * ratio}`}>
      <ShapeBody shape={shape} color={color} />
    </Svg>
  );
}
