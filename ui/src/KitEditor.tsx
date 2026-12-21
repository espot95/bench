/**
 * Il TAVOLO DA LAVORO della maglia (MODULE_STADIUM §3.4 E-bis, E-quater): Stage
 * react-konva sovrapposto alla divisa KitArt, nelle sue unità (viewBox
 * "-6 10 512 806" via scale dello Stage). Le forme restano salvate nel vecchio
 * spazio 100×92 e vengono rimappate sul corpo (DECAL_MAP). Trascini le forme, le
 * scali dagli angoli, le ruoti dalla maniglia; guida di centratura sull'asse della
 * maglia; Canc elimina, Esc deseleziona. Il clip è il busto (maniche escluse).
 */

import type Konva from 'konva';
import { useEffect, useRef, useState } from 'react';
import { Group, Image as KImage, Layer, Line, Path, Stage, Text, Transformer } from 'react-konva';
import type { KitDecal } from '../../src/core/types';
import { DECAL_MAP, TORSO } from './KitArt';
import { DECAL_D, FONT_FAMILY, MAX_TEXT_LEN } from './kitShapes';
function useImg(src?: string): HTMLImageElement | null {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) {
      setImg(null);
      return;
    }
    const im = new window.Image();
    im.onload = () => setImg(im);
    im.src = src;
  }, [src]);
  return img;
}

function DecalNode({
  dc,
  onSelect,
  onDragMove,
  onDragEnd,
  onTransformEnd,
  dragBound,
  nodeRef,
}: {
  dc: KitDecal;
  onSelect: () => void;
  onDragMove: (e: Konva.KonvaEventObject<DragEvent>) => void;
  onDragEnd: (e: Konva.KonvaEventObject<DragEvent>) => void;
  onTransformEnd: (e: Konva.KonvaEventObject<Event>) => void;
  dragBound: (pos: Konva.Vector2d) => Konva.Vector2d;
  nodeRef: (n: Konva.Node | null) => void;
}) {
  const img = useImg(dc.shape === 'logo' ? dc.image : undefined);
  const common = {
    x: dc.x,
    y: dc.y,
    scaleX: dc.scale,
    scaleY: dc.scale,
    rotation: dc.rot ?? 0,
    draggable: true,
    onClick: onSelect,
    onTap: onSelect,
    onDragStart: onSelect,
    onDragMove,
    onDragEnd,
    onTransformEnd,
    dragBoundFunc: dragBound,
  };
  if (dc.shape === 'testo') {
    return (
      <Text
        {...common}
        ref={nodeRef as never}
        text={(dc.text ?? 'TESTO').slice(0, MAX_TEXT_LEN)}
        fontSize={7}
        fontStyle="bold"
        fontFamily={FONT_FAMILY[dc.font ?? 'block']}
        fill={dc.color}
        width={60}
        align="center"
        offsetX={30}
        offsetY={3.5}
      />
    );
  }
  if (dc.shape === 'logo') {
    if (!img) return null;
    const ar = img.width / Math.max(1, img.height);
    const w = ar >= 1 ? 16 : 16 * ar;
    const h = ar >= 1 ? 16 / ar : 16;
    return (
      <KImage
        {...common}
        ref={nodeRef as never}
        image={img}
        width={w}
        height={h}
        offsetX={w / 2}
        offsetY={h / 2}
      />
    );
  }
  return <Path {...common} ref={nodeRef as never} data={DECAL_D[dc.shape]} fill={dc.color} />;
}

const torsoClip = (): [Path2D] => [new Path2D(TORSO)];

export function KitEditor({
  decals,
  selected,
  onSelect,
  onChange,
  onDelete,
  width,
  accent,
}: {
  decals: KitDecal[];
  selected: number | null;
  onSelect: (i: number | null) => void;
  onChange: (i: number, patch: Partial<KitDecal>) => void;
  onDelete: (i: number) => void;
  /** Larghezza in px della divisa disegnata sotto. */
  width: number;
  accent: string;
}) {
  const k = width / 512;
  const height = width * (806 / 512);
  const [guide, setGuide] = useState(false);
  const trRef = useRef<Konva.Transformer>(null);
  const nodeRefs = useRef<Map<number, Konva.Node>>(new Map());

  useEffect(() => {
    const tr = trRef.current;
    if (!tr) return;
    const node = selected !== null ? nodeRefs.current.get(selected) : undefined;
    tr.nodes(node ? [node] : []);
    tr.getLayer()?.batchDraw();
  });

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'Escape') onSelect(null);
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected !== null) onDelete(selected);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [selected, onSelect, onDelete]);

  // Posizioni assolute (px dello Stage) ↔ unità della divisa.
  const dragBound = (pos: Konva.Vector2d): Konva.Vector2d => ({
    x: Math.max((140 + 6) * k, Math.min((360 + 6) * k, pos.x)),
    y: Math.max((40 - 10) * k, Math.min((480 - 10) * k, pos.y)),
  });
  const r1 = (x: number) => Math.round(x * 2) / 2;
  const toSaved = (n: Konva.Node) => ({
    x: r1(DECAL_MAP.ix(n.x())),
    y: r1(DECAL_MAP.iy(n.y())),
  });

  return (
    <Stage
      width={width}
      height={height}
      scaleX={k}
      scaleY={k}
      onMouseDown={(e) => {
        if (e.target === e.target.getStage()) onSelect(null);
      }}
      onTouchStart={(e) => {
        if (e.target === e.target.getStage()) onSelect(null);
      }}
    >
      <Layer x={6} y={-10}>
        <Group clipFunc={torsoClip}>
          {decals.map((dc, i) => (
            <DecalNode
              key={`${i}-${dc.shape}`}
              dc={{
                ...dc,
                x: DECAL_MAP.x(dc.x),
                y: DECAL_MAP.y(dc.y),
                scale: dc.scale * DECAL_MAP.scale,
              }}
              nodeRef={(n) => {
                if (n) nodeRefs.current.set(i, n);
                else nodeRefs.current.delete(i);
              }}
              onSelect={() => onSelect(i)}
              dragBound={dragBound}
              onDragMove={(e) => {
                const x = e.target.x();
                if (Math.abs(x - 250) < 6) {
                  e.target.x(250);
                  setGuide(true);
                } else setGuide(false);
              }}
              onDragEnd={(e) => {
                setGuide(false);
                onChange(i, toSaved(e.target));
              }}
              onTransformEnd={(e) => {
                const n = e.target;
                const scale = Math.max(0.35, Math.min(3.5, n.scaleX() / DECAL_MAP.scale));
                onChange(i, {
                  scale: Math.round(scale * 100) / 100,
                  rot: Math.round(n.rotation()),
                  ...toSaved(n),
                });
              }}
            />
          ))}
        </Group>
        {guide && (
          <Line
            points={[250, 40, 250, 480]}
            stroke="#ffffff"
            opacity={0.6}
            dash={[10, 10]}
            strokeWidth={2.5}
          />
        )}
        <Transformer
          ref={trRef}
          rotateEnabled
          keepRatio
          enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right']}
          anchorSize={9}
          anchorCornerRadius={2}
          anchorStroke={accent}
          anchorFill="#18181b"
          borderStroke={accent}
          borderDash={[3, 2]}
          rotateAnchorOffset={18}
          boundBoxFunc={(oldBox, newBox) => (Math.abs(newBox.width) < 8 ? oldBox : newBox)}
        />
      </Layer>
    </Stage>
  );
}
