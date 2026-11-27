import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Magnet, Plus, X } from 'lucide-react';
import {
  BRepMesh,
  OrthographicProjectionResult,
  SectionPlaneConfig,
  SectionPlaneOrientation,
  SectionResult,
  SolidInstance,
  SolidParameters,
  SolidSubtype,
  TriedroConfig,
  Vec3,
} from '../types/geometry';
import { buildSolidBRep, createDefaultCustomMesh, getDidacticFaceColor } from '../engine/solidsGeometry';
import { composeSolidMatrix, transformPoint, vec3Dot, vec3Normalize } from '../engine/transforms3d';
import {
  computeSectionPlaneFrame,
  computeSectionPlane3DIntersections,
  cleanSectionPolygonVertices,
} from '../engine/sectionEngine';
import {
  ActiveSnap,
  computeMagneticSnap,
  MAGNETIC_SNAP_DEFAULT_TOLERANCE,
  playTactileSnapFeedback,
} from '../engine/magneticSnapEngine';
import { build3DSolidDimensions } from '../engine/dimensionLines3D';
import { getSheetPalette } from '../engine/exporter';
import {
  CadCatalogFlyout,
  CadInspectorFloating,
  CadSceneOutlinerFlyout,
} from './CadFloatingPanels';
import { CadSectionFloatingPanel } from './CadSectionFloatingPanel';
import { CadUnfoldAnimationPanel } from './CadUnfoldAnimationPanel';
import { CadTrueSectionAnimationPanel } from './CadTrueSectionAnimationPanel';
import { CadObserverModePanel, ObserverPlane } from './CadObserverModePanel';
import { AuthorSignature } from './AuthorSignature';

export interface TriedroViewport3DProps {
  solids: SolidInstance[];
  selectedSolidId: string | null;
  onSelectSolid: (id: string | null) => void;
  onUpdateSolidPosition: (id: string, newPos: Vec3) => void;
  triedroConfig: TriedroConfig;
  onUpdateTriedroConfig: (patch: Partial<TriedroConfig>) => void;
  projectionResult: OrthographicProjectionResult;
  onGenerateProjectionClick?: () => void;
  // CAD Tools & Actions integration:
  onAddSolid?: (subtype: SolidSubtype) => void;
  onDuplicateSolid?: (id: string) => void;
  onDeleteSolid?: (id: string) => void;
  onToggleSolidVisibility?: (id: string) => void;
  onUpdateSolidName?: (id: string, name: string) => void;
  onUpdateSolidColor?: (id: string, color: string) => void;
  onUpdateSolidParams?: (id: string, patch: Partial<SolidParameters>) => void;
  onUpdateSolidSubtype?: (id: string, subtype: SolidSubtype, patch?: Partial<SolidParameters>) => void;
  onUpdateCustomVertex?: (solidId: string, vertexIndex: number, newLocalPos: Vec3) => void;
  onSelectCustomVertex?: (solidId: string, vertexIndex: number | null) => void;
  onAddCustomVertex?: (solidId: string) => void;
  onDeleteCustomVertex?: (solidId: string, vertexIndex: number) => void;
  onResetCustomMesh?: (solidId: string) => void;
  onUpdateSolidRotation?: (id: string, rot: Vec3) => void;
  onStackSolidOnTopOf?: (targetSolidId: string, baseSolidId: string) => void;
  isSplitView?: boolean;
  // Sezione del solido:
  sectionConfig?: SectionPlaneConfig | null;
  sectionResult?: SectionResult;
  onUpdateSectionConfig?: (patch: Partial<SectionPlaneConfig>) => void;
  onCreateSectionPlane?: (orientation?: SectionPlaneOrientation) => void;
  onDeleteSectionPlane?: () => void;
  onGenerate2DSectionSheet?: () => void;
  // Gestione Undo/Redo drag:
  onDragStart?: () => void;
  onDragEnd?: () => void;
  // Controlled Flyouts
  showCatalog?: boolean;
  onCloseCatalog?: () => void;
  showInspector?: boolean;
  onCloseInspector?: () => void;
  showOutliner?: boolean;
  onCloseOutliner?: () => void;
  showSectionPanel?: boolean;
  onCloseSectionPanel?: () => void;
  cameraPresetTrigger?: { view: 'iso' | 'PV' | 'PO' | 'PL'; token: number } | null;
  // Sviluppo 3D (Animazione ribaltamento triedro)
  isUnfoldMode?: boolean;
  onCloseUnfoldMode?: () => void;
  // Animazione Vera Forma Sezione (Fase 1: Sviluppo + Fase 2: Ribaltamento)
  isTrueSectionAnimationMode?: boolean;
  onCloseTrueSectionAnimationMode?: () => void;
  // Modalità osservatore
  isObserverMode?: boolean;
  onCloseObserverMode?: () => void;
  // Scala solido uniforme
  onScaleSolid?: (solidId: string, scaleFactor: number) => void;
  inspectorInitialTab?: 'dims' | 'transform' | 'scale';
}

function toThreeVec(p: Vec3): THREE.Vector3 {
  return new THREE.Vector3(p.x, p.z, p.y);
}

function rotatePointAroundAxisThree(
  p: THREE.Vector3,
  axisOrigin: THREE.Vector3,
  axisDir: THREE.Vector3,
  angleRad: number
): THREE.Vector3 {
  const px = p.x - axisOrigin.x;
  const py = p.y - axisOrigin.y;
  const pz = p.z - axisOrigin.z;

  const cosA = Math.cos(angleRad);
  const sinA = Math.sin(angleRad);
  const dot = axisDir.x * px + axisDir.y * py + axisDir.z * pz;

  const crossX = axisDir.y * pz - axisDir.z * py;
  const crossY = axisDir.z * px - axisDir.x * pz;
  const crossZ = axisDir.x * py - axisDir.y * px;

  return new THREE.Vector3(
    axisOrigin.x + px * cosA + crossX * sinA + axisDir.x * dot * (1 - cosA),
    axisOrigin.y + py * cosA + crossY * sinA + axisDir.y * dot * (1 - cosA),
    axisOrigin.z + pz * cosA + crossZ * sinA + axisDir.z * dot * (1 - cosA)
  );
}

/**
 * Calcola analiticamente l'inquadratura iniziale ottimale della telecamera prospettica 3D (Requisito 1):
 * - Tutti e tre i piani di proiezione (PO, PV, PL) e le loro etichette esterne rimangono interamente visibili
 * - Nessun bordo del triedro viene tagliato
 * - Viene garantito un respiro/margine visivo armonioso del 12-14% dai bordi del canvas
 * - Il triedro mantiene una dimensione ampia e prominente senza risultare minuscolo
 * - Si adatta dinamicamente a qualsiasi rapporto d'aspetto (desktop largo, vista affiancata split, schermi verticali)
 */
function computeTriedroCameraFraming(
  containerWidth: number,
  containerHeight: number,
  triedroSize = 200
): {
  position: THREE.Vector3;
  target: THREE.Vector3;
  fov: number;
} {
  const S = triedroSize;
  const w = Math.max(100, containerWidth);
  const h = Math.max(100, containerHeight);
  const aspect = w / h;

  // Centro visivo bilanciato del triedro (leggermente ribassato per pareggiare il PO inferiore e le vette superiori)
  const target = new THREE.Vector3(S * 0.5, S * 0.42, S * 0.5);

  // Direzione canonica assonometrica dal target verso la telecamera (vista dall'alto, da sinistra e in avanti)
  const dir = new THREE.Vector3(-1.0, 0.65, 1.15).normalize();

  const zCam = dir.clone().normalize();
  const upGlobal = new THREE.Vector3(0, 1, 0);
  const xCam = new THREE.Vector3().crossVectors(upGlobal, zCam).normalize();
  const yCam = new THREE.Vector3().crossVectors(zCam, xCam).normalize();

  // Volume di ingombro geometrico del triedro comprensivo delle etichette esterne ai piani
  const pad = 12;
  const labelMargin = 22; // include l'estensione delle etichette a Y = S + 9 e Z = S + 9
  const corners: THREE.Vector3[] = [
    new THREE.Vector3(-pad, -pad, -pad),
    new THREE.Vector3(S + pad, -pad, -pad),
    new THREE.Vector3(-pad, S + labelMargin, -pad),
    new THREE.Vector3(S + pad, S + labelMargin, -pad),
    new THREE.Vector3(-pad, -pad, S + labelMargin),
    new THREE.Vector3(S + pad, -pad, S + labelMargin),
    new THREE.Vector3(-pad, S + labelMargin, S + labelMargin),
    new THREE.Vector3(S + pad, S + labelMargin, S + labelMargin),
  ];

  const fovYDeg = 36;
  const fovYRad = (fovYDeg * Math.PI) / 180;
  const tanHalfFovY = Math.tan(fovYRad / 2);
  const tanHalfFovX = aspect * tanHalfFovY;

  // Margine visivo del 12% (occupa l'88% dell'inquadratura)
  const marginFactor = 0.88;

  let requiredD = 0;
  for (const pt of corners) {
    const rel = pt.clone().sub(target);
    const projZ = rel.dot(zCam);
    const projX = Math.abs(rel.dot(xCam));
    const projY = Math.abs(rel.dot(yCam));

    const dY = projZ + projY / (tanHalfFovY * marginFactor);
    const dX = projZ + projX / (tanHalfFovX * marginFactor);

    if (dY > requiredD) requiredD = dY;
    if (dX > requiredD) requiredD = dX;
  }

  const finalD = Math.max(380, Math.min(880, requiredD));
  const position = target.clone().addScaledVector(dir, finalD);

  return {
    position,
    target,
    fov: fovYDeg,
  };
}

function createTextSprite(
  text: string,
  color: string,
  bgColor = 'rgba(255, 255, 255, 0.9)',
  fontSize = 36,
  scaleFactor = 18
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  const metrics = ctx.measureText(text);
  const padX = Math.round(fontSize * 0.55);
  const padY = Math.round(fontSize * 0.32);
  canvas.width = Math.ceil(metrics.width + padX * 2);
  canvas.height = Math.ceil(fontSize + padY * 2);

  ctx.fillStyle = bgColor;
  const r = Math.min(10, Math.round(canvas.height / 3.2));
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(canvas.width - r, 0);
  ctx.quadraticCurveTo(canvas.width, 0, canvas.width, r);
  ctx.lineTo(canvas.width, canvas.height - r);
  ctx.quadraticCurveTo(canvas.width, canvas.height, canvas.width - r, canvas.height);
  ctx.lineTo(r, canvas.height);
  ctx.quadraticCurveTo(0, canvas.height, 0, canvas.height - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, Math.round(fontSize / 14));
  ctx.stroke();

  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  const aspect = canvas.width / canvas.height;
  sprite.scale.set(scaleFactor * aspect, scaleFactor, 1);
  sprite.renderOrder = 999;
  return sprite;
}

interface SolidEdgeCandidate {
  p0Three: THREE.Vector3;
  p1Three: THREE.Vector3;
  p0Monge: Vec3;
  p1Monge: Vec3;
  midMonge: Vec3;
  midThree: THREE.Vector3;
  f0?: number;
  f1?: number;
  kind: 'sharp' | 'smooth';
}

interface SolidEdgesItem {
  solidId: string;
  mesh: THREE.Mesh;
  brep: BRepMesh;
  isTransparent: boolean;
  visibleLines: THREE.LineSegments;
  hiddenLines: THREE.LineSegments;
  edges: SolidEdgeCandidate[];
}

export const TriedroViewport3D: React.FC<TriedroViewport3DProps> = ({
  solids,
  selectedSolidId,
  onSelectSolid,
  onUpdateSolidPosition,
  triedroConfig,
  onUpdateTriedroConfig,
  projectionResult,
  onGenerateProjectionClick,
  onAddSolid,
  onDuplicateSolid,
  onDeleteSolid,
  onToggleSolidVisibility,
  onUpdateSolidName,
  onUpdateSolidColor,
  onUpdateSolidParams,
  onUpdateSolidSubtype,
  onUpdateCustomVertex,
  onSelectCustomVertex,
  onAddCustomVertex,
  onDeleteCustomVertex,
  onResetCustomMesh,
  onUpdateSolidRotation,
  onStackSolidOnTopOf,
  isSplitView = false,
  sectionConfig = null,
  sectionResult,
  onUpdateSectionConfig,
  onCreateSectionPlane,
  onDeleteSectionPlane,
  onGenerate2DSectionSheet,
  onDragStart,
  onDragEnd,
  showCatalog,
  onCloseCatalog,
  showInspector,
  onCloseInspector,
  showOutliner,
  onCloseOutliner,
  showSectionPanel,
  onCloseSectionPanel,
  cameraPresetTrigger,
  isUnfoldMode = false,
  onCloseUnfoldMode,
  isTrueSectionAnimationMode = false,
  onCloseTrueSectionAnimationMode,
  isObserverMode = false,
  onCloseObserverMode,
  onScaleSolid,
  inspectorInitialTab = 'dims',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const userHasInteractedWithCameraRef = useRef(false);

  const triedroGroupRef = useRef<THREE.Group | null>(null);
  const solidsGroupRef = useRef<THREE.Group | null>(null);
  const dimensionsGroupRef = useRef<THREE.Group | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const projectionsGroupRef = useRef<THREE.Group | null>(null);
  const snapHelpersGroupRef = useRef<THREE.Group | null>(null);
  const sectionGroupRef = useRef<THREE.Group | null>(null);

  // Sviluppo 3D sub-groups
  const pvGroupRef = useRef<THREE.Group | null>(null);
  const poGroupRef = useRef<THREE.Group | null>(null);
  const plGroupRef = useRef<THREE.Group | null>(null);
  const pvPlaneGroupRef = useRef<THREE.Group | null>(null);
  const poPlaneGroupRef = useRef<THREE.Group | null>(null);
  const plPlaneGroupRef = useRef<THREE.Group | null>(null);
  const pvProjGroupRef = useRef<THREE.Group | null>(null);
  const poProjGroupRef = useRef<THREE.Group | null>(null);
  const plProjGroupRef = useRef<THREE.Group | null>(null);
  const ribaltamentoGroupRef = useRef<THREE.Group | null>(null);
  const axisGroupRef = useRef<THREE.Group | null>(null);
  const poLtGroupRef = useRef<THREE.Group | null>(null);
  const plLtGroupRef = useRef<THREE.Group | null>(null);

  // Sviluppo 3D animation & playback states
  const [unfoldProgress, setUnfoldProgress] = useState(0);
  const unfoldProgressRef = useRef(0);
  const [isUnfoldPlaying, setIsUnfoldPlaying] = useState(false);
  const isUnfoldPlayingRef = useRef(false);
  const savedCameraStateRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const isUnfoldModeRef = useRef(isUnfoldMode);
  isUnfoldModeRef.current = isUnfoldMode;

  // Animazione didattica Vera Forma Sezione (Fase 1: Sviluppo + Fase 2: Ribaltamento + Fase 3: Tavola 2D)
  const trueSectionAnimGroupRef = useRef<THREE.Group | null>(null);
  const [trueSectionAnimProgress, setTrueSectionAnimProgress] = useState(0); // 0.0 to 3.0
  const trueSectionAnimProgressRef = useRef(0);
  const [isTrueSectionAnimPlaying, setIsTrueSectionAnimPlaying] = useState(false);
  const isTrueSectionAnimPlayingRef = useRef(false);
  const isTrueSectionAnimModeRef = useRef(isTrueSectionAnimationMode);
  isTrueSectionAnimModeRef.current = isTrueSectionAnimationMode;
  const updateTrueSectionAnimGeometryRef = useRef<((p: number) => void) | null>(null);
  const hasAutoFrontViewedRef = useRef(false);

  // Modalità osservatore states & refs
  const [observerPlane, setObserverPlane] = useState<ObserverPlane>('PO');
  const [isObserverCameraAligned, setIsObserverCameraAligned] = useState(false);
  const observerGroupRef = useRef<THREE.Group | null>(null);
  const isObserverModeRef = useRef(isObserverMode);
  isObserverModeRef.current = isObserverMode;

  const projectionResultRef = useRef(projectionResult);
  projectionResultRef.current = projectionResult;
  const solidsRef = useRef(solids);
  solidsRef.current = solids;
  const selectedIdRef = useRef(selectedSolidId);
  selectedIdRef.current = selectedSolidId;
  const triedroConfigRef = useRef(triedroConfig);
  triedroConfigRef.current = triedroConfig;

  const cameraTweenRef = useRef<{
    startTime: number;
    duration: number;
    startPos: THREE.Vector3;
    targetPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    targetTarget: THREE.Vector3;
  } | null>(null);
  const updateUnfoldGeometryRef = useRef<((p: number) => void) | null>(null);
  const solidEdgesDataRef = useRef<Map<string, SolidEdgesItem>>(new Map());
  const update3DEdgesRef = useRef<((force?: boolean) => void) | null>(null);
  const lastCameraEdgePosRef = useRef(new THREE.Vector3(-9999, -9999, -9999));
  const edgeRaycasterRef = useRef(new THREE.Raycaster());
  const rayOriginRef = useRef(new THREE.Vector3());

  const [webglLost, setWebglLost] = useState(false);
  const [hoveredSolidId, setHoveredSolidId] = useState<string | null>(null);
  const [currentSnaps, setCurrentSnaps] = useState<ActiveSnap[]>([]);
  const prevSnapCountRef = useRef(0);

  // CAD modeling overlay states (local fallbacks or controlled props)
  const [showCatalogFlyout, setShowCatalogFlyout] = useState(false);
  const [showOutlinerFlyout, setShowOutlinerFlyout] = useState(false);
  const [showCadInspector, setShowCadInspector] = useState(false);
  const [showSectionPanelLocal, setShowSectionPanelLocal] = useState(false);

  const isCatalogOpen = showCatalog !== undefined ? showCatalog : showCatalogFlyout;
  const isOutlinerOpen = showOutliner !== undefined ? showOutliner : showOutlinerFlyout;
  const isInspectorOpen = showInspector !== undefined ? showInspector : showCadInspector;
  const isSectionOpen = showSectionPanel !== undefined ? showSectionPanel : showSectionPanelLocal;

  const handleCloseCatalog = () => {
    onCloseCatalog ? onCloseCatalog() : setShowCatalogFlyout(false);
  };
  const handleCloseOutliner = () => {
    onCloseOutliner ? onCloseOutliner() : setShowOutlinerFlyout(false);
  };
  const handleCloseInspector = () => {
    onCloseInspector ? onCloseInspector() : setShowCadInspector(false);
  };
  const handleCloseSection = () => {
    onCloseSectionPanel ? onCloseSectionPanel() : setShowSectionPanelLocal(false);
  };

  // Funzione deterministica di aggiornamento geometrico per Sviluppo 3D
  const updateUnfoldGeometry = (p: number) => {
    const clampedP = Math.max(0, Math.min(1, p));
    const S = triedroConfigRef.current.size;

    // 1. Rotazione analitica e deterministica dei piani PO e PL
    if (poGroupRef.current) {
      poGroupRef.current.rotation.x = clampedP * (Math.PI / 2);
    }
    if (plGroupRef.current) {
      plGroupRef.current.rotation.y = clampedP * (Math.PI / 2);
    }

    // Gestione visibilità traccia L.T. di separazione PO-PL:
    // A p = 0 le due tracce coincidono perfettamente lungo (S,0,0)->(S,0,S) (viene mostrata la traccia principale di PO).
    // Appena p > 0.001 (inizio ribaltamento), entrambe le tracce sono visibili e seguono fedelmente i rispettivi piani.
    if (plLtGroupRef.current) {
      plLtGroupRef.current.visible =
        clampedP > 0.001 || !triedroConfigRef.current.showPO;
    }

    if (dimensionsGroupRef.current) {
      dimensionsGroupRef.current.visible =
        clampedP <= 0.005 &&
        Boolean(
          triedroConfigRef.current.showDimensions && selectedSolidId
        );
    }

    // 2. Aggiornamento Quadrante di Ribaltamento didattico (Metodo di Monge)
    const ribGrp = ribaltamentoGroupRef.current;
    if (ribGrp) {
      ribGrp.visible = isUnfoldModeRef.current && clampedP > 0.005;
      if (ribGrp.visible) {
        ribGrp.clear();

        // Sfondo del quadrante [S, 2S] x [-S, 0]
        const quadGeom = new THREE.PlaneGeometry(S, S);
        const quadMat = new THREE.MeshBasicMaterial({
          color: '#F8FAFC',
          transparent: true,
          opacity: 0.45 * Math.min(1, clampedP * 1.5),
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const quadMesh = new THREE.Mesh(quadGeom, quadMat);
        quadMesh.position.set(1.5 * S, -0.5 * S, -0.05);
        ribGrp.add(quadMesh);

        // Bordo esterno del quadrante (senza duplicare le tracce di L.T. e asse PO/PL)
        const quadBorderGeom = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(2 * S, 0, 0),
          new THREE.Vector3(2 * S, -S, 0),
          new THREE.Vector3(2 * S, -S, 0),
          new THREE.Vector3(S, -S, 0),
        ]);
        const quadBorderMat = new THREE.LineBasicMaterial({
          color: '#CBD5E1',
          transparent: true,
          opacity: 0.7 * Math.min(1, clampedP * 1.5),
        });
        ribGrp.add(new THREE.LineSegments(quadBorderGeom, quadBorderMat));

        // Linee di proiezione e archi di ribaltamento per ogni vertice
        const arcMat = new THREE.LineDashedMaterial({
          color: '#D97706',
          dashSize: 3,
          gapSize: 2,
          transparent: true,
          opacity: 0.85,
        });

        const seenDepths = new Set<string>();
        const curProj = projectionResultRef.current;
        if (curProj && curProj.correspondences) {
          for (const corr of curProj.correspondences) {
            if (selectedIdRef.current && corr.solidId !== selectedIdRef.current) continue;
            if (!corr.vertexLabel) continue;

            const wx = corr.worldPoint.x;
            const wy = corr.worldPoint.y; // profondità / aggetto
            const wz = corr.worldPoint.z; // quota / altezza

            if (wy < 2 || wy > S - 2) continue;
            const dKey = `${Math.round(wy * 10) / 10}_${Math.round(wx * 10) / 10}_${Math.round(wz * 10) / 10}`;
            if (seenDepths.has(dKey)) continue;
            seenDepths.add(dKey);

            // A. Linea orizzontale di richiamo su P.O.:
            // PARTE ESATTAMENTE dalla proiezione del vertice su P.O. (wx, -wy, 0.2)
            // e ARRIVA all'asse di ribaltamento (S, -wy, 0.2).
            // NON si prolunga oltre il vertice a sinistra verso x=0!
            const hRecallGeom = new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(wx, -wy, 0.2),
              new THREE.Vector3(S, -wy, 0.2),
            ]);
            const hRecallLine = new THREE.Line(hRecallGeom, arcMat);
            hRecallLine.computeLineDistances();
            ribGrp.add(hRecallLine);

            // B. Arco di ribaltamento col compasso:
            // Centro in (S, 0, 0.2), raggio wy.
            // Si estende progressivamente da -PI/2 fino all'angolo attuale
            const arcPts: THREE.Vector3[] = [];
            const sweepAngle = clampedP * (Math.PI / 2);
            const segs = Math.max(4, Math.ceil(32 * clampedP));
            for (let k = 0; k <= segs; k++) {
              const theta = -Math.PI / 2 + (k / segs) * sweepAngle;
              arcPts.push(
                new THREE.Vector3(S + wy * Math.cos(theta), wy * Math.sin(theta), 0.25)
              );
            }
            if (arcPts.length >= 2) {
              const arcGeom = new THREE.BufferGeometry().setFromPoints(arcPts);
              const arcLine = new THREE.Line(arcGeom, arcMat);
              arcLine.computeLineDistances();
              ribGrp.add(arcLine);
            }

            // C. Linea verticale di richiamo verso P.L.:
            // PARTE dall'asse orizzontale (S + wy, 0, 0.2)
            // e ARRIVA ESATTAMENTE alla quota del vertice su P.L. (S + wy, wz, 0.2).
            // NON si prolunga oltre la quota del vertice verso y=S!
            if (clampedP > 0.35) {
              const currentH = wz * Math.min(1, (clampedP - 0.35) / 0.65);
              if (currentH > 0.5) {
                const vRecallGeom = new THREE.BufferGeometry().setFromPoints([
                  new THREE.Vector3(S + wy, 0, 0.2),
                  new THREE.Vector3(S + wy, currentH, 0.2),
                ]);
                const vRecallLine = new THREE.Line(vRecallGeom, arcMat);
                vRecallLine.computeLineDistances();
                ribGrp.add(vRecallLine);
              }
            }

            // D. Linee di richiamo e allineamento ortogonale tra le viste (fase finale sviluppo)
            if (clampedP > 0.75) {
              const alphaAlign = Math.min(1, (clampedP - 0.75) / 0.25);
              const alignMat = new THREE.LineDashedMaterial({
                color: '#64748B',
                dashSize: 2.5,
                gapSize: 2,
                transparent: true,
                opacity: 0.6 * alphaAlign,
              });

              // Verticale tra PV e PO: unisce proiezione su PO (wx, -wy) con proiezione su PV (wx, wz)
              // NON supera la proiezione su PV né quella su PO
              const alignVGeom = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(wx, -wy, 0.2),
                new THREE.Vector3(wx, wz, 0.2),
              ]);
              const alignVLine = new THREE.Line(alignVGeom, alignMat);
              alignVLine.computeLineDistances();
              ribGrp.add(alignVLine);

              // Orizzontale tra PV e PL: unisce proiezione su PV (wx, wz) con proiezione su PL (S + wy, wz)
              // NON supera la proiezione su PV né quella su PL
              const alignHGeom = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(wx, wz, 0.2),
                new THREE.Vector3(S + wy, wz, 0.2),
              ]);
              const alignHLine = new THREE.Line(alignHGeom, alignMat);
              alignHLine.computeLineDistances();
              ribGrp.add(alignHLine);
            }
          }
        }
      }
    }

    // 3. Linee di proiezione 3D dai vertici dei solidi nello spazio ai piani di riferimento
    const raysGrp = projectionsGroupRef.current;
    if (raysGrp) {
      raysGrp.clear();

      if (triedroConfigRef.current.show3DProjectorRays) {
        const rayPts: THREE.Vector3[] = [];
        const curProj = projectionResultRef.current;

        if (curProj && curProj.correspondences) {
          const thetaPO = clampedP * (Math.PI / 2);
          const phiPL = clampedP * (Math.PI / 2);

          for (const corr of curProj.correspondences) {
            if (selectedIdRef.current && corr.solidId !== selectedIdRef.current) continue;
            if (!corr.vertexLabel) continue;

            const wx = corr.worldPoint.x;
            const wy = corr.worldPoint.y; // profondità
            const wz = corr.worldPoint.z; // altezza

            // Vertice reale del solido nello spazio 3D
            const pWorld = new THREE.Vector3(wx, wz, wy);

            // 1. Proiezione sul Piano Verticale (P.V.):
            // Parte esattamente dal vertice pWorld e termina esattamente sulla parete Z=0.2 (PV)
            if (triedroConfigRef.current.showPV) {
              const pPV = new THREE.Vector3(wx, wz, 0.2);
              rayPts.push(pWorld, pPV);
            }

            // 2. Proiezione sul Piano Orizzontale (P.O.):
            // Durante lo sviluppo, PO ruota attorno all'asse X di angolo thetaPO.
            // La linea parte esattamente da pWorld e termina esattamente sulla superficie del piano PO.
            if (triedroConfigRef.current.showPO) {
              const yPO = -wy * Math.sin(thetaPO) + 0.2 * Math.cos(thetaPO);
              const zPO = wy * Math.cos(thetaPO) + 0.2 * Math.sin(thetaPO);
              const pPO = new THREE.Vector3(wx, yPO, zPO);
              rayPts.push(pWorld, pPO);
            }

            // 3. Proiezione sul Piano Laterale (P.L.):
            // Durante lo sviluppo, PL ruota attorno all'asse a x=S di angolo phiPL.
            // La linea parte esattamente da pWorld e termina esattamente sulla superficie del piano PL.
            if (triedroConfigRef.current.showPL) {
              const xPL = S + wy * Math.sin(phiPL) - 0.2 * Math.cos(phiPL);
              const yPL = wz;
              const zPL = wy * Math.cos(phiPL) + 0.2 * Math.sin(phiPL);
              const pPL = new THREE.Vector3(xPL, yPL, zPL);
              rayPts.push(pWorld, pPL);
            }
          }
        }

        if (rayPts.length > 0) {
          const rayGeom = new THREE.BufferGeometry().setFromPoints(rayPts);
          const rayMat = new THREE.LineBasicMaterial({
            color: triedroConfigRef.current.projectorRaysColor || '#64748B',
            transparent: true,
            opacity: 0.45,
            depthWrite: false,
          });
          const rayLines = new THREE.LineSegments(rayGeom, rayMat);
          raysGrp.add(rayLines);
        }
      }
    }
  };
  updateUnfoldGeometryRef.current = updateUnfoldGeometry;

  // Auto-apri ispettore quando viene selezionato un nuovo solido
  useEffect(() => {
    if (selectedSolidId) {
      setShowCadInspector(true);
    }
  }, [selectedSolidId]);

  // Ascolta cambi esterni della camera preset
  useEffect(() => {
    if (cameraPresetTrigger) {
      setCameraView(cameraPresetTrigger.view);
    }
  }, [cameraPresetTrigger]);

  const handlePlayUnfold = () => {
    if (unfoldProgressRef.current >= 1) {
      unfoldProgressRef.current = 0;
      setUnfoldProgress(0);
      updateUnfoldGeometry(0);
    }
    isUnfoldPlayingRef.current = true;
    setIsUnfoldPlaying(true);
  };

  const handlePauseUnfold = () => {
    isUnfoldPlayingRef.current = false;
    setIsUnfoldPlaying(false);
  };

  const handleSeekUnfold = (newP: number) => {
    const clamped = Math.max(0, Math.min(1, newP));
    unfoldProgressRef.current = clamped;
    setUnfoldProgress(clamped);
    updateUnfoldGeometry(clamped);
  };

  const handleRestartUnfold = () => {
    unfoldProgressRef.current = 0;
    setUnfoldProgress(0);
    isUnfoldPlayingRef.current = true;
    setIsUnfoldPlaying(true);
    updateUnfoldGeometry(0);
  };

  const handleCloseUnfold = () => {
    if (savedCameraStateRef.current && cameraRef.current && controlsRef.current) {
      cameraRef.current.position.copy(savedCameraStateRef.current.pos);
      controlsRef.current.target.copy(savedCameraStateRef.current.target);
      controlsRef.current.update();
    }
    cameraTweenRef.current = null;
    unfoldProgressRef.current = 0;
    setUnfoldProgress(0);
    isUnfoldPlayingRef.current = false;
    setIsUnfoldPlaying(false);
    updateUnfoldGeometry(0);
    onCloseUnfoldMode?.();
  };

  const handleSetUnfoldCameraView = (view: 'front' | 'iso') => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const S = triedroConfigRef.current.size;

    let targetPos: THREE.Vector3;
    let targetTarget: THREE.Vector3;

    if (view === 'front') {
      targetPos = new THREE.Vector3(S, 0, Math.max(480, S * 3.1));
      targetTarget = new THREE.Vector3(S, 0, 0);
    } else {
      targetPos = new THREE.Vector3(-140, 230, 350);
      targetTarget = new THREE.Vector3(105, 70, 95);
    }

    cameraTweenRef.current = {
      startTime: performance.now(),
      duration: 650,
      startPos: cam.position.clone(),
      targetPos,
      startTarget: ctrl.target.clone(),
      targetTarget,
    };
  };

  // Sincronizza attivazione modalità Sviluppo 3D
  useEffect(() => {
    isUnfoldModeRef.current = isUnfoldMode;
    if (isUnfoldMode) {
      if (cameraRef.current && controlsRef.current) {
        savedCameraStateRef.current = {
          pos: cameraRef.current.position.clone(),
          target: controlsRef.current.target.clone(),
        };
      }
      unfoldProgressRef.current = 0;
      setUnfoldProgress(0);
      isUnfoldPlayingRef.current = true;
      setIsUnfoldPlaying(true);
      updateUnfoldGeometry(0);
    } else {
      if (savedCameraStateRef.current && cameraRef.current && controlsRef.current) {
        cameraRef.current.position.copy(savedCameraStateRef.current.pos);
        controlsRef.current.target.copy(savedCameraStateRef.current.target);
        controlsRef.current.update();
      }
      cameraTweenRef.current = null;
      unfoldProgressRef.current = 0;
      setUnfoldProgress(0);
      isUnfoldPlayingRef.current = false;
      setIsUnfoldPlaying(false);
      updateUnfoldGeometry(0);
    }
  }, [isUnfoldMode]);

  // Gestione tasti di scelta rapida Esc e Spazio durante Sviluppo 3D
  useEffect(() => {
    if (!isUnfoldMode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseUnfold();
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (isUnfoldPlayingRef.current) {
          handlePauseUnfold();
        } else {
          if (unfoldProgressRef.current >= 1) {
            handleRestartUnfold();
          } else {
            handlePlayUnfold();
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isUnfoldMode]);

  // Ripristino deterministico delle griglie del triedro, dei piani e dei colori delle proiezioni (Requisito 4)
  const resetPhase3SceneAppearance = () => {
    if (triedroGroupRef.current) {
      triedroGroupRef.current.traverse((child) => {
        if (child.userData?.isTriedroGrid) {
          child.visible = Boolean(triedroConfigRef.current.showGrid);
        }
        if (child.userData?.isPlaneMesh || child.userData?.isPlaneBorder) {
          child.visible = true;
        }
      });
    }
    if (axisGroupRef.current) axisGroupRef.current.visible = true;
    if (poLtGroupRef.current) poLtGroupRef.current.visible = true;
    if (plLtGroupRef.current) {
      plLtGroupRef.current.visible =
        unfoldProgressRef.current > 0.001 || !triedroConfigRef.current.showPO;
    }

    const projGroups = [
      pvProjGroupRef.current,
      poProjGroupRef.current,
      plProjGroupRef.current,
      ribaltamentoGroupRef.current,
    ];
    for (const pGrp of projGroups) {
      if (!pGrp) continue;
      pGrp.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.visible = true;
        } else if (child instanceof THREE.Line && child.material) {
          const mat = child.material as THREE.LineBasicMaterial | THREE.LineDashedMaterial;
          if (child.userData.origColor) {
            mat.color.set(child.userData.origColor);
          }
        }
      });
    }
  };

  // Funzione di rendering didattico per l'Animazione Vera Forma della Sezione (Fase 1 + Fase 2 + Fase 3)
  const updateTrueSectionAnimGeometry = (pTotal: number) => {
    const group = trueSectionAnimGroupRef.current;
    if (!group) return;
    group.clear();

    const secCfg = sectionConfigRef.current;
    const curProj = projectionResultRef.current;
    const secRes = curProj?.sectionResult ?? sectionResult;

    if (!isTrueSectionAnimModeRef.current || !secCfg || !secCfg.enabled || !secRes || !secRes.hasIntersection) {
      group.visible = false;
      return;
    }
    group.visible = true;

    const S = triedroConfigRef.current.size;
    const clampedTotal = Math.max(0, Math.min(3.0, pTotal));

    // FASE 1: Sviluppo 3D dei piani del triedro (clampedTotal da 0 a 1.0)
    const unfoldP = Math.min(1.0, clampedTotal);
    updateUnfoldGeometry(unfoldP);

    // FASE 2: Ribaltamento del piano secante attorno alla sua traccia (clampedTotal da 1.0 a 2.0)
    const p2 = Math.max(0, Math.min(1.0, clampedTotal - 1.0));

    // FASE 3: Composizione della Tavola 2D tecnica A4 (clampedTotal da 2.0 a 3.0)
    const p3 = Math.max(0, Math.min(1.0, clampedTotal - 2.0));
    const isPhase3 = p3 > 0.001;

    // Durante l'animazione, nascondi l'helper di taglio standard di sectionGroup per evitare interferenze visive
    if (sectionGroupRef.current) {
      sectionGroupRef.current.visible = false;
    }

    // Gestione Griglie, Piani e Modalità Bianco e Nero (Requisiti 3 e 4)
    if (isPhase3) {
      // 1. Disattiva completamente la griglia grigia dei piani di proiezione e reticoli 3D
      if (triedroGroupRef.current) {
        triedroGroupRef.current.traverse((child) => {
          if (child.userData?.isTriedroGrid) {
            child.visible = false;
          }
          if (child.userData?.isPlaneMesh || child.userData?.isPlaneBorder) {
            child.visible = false;
          }
        });
      }
      // 2. Disattiva gli elementi e assi volumetrici 3D
      if (axisGroupRef.current) axisGroupRef.current.visible = false;
      if (poLtGroupRef.current) poLtGroupRef.current.visible = false;
      if (plLtGroupRef.current) plLtGroupRef.current.visible = false;

      // 3. Converte le proiezioni ortogonali sui quadranti in rigoroso Bianco e Nero tecnico
      const projGroups = [
        pvProjGroupRef.current,
        poProjGroupRef.current,
        plProjGroupRef.current,
        ribaltamentoGroupRef.current,
      ];
      for (const pGrp of projGroups) {
        if (!pGrp) continue;
        pGrp.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.visible = false;
          } else if (child instanceof THREE.Line && child.material) {
            const mat = child.material as THREE.LineBasicMaterial | THREE.LineDashedMaterial;
            if (!child.userData.origColor) {
              child.userData.origColor = '#' + mat.color.getHexString();
            }
            mat.color.set('#000000');
          }
        });
      }
    } else {
      // Ripristino fedele per Fasi 1, 2 e modalità standard (Requisito 4)
      resetPhase3SceneAppearance();
    }

    // Gestione dissolvenza progressiva del solido 3D durante la transizione alla Tavola 2D (Fase 3 - Requisito 3)
    if (solidsGroupRef.current) {
      if (p3 <= 0.001) {
        solidsGroupRef.current.visible = true;
        solidsGroupRef.current.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material) {
            const m = child.material as THREE.Material;
            m.opacity = child.userData.baseOpacity ?? 0.88;
          } else if (child instanceof THREE.Line && child.material) {
            const m = child.material as THREE.Material;
            m.opacity = 1.0;
          }
        });
      } else {
        // Scomparsa progressiva del solido 3D: a p3 = 0.55 è invisibile, a p3 = 1.0 è completamente rimosso
        const alphaSolid = Math.max(0, 1 - p3 / 0.55);
        if (alphaSolid <= 0.01) {
          solidsGroupRef.current.visible = false;
        } else {
          solidsGroupRef.current.visible = true;
          solidsGroupRef.current.traverse((child) => {
            if (child instanceof THREE.Mesh && child.material) {
              const m = child.material as THREE.Material;
              m.transparent = true;
              m.opacity = (child.userData.baseOpacity ?? 0.88) * alphaSolid;
            } else if (child instanceof THREE.Line && child.material) {
              const m = child.material as THREE.Material;
              m.transparent = true;
              m.opacity = alphaSolid;
            }
          });
        }
      }
    }

    const normalMonge = vec3Normalize(secCfg.normal);
    const originMonge = secCfg.origin;
    const greekLetter = secCfg.label || 'α';

    // Determina il piano di proiezione di ribaltamento (congruente con la Geometria Descrittiva di Monge)
    const absX = Math.abs(normalMonge.x);
    const absY = Math.abs(normalMonge.y);
    const absZ = Math.abs(normalMonge.z);

    let targetPlane: 'PV' | 'PO' | 'PL' = secRes.trueSectionResult?.rebatedPlane ?? 'PV';
    if (!secRes.trueSectionResult?.rebatedPlane) {
      if (absY <= 0.05 || (absY <= absX + 1e-4 && absY <= absZ + 1e-4)) {
        targetPlane = 'PV';
      } else if (absX <= absY + 1e-4 && absX <= absZ + 1e-4) {
        targetPlane = 'PL';
      } else {
        targetPlane = 'PO';
      }
    }

    const D = normalMonge.x * originMonge.x + normalMonge.y * originMonge.y + normalMonge.z * originMonge.z;

    let targetNormalMonge: Vec3;
    let traceLabel = `t″${greekLetter}`;

    if (targetPlane === 'PV') {
      targetNormalMonge = { x: 0, y: 1, z: 0 };
      traceLabel = `t″${greekLetter}`;
    } else if (targetPlane === 'PL') {
      targetNormalMonge = { x: 1, y: 0, z: 0 };
      traceLabel = `t‴${greekLetter}`;
    } else {
      targetNormalMonge = { x: 0, y: 0, z: 1 };
      traceLabel = `t′${greekLetter}`;
    }

    // Calcolo rigoroso della traccia reale di intersezione con le pareti del triedro (Requisito 2)
    const intersections3D =
      secRes.intersections3D ??
      computeSectionPlane3DIntersections(secCfg, S);
    const trace = intersections3D.find((i) => i.plane === targetPlane);

    let ax0: THREE.Vector3;
    let ax1: THREE.Vector3;
    let axisDirThree: THREE.Vector3;
    let axisOriginThree: THREE.Vector3;

    if (trace) {
      ax0 = toThreeVec(trace.p0);
      ax1 = toThreeVec(trace.p1);
      // Leggero offset anti z-fighting per coincidere rigorosamente con la traccia a parete
      if (targetPlane === 'PO') {
        ax0.y = 0.25;
        ax1.y = 0.25;
      } else if (targetPlane === 'PV') {
        ax0.z = 0.25;
        ax1.z = 0.25;
      } else if (targetPlane === 'PL') {
        ax0.x = S - 0.25;
        ax1.x = S - 0.25;
      }
      axisDirThree = ax1.clone().sub(ax0).normalize();
      axisOriginThree = ax0.clone();
    } else {
      // Fallback analitico nel caso ipotetico in cui non sia intersecato il triedro
      let axisDirMonge: Vec3;
      let axisOriginMonge: Vec3;
      if (targetPlane === 'PV') {
        axisDirMonge = { x: -normalMonge.z, y: 0, z: normalMonge.x };
        const denom = Math.hypot(axisDirMonge.x, axisDirMonge.z) || 1;
        axisDirMonge = { x: axisDirMonge.x / denom, y: 0, z: axisDirMonge.z / denom };
        const X_LT = Math.abs(normalMonge.x) > 1e-4 ? D / normalMonge.x : originMonge.x;
        const Z_0 = Math.abs(normalMonge.x) <= 1e-4 && Math.abs(normalMonge.z) > 1e-4 ? D / normalMonge.z : 0;
        axisOriginMonge = { x: X_LT, y: 0, z: Z_0 };
      } else if (targetPlane === 'PL') {
        axisDirMonge = { x: 0, y: -normalMonge.z, z: normalMonge.y };
        const denom = Math.hypot(axisDirMonge.y, axisDirMonge.z) || 1;
        axisDirMonge = { x: 0, y: axisDirMonge.y / denom, z: axisDirMonge.z / denom };
        const Y_0 = Math.abs(normalMonge.y) > 1e-4 ? (D - normalMonge.x * S) / normalMonge.y : originMonge.y;
        axisOriginMonge = { x: S, y: Y_0, z: 0 };
      } else {
        axisDirMonge = { x: -normalMonge.y, y: normalMonge.x, z: 0 };
        const denom = Math.hypot(axisDirMonge.x, axisDirMonge.y) || 1;
        axisDirMonge = { x: axisDirMonge.x / denom, y: axisDirMonge.y / denom, z: 0 };
        const X_LT = Math.abs(normalMonge.x) > 1e-4 ? D / normalMonge.x : originMonge.x;
        axisOriginMonge = { x: X_LT, y: 0, z: 0 };
      }
      axisOriginThree = new THREE.Vector3(axisOriginMonge.x, axisOriginMonge.z, axisOriginMonge.y);
      axisDirThree = new THREE.Vector3(axisDirMonge.x, axisDirMonge.z, axisDirMonge.y).normalize();
      ax0 = axisOriginThree.clone();
      ax1 = axisOriginThree.clone().addScaledVector(axisDirThree, S);
    }

    // Angolo target di rotazione
    const dotN = Math.abs(vec3Dot(normalMonge, targetNormalMonge));
    const targetAngle = Math.acos(Math.max(-1, Math.min(1, dotN)));

    // Determina il verso di rotazione coerente con la vista del triedro
    let samplePtThree = new THREE.Vector3(originMonge.x, originMonge.z, originMonge.y);
    if (secRes.sections.length > 0 && secRes.sections[0].vertices3D.length > 0) {
      samplePtThree = toThreeVec(secRes.sections[0].vertices3D[0]);
    }
    const testRotPos = rotatePointAroundAxisThree(samplePtThree, axisOriginThree, axisDirThree, targetAngle);
    const testRotNeg = rotatePointAroundAxisThree(samplePtThree, axisOriginThree, axisDirThree, -targetAngle);
    let chosenAngle = targetAngle;
    if (targetPlane === 'PV') {
      chosenAngle = testRotPos.y >= testRotNeg.y ? targetAngle : -targetAngle;
    } else if (targetPlane === 'PL') {
      chosenAngle = testRotPos.y >= testRotNeg.y ? targetAngle : -targetAngle;
    } else {
      chosenAngle = testRotPos.z >= testRotNeg.z ? targetAngle : -targetAngle;
    }

    const currentRotAngle = p2 * chosenAngle;

    // 1. ASSE DI RIBALTAMENTO (Traccia reale esatta t″α su PV / t′α su PO / t‴α su PL)
    const axisColor = isPhase3 ? '#000000' : '#E11D48';
    const axisGeom = new THREE.BufferGeometry().setFromPoints([ax0, ax1]);
    const axisMat = new THREE.LineBasicMaterial({
      color: axisColor,
      linewidth: 3,
      depthTest: false,
    });
    const axisLine = new THREE.Line(axisGeom, axisMat);
    axisLine.renderOrder = 998;
    group.add(axisLine);

    // Tubetto per spessore costante su qualsiasi motore WebGL
    const axisLen = ax0.distanceTo(ax1);
    if (axisLen > 0.5) {
      const axisCylGeom = new THREE.CylinderGeometry(0.7, 0.7, axisLen, 12);
      const axisCylMat = new THREE.MeshBasicMaterial({
        color: axisColor,
        depthTest: false,
      });
      const axisCylMesh = new THREE.Mesh(axisCylGeom, axisCylMat);
      axisCylMesh.position.copy(ax0.clone().add(ax1).multiplyScalar(0.5));
      axisCylMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax1.clone().sub(ax0).normalize());
      axisCylMesh.renderOrder = 998;
      group.add(axisCylMesh);
    }

    // Etichetta dell'asse di ribaltamento posizionata lungo la traccia senza debordare
    const axisLabelPt = ax0.clone().lerp(ax1, 0.82);
    let offsetAxisLabel = new THREE.Vector3(0, 5, 2);
    if (targetPlane === 'PO') {
      offsetAxisLabel = new THREE.Vector3(0, 2, 5);
    } else if (targetPlane === 'PL') {
      offsetAxisLabel = new THREE.Vector3(-2, 5, 0);
    }
    const axisSprite = createTextSprite(
      `Asse di ribaltamento (${traceLabel})`,
      axisColor,
      'rgba(255, 255, 255, 0.95)',
      30,
      11
    );
    axisSprite.position.copy(axisLabelPt).add(offsetAxisLabel);
    axisSprite.renderOrder = 999;
    group.add(axisSprite);

    // 2. GHOST E PIANO SECANTE IN ROTAZIONE (attivi solo in Fase 2 tridimensionale, non nella tavola tecnica B&W)
    const alphaPhase23D = Math.max(0, 1 - p3 / 0.45);

    if (!isPhase3 && alphaPhase23D > 0.01) {
      const frame = computeSectionPlaneFrame(secCfg.rotation, secCfg.flipCutSide);
      const uThree = toThreeVec(frame.u).normalize();
      const wThree = toThreeVec(frame.normal).normalize();
      const vThree = new THREE.Vector3().crossVectors(wThree, uThree).normalize();

      const planeW = S * 1.25;
      const planeH = S * 1.25;
      const originThree = toThreeVec(originMonge);

      const c0 = originThree.clone().addScaledVector(uThree, -planeW * 0.5).addScaledVector(vThree, -planeH * 0.5);
      const c1 = originThree.clone().addScaledVector(uThree, planeW * 0.5).addScaledVector(vThree, -planeH * 0.5);
      const c2 = originThree.clone().addScaledVector(uThree, planeW * 0.5).addScaledVector(vThree, planeH * 0.5);
      const c3 = originThree.clone().addScaledVector(uThree, -planeW * 0.5).addScaledVector(vThree, planeH * 0.5);

      const ghostGeom = new THREE.BufferGeometry().setFromPoints([c0, c1, c2, c0, c2, c3]);
      const ghostMat = new THREE.MeshBasicMaterial({
        color: '#E11D48',
        transparent: true,
        opacity: 0.08 * alphaPhase23D,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      group.add(new THREE.Mesh(ghostGeom, ghostMat));

      const ghostBorderGeom = new THREE.BufferGeometry().setFromPoints([c0, c1, c2, c3, c0]);
      const ghostBorderMat = new THREE.LineDashedMaterial({
        color: '#FB7185',
        dashSize: 4,
        gapSize: 2.5,
        transparent: true,
        opacity: 0.5 * alphaPhase23D,
      });
      const ghostBorderLine = new THREE.Line(ghostBorderGeom, ghostBorderMat);
      ghostBorderLine.computeLineDistances();
      group.add(ghostBorderLine);

      // 3. PIANO SECANTE RIGIDO IN ROTAZIONE ATTUALE
      const rc0 = rotatePointAroundAxisThree(c0, axisOriginThree, axisDirThree, currentRotAngle);
      const rc1 = rotatePointAroundAxisThree(c1, axisOriginThree, axisDirThree, currentRotAngle);
      const rc2 = rotatePointAroundAxisThree(c2, axisOriginThree, axisDirThree, currentRotAngle);
      const rc3 = rotatePointAroundAxisThree(c3, axisOriginThree, axisDirThree, currentRotAngle);

      const rotatingPlaneGeom = new THREE.BufferGeometry().setFromPoints([rc0, rc1, rc2, rc0, rc2, rc3]);
      const rotatingPlaneMat = new THREE.MeshBasicMaterial({
        color: '#F43F5E',
        transparent: true,
        opacity: 0.18 * alphaPhase23D,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      group.add(new THREE.Mesh(rotatingPlaneGeom, rotatingPlaneMat));

      const rotatingBorderGeom = new THREE.BufferGeometry().setFromPoints([rc0, rc1, rc2, rc3, rc0]);
      const rotatingBorderMat = new THREE.LineBasicMaterial({
        color: '#E11D48',
        linewidth: 2,
        transparent: true,
        opacity: 0.85 * alphaPhase23D,
      });
      group.add(new THREE.Line(rotatingBorderGeom, rotatingBorderMat));
    }

    // 4. POLIGONO DI SEZIONE IN ROTAZIONE RIGIDA SOLIDA
    for (const section of secRes.sections) {
      if (section.triangles3D.length > 0) {
        const triPos: number[] = [];
        for (const tri of section.triangles3D) {
          const t0 = rotatePointAroundAxisThree(toThreeVec(tri.v0), axisOriginThree, axisDirThree, currentRotAngle);
          const t1 = rotatePointAroundAxisThree(toThreeVec(tri.v1), axisOriginThree, axisDirThree, currentRotAngle);
          const t2 = rotatePointAroundAxisThree(toThreeVec(tri.v2), axisOriginThree, axisDirThree, currentRotAngle);
          triPos.push(t0.x, t0.y, t0.z, t1.x, t1.y, t1.z, t2.x, t2.y, t2.z);
          triPos.push(t0.x, t0.y, t0.z, t2.x, t2.y, t2.z, t1.x, t1.y, t1.z);
        }
        if (triPos.length > 0) {
          const secMeshGeom = new THREE.BufferGeometry();
          secMeshGeom.setAttribute('position', new THREE.Float32BufferAttribute(triPos, 3));
          secMeshGeom.computeVertexNormals();

          const secMeshMat = new THREE.MeshBasicMaterial({
            color: isPhase3 ? '#FFFFFF' : section.solidColor,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: isPhase3 ? 0.0 : 1.0,
            depthWrite: false,
          });
          const secMesh = new THREE.Mesh(secMeshGeom, secMeshMat);
          secMesh.renderOrder = 997;
          group.add(secMesh);
        }
      }

      // Contorno perimetrale marcato (Spigoli effettivi di sezione in rotazione)
      const cleanContour = cleanSectionPolygonVertices(section.vertices3D);
      if (cleanContour.length > 0) {
        const rotContourPts: THREE.Vector3[] = cleanContour.map((v) =>
          rotatePointAroundAxisThree(toThreeVec(v), axisOriginThree, axisDirThree, currentRotAngle)
        );
        rotContourPts.push(rotContourPts[0].clone());

        const contourGeom = new THREE.BufferGeometry().setFromPoints(rotContourPts);
        const contourMat = new THREE.LineBasicMaterial({
          color: isPhase3 ? '#000000' : '#BE123C',
          linewidth: 3,
        });
        const contourLine = new THREE.Line(contourGeom, contourMat);
        contourLine.renderOrder = 998;
        group.add(contourLine);
      }

      // Tratteggio tecnico a 45° ruotato rigidamente
      if (section.hatchSegments3D.length > 0) {
        const rotHatchPts: THREE.Vector3[] = [];
        for (const seg of section.hatchSegments3D) {
          rotHatchPts.push(
            rotatePointAroundAxisThree(toThreeVec(seg.p0), axisOriginThree, axisDirThree, currentRotAngle),
            rotatePointAroundAxisThree(toThreeVec(seg.p1), axisOriginThree, axisDirThree, currentRotAngle)
          );
        }
        if (rotHatchPts.length > 0) {
          const hatchGeom = new THREE.BufferGeometry().setFromPoints(rotHatchPts);
          const hatchMat = new THREE.LineBasicMaterial({
            color: '#000000',
            linewidth: 1.5,
            transparent: true,
            opacity: 0.95,
          });
          const hatchLines = new THREE.LineSegments(hatchGeom, hatchMat);
          hatchLines.renderOrder = 998;
          group.add(hatchLines);
        }
      }
    }

    // 5. ARCHI DI TRAIETTORIA 3D E VERTICI DELLA SEZIONE
    // Requisito 2: Rappresenta esclusivamente i vertici effettivi della figura geometrica generata
    // dall'intersezione tra solido e piano secante, eliminando duplicati e punti intermedi di triangolazione.
    let rawSecVertices: Vec3[] = [];
    if (secRes.sections.length > 0) {
      for (const s of secRes.sections) {
        const cleanedLoop = cleanSectionPolygonVertices(s.vertices3D);
        rawSecVertices.push(...cleanedLoop);
      }
    } else if (secRes.sectionCorrespondences && secRes.sectionCorrespondences.length > 0) {
      rawSecVertices = secRes.sectionCorrespondences.map((c) => c.worldPoint);
    }
    const cleanedSecVertices: Vec3[] = cleanSectionPolygonVertices(rawSecVertices);
    const allSecVertices: THREE.Vector3[] = cleanedSecVertices.map((v) => toThreeVec(v));

    // Baricentro iniziale della sezione sul solido
    const centroidInitial = new THREE.Vector3();
    if (allSecVertices.length > 0) {
      allSecVertices.forEach((v) => centroidInitial.add(v));
      centroidInitial.multiplyScalar(1 / allSecVertices.length);
    }

    // Baricentro corrente della sezione ruotata
    const centroidCurrent = rotatePointAroundAxisThree(
      centroidInitial,
      axisOriginThree,
      axisDirThree,
      currentRotAngle
    );

    // Requisito 1: Eliminazione totale dei marcatori/punti rossi.
    // Requisito 2: Mantieni le linee curve di proiezione già implementate senza modificarne la geometria curva.
    if (alphaPhase23D > 0.01) {
      const arcLineMat = new THREE.LineDashedMaterial({
        color: isPhase3 ? '#000000' : '#D97706',
        dashSize: 2.5,
        gapSize: 1.8,
        transparent: true,
        opacity: (isPhase3 ? 0.95 : 0.9) * alphaPhase23D,
      });

      const faintGuideMat = new THREE.LineDashedMaterial({
        color: isPhase3 ? '#000000' : '#94A3B8',
        dashSize: 1.5,
        gapSize: 2.5,
        transparent: true,
        opacity: (isPhase3 ? 0.6 : 0.35) * alphaPhase23D,
      });

      allSecVertices.forEach((vInitial) => {
        // 5B: Arco percorso fino all'angolo attuale
        const numSteps = Math.max(4, Math.ceil(24 * p2));
        const arcPts: THREE.Vector3[] = [];
        for (let s = 0; s <= numSteps; s++) {
          const phi = (s / numSteps) * currentRotAngle;
          arcPts.push(rotatePointAroundAxisThree(vInitial, axisOriginThree, axisDirThree, phi));
        }
        if (arcPts.length >= 2) {
          const arcGeom = new THREE.BufferGeometry().setFromPoints(arcPts);
          const arcLine = new THREE.Line(arcGeom, arcLineMat);
          arcLine.computeLineDistances();
          arcLine.renderOrder = 997;
          group.add(arcLine);
        }

        // 5C: Guida tratteggiata per la traiettoria rimanente
        if (p2 < 0.98) {
          const remainingSteps = 16;
          const guidePts: THREE.Vector3[] = [];
          for (let s = 0; s <= remainingSteps; s++) {
            const phi = currentRotAngle + (s / remainingSteps) * (chosenAngle - currentRotAngle);
            guidePts.push(rotatePointAroundAxisThree(vInitial, axisOriginThree, axisDirThree, phi));
          }
          if (guidePts.length >= 2) {
            const guideGeom = new THREE.BufferGeometry().setFromPoints(guidePts);
            const guideLine = new THREE.Line(guideGeom, faintGuideMat);
            guideLine.computeLineDistances();
            guideLine.renderOrder = 996;
            group.add(guideLine);
          }
        }
      });
    }

    // 6. FASE 3: COMPOSIZIONE PROGRESSIVA DELLA TAVOLA DI DISEGNO TECNICO 2D (A4)
    if (p3 > 0.01) {
      const alphaSheet = Math.min(1, p3 / 0.35);

      // Dimensioni foglio A4 proporzionate allo spazio del triedro (rapporto ISO 297:210 = 1.414)
      const W_sheet = 2.45 * S; // ~490mm per S=200
      const H_sheet = W_sheet * (210 / 297); // ~346.5mm
      const margin = 14; // mm di margine per la squadratura UNI EN ISO 5457

      const x0 = S - W_sheet / 2 + margin;
      const x1 = S + W_sheet / 2 - margin;
      const y0 = -H_sheet / 2 + margin;
      const y1 = H_sheet / 2 - margin;

      // 6.1 Sfondo del Foglio A4 (carta bianca tecnica che copre la scena tridimensionale)
      const sheetGeom = new THREE.PlaneGeometry(W_sheet, H_sheet);
      const sheetMat = new THREE.MeshBasicMaterial({
        color: '#FFFFFF',
        transparent: true,
        opacity: 0.99 * alphaSheet,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const sheetMesh = new THREE.Mesh(sheetGeom, sheetMat);
      sheetMesh.position.set(S, 0, 0.02);
      sheetMesh.renderOrder = 990;
      group.add(sheetMesh);

      // Bordo perimetrale esterno del foglio A4 (filo di taglio nero)
      const paperBorderGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(S - W_sheet / 2, -H_sheet / 2, 0.03),
        new THREE.Vector3(S + W_sheet / 2, -H_sheet / 2, 0.03),
        new THREE.Vector3(S + W_sheet / 2, H_sheet / 2, 0.03),
        new THREE.Vector3(S - W_sheet / 2, H_sheet / 2, 0.03),
        new THREE.Vector3(S - W_sheet / 2, -H_sheet / 2, 0.03),
      ]);
      const paperBorderMat = new THREE.LineBasicMaterial({
        color: '#000000',
        transparent: true,
        opacity: 0.85 * alphaSheet,
      });
      const paperBorderLine = new THREE.Line(paperBorderGeom, paperBorderMat);
      paperBorderLine.renderOrder = 991;
      group.add(paperBorderLine);

      // 6.2 Cornice interna di Squadratura UNI EN ISO 5457 (Nero)
      const squadraturaPts = [
        new THREE.Vector3(x0, y0, 0.05),
        new THREE.Vector3(x1, y0, 0.05),
        new THREE.Vector3(x1, y1, 0.05),
        new THREE.Vector3(x0, y1, 0.05),
        new THREE.Vector3(x0, y0, 0.05),
      ];
      const squadGeom = new THREE.BufferGeometry().setFromPoints(squadraturaPts);
      const squadMat = new THREE.LineBasicMaterial({
        color: '#000000',
        linewidth: 2,
        transparent: true,
        opacity: 0.95 * alphaSheet,
      });
      const squadLine = new THREE.Line(squadGeom, squadMat);
      squadLine.renderOrder = 992;
      group.add(squadLine);

      // Tubetti cilindrici per spessore uniforme alla squadratura in tutti i browser
      for (let i = 0; i < 4; i++) {
        const pA = squadraturaPts[i];
        const pB = squadraturaPts[i + 1];
        const segDir = new THREE.Vector3().subVectors(pB, pA);
        const segLen = segDir.length();
        const segMid = new THREE.Vector3().addVectors(pA, pB).multiplyScalar(0.5);
        const cylG = new THREE.CylinderGeometry(0.35, 0.35, segLen, 8);
        const cylM = new THREE.MeshBasicMaterial({
          color: '#000000',
          transparent: true,
          opacity: 0.95 * alphaSheet,
        });
        const cylMesh = new THREE.Mesh(cylG, cylM);
        cylMesh.position.copy(segMid);
        cylMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), segDir.clone().normalize());
        cylMesh.renderOrder = 992;
        group.add(cylMesh);
      }

      // Crocette di centratura sui 4 lati della squadratura (Nero)
      const tickMat = new THREE.LineBasicMaterial({ color: '#000000', transparent: true, opacity: 0.9 * alphaSheet });
      const midX = S;
      const midY = 0;
      const tickPts = [
        new THREE.Vector3(midX, y1 - 4.5, 0.06), new THREE.Vector3(midX, y1 + 4.5, 0.06),
        new THREE.Vector3(midX, y0 - 4.5, 0.06), new THREE.Vector3(midX, y0 + 4.5, 0.06),
        new THREE.Vector3(x0 - 4.5, midY, 0.06), new THREE.Vector3(x0 + 4.5, midY, 0.06),
        new THREE.Vector3(x1 - 4.5, midY, 0.06), new THREE.Vector3(x1 + 4.5, midY, 0.06),
      ];
      const tickGeom = new THREE.BufferGeometry().setFromPoints(tickPts);
      const tickLines = new THREE.LineSegments(tickGeom, tickMat);
      tickLines.renderOrder = 992;
      group.add(tickLines);

      // 6.3 Assi ortogonali principali (Linea di Terra L.T. e Asse Verticale) (Nero)
      const axisLineMat = new THREE.LineBasicMaterial({
        color: '#000000',
        linewidth: 1.5,
        transparent: true,
        opacity: 0.95 * alphaSheet,
      });
      const ltGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x0, 0, 0.07),
        new THREE.Vector3(x1, 0, 0.07),
      ]);
      const ltLine = new THREE.Line(ltGeom, axisLineMat);
      ltLine.renderOrder = 993;
      group.add(ltLine);

      const vertAxisGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(S, y0, 0.07),
        new THREE.Vector3(S, y1, 0.07),
      ]);
      const vertAxisLine = new THREE.Line(vertAxisGeom, axisLineMat);
      vertAxisLine.renderOrder = 993;
      group.add(vertAxisLine);

      // Etichette L.T. e denominazione dei quadranti (P.V., P.O., P.L.) in Bianco e Nero
      if (p3 > 0.25) {
        const ltLeftSprite = createTextSprite('L.T.', '#000000', 'rgba(255, 255, 255, 0.95)', 24, 7);
        ltLeftSprite.position.set(x0 + 12, 5, 0.12);
        ltLeftSprite.renderOrder = 995;
        group.add(ltLeftSprite);

        const ltRightSprite = createTextSprite('L.T.', '#000000', 'rgba(255, 255, 255, 0.95)', 24, 7);
        ltRightSprite.position.set(x1 - 16, 5, 0.12);
        ltRightSprite.renderOrder = 995;
        group.add(ltRightSprite);

        const pvLabelSprite = createTextSprite('P.V. (Piano Verticale)', '#000000', 'rgba(255, 255, 255, 0.95)', 22, 7);
        pvLabelSprite.position.set(x0 + 36, y1 - 10, 0.12);
        pvLabelSprite.renderOrder = 995;
        group.add(pvLabelSprite);

        const poLabelSprite = createTextSprite('P.O. (Piano Orizzontale)', '#000000', 'rgba(255, 255, 255, 0.95)', 22, 7);
        poLabelSprite.position.set(x0 + 38, y0 + 10, 0.12);
        poLabelSprite.renderOrder = 995;
        group.add(poLabelSprite);

        const plLabelSprite = createTextSprite('P.L. (Piano Laterale)', '#000000', 'rgba(255, 255, 255, 0.95)', 22, 7);
        plLabelSprite.position.set(x1 - 42, y1 - 10, 0.12);
        plLabelSprite.renderOrder = 995;
        group.add(plLabelSprite);
      }

      // 6.4 Cartiglio Didattico in basso a destra (UNI EN ISO 5457) in Bianco e Nero
      const cartW = 160;
      const cartH = 26;
      const cx0 = x1 - cartW;
      const cx1 = x1;
      const cy0 = y0;
      const cy1 = y0 + cartH;

      const cartGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(cx0, cy1, 0.08), new THREE.Vector3(cx1, cy1, 0.08),
        new THREE.Vector3(cx0, cy0, 0.08), new THREE.Vector3(cx0, cy1, 0.08),
        new THREE.Vector3(cx0, cy0 + 13, 0.08), new THREE.Vector3(cx1, cy0 + 13, 0.08),
        new THREE.Vector3(cx0 + 95, cy0, 0.08), new THREE.Vector3(cx0 + 95, cy0 + 13, 0.08),
      ]);
      const cartLine = new THREE.LineSegments(cartGeom, new THREE.LineBasicMaterial({
        color: '#000000',
        linewidth: 1.5,
        transparent: true,
        opacity: 0.95 * alphaSheet,
      }));
      cartLine.renderOrder = 994;
      group.add(cartLine);

      if (p3 > 0.35) {
        const titleCartSprite = createTextSprite(
          'MongeLab — Proiezioni Ortogonali e Vera Forma',
          '#000000',
          'rgba(255, 255, 255, 0.95)',
          22,
          7
        );
        titleCartSprite.position.set(cx0 + cartW / 2, cy0 + 19.5, 0.13);
        titleCartSprite.renderOrder = 996;
        group.add(titleCartSprite);

        const infoCartSprite = createTextSprite(
          `Sezione inclinata (${greekLetter}) | Scala 1:1 | Formato A4`,
          '#000000',
          'rgba(255, 255, 255, 0.95)',
          20,
          6
        );
        infoCartSprite.position.set(cx0 + 47, cy0 + 6.5, 0.13);
        infoCartSprite.renderOrder = 996;
        group.add(infoCartSprite);

        const authorCartSprite = createTextSprite(
          'MongeLab CAD',
          '#000000',
          'rgba(255, 255, 255, 0.95)',
          18,
          5
        );
        authorCartSprite.position.set(cx0 + 127, cy0 + 6.5, 0.13);
        authorCartSprite.renderOrder = 996;
        group.add(authorCartSprite);
      }

      // 6.5 Linee di costruzione geometrica della Vera Forma sulla Tavola (Requisito 2 e 3 in Bianco e Nero)
      if (p3 > 0.15) {
        const alphaConst = Math.min(1, (p3 - 0.15) / 0.5);

        const constMat = new THREE.LineDashedMaterial({
          color: '#000000',
          dashSize: 2.5,
          gapSize: 2.0,
          transparent: true,
          opacity: 0.9 * alphaConst,
        });

        const constPts: THREE.Vector3[] = [];

        // Traccia del piano secante su PO (se presente nel triedro) in nero
        const tracePO = intersections3D.find((i) => i.plane === 'PO');
        if (tracePO) {
          const poP0 = new THREE.Vector3(tracePO.p0.x, -tracePO.p0.y, 0.1);
          const poP1 = new THREE.Vector3(tracePO.p1.x, -tracePO.p1.y, 0.1);
          const trPOGeom = new THREE.BufferGeometry().setFromPoints([poP0, poP1]);
          const trPOLine = new THREE.Line(trPOGeom, new THREE.LineBasicMaterial({
            color: '#000000',
            linewidth: 2,
            transparent: true,
            opacity: 0.95 * alphaConst,
          }));
          trPOLine.renderOrder = 996;
          group.add(trPOLine);
        }

        // Segmenti perpendicolari di proiezione: uniscono ciascun punto effettivo della sezione su PV con la sua Vera Forma
        allSecVertices.forEach((vInitial) => {
          const vPV = new THREE.Vector3(vInitial.x, vInitial.y, 0.15);
          const vReb = rotatePointAroundAxisThree(vInitial, axisOriginThree, axisDirThree, chosenAngle);
          vReb.z = 0.15;
          constPts.push(vPV, vReb);

          // Linea di richiamo tra PV e PO
          const vPO = new THREE.Vector3(vInitial.x, -vInitial.z, 0.15);
          constPts.push(vPO, vPV);
        });

        if (constPts.length > 0) {
          const constGeom = new THREE.BufferGeometry().setFromPoints(constPts);
          const constLines = new THREE.LineSegments(constGeom, constMat);
          constLines.computeLineDistances();
          constLines.renderOrder = 996;
          group.add(constLines);
        }

        // Indicazione sobria «Vera Forma della Sezione» sulla tavola tecnica in Bianco e Nero
        let avgX = 0, avgY = 0;
        allSecVertices.forEach((vInitial) => {
          const vReb = rotatePointAroundAxisThree(vInitial, axisOriginThree, axisDirThree, chosenAngle);
          avgX += vReb.x;
          avgY += vReb.y;
        });
        if (allSecVertices.length > 0) {
          avgX /= allSecVertices.length;
          avgY /= allSecVertices.length;
          const vfTitleSprite = createTextSprite(
            'Vera Forma della Sezione',
            '#000000',
            'rgba(255, 255, 255, 0.95)',
            24,
            7
          );
          vfTitleSprite.position.set(avgX, avgY - 14, 0.2);
          vfTitleSprite.renderOrder = 998;
          group.add(vfTitleSprite);
        }
      }
    }
  };

  updateTrueSectionAnimGeometryRef.current = updateTrueSectionAnimGeometry;

  // Handlers di controllo animazione Vera Forma Sezione (Fase 1 + Fase 2 + Fase 3)
  const handlePlayTrueSectionAnim = () => {
    if (trueSectionAnimProgressRef.current >= 3.0) {
      trueSectionAnimProgressRef.current = 0;
      hasAutoFrontViewedRef.current = false;
      setTrueSectionAnimProgress(0);
      updateTrueSectionAnimGeometry(0);
    }
    isTrueSectionAnimPlayingRef.current = true;
    setIsTrueSectionAnimPlaying(true);
  };

  const handlePauseTrueSectionAnim = () => {
    isTrueSectionAnimPlayingRef.current = false;
    setIsTrueSectionAnimPlaying(false);
  };

  const handleSeekTrueSectionAnim = (newP: number) => {
    const clamped = Math.max(0, Math.min(3.0, newP));
    if (clamped < 2.0) {
      hasAutoFrontViewedRef.current = false;
    }
    trueSectionAnimProgressRef.current = clamped;
    setTrueSectionAnimProgress(clamped);
    updateTrueSectionAnimGeometry(clamped);
  };

  const handleRestartAllTrueSectionAnim = () => {
    trueSectionAnimProgressRef.current = 0;
    hasAutoFrontViewedRef.current = false;
    setTrueSectionAnimProgress(0);
    isTrueSectionAnimPlayingRef.current = true;
    setIsTrueSectionAnimPlaying(true);
    updateTrueSectionAnimGeometry(0);
  };

  const handleRestartPhase2TrueSectionAnim = () => {
    trueSectionAnimProgressRef.current = 1.0;
    hasAutoFrontViewedRef.current = false;
    setTrueSectionAnimProgress(1.0);
    isTrueSectionAnimPlayingRef.current = true;
    setIsTrueSectionAnimPlaying(true);
    updateTrueSectionAnimGeometry(1.0);
  };

  const handleCloseTrueSectionAnim = () => {
    if (savedCameraStateRef.current && cameraRef.current && controlsRef.current) {
      cameraRef.current.position.copy(savedCameraStateRef.current.pos);
      controlsRef.current.target.copy(savedCameraStateRef.current.target);
      controlsRef.current.update();
    }
    cameraTweenRef.current = null;
    hasAutoFrontViewedRef.current = false;
    trueSectionAnimProgressRef.current = 0;
    setTrueSectionAnimProgress(0);
    isTrueSectionAnimPlayingRef.current = false;
    setIsTrueSectionAnimPlaying(false);
    if (trueSectionAnimGroupRef.current) {
      trueSectionAnimGroupRef.current.clear();
      trueSectionAnimGroupRef.current.visible = false;
    }
    if (solidsGroupRef.current) {
      solidsGroupRef.current.visible = true;
      solidsGroupRef.current.traverse((child) => {
        if (child instanceof THREE.Mesh && child.material) {
          const m = child.material as THREE.Material;
          m.opacity = child.userData.baseOpacity ?? 0.88;
        } else if (child instanceof THREE.Line && child.material) {
          const m = child.material as THREE.Material;
          m.opacity = 1.0;
        }
      });
    }
    if (sectionGroupRef.current) {
      sectionGroupRef.current.visible = true;
    }
    resetPhase3SceneAppearance();
    updateUnfoldGeometry(0);
    onCloseTrueSectionAnimationMode?.();
  };

  const handleSetTrueSectionCameraView = (view: 'front' | 'iso') => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const S = triedroConfigRef.current.size;

    let targetPos: THREE.Vector3;
    let targetTarget: THREE.Vector3;

    if (view === 'front') {
      targetPos = new THREE.Vector3(S, S / 2, Math.max(480, S * 3.1));
      targetTarget = new THREE.Vector3(S, S / 2, 0);
    } else {
      targetPos = new THREE.Vector3(-140, 230, 350);
      targetTarget = new THREE.Vector3(105, 70, 95);
    }

    cameraTweenRef.current = {
      startTime: performance.now(),
      duration: 650,
      startPos: cam.position.clone(),
      targetPos,
      startTarget: ctrl.target.clone(),
      targetTarget,
    };
  };

  // Sincronizza attivazione modalità Animazione Vera Forma Sezione
  useEffect(() => {
    isTrueSectionAnimModeRef.current = isTrueSectionAnimationMode ?? false;
    if (isTrueSectionAnimationMode) {
      if (cameraRef.current && controlsRef.current) {
        savedCameraStateRef.current = {
          pos: cameraRef.current.position.clone(),
          target: controlsRef.current.target.clone(),
        };
      }
      trueSectionAnimProgressRef.current = 0;
      setTrueSectionAnimProgress(0);
      isTrueSectionAnimPlayingRef.current = true;
      setIsTrueSectionAnimPlaying(true);
      updateTrueSectionAnimGeometry(0);
    } else {
      if (savedCameraStateRef.current && cameraRef.current && controlsRef.current) {
        cameraRef.current.position.copy(savedCameraStateRef.current.pos);
        controlsRef.current.target.copy(savedCameraStateRef.current.target);
        controlsRef.current.update();
      }
      cameraTweenRef.current = null;
      trueSectionAnimProgressRef.current = 0;
      setTrueSectionAnimProgress(0);
      isTrueSectionAnimPlayingRef.current = false;
      setIsTrueSectionAnimPlaying(false);
      if (trueSectionAnimGroupRef.current) {
        trueSectionAnimGroupRef.current.clear();
        trueSectionAnimGroupRef.current.visible = false;
      }
      if (sectionGroupRef.current) {
        sectionGroupRef.current.visible = true;
      }
      resetPhase3SceneAppearance();
      updateUnfoldGeometry(0);
    }
  }, [isTrueSectionAnimationMode]);

  // Gestione tasti di scelta rapida Esc e Spazio durante Animazione Vera Forma Sezione
  useEffect(() => {
    if (!isTrueSectionAnimationMode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseTrueSectionAnim();
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (isTrueSectionAnimPlayingRef.current) {
          handlePauseTrueSectionAnim();
        } else {
          if (trueSectionAnimProgressRef.current >= 3.0) {
            handleRestartAllTrueSectionAnim();
          } else {
            handlePlayTrueSectionAnim();
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isTrueSectionAnimationMode]);

  const onSelectSolidRef = useRef(onSelectSolid);
  onSelectSolidRef.current = onSelectSolid;
  const onSelectCustomVertexRef = useRef(onSelectCustomVertex);
  onSelectCustomVertexRef.current = onSelectCustomVertex;
  const onUpdatePosRef = useRef(onUpdateSolidPosition);
  onUpdatePosRef.current = onUpdateSolidPosition;

  const sectionConfigRef = useRef(sectionConfig);
  sectionConfigRef.current = sectionConfig;
  const onUpdateSectionConfigRef = useRef(onUpdateSectionConfig);
  onUpdateSectionConfigRef.current = onUpdateSectionConfig;
  const onDragStartRef = useRef(onDragStart);
  onDragStartRef.current = onDragStart;
  const onDragEndRef = useRef(onDragEnd);
  onDragEndRef.current = onDragEnd;

  const dragStateRef = useRef<{
    active: boolean;
    isSection?: boolean;
    solidId?: string;
    plane: THREE.Plane;
    offset?: THREE.Vector3;
    startPos?: Vec3;
    startOrigin?: Vec3;
    startIntersect?: THREE.Vector3;
  } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(triedroConfig.backgroundColor || '#F1F5F9');
    sceneRef.current = scene;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    // Inquadratura iniziale completa del triedro (Requisito 1: visibilità completa senza tagli)
    const initialFraming = computeTriedroCameraFraming(
      width,
      height,
      triedroConfigRef.current.size
    );
    const camera = new THREE.PerspectiveCamera(
      initialFraming.fov,
      width / height,
      1,
      3000
    );
    camera.position.copy(initialFraming.position);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;
    rendererRef.current = renderer;

    container.innerHTML = '';
    renderer.domElement.id = 'monge-3d-viewport-canvas';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const handleContextRestored = () => {
      setWebglLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(initialFraming.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxDistance = 1200;
    controls.minDistance = 60;
    controls.update();
    controls.addEventListener('start', () => {
      cameraTweenRef.current = null;
      userHasInteractedWithCameraRef.current = true;
    });
    controls.addEventListener('change', () => {
      update3DEdgesRef.current?.(false);
    });
    controlsRef.current = controls;

    const ambientLight = new THREE.AmbientLight('#FFFFFF', 0.72);
    scene.add(ambientLight);

    const size = triedroConfigRef.current.size;
    const keyLight = new THREE.DirectionalLight('#FFFBEB', 1.1);
    keyLight.position.set(-size * 0.55, size * 1.85, -size * 0.42);
    scene.add(keyLight);
    keyLightRef.current = keyLight;

    const fillLight = new THREE.DirectionalLight('#E0F2FE', 0.55);
    fillLight.position.set(320, 180, -140);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#FFFFFF', 0.4);
    rimLight.position.set(100, -200, 100);
    scene.add(rimLight);

    const triedroGroup = new THREE.Group();
    const pvGroup = new THREE.Group();
    const poGroup = new THREE.Group();
    const plGroup = new THREE.Group();
    const ribaltamentoGroup = new THREE.Group();
    ribaltamentoGroup.visible = false;

    const pvPlaneGroup = new THREE.Group();
    const pvProjGroup = new THREE.Group();
    pvGroup.add(pvPlaneGroup);
    pvGroup.add(pvProjGroup);

    const poPlaneGroup = new THREE.Group();
    const poProjGroup = new THREE.Group();
    poGroup.add(poPlaneGroup);
    poGroup.add(poProjGroup);

    const plPlaneGroup = new THREE.Group();
    const plProjGroup = new THREE.Group();
    plGroup.add(plPlaneGroup);
    plGroup.add(plProjGroup);

    const axisGroup = new THREE.Group();

    triedroGroup.add(pvGroup);
    triedroGroup.add(poGroup);
    triedroGroup.add(plGroup);
    triedroGroup.add(ribaltamentoGroup);
    triedroGroup.add(axisGroup);

    const solidsGroup = new THREE.Group();
    const dimensionsGroup = new THREE.Group();
    const projectionsGroup = new THREE.Group();
    const snapHelpersGroup = new THREE.Group();
    const sectionGroup = new THREE.Group();
    const trueSectionAnimGroup = new THREE.Group();
    trueSectionAnimGroup.name = 'TrueSectionAnimGroup';
    scene.add(triedroGroup);
    scene.add(solidsGroup);
    scene.add(dimensionsGroup);
    scene.add(projectionsGroup);
    scene.add(snapHelpersGroup);
    scene.add(sectionGroup);
    scene.add(trueSectionAnimGroup);
    trueSectionAnimGroupRef.current = trueSectionAnimGroup;

    const observerGroup = new THREE.Group();
    observerGroup.name = 'ObserverGroup';
    scene.add(observerGroup);
    observerGroupRef.current = observerGroup;

    triedroGroupRef.current = triedroGroup;
    solidsGroupRef.current = solidsGroup;
    dimensionsGroupRef.current = dimensionsGroup;
    pvGroupRef.current = pvGroup;
    poGroupRef.current = poGroup;
    plGroupRef.current = plGroup;
    pvPlaneGroupRef.current = pvPlaneGroup;
    poPlaneGroupRef.current = poPlaneGroup;
    plPlaneGroupRef.current = plPlaneGroup;
    pvProjGroupRef.current = pvProjGroup;
    poProjGroupRef.current = poProjGroup;
    plProjGroupRef.current = plProjGroup;
    ribaltamentoGroupRef.current = ribaltamentoGroup;
    axisGroupRef.current = axisGroup;
    solidsGroupRef.current = solidsGroup;
    sectionGroupRef.current = sectionGroup;
    projectionsGroupRef.current = projectionsGroup;
    snapHelpersGroupRef.current = snapHelpersGroup;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handlePointerDown = (ev: PointerEvent) => {
      cameraTweenRef.current = null;
      if (isUnfoldModeRef.current) {
        // Manipolazione solidi disabilitata durante Sviluppo 3D (la camera ruota liberamente)
        return;
      }
      if (ev.button !== 0) return;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);

      // Interazione 1: Trascinamento interattivo del Piano di Sezione nel 3D (Requisito 3)
      if (sectionGroupRef.current && sectionConfigRef.current?.enabled) {
        const secMeshes: THREE.Object3D[] = [];
        sectionGroupRef.current.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.userData.isSectionPlane) {
            secMeshes.push(obj);
          }
        });
        const secHits = raycaster.intersectObjects(secMeshes, false);
        if (secHits.length > 0) {
          controls.enabled = false;
          const hitPt = secHits[0].point;
          const camDir = new THREE.Vector3();
          camera.getWorldDirection(camDir);
          const dragPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(camDir, hitPt);
          dragStateRef.current = {
            active: true,
            isSection: true,
            plane: dragPlane,
            startOrigin: { ...sectionConfigRef.current.origin },
            startIntersect: hitPt.clone(),
          };
          onDragStartRef.current?.();
          renderer.domElement.style.cursor = 'grabbing';
          return;
        }
      }

      const vertexHandleMeshes: THREE.Object3D[] = [];
      solidsGroup.traverse((obj: THREE.Object3D) => {
        if (obj instanceof THREE.Mesh && obj.userData.isVertexHandle) {
          vertexHandleMeshes.push(obj);
        }
      });
      const vertexHits = raycaster.intersectObjects(vertexHandleMeshes, false);
      if (vertexHits.length > 0) {
        const hitHandle = vertexHits[0].object;
        const vIdx = hitHandle.userData.vertexIndex as number;
        const solidId = hitHandle.userData.solidId as string;
        onSelectSolidRef.current(solidId);
        onSelectCustomVertexRef.current?.(solidId, vIdx);
        setShowCadInspector(true);
        return;
      }

      const solidMeshes: THREE.Object3D[] = [];
      solidsGroup.traverse((obj: THREE.Object3D) => {
        if (obj instanceof THREE.Mesh && obj.userData.solidId) {
          solidMeshes.push(obj);
        }
      });

      const hits = raycaster.intersectObjects(solidMeshes, false);
      if (hits.length > 0) {
        const hitSolidId = hits[0].object.userData.solidId as string;
        onSelectSolidRef.current(hitSolidId);

        const targetSolid = solidsRef.current.find((s) => s.id === hitSolidId);
        if (targetSolid) {
          const posThree = toThreeVec(targetSolid.transform.position);
          const mode = triedroConfigRef.current.dragMode;
          let dragPlane: THREE.Plane;

          if (mode === 'XY') {
            dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -posThree.y);
          } else {
            const camDir = new THREE.Vector3();
            camera.getWorldDirection(camDir);
            camDir.y = 0;
            camDir.normalize();
            dragPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(
              camDir,
              posThree
            );
          }

          const intersectPt = new THREE.Vector3();
          if (raycaster.ray.intersectPlane(dragPlane, intersectPt)) {
            controls.enabled = false;
            dragStateRef.current = {
              active: true,
              solidId: hitSolidId,
              plane: dragPlane,
              offset: posThree.clone().sub(intersectPt),
              startPos: { ...targetSolid.transform.position },
            };
            onDragStartRef.current?.();
          }
        }
      }
    };

    const handlePointerMove = (ev: PointerEvent) => {
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);

      if (dragStateRef.current && dragStateRef.current.active) {
        if (
          dragStateRef.current.isSection &&
          onUpdateSectionConfigRef.current &&
          dragStateRef.current.startOrigin &&
          dragStateRef.current.startIntersect
        ) {
          const intersectPt = new THREE.Vector3();
          if (raycaster.ray.intersectPlane(dragStateRef.current.plane, intersectPt)) {
            const delta = intersectPt.clone().sub(dragStateRef.current.startIntersect);
            const startO = dragStateRef.current.startOrigin;
            const S = triedroConfigRef.current.size;
            const newX = Math.max(0, Math.min(S, Math.round(startO.x + delta.x)));
            const newY = Math.max(0, Math.min(S, Math.round(startO.y + delta.z)));
            const newZ = Math.max(0, Math.min(S, Math.round(startO.z + delta.y)));
            onUpdateSectionConfigRef.current({
              origin: { x: newX, y: newY, z: newZ },
            });
          }
          return;
        }

        const { solidId, plane, offset, startPos } = dragStateRef.current;
        if (!solidId || !offset || !startPos) return;
        const intersectPt = new THREE.Vector3();
        if (raycaster.ray.intersectPlane(plane, intersectPt)) {
          const newThree = intersectPt.add(offset);
          const S = triedroConfigRef.current.size;
          const mode = triedroConfigRef.current.dragMode;
          const targetSolid = solidsRef.current.find((s) => s.id === solidId);

          if (targetSolid) {
            let rawCandidate: Vec3;
            if (mode === 'XY') {
              const rawX = Math.max(5, Math.min(S - 5, Math.round(newThree.x)));
              const rawY = Math.max(5, Math.min(S - 5, Math.round(newThree.z)));
              rawCandidate = {
                x: rawX,
                y: rawY,
                z: startPos.z,
              };
            } else {
              const rawZ = Math.max(0, Math.min(S - 5, Math.round(newThree.y)));
              rawCandidate = {
                x: startPos.x,
                y: startPos.y,
                z: rawZ,
              };
            }

            const snapConfigEnabled =
              triedroConfigRef.current.enableMagneticSnap ?? true;
            const tolerance =
              triedroConfigRef.current.snapTolerance ??
              MAGNETIC_SNAP_DEFAULT_TOLERANCE;

            const snapResult = computeMagneticSnap({
              draggedSolid: targetSolid,
              rawPosition: rawCandidate,
              allSolids: solidsRef.current,
              dragMode: mode,
              tolerance,
              triedroSize: S,
              enableMagneticSnap: snapConfigEnabled,
            });

            if (snapResult.isSnapped && prevSnapCountRef.current === 0) {
              playTactileSnapFeedback();
            }
            prevSnapCountRef.current = snapResult.activeSnaps.length;

            setCurrentSnaps(snapResult.activeSnaps);
            onUpdatePosRef.current(solidId, snapResult.snappedPosition);
          }
        }
        return;
      }

      const solidMeshes: THREE.Object3D[] = [];
      solidsGroup.traverse((obj: THREE.Object3D) => {
        if (obj instanceof THREE.Mesh && obj.userData.solidId) {
          solidMeshes.push(obj);
        }
      });
      const hits = raycaster.intersectObjects(solidMeshes, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.solidId as string;
        setHoveredSolidId(hitId);
        renderer.domElement.style.cursor = 'grab';
      } else {
        setHoveredSolidId(null);

        // Hover su piano di taglio
        if (sectionGroupRef.current && sectionConfigRef.current?.enabled) {
          const secMeshes: THREE.Object3D[] = [];
          sectionGroupRef.current.traverse((obj) => {
            if (obj instanceof THREE.Mesh && obj.userData.isSectionPlane) {
              secMeshes.push(obj);
            }
          });
          const secHits = raycaster.intersectObjects(secMeshes, false);
          if (secHits.length > 0) {
            renderer.domElement.style.cursor = 'grab';
            return;
          }
        }

        renderer.domElement.style.cursor = 'default';
      }
    };

    const handlePointerUp = () => {
      if (dragStateRef.current?.active) {
        dragStateRef.current = null;
        controls.enabled = true;
        renderer.domElement.style.cursor = 'default';
        setCurrentSnaps([]);
        prevSnapCountRef.current = 0;
        onDragEndRef.current?.();
      }
    };

    const domElem = renderer.domElement;
    domElem.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    let animFrameId = 0;
    let lastTime = performance.now();
    const animate = () => {
      animFrameId = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      // Avanzamento animazione Sviluppo 3D se attiva
      if (isUnfoldModeRef.current && isUnfoldPlayingRef.current) {
        // Velocità didattica: 0.25 (4 secondi completi per apertura da 0 a 1)
        let nextP = unfoldProgressRef.current + 0.25 * dt;
        if (nextP >= 1) {
          nextP = 1;
          isUnfoldPlayingRef.current = false;
          setIsUnfoldPlaying(false);
        }
        unfoldProgressRef.current = nextP;
        setUnfoldProgress(nextP);
        updateUnfoldGeometryRef.current?.(nextP);
      }

      // Avanzamento animazione Vera Forma Sezione (Fase 1: Sviluppo + Fase 2: Ribaltamento + Fase 3: Tavola 2D) se attiva
      if (isTrueSectionAnimModeRef.current && isTrueSectionAnimPlayingRef.current) {
        // Velocità didattica: 0.285 (circa 3.5s per ciascuna fase, totale ~10.5s per progresso completo da 0 a 3.0)
        let nextP = trueSectionAnimProgressRef.current + 0.285 * dt;

        // Se si entra nella Fase 3 (Composizione Tavola 2D), orienta fluidamente la vista perpendicolare alla tavola
        if (nextP >= 2.0 && !hasAutoFrontViewedRef.current) {
          hasAutoFrontViewedRef.current = true;
          handleSetTrueSectionCameraView('front');
        }

        if (nextP >= 3.0) {
          nextP = 3.0;
          isTrueSectionAnimPlayingRef.current = false;
          setIsTrueSectionAnimPlaying(false);
        }
        trueSectionAnimProgressRef.current = nextP;
        setTrueSectionAnimProgress(nextP);
        updateTrueSectionAnimGeometryRef.current?.(nextP);
      }

      // Transizione fluida one-shot della telecamera (se richiesta dall'utente, senza bloccare la navigazione libera orbitale con il mouse)
      if (cameraTweenRef.current && camera && controls) {
        const elapsed =
          (now - cameraTweenRef.current.startTime) / cameraTweenRef.current.duration;
        if (elapsed >= 1) {
          camera.position.copy(cameraTweenRef.current.targetPos);
          controls.target.copy(cameraTweenRef.current.targetTarget);
          cameraTweenRef.current = null;
        } else {
          // Easing cubic smooth
          const t =
            elapsed < 0.5
              ? 4 * elapsed * elapsed * elapsed
              : 1 - Math.pow(-2 * elapsed + 2, 3) / 2;
          camera.position.lerpVectors(
            cameraTweenRef.current.startPos,
            cameraTweenRef.current.targetPos,
            t
          );
          controls.target.lerpVectors(
            cameraTweenRef.current.startTarget,
            cameraTweenRef.current.targetTarget,
            t
          );
          update3DEdgesRef.current?.(false);
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const resizeObserver = new ResizeObserver(() => {
      if (!container || !renderer || !camera) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        if (!userHasInteractedWithCameraRef.current) {
          const framing = computeTriedroCameraFraming(
            w,
            h,
            triedroConfigRef.current.size
          );
          camera.position.copy(framing.position);
          controls.target.copy(framing.target);
          camera.fov = framing.fov;
        }
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(animFrameId);
      resizeObserver.disconnect();
      domElem.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        handleContextRestored
      );
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.background = new THREE.Color(
        triedroConfig.backgroundColor || '#F1F5F9'
      );
    }
  }, [triedroConfig.backgroundColor]);

  useEffect(() => {
    const pvPGroup = pvPlaneGroupRef.current;
    const poPGroup = poPlaneGroupRef.current;
    const plPGroup = plPlaneGroupRef.current;
    const axGroup = axisGroupRef.current;
    const plGrp = plGroupRef.current;
    if (!pvPGroup || !poPGroup || !plPGroup || !axGroup) return;

    pvPGroup.clear();
    poPGroup.clear();
    plPGroup.clear();
    axGroup.clear();

    const S = triedroConfig.size;
    if (plGrp) {
      plGrp.position.set(S, 0, 0);
    }

    const createPlaneHelper = (
      parent: THREE.Group,
      visible: boolean,
      colorHex: string,
      borderHex: string,
      position: THREE.Vector3,
      rotation: THREE.Euler
    ) => {
      if (!visible) return;
      const planeGeom = new THREE.PlaneGeometry(S, S);
      const planeMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.72,
        roughness: 0.9,
        metalness: 0.05,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: 2,
        polygonOffsetUnits: 2,
      });
      const mesh = new THREE.Mesh(planeGeom, planeMat);
      mesh.position.copy(position);
      mesh.rotation.copy(rotation);
      mesh.renderOrder = 1;
      mesh.userData.isPlaneMesh = true;
      parent.add(mesh);

      const edges = new THREE.EdgesGeometry(planeGeom);
      const lineMat = new THREE.LineBasicMaterial({ color: borderHex });
      const border = new THREE.LineSegments(edges, lineMat);
      border.position.copy(position);
      border.rotation.copy(rotation);
      border.renderOrder = 1;
      border.userData.isPlaneBorder = true;
      parent.add(border);
    };

    const poColor = triedroConfig.planesColor || '#ECFDF5';
    const pvColor = triedroConfig.planesColor || '#F0F9FF';
    const plColor = triedroConfig.planesColor || '#FFFBEB';

    // 1. Piano Orizzontale (P.O.)
    createPlaneHelper(
      poPGroup,
      triedroConfig.showPO,
      poColor,
      '#059669',
      new THREE.Vector3(S / 2, 0, S / 2),
      new THREE.Euler(-Math.PI / 2, 0, 0)
    );

    // 2. Piano Verticale (P.V.)
    createPlaneHelper(
      pvPGroup,
      triedroConfig.showPV,
      pvColor,
      '#0284C7',
      new THREE.Vector3(S / 2, S / 2, 0),
      new THREE.Euler(0, 0, 0)
    );

    // 3. Piano Laterale (P.L. - in coordinate locali relative a (S, 0, 0))
    createPlaneHelper(
      plPGroup,
      triedroConfig.showPL,
      plColor,
      '#D97706',
      new THREE.Vector3(0, S / 2, S / 2),
      new THREE.Euler(0, -Math.PI / 2, 0)
    );

    if (triedroConfig.showGrid) {
      const gridMat = new THREE.LineBasicMaterial({
        color: triedroConfig.gridColor || '#94A3B8',
        transparent: true,
        opacity: 0.4,
      });
      const step = 20;

      if (triedroConfig.showPO) {
        const poPts: THREE.Vector3[] = [];
        for (let i = step; i < S; i += step) {
          poPts.push(new THREE.Vector3(i, 0.05, 0), new THREE.Vector3(i, 0.05, S));
          poPts.push(new THREE.Vector3(0, 0.05, i), new THREE.Vector3(S, 0.05, i));
        }
        if (poPts.length > 0) {
          const geom = new THREE.BufferGeometry().setFromPoints(poPts);
          const gridLine = new THREE.LineSegments(geom, gridMat);
          gridLine.userData.isTriedroGrid = true;
          poPGroup.add(gridLine);
        }
      }

      if (triedroConfig.showPV) {
        const pvPts: THREE.Vector3[] = [];
        for (let i = step; i < S; i += step) {
          pvPts.push(new THREE.Vector3(i, 0, 0.05), new THREE.Vector3(i, S, 0.05));
          pvPts.push(new THREE.Vector3(0, i, 0.05), new THREE.Vector3(S, i, 0.05));
        }
        if (pvPts.length > 0) {
          const geom = new THREE.BufferGeometry().setFromPoints(pvPts);
          const gridLine = new THREE.LineSegments(geom, gridMat);
          gridLine.userData.isTriedroGrid = true;
          pvPGroup.add(gridLine);
        }
      }

      if (triedroConfig.showPL) {
        const plPts: THREE.Vector3[] = [];
        for (let i = step; i < S; i += step) {
          plPts.push(
            new THREE.Vector3(-0.05, 0, i),
            new THREE.Vector3(-0.05, S, i)
          );
          plPts.push(
            new THREE.Vector3(-0.05, i, 0),
            new THREE.Vector3(-0.05, i, S)
          );
        }
        if (plPts.length > 0) {
          const geom = new THREE.BufferGeometry().setFromPoints(plPts);
          const gridLine = new THREE.LineSegments(geom, gridMat);
          gridLine.userData.isTriedroGrid = true;
          plPGroup.add(gridLine);
        }
      }
    }

    const ltColor = triedroConfig.groundLineColor || '#0F172A';
    const ltWidth = Math.max(1, Math.min(10, triedroConfig.groundLineWidth ?? 2));
    const ltRadius = ltWidth * 0.4;

    // TRACCIA 1: Linea di Terra principale (PV - PO) lungo l'asse X da (0,0,0) a (S,0,0)
    const ltGeom = new THREE.CylinderGeometry(ltRadius, ltRadius, S, 16);
    const ltMat = new THREE.MeshStandardMaterial({
      color: ltColor,
      roughness: 0.35,
      metalness: 0.1,
    });
    const ltMesh = new THREE.Mesh(ltGeom, ltMat);
    ltMesh.rotation.z = Math.PI / 2;
    ltMesh.position.set(S / 2, 0, 0);
    ltMesh.renderOrder = 5;
    axGroup.add(ltMesh);

    // Linea metallica complementare ad alta definizione per LT (PV - PO)
    const ltLineGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(S, 0, 0),
    ]);
    const ltLineMat = new THREE.LineBasicMaterial({ color: ltColor });
    const ltLine = new THREE.Line(ltLineGeom, ltLineMat);
    ltLine.renderOrder = 10;
    axGroup.add(ltLine);

    // TRACCIA 2A: Linea di Terra / separazione (PO - PL) solidale al Piano Orizzontale (PO)
    // Segue matematicamente la rotazione di PO lungo lo spigolo X = S, Y = 0, Z da 0 a S
    if (triedroConfig.showPO) {
      const poLtGroup = new THREE.Group();
      const poLtGeom = new THREE.CylinderGeometry(ltRadius, ltRadius, S, 16);
      const poLtMat = new THREE.MeshStandardMaterial({
        color: ltColor,
        roughness: 0.35,
        metalness: 0.1,
      });
      const poLtMesh = new THREE.Mesh(poLtGeom, poLtMat);
      poLtMesh.rotation.x = Math.PI / 2;
      poLtMesh.position.set(S, 0, S / 2);
      poLtMesh.renderOrder = 5;
      poLtGroup.add(poLtMesh);

      const poLtLineGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(S, 0, 0),
        new THREE.Vector3(S, 0, S),
      ]);
      const poLtLineMat = new THREE.LineBasicMaterial({ color: ltColor });
      const poLtLine = new THREE.Line(poLtLineGeom, poLtLineMat);
      poLtLine.renderOrder = 10;
      poLtGroup.add(poLtLine);

      poPGroup.add(poLtGroup);
      poLtGroupRef.current = poLtGroup;
    }

    // TRACCIA 2B: Linea di Terra / separazione (PO - PL) solidale al Piano Laterale (PL)
    // Segue matematicamente la rotazione di PL lungo lo spigolo locale X = 0, Y = 0, Z da 0 a S
    if (triedroConfig.showPL) {
      const plLtGroup = new THREE.Group();
      const plLtGeom = new THREE.CylinderGeometry(ltRadius, ltRadius, S, 16);
      const plLtMat = new THREE.MeshStandardMaterial({
        color: ltColor,
        roughness: 0.35,
        metalness: 0.1,
      });
      const plLtMesh = new THREE.Mesh(plLtGeom, plLtMat);
      plLtMesh.rotation.x = Math.PI / 2;
      plLtMesh.position.set(0, 0, S / 2);
      plLtMesh.renderOrder = 5;
      plLtGroup.add(plLtMesh);

      const plLtLineGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, S),
      ]);
      const plLtLineMat = new THREE.LineBasicMaterial({ color: ltColor });
      const plLtLine = new THREE.Line(plLtLineGeom, plLtLineMat);
      plLtLine.renderOrder = 10;
      plLtGroup.add(plLtLine);

      // A p = 0 le due tracce coincidono; plLtGroup è reso visibile se p > 0.001 o se PO non è attivo
      plLtGroup.visible =
        unfoldProgressRef.current > 0.001 || !triedroConfig.showPO;

      plPGroup.add(plLtGroup);
      plLtGroupRef.current = plLtGroup;
    }

    // ASSE VERTICALE DEL TRIEDRO (PV - PL): da (S,0,0) a (S,S,0)
    const vertAxisGeom = new THREE.CylinderGeometry(
      ltRadius * 0.75,
      ltRadius * 0.75,
      S,
      16
    );
    const vertAxisMat = new THREE.MeshStandardMaterial({
      color: ltColor,
      roughness: 0.35,
      metalness: 0.1,
    });
    const vertAxisMesh = new THREE.Mesh(vertAxisGeom, vertAxisMat);
    vertAxisMesh.position.set(S, S / 2, 0);
    vertAxisMesh.renderOrder = 5;
    axGroup.add(vertAxisMesh);

    const vertLineGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(S, 0, 0),
      new THREE.Vector3(S, S, 0),
    ]);
    const vertLineMat = new THREE.LineBasicMaterial({ color: ltColor });
    const vertLine = new THREE.Line(vertLineGeom, vertLineMat);
    vertLine.renderOrder = 10;
    axGroup.add(vertLine);

    // Origine O delle coordinate
    const originSphere = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(2.6, ltRadius * 1.5), 16, 16),
      new THREE.MeshBasicMaterial({ color: ltColor })
    );
    originSphere.position.set(S, 0, 0);
    originSphere.renderOrder = 10;
    axGroup.add(originSphere);

    if (triedroConfig.showAxesLabels) {
      if (triedroConfig.showPV) {
        // Etichetta esterna: posizionata 9 mm sopra il bordo superiore del PV, discreta ed elegante
        const pvSprite = createTextSprite(
          'PV · Piano Verticale',
          '#0284C7',
          'rgba(255, 255, 255, 0.95)',
          22,
          8.5
        );
        pvSprite.position.set(S / 2, S + 9, 0.2);
        pvPGroup.add(pvSprite);
      }
      if (triedroConfig.showPO) {
        // Etichetta esterna: posizionata 9 mm davanti al bordo anteriore del PO, discreta ed elegante
        const poSprite = createTextSprite(
          'PO · Piano Orizzontale',
          '#059669',
          'rgba(255, 255, 255, 0.95)',
          22,
          8.5
        );
        poSprite.position.set(S / 2, 0.2, S + 9);
        poPGroup.add(poSprite);
      }
      if (triedroConfig.showPL) {
        // Etichetta esterna: posizionata 9 mm sopra il bordo superiore del PL, discreta ed elegante
        const plSprite = createTextSprite(
          'PL · Piano Laterale',
          '#D97706',
          'rgba(255, 255, 255, 0.95)',
          22,
          8.5
        );
        plSprite.position.set(0.2, S + 9, S / 2);
        plPGroup.add(plSprite);
      }

      const ltSprite = createTextSprite(
        'L.T. (Linea di Terra)',
        ltColor,
        'rgba(241, 245, 249, 0.95)',
        21,
        7.5
      );
      ltSprite.position.set(36, Math.max(5, ltRadius + 3), 3.5);
      axGroup.add(ltSprite);

      const oSprite = createTextSprite(
        'O',
        '#0F172A',
        'rgba(255, 255, 255, 0.95)',
        34,
        11
      );
      oSprite.position.set(S - 7, 8, 7);
      axGroup.add(oSprite);
    }

    // Sincronizza subito la geometria deterministica di sviluppo
    updateUnfoldGeometry(unfoldProgressRef.current);
  }, [triedroConfig]);

  // Funzione di classificazione geometrica e rendering degli spigoli 3D (visibili continui e nascosti tratteggiati)
  // Requisiti 5.2 e 5.3: classificazione dinamica in base all'orientamento, geometria e occlusione reale
  const update3DEdges = (force = false) => {
    const camera = cameraRef.current;
    if (!camera || solidEdgesDataRef.current.size === 0) return;

    if (!force && camera.position.distanceToSquared(lastCameraEdgePosRef.current) < 0.05) {
      return;
    }
    lastCameraEdgePosRef.current.copy(camera.position);

    const camPosThree = camera.position;
    // Coordinate Three.js -> Monge: x -> x, y -> z, z -> y
    const camPosMonge: Vec3 = {
      x: camPosThree.x,
      y: camPosThree.z,
      z: camPosThree.y,
    };

    const allMeshes: { id: string; mesh: THREE.Mesh }[] = [];
    solidEdgesDataRef.current.forEach((item) => {
      allMeshes.push({ id: item.solidId, mesh: item.mesh });
    });

    solidEdgesDataRef.current.forEach((item) => {
      const { brep, edges, isTransparent, visibleLines, hiddenLines } = item;

      // Calcolo rigoroso della visibilità per segmenti (tratti):
      // Nasconde esclusivamente i tratti effettivamente occultati da altre superfici dello stesso solido o da altri solidi.
      // Mantieni visibili tutti gli spigoli e tratti non occultati.
      const visiblePts: THREE.Vector3[] = [];
      const hiddenPts: THREE.Vector3[] = [];
      const hiddenDistances: number[] = [];

      const otherMeshes = allMeshes.filter((m) => m.id !== item.solidId).map((m) => m.mesh);

      for (const e of edges) {
        // Vettore orientamento dall'edge verso la camera in coordinate Monge
        const vObsX = camPosMonge.x - e.midMonge.x;
        const vObsY = camPosMonge.y - e.midMonge.y;
        const vObsZ = camPosMonge.z - e.midMonge.z;
        const len = Math.hypot(vObsX, vObsY, vObsZ);
        if (len < 1e-4) continue;
        const obsNorm = { x: vObsX / len, y: vObsY / len, z: vObsZ / len };

        // Prodotto scalare con le normali delle facce adiacenti
        const f0 = e.f0 !== undefined ? brep.faces[e.f0] : undefined;
        const f1 = e.f1 !== undefined ? brep.faces[e.f1] : undefined;
        const d0 = f0 ? f0.normal.x * obsNorm.x + f0.normal.y * obsNorm.y + f0.normal.z * obsNorm.z : 0;
        const d1 = f1 ? f1.normal.x * obsNorm.x + f1.normal.y * obsNorm.y + f1.normal.z * obsNorm.z : 0;

        const EPS = 0.005;

        // Gestione silhouette superfici curve (cilindri, coni)
        if (e.kind === 'smooth') {
          const isSil = (d0 > EPS && d1 <= EPS) || (d1 > EPS && d0 <= EPS);
          if (!isSil) {
            continue;
          }
        }

        // Se entrambe le facce adiacenti di uno spigolo acuto sono rivolte all'indietro rispetto alla camera
        const isSelfBackFacing = (e.kind === 'sharp') && (d0 <= -0.005 && d1 <= -0.005);

        // Suddivisione dell'edge in tratti (sub-segmenti) per gestire occlusioni parziali
        const edgeLength = e.p0Three.distanceTo(e.p1Three);
        if (edgeLength < 1e-3) continue;
        const numSub = edgeLength > 45 ? 6 : edgeLength > 18 ? 4 : edgeLength > 6 ? 2 : 1;

        for (let k = 0; k < numSub; k++) {
          const tA = k / numSub;
          const tB = (k + 1) / numSub;
          const ptA = e.p0Three.clone().lerp(e.p1Three, tA);
          const ptB = e.p0Three.clone().lerp(e.p1Three, tB);
          const ptMid = e.p0Three.clone().lerp(e.p1Three, (tA + tB) / 2);

          let isOcculted = false;

          if (isSelfBackFacing) {
            // Spigolo sul retro del solido: occultato dalle superfici anteriori del solido stesso
            isOcculted = true;
          } else {
            // Verifica occlusione del tratto tramite raggio verso la camera
            const dir = new THREE.Vector3().subVectors(camPosThree, ptMid);
            const dist = dir.length();
            if (dist > 1e-4) {
              dir.normalize();
              rayOriginRef.current.copy(ptMid).addScaledVector(dir, 0.2);
              edgeRaycasterRef.current.set(rayOriginRef.current, dir);
              edgeRaycasterRef.current.far = Math.max(0.1, dist - 0.4);

              // 1. Occlusione da altri solidi interposti
              if (otherMeshes.length > 0) {
                const hitsOther = edgeRaycasterRef.current.intersectObjects(otherMeshes, false);
                if (hitsOther.length > 0 && hitsOther.some((h) => h.distance > 0.2)) {
                  isOcculted = true;
                }
              }

              // 2. Occlusione da altre superfici dello stesso solido (concavità, gradini, aggetti)
              if (!isOcculted && item.mesh) {
                const hitsSelf = edgeRaycasterRef.current.intersectObject(item.mesh, false);
                if (hitsSelf.length > 0 && hitsSelf.some((h) => h.distance > 0.5)) {
                  isOcculted = true;
                }
              }
            }
          }

          if (isOcculted) {
            hiddenPts.push(ptA, ptB);
            const segLen = ptA.distanceTo(ptB);
            hiddenDistances.push(0, segLen);
          } else {
            visiblePts.push(ptA, ptB);
          }
        }
      }

      visibleLines.geometry.dispose();
      visibleLines.geometry = new THREE.BufferGeometry().setFromPoints(visiblePts);
      visibleLines.visible = visiblePts.length > 0;

      hiddenLines.geometry.dispose();
      if (isTransparent && hiddenPts.length > 0) {
        const hGeom = new THREE.BufferGeometry().setFromPoints(hiddenPts);
        if (hiddenDistances.length > 0) {
          hGeom.setAttribute('lineDistance', new THREE.Float32BufferAttribute(hiddenDistances, 1));
        }
        hiddenLines.geometry = hGeom;
        hiddenLines.visible = true;
      } else {
        hiddenLines.visible = false;
      }
    });
  };

  update3DEdgesRef.current = update3DEdges;

  useEffect(() => {
    const group = solidsGroupRef.current;
    if (!group) return;
    group.clear();

    const S = triedroConfig.size;
    if (keyLightRef.current) {
      keyLightRef.current.position.set(-S * 0.55, S * 1.85, -S * 0.42);
    }

    const newSolidEdgesMap = new Map<string, SolidEdgesItem>();

    solids.forEach((solid, idx) => {
      if (!solid.visible) return;
      const brep = buildSolidBRep(solid, idx);
      const isSelected = solid.id === selectedSolidId;
      const isHovered = solid.id === hoveredSolidId;
      const isSnapTarget = currentSnaps.some((s) => s.targetSolidId === solid.id);

      const visualMode =
        triedroConfig.visualStyle ||
        (triedroConfig.faceColorsMode ? 'face_colors' : 'standard');

      const isWireframe = visualMode === 'wireframe';
      const isSemiTransparent = visualMode === 'semi_transparent';
      const useFaceColors = visualMode === 'face_colors' || triedroConfig.faceColorsMode === true;
      const isTechnicalBw = visualMode === 'technical_bw';
      const isBlueprint = visualMode === 'blueprint';

      const positions: number[] = [];
      const normals: number[] = [];
      const colors: number[] = [];

      for (const tri of brep.triangles) {
        const v0 = toThreeVec(tri.v0);
        const v1 = toThreeVec(tri.v1);
        const v2 = toThreeVec(tri.v2);
        positions.push(v0.x, v0.y, v0.z, v2.x, v2.y, v2.z, v1.x, v1.y, v1.z);

        const n = new THREE.Vector3(tri.normal.x, tri.normal.z, tri.normal.y);
        normals.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);

        if (useFaceColors) {
          const face = brep.faces[tri.faceIndex];
          const colHex = getDidacticFaceColor(tri.faceIndex, face?.groupId);
          const c = new THREE.Color(colHex);
          colors.push(c.r, c.g, c.b, c.r, c.g, c.b, c.r, c.g, c.b);
        }
      }

      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      if (useFaceColors) {
        geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      }

      // Piano di ritaglio hardware per visualizzazione sezione con parte rimossa
      const isClipping =
        sectionConfig?.enabled &&
        (!sectionConfig.showCutAwayPart || sectionConfig.viewMode !== 'complete');
      let clippingPlanes: THREE.Plane[] = [];
      if (isClipping && sectionConfig) {
        const nMonge = sectionConfig.normal;
        const oMonge = sectionConfig.origin;
        const nThree = new THREE.Vector3(nMonge.x, nMonge.z, nMonge.y).normalize();
        const oThree = toThreeVec(oMonge);
        const threePlane = new THREE.Plane().setFromNormalAndCoplanarPoint(
          nThree.clone().negate(),
          oThree
        );
        clippingPlanes = [threePlane];
      }

      // Calcolo trasparenza / opacità solidi
      const customTransparency = Math.max(0, Math.min(1, triedroConfig.solidsTransparency ?? 0));
      let computedOpacity = 0.92;
      let depthWrite = true;

      if (isWireframe) {
        computedOpacity = 0;
        depthWrite = false;
      } else if (isSemiTransparent) {
        // Facce semitrasparenti con trasparenza uniforme o regolata (default ~0.4)
        const factor = customTransparency > 0 ? (1 - customTransparency) : 0.42;
        computedOpacity = Math.max(0.18, Math.min(0.65, factor));
        depthWrite = false;
      } else {
        const solidOpacityFactor = 1 - customTransparency;
        const baseOpacity = isSelected ? 0.95 : isSnapTarget ? 0.92 : 0.88;
        computedOpacity = baseOpacity * solidOpacityFactor;
        depthWrite = computedOpacity > 0.4;
      }

      const solidBaseColor = isTechnicalBw
        ? '#FFFFFF'
        : isBlueprint
        ? '#0F2847'
        : useFaceColors
        ? '#FFFFFF'
        : solid.color;

      const mat = new THREE.MeshStandardMaterial({
        color: solidBaseColor,
        vertexColors: useFaceColors,
        roughness: isBlueprint ? 0.25 : 0.42,
        metalness: isBlueprint ? 0.2 : 0.08,
        transparent: isWireframe || isSemiTransparent || customTransparency > 0,
        opacity: computedOpacity,
        depthWrite,
        visible: !isWireframe,
        emissive: isSnapTarget
          ? '#06B6D4'
          : isSelected && !useFaceColors
          ? solid.color
          : isHovered && !useFaceColors
          ? solid.color
          : '#000000',
        emissiveIntensity: isSnapTarget ? 0.35 : isSelected ? 0.18 : isHovered ? 0.08 : 0,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
        clippingPlanes,
        side: THREE.DoubleSide,
      });

      const mesh = new THREE.Mesh(geom, mat);
      mesh.userData = {
        solidId: solid.id,
        isSolidMesh: true,
        baseOpacity: computedOpacity,
      };
      group.add(mesh);

      // Requisiti 5.2 e 5.3: Spigoli visibili (continui) e spigoli nascosti rivelati dalla trasparenza (tratteggiati)
      const edgeColor = isSnapTarget
        ? '#0891B2'
        : isBlueprint
        ? '#38BDF8'
        : (useFaceColors || isSemiTransparent || isWireframe || isTechnicalBw)
        ? '#000000'
        : isSelected
        ? '#0F172A'
        : '#1E293B';

      const hiddenColor = isSnapTarget
        ? '#06B6D4'
        : isBlueprint
        ? '#0284C7'
        : isTechnicalBw
        ? '#475569'
        : '#334155';

      const visibleEdgeMat = new THREE.LineBasicMaterial({
        color: edgeColor,
        linewidth: isSnapTarget || isWireframe ? 2 : 1,
        clippingPlanes,
        depthTest: true,
      });

      const hiddenEdgeMat = new THREE.LineDashedMaterial({
        color: hiddenColor,
        linewidth: 1,
        dashSize: 3.5,
        gapSize: 2.2,
        scale: 1,
        clippingPlanes,
        depthTest: true,
      });

      const visibleLines = new THREE.LineSegments(new THREE.BufferGeometry(), visibleEdgeMat);
      const hiddenLines = new THREE.LineSegments(new THREE.BufferGeometry(), hiddenEdgeMat);
      group.add(visibleLines);
      group.add(hiddenLines);

      // Prepara lista spigoli candidati con vertici e normali delle facce adiacenti
      const candidateEdgeList: SolidEdgeCandidate[] = [];
      for (const edge of brep.edges) {
        const v0 = brep.vertices[edge.v0];
        const v1 = brep.vertices[edge.v1];
        if (!v0 || !v1) continue;

        const p0Three = toThreeVec(v0);
        const p1Three = toThreeVec(v1);
        const midMonge: Vec3 = {
          x: (v0.x + v1.x) / 2,
          y: (v0.y + v1.y) / 2,
          z: (v0.z + v1.z) / 2,
        };
        const midThree = toThreeVec(midMonge);

        candidateEdgeList.push({
          p0Three,
          p1Three,
          p0Monge: v0,
          p1Monge: v1,
          midMonge,
          midThree,
          f0: edge.faces[0],
          f1: edge.faces[1],
          kind: edge.kind,
        });
      }

      const isSolidTrans = isWireframe || isSemiTransparent || customTransparency > 0;
      newSolidEdgesMap.set(solid.id, {
        solidId: solid.id,
        mesh,
        brep,
        isTransparent: isSolidTrans,
        visibleLines,
        hiddenLines,
        edges: candidateEdgeList,
      });

      if (isSelected) {
        const origin = toThreeVec(solid.transform.position);
        const arrowX = new THREE.ArrowHelper(
          new THREE.Vector3(1, 0, 0),
          origin,
          36,
          0xdc2626,
          8,
          5
        );
        const arrowY = new THREE.ArrowHelper(
          new THREE.Vector3(0, 0, 1),
          origin,
          36,
          0x059669,
          8,
          5
        );
        const arrowZ = new THREE.ArrowHelper(
          new THREE.Vector3(0, 1, 0),
          origin,
          36,
          0x0284c7,
          8,
          5
        );
        group.add(arrowX, arrowY, arrowZ);

        if (solid.category === 'custom' || solid.customMesh) {
          const meshData =
            solid.customMesh ||
            createDefaultCustomMesh(
              solid.params.baseWidth || 60,
              solid.params.baseDepth || 50,
              solid.params.height || 70
            );
          const activeIdx = meshData.selectedVertexIndex ?? 0;
          const worldMatrix = composeSolidMatrix(solid.transform);
          meshData.vertices.forEach((v, vIdx) => {
            const wPos = transformPoint(v, worldMatrix);
            const isAct = vIdx === activeIdx;
            const handleGeom = new THREE.SphereGeometry(3.5, 16, 16);
            const handleMat = new THREE.MeshStandardMaterial({
              color: isAct ? 0xf59e0b : 0x38bdf8,
              emissive: isAct ? 0xd97706 : 0x0284c7,
              emissiveIntensity: isAct ? 0.9 : 0.45,
              roughness: 0.2,
            });
            const handleMesh = new THREE.Mesh(handleGeom, handleMat);
            handleMesh.position.copy(toThreeVec(wPos));
            handleMesh.userData = {
              isVertexHandle: true,
              solidId: solid.id,
              vertexIndex: vIdx,
            };
            group.add(handleMesh);
          });
        }
      }
    });

    // Requisito 1: Quote dimensionali dinamiche 3D sul solido selezionato
    const dimGrp = dimensionsGroupRef.current;
    if (dimGrp) {
      dimGrp.clear();
      if (triedroConfig.showDimensions && selectedSolidId && !isUnfoldModeRef.current) {
        const selSolid = solids.find((s) => s.id === selectedSolidId);
        if (selSolid && selSolid.visible) {
          const dimsObj = build3DSolidDimensions(selSolid);
          dimGrp.add(dimsObj);
          dimGrp.visible = true;
        } else {
          dimGrp.visible = false;
        }
      } else {
        dimGrp.visible = false;
      }
    }

    solidEdgesDataRef.current = newSolidEdgesMap;
    update3DEdges(true);
  }, [
    solids,
    selectedSolidId,
    hoveredSolidId,
    currentSnaps,
    sectionConfig,
    triedroConfig.visualStyle,
    triedroConfig.faceColorsMode,
    triedroConfig.solidsTransparency,
    triedroConfig.showDimensions,
    triedroConfig.showPO,
    triedroConfig.size,
  ]);

  // Funzione di aggiornamento immediato dell'opacità dei solidi nella scena 3D
  const applySolidsTransparencyToScene = (transparencyVal: number) => {
    const group = solidsGroupRef.current;
    if (!group) return;
    const transparency = Math.max(0, Math.min(1, transparencyVal));
    const opacityFactor = 1 - transparency;

    group.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh && mesh.userData?.isSolidMesh) {
        const baseOpacity =
          typeof mesh.userData.baseOpacity === 'number'
            ? mesh.userData.baseOpacity
            : 0.88;
        const computedOpacity = baseOpacity * opacityFactor;
        const mat = mesh.material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => {
            m.transparent = true;
            m.opacity = computedOpacity;
            m.depthWrite = computedOpacity > 0.35;
            m.needsUpdate = true;
          });
        } else if (mat) {
          mat.transparent = true;
          mat.opacity = computedOpacity;
          mat.depthWrite = computedOpacity > 0.35;
          mat.needsUpdate = true;
        }
      }
    });

    // Requisito 5.3: Aggiorna istantaneamente lo stato di trasparenza degli spigoli (visibili / tratteggiati)
    const isTrans = transparency > 0;
    const visualMode =
      triedroConfigRef.current.visualStyle ||
      (triedroConfigRef.current.faceColorsMode ? 'face_colors' : 'standard');
    const isWireframe = visualMode === 'wireframe';
    const isSemiTransparent = visualMode === 'semi_transparent';
    const finalTrans = isWireframe || isSemiTransparent || isTrans;

    solidEdgesDataRef.current.forEach((item) => {
      item.isTransparent = finalTrans;
    });
    update3DEdgesRef.current?.(true);
  };

  // Sincronizzazione immediata da evento real-time a 0ms di latenza durante il trascinamento dello slider
  useEffect(() => {
    const handleTransparencyEvent = (ev: Event) => {
      const customEv = ev as CustomEvent<number>;
      if (typeof customEv.detail === 'number') {
        applySolidsTransparencyToScene(customEv.detail);
      }
    };
    window.addEventListener('cad:solids-transparency', handleTransparencyEvent);
    return () => {
      window.removeEventListener('cad:solids-transparency', handleTransparencyEvent);
    };
  }, []);

  // Sincronizzazione da prop/config se modificato esternamente o al mount
  useEffect(() => {
    applySolidsTransparencyToScene(triedroConfig.solidsTransparency ?? 0);
  }, [triedroConfig.solidsTransparency]);

  // Visualizzazione 3D Interattiva della Sezione (Piano di Taglio, Superfici e Tratteggio Tecnico)
  useEffect(() => {
    const group = sectionGroupRef.current;
    if (!group) return;
    group.clear();

    if (!sectionConfig || !sectionConfig.enabled) return;

    const S = triedroConfig.size;
    const oThree = toThreeVec(sectionConfig.origin);
    const nMonge = sectionConfig.normal;
    const nThree = new THREE.Vector3(nMonge.x, nMonge.z, nMonge.y).normalize();

    // 1. Piano di Taglio con Gestione della Profondità rispetto ai Piani di Proiezione del Triedro
    if (sectionConfig.showPlaneHelper) {
      const planeSize = S * 1.35;
      const planeGeom = new THREE.PlaneGeometry(planeSize, planeSize);

      const frame = computeSectionPlaneFrame(
        sectionConfig.rotation,
        sectionConfig.flipCutSide
      );
      const uThree = toThreeVec(frame.u).normalize();
      const wThree = toThreeVec(frame.normal).normalize();

      // Costruisci una base ortonormale destrorsa rigorosa (det = +1) nello spazio Three.js:
      // - basisZ: normale al piano (wThree)
      // - basisX: direzione X locale del piano (uThree)
      // - basisY: direzione Y locale ortogonale (basisZ x basisX)
      const basisX = uThree.clone().normalize();
      const basisZ = wThree.clone().normalize();
      const basisY = new THREE.Vector3().crossVectors(basisZ, basisX).normalize();
      const rotMat = new THREE.Matrix4().makeBasis(basisX, basisY, basisZ);
      const planeQuat = new THREE.Quaternion().setFromRotationMatrix(rotMat);

      // Piani di delimitazione del triedro fondamentale (primo diedro: x in [0, S], y >= 0, z >= 0):
      // Piani per la porzione DAVANTI ai piani di proiezione (dentro lo spazio del triedro)
      const clipPlanesInside = [
        new THREE.Plane(new THREE.Vector3(0, 0, 1), 0),   // z >= 0 (davanti al PV)
        new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),   // y >= 0 (sopra il PO)
        new THREE.Plane(new THREE.Vector3(-1, 0, 0), S),  // x <= S (entro il PL)
        new THREE.Plane(new THREE.Vector3(1, 0, 0), 0),   // x >= 0
      ];

      // Piani per la porzione DIETRO ai piani di proiezione (z < 0, y < 0, x > S, x < 0)
      const clipPlanesOutside = [
        new THREE.Plane(new THREE.Vector3(0, 0, -1), 0),  // z < 0 (dietro al PV)
        new THREE.Plane(new THREE.Vector3(0, -1, 0), 0),  // y < 0 (sotto il PO)
        new THREE.Plane(new THREE.Vector3(1, 0, 0), -S),  // x > S (oltre il PL)
        new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0),  // x < 0
      ];

      // 1.A Porzione DIETRO ai piani di proiezione:
      // Disegnata con renderOrder = 0 (prima dei piani di proiezione che hanno renderOrder = 1)
      // e con opacità attenuata, in modo che il piano di proiezione la oscuri/attenui naturalmente.
      const outsideMat = new THREE.MeshStandardMaterial({
        color: '#F43F5E',
        transparent: true,
        opacity: 0.08,
        roughness: 0.6,
        metalness: 0.05,
        side: THREE.DoubleSide,
        depthWrite: false,
        clippingPlanes: clipPlanesOutside,
        clipIntersection: true,
      });
      const outsideMesh = new THREE.Mesh(planeGeom, outsideMat);
      outsideMesh.position.copy(oThree);
      outsideMesh.quaternion.copy(planeQuat);
      outsideMesh.renderOrder = 0;
      outsideMesh.userData = { isSectionPlane: true };
      group.add(outsideMesh);

      const edges = new THREE.EdgesGeometry(planeGeom);
      const outsideBorderMat = new THREE.LineBasicMaterial({
        color: '#E11D48',
        transparent: true,
        opacity: 0.25,
        clippingPlanes: clipPlanesOutside,
        clipIntersection: true,
      });
      const outsideBorder = new THREE.LineSegments(edges, outsideBorderMat);
      outsideBorder.position.copy(oThree);
      outsideBorder.quaternion.copy(planeQuat);
      outsideBorder.renderOrder = 0;
      group.add(outsideBorder);

      // 1.B Porzione DAVANTI ai piani di proiezione:
      // Disegnata con renderOrder = 2 (dopo i piani di proiezione a renderOrder = 1)
      // con normale opacità piena (0.22) e contorno marcato.
      const insideMat = new THREE.MeshStandardMaterial({
        color: '#F43F5E',
        transparent: true,
        opacity: 0.22,
        roughness: 0.5,
        metalness: 0.05,
        side: THREE.DoubleSide,
        depthWrite: false,
        clippingPlanes: clipPlanesInside,
        clipIntersection: false,
      });
      const insideMesh = new THREE.Mesh(planeGeom, insideMat);
      insideMesh.position.copy(oThree);
      insideMesh.quaternion.copy(planeQuat);
      insideMesh.renderOrder = 2;
      insideMesh.userData = { isSectionPlane: true };
      group.add(insideMesh);

      const insideBorderMat = new THREE.LineBasicMaterial({
        color: '#E11D48',
        linewidth: 2,
        transparent: true,
        opacity: 0.9,
        clippingPlanes: clipPlanesInside,
        clipIntersection: false,
      });
      const insideBorder = new THREE.LineSegments(edges, insideBorderMat);
      insideBorder.position.copy(oThree);
      insideBorder.quaternion.copy(planeQuat);
      insideBorder.renderOrder = 2;
      group.add(insideBorder);

      // Freccia della normale di taglio (direzione di rimozione / vista)
      const arrow = new THREE.ArrowHelper(wThree, oThree, 35, 0xe11d48, 8, 4);
      arrow.renderOrder = 3;
      group.add(arrow);

      // Lettere identificative greche (es. "α") alle estremità per norma tecnica
      const sectionLabel = sectionConfig.label || 'α';
      const spriteA1 = createTextSprite(sectionLabel, '#E11D48', 'rgba(255, 241, 242, 0.95)', 36, 11);
      const spriteA2 = createTextSprite(sectionLabel, '#E11D48', 'rgba(255, 241, 242, 0.95)', 36, 11);
      spriteA1.renderOrder = 3;
      spriteA2.renderOrder = 3;
      spriteA1.position
        .copy(oThree)
        .addScaledVector(basisX, planeSize * 0.44)
        .addScaledVector(basisY, planeSize * 0.44);
      spriteA2.position
        .copy(oThree)
        .addScaledVector(basisX, -planeSize * 0.44)
        .addScaledVector(basisY, -planeSize * 0.44);
      group.add(spriteA1, spriteA2);

      // Maniglia centrale ad anello (Gizmo per trascinamento 3D)
      const ringGeom = new THREE.RingGeometry(6, 9, 32);
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#FB7185',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthTest: false,
      });
      const ringMesh = new THREE.Mesh(ringGeom, ringMat);
      ringMesh.position.copy(oThree);
      ringMesh.quaternion.copy(planeQuat);
      ringMesh.renderOrder = 999;
      ringMesh.userData = { isSectionPlane: true };
      group.add(ringMesh);
    }

    // 2. Intersezioni rigorose del piano di sezione con i piani fondamentali di proiezione PO, PV, PL (Requisito 1 & 3)
    const activeSecResult = projectionResult?.sectionResult ?? sectionResult;
    const showIntersections = sectionConfig.showPlaneIntersections !== false;
    if (showIntersections) {
      const intersections3D =
        activeSecResult?.intersections3D ??
        computeSectionPlane3DIntersections(sectionConfig, S);

      const traceLineMat = new THREE.LineBasicMaterial({
        color: '#DC2626',
        linewidth: 3,
        transparent: true,
        opacity: 0.95,
      });

      for (const inter of intersections3D) {
        const v0 = toThreeVec(inter.p0);
        const v1 = toThreeVec(inter.p1);

        // Leggero offset anti z-fighting rispetto alle pareti del triedro
        if (inter.plane === 'PO') {
          v0.y = 0.25;
          v1.y = 0.25;
        } else if (inter.plane === 'PV') {
          v0.z = 0.25;
          v1.z = 0.25;
        } else if (inter.plane === 'PL') {
          v0.x = S - 0.25;
          v1.x = S - 0.25;
        }

        // Linea principale dell'intersezione traccia sul piano
        const lineGeom = new THREE.BufferGeometry().setFromPoints([v0, v1]);
        const line = new THREE.Line(lineGeom, traceLineMat);
        line.renderOrder = 998;
        group.add(line);

        // Tubo cilindrico sottile per garantire spessore costante e marcato in tutti i browser WebGL
        const dir = new THREE.Vector3().subVectors(v1, v0);
        const len = dir.length();
        if (len > 0.5) {
          const mid = new THREE.Vector3().addVectors(v0, v1).multiplyScalar(0.5);
          const cylGeom = new THREE.CylinderGeometry(0.4, 0.4, len, 8);
          const cylMat = new THREE.MeshBasicMaterial({
            color: '#DC2626',
            transparent: true,
            opacity: 0.9,
          });
          const cylMesh = new THREE.Mesh(cylGeom, cylMat);
          cylMesh.position.copy(mid);
          cylMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
          cylMesh.renderOrder = 998;
          group.add(cylMesh);

          // Punti estremi dell'intersezione evidenziati
          const sphereGeom = new THREE.SphereGeometry(0.85, 12, 12);
          const sphereMat = new THREE.MeshBasicMaterial({ color: '#991B1B' });
          const end0 = new THREE.Mesh(sphereGeom, sphereMat);
          end0.position.copy(v0);
          const end1 = new THREE.Mesh(sphereGeom, sphereMat);
          end1.position.copy(v1);
          group.add(end0);
          group.add(end1);

          // Denominazione della traccia in 3D: t′α (PO), t″α (PV), t‴α (PL)
          const spriteLabel = createTextSprite(
            inter.label,
            '#991B1B',
            'rgba(255, 241, 242, 0.95)',
            30,
            8
          );
          const labelPos = new THREE.Vector3().lerpVectors(v0, v1, 0.7);
          if (inter.plane === 'PO') labelPos.y += 3.5;
          else if (inter.plane === 'PV') labelPos.y += 3.5;
          else if (inter.plane === 'PL') labelPos.y += 3.5;
          spriteLabel.position.copy(labelPos);
          spriteLabel.renderOrder = 1000;
          group.add(spriteLabel);
        }
      }

      // Proiezioni 3D dei vertici di taglio sui piani di proiezione (linee di richiamo 3D)
      if (activeSecResult && activeSecResult.sections.length > 0) {
        const recallMat = new THREE.LineDashedMaterial({
          color: '#E11D48',
          dashSize: 2.5,
          gapSize: 2,
          transparent: true,
          opacity: 0.6,
        });

        const pointsToRecall =
          activeSecResult.sectionCorrespondences &&
          activeSecResult.sectionCorrespondences.length > 0
            ? activeSecResult.sectionCorrespondences.map((c) => c.worldPoint)
            : activeSecResult.sections.flatMap((s) => s.vertices3D);

        for (const v of pointsToRecall) {
          const v3 = toThreeVec(v);
          const pPO = new THREE.Vector3(v.x, 0.25, v.y);
          const pPV = new THREE.Vector3(v.x, v.z, 0.25);
          const pPL = new THREE.Vector3(S - 0.25, v.z, v.y);

          const rGeom = new THREE.BufferGeometry().setFromPoints([
            v3, pPO,
            v3, pPV,
            v3, pPL,
          ]);
          const rLine = new THREE.LineSegments(rGeom, recallMat);
          rLine.computeLineDistances();
          group.add(rLine);
        }
      }
    }

    // 3. Superfici di Sezione 3D risultanti dall'intersezione (Cap Polygons e Tratteggio Tecnico)
    if (activeSecResult && activeSecResult.sections.length > 0) {
      for (const section of activeSecResult.sections) {
        // Faccia poligonale di sezione (Mesh cap 3D)
        if (sectionConfig.showSectionSurface && section.triangles3D.length > 0) {
          const positions: number[] = [];
          const normals: number[] = [];

          for (const tri of section.triangles3D) {
            const v0 = toThreeVec(tri.v0);
            const v1 = toThreeVec(tri.v1);
            const v2 = toThreeVec(tri.v2);
            positions.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z);
            positions.push(v0.x, v0.y, v0.z, v2.x, v2.y, v2.z, v1.x, v1.y, v1.z);
            normals.push(nThree.x, nThree.y, nThree.z, nThree.x, nThree.y, nThree.z, nThree.x, nThree.y, nThree.z);
            normals.push(-nThree.x, -nThree.y, -nThree.z, -nThree.x, -nThree.y, -nThree.z, -nThree.x, -nThree.y, -nThree.z);
          }

          if (positions.length > 0) {
            const capGeom = new THREE.BufferGeometry();
            capGeom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            capGeom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));

            const capMat = new THREE.MeshStandardMaterial({
              color: section.solidColor,
              roughness: 0.32,
              metalness: 0.08,
              side: THREE.DoubleSide,
              emissive: '#FB7185',
              emissiveIntensity: 0.35,
              polygonOffset: true,
              polygonOffsetFactor: 1,
              polygonOffsetUnits: 1,
            });
            const capMesh = new THREE.Mesh(capGeom, capMat);
            capMesh.renderOrder = 2;
            group.add(capMesh);

            // Contorno netto della superficie sezionata (bordo continuo spesso, leggermente sollevato)
            const outlinePts = section.vertices3D.map((p) => {
              return toThreeVec(p).addScaledVector(nThree, 0.08);
            });
            if (outlinePts.length >= 3) {
              outlinePts.push(outlinePts[0].clone());
              const outlineGeom = new THREE.BufferGeometry().setFromPoints(outlinePts);
              const outlineMat = new THREE.LineBasicMaterial({
                color: '#BE123C',
                linewidth: 2.5,
                depthTest: true,
              });
              const outlineLine = new THREE.Line(outlineGeom, outlineMat);
              outlineLine.renderOrder = 5;
              group.add(outlineLine);
            }
          }
        }

        // Tratteggio Tecnico 3D complanare alla superficie sezionata (ISO 45°)
        if (sectionConfig.showHatching !== false && section.hatchSegments3D && section.hatchSegments3D.length > 0) {
          const hatchPts: THREE.Vector3[] = [];
          for (const seg of section.hatchSegments3D) {
            hatchPts.push(
              toThreeVec(seg.p0).addScaledVector(nThree, 0.05),
              toThreeVec(seg.p1).addScaledVector(nThree, 0.05)
            );
          }
          if (hatchPts.length > 0) {
            const hatchGeom = new THREE.BufferGeometry().setFromPoints(hatchPts);
            const hatchColor = getSheetPalette(triedroConfig.visualStyle || 'standard').hatchStroke;
            const hatchMat = new THREE.LineBasicMaterial({
              color: hatchColor,
              linewidth: 2,
              depthTest: true,
            });
            const hatchLines = new THREE.LineSegments(hatchGeom, hatchMat);
            hatchLines.renderOrder = 4;
            group.add(hatchLines);
          }
        }
      }
    }
  }, [sectionConfig, sectionResult, projectionResult?.sectionResult, triedroConfig.size, triedroConfig.visualStyle]);

  // Visualizzazione interattiva 3D dell'aggancio magnetico (piani di contatto, linee guida, vertici)
  useEffect(() => {
    const group = snapHelpersGroupRef.current;
    if (!group) return;
    group.clear();

    if (currentSnaps.length === 0) return;

    currentSnaps.forEach((snap) => {
      // 1. Evidenziazione Piano di Contatto tra le superfici con bordo luminoso
      if (snap.contactPlane) {
        const cp = snap.contactPlane;
        let planeGeom: THREE.BufferGeometry;
        let planeRot: THREE.Euler;

        if (cp.normal === 'z') {
          // Normale Z Monge -> Normale Y Three.js (orizzontale)
          planeGeom = new THREE.PlaneGeometry(
            Math.max(10, cp.sizeX),
            Math.max(10, cp.sizeY)
          );
          planeRot = new THREE.Euler(-Math.PI / 2, 0, 0);
        } else if (cp.normal === 'x') {
          // Normale X Monge -> Normale X Three.js (laterale)
          planeGeom = new THREE.PlaneGeometry(
            Math.max(10, cp.sizeY),
            Math.max(10, cp.sizeZ)
          );
          planeRot = new THREE.Euler(0, Math.PI / 2, 0);
        } else {
          // Normale Y Monge -> Normale Z Three.js (frontale)
          planeGeom = new THREE.PlaneGeometry(
            Math.max(10, cp.sizeX),
            Math.max(10, cp.sizeZ)
          );
          planeRot = new THREE.Euler(0, 0, 0);
        }

        const planeMat = new THREE.MeshBasicMaterial({
          color: '#06B6D4',
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
          depthTest: false,
        });

        const planeMesh = new THREE.Mesh(planeGeom, planeMat);
        planeMesh.position.copy(toThreeVec(cp.center));
        planeMesh.rotation.copy(planeRot);
        planeMesh.renderOrder = 998;
        group.add(planeMesh);

        // Bordo nitido ad alta visibilità
        const edges = new THREE.EdgesGeometry(planeGeom);
        const borderMat = new THREE.LineBasicMaterial({
          color: '#22D3EE',
          linewidth: 2.5,
          depthTest: false,
        });
        const border = new THREE.LineSegments(edges, borderMat);
        border.position.copy(toThreeVec(cp.center));
        border.rotation.copy(planeRot);
        border.renderOrder = 999;
        group.add(border);
      }

      // 2. Linea di Guida / Allineamento Assiale (es. centri)
      if (snap.guideLine) {
        const p0 = toThreeVec(snap.guideLine.p0);
        const p1 = toThreeVec(snap.guideLine.p1);
        const geom = new THREE.BufferGeometry().setFromPoints([p0, p1]);
        const lineMat = new THREE.LineDashedMaterial({
          color: '#10B981',
          dashSize: 4,
          gapSize: 2.5,
          linewidth: 2,
          depthTest: false,
        });
        const line = new THREE.Line(geom, lineMat);
        line.computeLineDistances();
        line.renderOrder = 998;
        group.add(line);
      }

      // 3. Punto di Coincidenza Vertice/Spigolo
      if (snap.contactPoint) {
        const pt = toThreeVec(snap.contactPoint);
        const ptGeom = new THREE.SphereGeometry(3.5, 16, 16);
        const ptMat = new THREE.MeshBasicMaterial({
          color: '#F59E0B',
          depthTest: false,
        });
        const ptMesh = new THREE.Mesh(ptGeom, ptMat);
        ptMesh.position.copy(pt);
        ptMesh.renderOrder = 999;
        group.add(ptMesh);

        const ringGeom = new THREE.RingGeometry(4.5, 6.5, 24);
        const ringMat = new THREE.MeshBasicMaterial({
          color: '#FBBF24',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.85,
          depthTest: false,
        });
        const ringMesh = new THREE.Mesh(ringGeom, ringMat);
        ringMesh.position.copy(pt);
        ringMesh.rotation.x = -Math.PI / 2;
        ringMesh.renderOrder = 1000;
        group.add(ringMesh);
      }
    });
  }, [currentSnaps]);

  useEffect(() => {
    const pvPrj = pvProjGroupRef.current;
    const poPrj = poProjGroupRef.current;
    const plPrj = plProjGroupRef.current;
    const ribGrp = ribaltamentoGroupRef.current;
    const raysGrp = projectionsGroupRef.current;

    if (pvPrj) pvPrj.clear();
    if (poPrj) poPrj.clear();
    if (plPrj) plPrj.clear();
    if (ribGrp) ribGrp.clear();
    if (raysGrp) raysGrp.clear();

    const S = triedroConfig.size;

    if (triedroConfig.show3DPlaneProjections) {
      for (const poly of projectionResult.polylines) {
        if (poly.visibility === 'axis') continue;
        if (poly.plane === 'PO' && !triedroConfig.showPO) continue;
        if (poly.plane === 'PV' && !triedroConfig.showPV) continue;
        if (poly.plane === 'PL' && !triedroConfig.showPL) continue;

        const pts3D: THREE.Vector3[] = [];
        for (const pt of poly.points) {
          if (poly.plane === 'PV') {
            pts3D.push(new THREE.Vector3(pt.x, pt.y, 0.35));
          } else if (poly.plane === 'PO') {
            pts3D.push(new THREE.Vector3(pt.x, 0.35, pt.y));
          } else {
            // Coordinate locali rispetto a plGroup a (S, 0, 0): x_local = -0.35, y = height, z = depth
            pts3D.push(new THREE.Vector3(-0.35, pt.y, pt.x));
          }
        }

        if (pts3D.length < 2) continue;
        const geom = new THREE.BufferGeometry().setFromPoints(pts3D);

        const targetGroup =
          poly.plane === 'PV' ? pvPrj : poly.plane === 'PO' ? poPrj : plPrj;

        if (!targetGroup) continue;

        if (poly.visibility === 'visible') {
          const mat = new THREE.LineBasicMaterial({
            color: poly.solidColor,
          });
          targetGroup.add(new THREE.Line(geom, mat));
        } else if (poly.visibility === 'hidden') {
          const mat = new THREE.LineDashedMaterial({
            color: poly.solidColor,
            dashSize: 3,
            gapSize: 2,
            transparent: true,
            opacity: 0.65,
          });
          const line = new THREE.Line(geom, mat);
          line.computeLineDistances();
          targetGroup.add(line);
        }
      }
    }

    // Aggiornamento deterministico di Quadrante di Ribaltamento e Raggi Proiettanti 3D
    updateUnfoldGeometry(unfoldProgressRef.current);
  }, [projectionResult, triedroConfig, selectedSolidId]);

  // Funzioni di supporto telecamera e chiusura per Modalità Osservatore
  const alignCameraToObserver = useCallback(
    (plane: ObserverPlane) => {
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      if (!cam || !ctrl) return;
      const S = triedroConfig.size;

      let minX = S,
        maxX = 0,
        minY = S,
        maxY = 0,
        minZ = S,
        maxZ = 0;
      let hasPoints = false;
      const correspondences = projectionResult?.correspondences ?? [];
      if (correspondences.length > 0) {
        for (const c of correspondences) {
          hasPoints = true;
          const wx = c.worldPoint.x;
          const wy = c.worldPoint.y; // depth Z
          const wz = c.worldPoint.z; // height Y
          if (wx < minX) minX = wx;
          if (wx > maxX) maxX = wx;
          if (wz < minY) minY = wz;
          if (wz > maxY) maxY = wz;
          if (wy < minZ) minZ = wy;
          if (wy > maxZ) maxZ = wy;
        }
      } else {
        for (const s of solids) {
          if (!s.visible) continue;
          hasPoints = true;
          const p = s.transform.position;
          const w = s.params.baseWidth || 50;
          const d = s.params.baseDepth || 50;
          const h = s.params.height || 50;
          if (p.x < minX) minX = p.x;
          if (p.x + w > maxX) maxX = p.x + w;
          if (p.z < minY) minY = p.z;
          if (p.z + h > maxY) maxY = p.z + h;
          if (p.y < minZ) minZ = p.y;
          if (p.y + d > maxZ) maxZ = p.y + d;
        }
      }
      if (!hasPoints) {
        minX = S * 0.25;
        maxX = S * 0.55;
        minY = 0;
        maxY = S * 0.4;
        minZ = S * 0.25;
        maxZ = S * 0.55;
      }
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const cz = (minZ + maxZ) / 2;

      if (plane === 'PO') {
        cam.position.set(cx, Math.max(maxY + 100, S * 1.35), cz + 0.01);
        ctrl.target.set(cx, 0, cz);
      } else if (plane === 'PV') {
        cam.position.set(cx, Math.max(cy, 25), Math.max(maxZ + 110, S * 1.45));
        ctrl.target.set(cx, cy, 0);
      } else if (plane === 'PL') {
        cam.position.set(Math.min(minX - 110, -S * 0.4), Math.max(cy, 25), cz);
        ctrl.target.set(S, cy, cz);
      }
      ctrl.update();
    },
    [solids, triedroConfig.size]
  );

  const resetCameraToIso = useCallback(() => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const w = containerRef.current?.clientWidth || 800;
    const h = containerRef.current?.clientHeight || 600;
    const framing = computeTriedroCameraFraming(w, h, triedroConfig.size);
    cam.position.copy(framing.position);
    ctrl.target.copy(framing.target);
    cam.fov = framing.fov;
    cam.updateProjectionMatrix();
    ctrl.update();
  }, [triedroConfig.size]);

  const handleCloseObserver = useCallback(() => {
    setIsObserverCameraAligned(false);
    if (observerGroupRef.current) {
      observerGroupRef.current.clear();
      observerGroupRef.current.visible = false;
    }
    onCloseObserverMode?.();
  }, [onCloseObserverMode]);

  // Aggiornamento grafico 3D Didattico: «Modalità osservatore»
  useEffect(() => {
    const group = observerGroupRef.current;
    if (!group) return;
    group.clear();

    if (!isObserverMode) {
      group.visible = false;
      return;
    }
    group.visible = true;

    const S = triedroConfig.size;

    // 1. Calcola il bounding box dei solidi visibili nello spazio Three.js
    // X = x, Y = z (quota), Z = y (profondità)
    let minX = S,
      maxX = 0,
      minY = S,
      maxY = 0,
      minZ = S,
      maxZ = 0;
    let hasPoints = false;
    const correspondences = projectionResult?.correspondences ?? [];
    if (correspondences.length > 0) {
      for (const c of correspondences) {
        hasPoints = true;
        const wx = c.worldPoint.x;
        const wy = c.worldPoint.y; // depth Z
        const wz = c.worldPoint.z; // height Y
        if (wx < minX) minX = wx;
        if (wx > maxX) maxX = wx;
        if (wz < minY) minY = wz;
        if (wz > maxY) maxY = wz;
        if (wy < minZ) minZ = wy;
        if (wy > maxZ) maxZ = wy;
      }
    } else {
      for (const s of solids) {
        if (!s.visible) continue;
        hasPoints = true;
        const p = s.transform.position;
        const w = s.params.baseWidth || 50;
        const d = s.params.baseDepth || 50;
        const h = s.params.height || 50;
        if (p.x < minX) minX = p.x;
        if (p.x + w > maxX) maxX = p.x + w;
        if (p.z < minY) minY = p.z;
        if (p.z + h > maxY) maxY = p.z + h;
        if (p.y < minZ) minZ = p.y;
        if (p.y + d > maxZ) maxZ = p.y + d;
      }
    }
    if (!hasPoints) {
      minX = S * 0.25;
      maxX = S * 0.55;
      minY = 0;
      maxY = S * 0.4;
      minZ = S * 0.25;
      maxZ = S * 0.55;
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const cz = (minZ + maxZ) / 2;

    const isPO = observerPlane === 'PO';
    const isPV = observerPlane === 'PV';
    const isPL = observerPlane === 'PL';

    const accentColor = isPO ? '#10B981' : isPV ? '#0284C7' : '#D97706';
    const softColor = isPO ? '#34D399' : isPV ? '#38BDF8' : '#FB923C';

    // 2. Costruzione dell'Omino Stilizzato Didattico (Mannequin 3D)
    const mannequin = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#1E293B',
      roughness: 0.35,
      metalness: 0.2,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.25,
      metalness: 0.2,
      emissive: accentColor,
      emissiveIntensity: 0.35,
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.1,
      metalness: 0.9,
      emissive: softColor,
      emissiveIntensity: 0.9,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: '#F8FAFC',
      roughness: 0.4,
    });

    // Basamento circolare tecnologico
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(7, 8, 1.8, 24),
      bodyMat
    );
    pedestal.position.y = 0.9;
    mannequin.add(pedestal);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(6.2, 7.8, 24),
      new THREE.MeshBasicMaterial({ color: accentColor, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 1.82;
    mannequin.add(ring);

    // Gambe
    const legLeft = new THREE.Mesh(
      new THREE.CylinderGeometry(1.2, 1.4, 11, 16),
      bodyMat
    );
    legLeft.position.set(-2.2, 7.2, 0);
    const legRight = new THREE.Mesh(
      new THREE.CylinderGeometry(1.2, 1.4, 11, 16),
      bodyMat
    );
    legRight.position.set(2.2, 7.2, 0);
    mannequin.add(legLeft, legRight);

    // Scarpe
    const footL = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 4.2), accentMat);
    footL.position.set(-2.2, 1.9, 0.8);
    const footR = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 4.2), accentMat);
    footR.position.set(2.2, 1.9, 0.8);
    mannequin.add(footL, footR);

    // Bacino & Cintura
    const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.2, 2.5, 16), accentMat);
    pelvis.position.y = 13.5;
    mannequin.add(pelvis);

    // Torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 3.4, 12, 16), bodyMat);
    torso.position.y = 20.5;
    mannequin.add(torso);

    // Pettorina / Badge
    const badge = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.4, 4.4), accentMat);
    badge.position.set(0, 22, 0);
    mannequin.add(badge);

    // Braccia
    const armL = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.1, 10, 12), bodyMat);
    armL.position.set(-5.2, 19.5, 1.8);
    armL.rotation.x = Math.PI / 5;
    const armR = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.1, 10, 12), bodyMat);
    armR.position.set(5.2, 19.5, 1.8);
    armR.rotation.x = Math.PI / 5;
    mannequin.add(armL, armR);

    // Tablet tecnico tra le mani
    const tablet = new THREE.Mesh(new THREE.BoxGeometry(8, 5, 0.8), bodyMat);
    tablet.position.set(0, 17, 5);
    tablet.rotation.x = -Math.PI / 5;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 4.2),
      new THREE.MeshBasicMaterial({ color: accentColor })
    );
    screen.position.set(0, 0, 0.45);
    tablet.add(screen);
    mannequin.add(tablet);

    // Collo & Testa
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 2.5, 16), skinMat);
    neck.position.y = 27;
    mannequin.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(4.4, 24, 20), skinMat);
    head.position.y = 31;
    mannequin.add(head);

    // Elmetto tecnico con visiera
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.8, 2.6, 24), accentMat);
    cap.position.set(0, 33.2, 0);
    mannequin.add(cap);

    const peak = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.8, 2.8), accentMat);
    peak.position.set(0, 32.5, 3.8);
    peak.rotation.x = -0.15;
    mannequin.add(peak);

    // Visore ottico (punta in avanti lungo +Z locale)
    const visor = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.0, 2.2), visorMat);
    visor.position.set(0, 31, 3.2);
    mannequin.add(visor);

    // Fascio ottico / Cono di vista (Sight Cone) semitrasparente
    const coneLen = 50;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(18, coneLen, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: accentColor,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    cone.rotation.x = -Math.PI / 2;
    cone.position.set(0, 31, 3.2 + coneLen / 2);
    mannequin.add(cone);

    // Calcolo posizione e orientamento dell'omino
    let obsPos: THREE.Vector3;
    let labelText = '';

    if (isPO) {
      // 1. PO: Osservazione dall'alto
      obsPos = new THREE.Vector3(cx, Math.max(maxY + 65, S * 1.05), cz);
      mannequin.position.copy(obsPos);
      mannequin.rotation.x = Math.PI / 2;
      mannequin.rotation.y = 0;
      mannequin.rotation.z = 0;
      labelText = "OSSERVATORE · Vista dall'alto (PO)";
    } else if (isPV) {
      // 2. PV: Osservazione frontale
      obsPos = new THREE.Vector3(cx, Math.max(0, minY - 3), Math.max(maxZ + 75, S * 1.15));
      mannequin.position.copy(obsPos);
      mannequin.rotation.set(0, Math.PI, 0);
      labelText = 'OSSERVATORE · Vista frontale (PV)';
    } else {
      // 3. PL: Osservazione laterale da sinistra
      obsPos = new THREE.Vector3(Math.min(minX - 75, -S * 0.22), Math.max(0, minY - 3), cz);
      mannequin.position.copy(obsPos);
      mannequin.rotation.set(0, Math.PI / 2, 0);
      labelText = 'OSSERVATORE · Vista laterale (PL)';
    }

    group.add(mannequin);

    // Etichetta didattica fluttuante sopra l'omino
    const labelSprite = createTextSprite(
      labelText,
      accentColor,
      'rgba(15, 23, 42, 0.92)',
      32,
      14
    );
    labelSprite.renderOrder = 25;
    if (isPO) {
      labelSprite.position.set(obsPos.x, obsPos.y + 16, obsPos.z);
    } else {
      labelSprite.position.set(obsPos.x, obsPos.y + 45, obsPos.z);
    }
    group.add(labelSprite);

    // 3. Evidenziazione del Piano Selezionato (Bordo luminoso + Superficie soffusa attiva)
    if (isPO) {
      const borderGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0.25, 0),
        new THREE.Vector3(S, 0.25, 0),
        new THREE.Vector3(S, 0.25, S),
        new THREE.Vector3(0, 0.25, S),
        new THREE.Vector3(0, 0.25, 0),
      ]);
      const borderLine = new THREE.Line(
        borderGeom,
        new THREE.LineBasicMaterial({ color: accentColor, linewidth: 3 })
      );
      borderLine.renderOrder = 15;
      group.add(borderLine);

      const planeOverlay = new THREE.Mesh(
        new THREE.PlaneGeometry(S, S),
        new THREE.MeshBasicMaterial({
          color: accentColor,
          transparent: true,
          opacity: 0.18,
          depthWrite: false,
        })
      );
      planeOverlay.rotation.x = -Math.PI / 2;
      planeOverlay.position.set(S / 2, 0.18, S / 2);
      planeOverlay.renderOrder = 14;
      group.add(planeOverlay);
    } else if (isPV) {
      const borderGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0.25),
        new THREE.Vector3(S, 0, 0.25),
        new THREE.Vector3(S, S, 0.25),
        new THREE.Vector3(0, S, 0.25),
        new THREE.Vector3(0, 0, 0.25),
      ]);
      const borderLine = new THREE.Line(
        borderGeom,
        new THREE.LineBasicMaterial({ color: accentColor, linewidth: 3 })
      );
      borderLine.renderOrder = 15;
      group.add(borderLine);

      const planeOverlay = new THREE.Mesh(
        new THREE.PlaneGeometry(S, S),
        new THREE.MeshBasicMaterial({
          color: accentColor,
          transparent: true,
          opacity: 0.18,
          depthWrite: false,
        })
      );
      planeOverlay.position.set(S / 2, S / 2, 0.18);
      planeOverlay.renderOrder = 14;
      group.add(planeOverlay);
    } else if (isPL) {
      const borderGeom = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(S - 0.25, 0, 0),
        new THREE.Vector3(S - 0.25, 0, S),
        new THREE.Vector3(S - 0.25, S, S),
        new THREE.Vector3(S - 0.25, S, 0),
        new THREE.Vector3(S - 0.25, 0, 0),
      ]);
      const borderLine = new THREE.Line(
        borderGeom,
        new THREE.LineBasicMaterial({ color: accentColor, linewidth: 3 })
      );
      borderLine.renderOrder = 15;
      group.add(borderLine);

      const planeOverlay = new THREE.Mesh(
        new THREE.PlaneGeometry(S, S),
        new THREE.MeshBasicMaterial({
          color: accentColor,
          transparent: true,
          opacity: 0.18,
          depthWrite: false,
        })
      );
      planeOverlay.rotation.y = -Math.PI / 2;
      planeOverlay.position.set(S - 0.18, S / 2, S / 2);
      planeOverlay.renderOrder = 14;
      group.add(planeOverlay);
    }

    // 4. Raggi Proiettanti Ortogonali (dai vertici del solido al piano attivo)
    // e indicatori di proiezione (punti bersaglio sul piano)
    const raysPts: THREE.Vector3[] = [];
    const guidePts: THREE.Vector3[] = [];
    const targetDotsPts: THREE.Vector3[] = [];

    const curProj = projectionResultRef.current;
    const activeCorrs = curProj?.correspondences ?? correspondences;

    if (activeCorrs.length > 0) {
      for (const corr of activeCorrs) {
        if (selectedIdRef.current && corr.solidId !== selectedIdRef.current) continue;
        const wx = corr.worldPoint.x;
        const wy = corr.worldPoint.y; // depth Z Three.js
        const wz = corr.worldPoint.z; // height Y Three.js
        const pWorld = new THREE.Vector3(wx, wz, wy);

        let pTarget: THREE.Vector3;
        if (isPO) {
          pTarget = new THREE.Vector3(wx, 0.25, wy);
        } else if (isPV) {
          pTarget = new THREE.Vector3(wx, wz, 0.25);
        } else {
          pTarget = new THREE.Vector3(S - 0.25, wz, wy);
        }

        raysPts.push(pWorld, pTarget);
        targetDotsPts.push(pTarget);
        guidePts.push(obsPos, pWorld);
      }
    } else {
      for (const s of solids) {
        if (!s.visible) continue;
        const wx = s.transform.position.x;
        const wy = s.transform.position.y;
        const wz = s.transform.position.z;
        const pWorld = new THREE.Vector3(wx, wz, wy);
        let pTarget: THREE.Vector3;
        if (isPO) {
          pTarget = new THREE.Vector3(wx, 0.25, wy);
        } else if (isPV) {
          pTarget = new THREE.Vector3(wx, wz, 0.25);
        } else {
          pTarget = new THREE.Vector3(S - 0.25, wz, wy);
        }
        raysPts.push(pWorld, pTarget);
        targetDotsPts.push(pTarget);
        guidePts.push(obsPos, pWorld);
      }
    }

    // Linee guida dall'osservatore al solido (tratteggiate, leggere)
    if (guidePts.length > 0) {
      const guideGeom = new THREE.BufferGeometry().setFromPoints(guidePts);
      const guideMat = new THREE.LineDashedMaterial({
        color: softColor,
        dashSize: 3,
        gapSize: 2.5,
        transparent: true,
        opacity: 0.35,
      });
      const guideLines = new THREE.LineSegments(guideGeom, guideMat);
      guideLines.computeLineDistances();
      guideLines.renderOrder = 16;
      group.add(guideLines);
    }

    // Raggi proiettanti ortogonali dal solido al piano
    if (raysPts.length > 0) {
      const raysGeom = new THREE.BufferGeometry().setFromPoints(raysPts);
      const raysMat = new THREE.LineDashedMaterial({
        color: accentColor,
        dashSize: 4,
        gapSize: 2,
        transparent: true,
        opacity: 0.85,
        linewidth: 2,
      });
      const raysLines = new THREE.LineSegments(raysGeom, raysMat);
      raysLines.computeLineDistances();
      raysLines.renderOrder = 18;
      group.add(raysLines);
    }

    // Punti d'impatto sul piano (Dischetti luminosi dei vertici proiettati)
    const dotGeom = new THREE.SphereGeometry(1.5, 12, 12);
    const dotMat = new THREE.MeshBasicMaterial({ color: accentColor });
    for (const pt of targetDotsPts) {
      const dot = new THREE.Mesh(dotGeom, dotMat);
      dot.position.copy(pt);
      dot.renderOrder = 19;
      group.add(dot);
    }

    // 5. Evidenziazione del contorno 2D proiettato sul piano selezionato
    if (curProj && curProj.polylines) {
      for (const poly of curProj.polylines) {
        if (poly.plane !== observerPlane || poly.visibility === 'axis') continue;
        const pts3D: THREE.Vector3[] = [];
        for (const pt of poly.points) {
          if (isPV) {
            pts3D.push(new THREE.Vector3(pt.x, pt.y, 0.45));
          } else if (isPO) {
            pts3D.push(new THREE.Vector3(pt.x, 0.45, pt.y));
          } else {
            pts3D.push(new THREE.Vector3(S - 0.45, pt.y, pt.x));
          }
        }
        if (pts3D.length < 2) continue;
        const polyGeom = new THREE.BufferGeometry().setFromPoints(pts3D);
        const polyMat = new THREE.LineBasicMaterial({
          color: accentColor,
          linewidth: 3,
        });
        const polyLine = new THREE.Line(polyGeom, polyMat);
        polyLine.renderOrder = 22;
        group.add(polyLine);
      }
    }
  }, [
    isObserverMode,
    observerPlane,
    solids,
    projectionResult,
    triedroConfig.size,
    selectedSolidId,
  ]);

  const setCameraView = (preset: 'iso' | 'PV' | 'PO' | 'PL') => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const S = triedroConfig.size;

    switch (preset) {
      case 'PV':
        cam.position.set(S / 2, S / 2, 345);
        ctrl.target.set(S / 2, S / 2, 0);
        break;
      case 'PO':
        cam.position.set(S / 2, 345, S / 2 + 0.01);
        ctrl.target.set(S / 2, 0, S / 2);
        break;
      case 'PL':
        cam.position.set(S - 345, S / 2, S / 2);
        ctrl.target.set(S, S / 2, S / 2);
        break;
      case 'iso':
      default: {
        const w = containerRef.current?.clientWidth || 800;
        const h = containerRef.current?.clientHeight || 600;
        const framing = computeTriedroCameraFraming(w, h, S);
        cam.position.copy(framing.position);
        ctrl.target.copy(framing.target);
        cam.fov = framing.fov;
        cam.updateProjectionMatrix();
        break;
      }
    }
    ctrl.update();
  };

  const selectedSolid = solids.find((s) => s.id === selectedSolidId);

  return (
    <div className="relative w-full h-full bg-slate-100 overflow-hidden select-none flex flex-col">
      {/* Three.js Canvas Mount */}
      <div ref={containerRef} className="w-full flex-1 min-h-0 relative" />

      {/* HUD Notifica Real-Time Aggancio Magnetico */}
      {currentSnaps.length > 0 && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 pointer-events-none transition-all duration-150">
          <div className="flex items-center gap-2 px-3.5 py-1.5 bg-slate-900/90 backdrop-blur-md border border-cyan-400/60 rounded-full shadow-lg shadow-cyan-950/30 text-white text-xs">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-400"></span>
            </span>
            <Magnet className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span className="font-semibold text-cyan-300">Snap Magnetico:</span>
            <span className="text-slate-100 font-medium">
              {currentSnaps[0].description}
            </span>
            <span className="px-1.5 py-0.5 text-[10px] font-mono font-semibold bg-cyan-500/20 text-cyan-300 rounded border border-cyan-400/30">
              0 mm gap
            </span>
          </div>
        </div>
      )}

      {/* WebGL Context Lost Fallback */}
      {webglLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-900/80 text-white p-6">
          <div className="max-w-md text-center space-y-3">
            <p className="text-lg font-semibold">Contesto grafico 3D in ripristino</p>
            <p className="text-sm text-slate-300">
              Il motore matematico delle proiezioni ortogonali resta attivo. Puoi passare alla Tavola 2D in qualsiasi momento.
            </p>
          </div>
        </div>
      )}

      {/* PANNELLI CAD FLOTTANTI SOVRAPPOSTI (MODELLAZIONE 3D MODERNA) */}
      {onAddSolid && (
        <CadCatalogFlyout
          isOpen={isCatalogOpen}
          onClose={handleCloseCatalog}
          onAddSolid={onAddSolid}
        />
      )}

      {onToggleSolidVisibility && (
        <CadSceneOutlinerFlyout
          isOpen={isOutlinerOpen}
          onClose={handleCloseOutliner}
          solids={solids}
          selectedSolidId={selectedSolidId}
          onSelectSolid={onSelectSolid}
          onToggleSolidVisibility={onToggleSolidVisibility}
          onDuplicateSolid={onDuplicateSolid ?? (() => {})}
          onDeleteSolid={onDeleteSolid ?? (() => {})}
          onOpenCatalog={() => setShowCatalogFlyout(true)}
        />
      )}

      {isInspectorOpen && selectedSolid && onUpdateSolidParams && (
        <CadInspectorFloating
          selectedSolid={selectedSolid}
          solids={solids}
          onUpdateSolidName={onUpdateSolidName}
          onUpdateSolidColor={onUpdateSolidColor}
          onUpdateSolidParams={onUpdateSolidParams}
          onUpdateSolidSubtype={onUpdateSolidSubtype}
          onUpdateSolidPosition={onUpdateSolidPosition}
          onUpdateSolidRotation={onUpdateSolidRotation}
          onStackSolidOnTopOf={onStackSolidOnTopOf}
          onDuplicateSolid={onDuplicateSolid}
          onDeleteSolid={onDeleteSolid}
          onClose={handleCloseInspector}
          triedroSize={triedroConfig.size}
          onUpdateCustomVertex={onUpdateCustomVertex}
          onSelectCustomVertex={onSelectCustomVertex}
          onAddCustomVertex={onAddCustomVertex}
          onDeleteCustomVertex={onDeleteCustomVertex}
          onResetCustomMesh={onResetCustomMesh}
          onScaleSolid={onScaleSolid}
          initialTab={inspectorInitialTab}
        />
      )}

      {/* Pannello Flottante CAD Sezione (Piani di Taglio & Sezione Didattica) */}
      <CadSectionFloatingPanel
        isOpen={isSectionOpen}
        onClose={handleCloseSection}
        sectionConfig={sectionConfig}
        sectionResult={projectionResult?.sectionResult ?? sectionResult}
        onUpdateSectionConfig={onUpdateSectionConfig ?? (() => {})}
        onCreateSectionPlane={onCreateSectionPlane ?? (() => {})}
        onDeleteSectionPlane={onDeleteSectionPlane ?? (() => {})}
        onGenerate2DSheet={onGenerate2DSectionSheet ?? (() => {})}
        triedroSize={triedroConfig.size}
      />

      {/* Barra Orizzontale Compatta di Controllo Animazione «Sviluppo 3D» ancorata in basso */}
      {isUnfoldMode && (
        <CadUnfoldAnimationPanel
          isOpen={!!isUnfoldMode}
          isPlaying={isUnfoldPlaying}
          progress={unfoldProgress}
          onPlay={handlePlayUnfold}
          onPause={handlePauseUnfold}
          onSeek={handleSeekUnfold}
          onRestart={handleRestartUnfold}
          onClose={handleCloseUnfold}
          onSetCameraView={handleSetUnfoldCameraView}
        />
      )}

      {/* Barra Orizzontale Compatta di Controllo Animazione «Vera Forma della Sezione» ancorata in basso */}
      {isTrueSectionAnimationMode && (
        <CadTrueSectionAnimationPanel
          isOpen={!!isTrueSectionAnimationMode}
          isPlaying={isTrueSectionAnimPlaying}
          progress={trueSectionAnimProgress}
          onPlay={handlePlayTrueSectionAnim}
          onPause={handlePauseTrueSectionAnim}
          onSeek={handleSeekTrueSectionAnim}
          onRestartAll={handleRestartAllTrueSectionAnim}
          onRestartPhase2={handleRestartPhase2TrueSectionAnim}
          onClose={handleCloseTrueSectionAnim}
          onSetCameraView={handleSetTrueSectionCameraView}
        />
      )}

      {/* Barra Orizzontale Compatta di Controllo «Modalità osservatore» ancorata in basso */}
      {isObserverMode && (
        <CadObserverModePanel
          isOpen={!!isObserverMode}
          selectedPlane={observerPlane}
          onSelectPlane={(plane) => {
            setObserverPlane(plane);
            if (isObserverCameraAligned) {
              alignCameraToObserver(plane);
            }
          }}
          onClose={handleCloseObserver}
          isCameraAligned={isObserverCameraAligned}
          onToggleCameraAlign={() => {
            const next = !isObserverCameraAligned;
            setIsObserverCameraAligned(next);
            if (next) {
              alignCameraToObserver(observerPlane);
            } else {
              resetCameraToIso();
            }
          }}
        />
      )}

      {/* Firma identificativa dell'autore nello spazio grigio attorno alla scena (Vista 3D) con posizionamento dinamico */}
      <AuthorSignature
        bottomOffset={
          isUnfoldMode || isTrueSectionAnimationMode || isObserverMode ? '50px' : '14px'
        }
        rightOffset={isInspectorOpen && selectedSolid ? '336px' : '16px'}
      />
    </div>
  );
};
