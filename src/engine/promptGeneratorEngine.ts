import {
  SectionPlaneConfig,
  SectionPlaneOrientation,
  SolidCategory,
  SolidInstance,
  SolidParameters,
  SolidSubtype,
  Vec3,
} from '../types/geometry';
import { SOLID_CATALOG } from './solidsGeometry';
import { computeSectionPlaneNormal } from './sectionEngine';

export const SOLID_PALETTE = [
  '#0284C7', // Sky blue
  '#D97706', // Amber
  '#059669', // Emerald
  '#7C3AED', // Violet
  '#E11D48', // Rose
  '#0D9488', // Teal
  '#EA580C', // Orange
  '#4F46E5', // Indigo
];

export interface ClarificationRequest {
  isAmbiguous: boolean;
  message: string;
  suggestions: string[];
}

export interface GenerationResult {
  success: boolean;
  sheetTitle: string;
  solids: SolidInstance[];
  sectionConfig: SectionPlaneConfig | null;
  explanation: string;
  clarification?: ClarificationRequest;
}

export type SpatialRelationType =
  | 'NONE'
  | 'SURMOUNTED_BY'   // Solido A sormontato da Solido B -> B sopra A
  | 'ABOVE'           // Solido A sopra Solido B / poggiato su B -> A sopra B
  | 'BELOW'           // Solido A sotto Solido B -> B sopra A
  | 'BESIDE';         // Solido A accanto/vicino/affiancato a B -> fianco a fianco

export interface ParsedSolidClause {
  rawClause: string;
  subtype: SolidSubtype;
  category: SolidCategory;
  name: string;
  sides: number;
  params: Partial<SolidParameters>;
  explicitPos?: Partial<Vec3>;
  explicitRotZ?: number;
  relationToPrevious: SpatialRelationType;
}

export interface ParsedSectionSpec {
  preset: SectionPlaneOrientation;
  angleDeg?: number;
  explicitDistance?: number;
  explicitDistanceAxis?: 'x' | 'y' | 'z';
  explicitMidpoint?: boolean;
}

/**
 * Normalizza il testo in minuscolo rimuovendo punteggiatura ridondante e accenti comuni
 */
export function normalizePrompt(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[\n\r\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Riconosce il numero di lati della base da aggettivi e sostantivi tecnici della lingua italiana:
/**
 * Tabella esaustiva dei poligoni da 3 a 20 lati supportati nel vocabolario di MongeLab:
 * - 3: Triangolo / triangolare / a 3 lati / a tre lati
 * - 4: Quadrato / quadrangolare / a 4 lati / a quattro lati
 * - 5: Pentagono / pentagonale / a 5 lati / a cinque lati
 * - 6: Esagono / esagonale / a 6 lati / a sei lati
 * - 7: Ettagono / ettagonale / eptagono / eptagonale / a 7 lati / a sette lati
 * - 8: Ottagono / ottagonale / a 8 lati / a otto lati
 * - 9: Ennagono / ennagonale / nonagono / nonagonale / a 9 lati / a nove lati
 * - 10: Decagono / decagonale / a 10 lati / a dieci lati
 * - 11: Endecagono / endecagonale / undecagono / undecagonale / a 11 lati / a undici lati
 * - 12: Dodecagono / dodecagonale / a 12 lati / a dodici lati
 * - 13: Tridecagono / tridecagonale / a 13 lati / a tredici lati
 * - 14: Tetradecagono / tetradecagonale / a 14 lati / a quattordici lati
 * - 15: Pentadecagono / pentadecagonale / a 15 lati / a quindici lati
 * - 16: Esadecagono / esadecagonale / a 16 lati / a sedici lati
 * - 17: Ettadecagono / ettadecagonale / eptadecagono / eptadecagonale / a 17 lati / a diciassette lati
 * - 18: Ottadecagono / ottadecagonale / a 18 lati / a diciotto lati
 * - 19: Ennadecagono / ennadecagonale / a 19 lati / a diciannove lati
 * - 20: Icosagono / icosagonale / a 20 lati / a venti lati
 */
export function parsePolygonSideCount(text: string): number | null {
  const norm = text.toLowerCase();

  // 1. Poligoni dal 20 all'11 (prima dei poligoni 10..3 per evitare che 'decagono' faccia match dentro 'endecagono')
  if (norm.includes('icosagon') || norm.includes('20 lati') || norm.includes('venti lati') || /(?:base\s+(?:a|di|da|con)?\s*(?:20|venti)\b)/i.test(norm)) {
    return 20;
  }
  if (norm.includes('ennadecagon') || norm.includes('19 lati') || norm.includes('diciannove lati') || /(?:base\s+(?:a|di|da|con)?\s*(?:19|diciannove)\b)/i.test(norm)) {
    return 19;
  }
  if (norm.includes('ottadecagon') || norm.includes('18 lati') || norm.includes('diciotto lati') || /(?:base\s+(?:a|di|da|con)?\s*(?:18|diciotto)\b)/i.test(norm)) {
    return 18;
  }
  if (norm.includes('ettadecagon') || norm.includes('eptadecagon') || norm.includes('17 lati') || norm.includes('diciassette lati') || /(?:base\s+(?:a|di|da|con)?\s*(?:17|diciassette)\b)/i.test(norm)) {
    return 17;
  }
  if (norm.includes('esadecagon') || norm.includes('16 lati') || norm.includes('sedici lati') || /(?:base\s+(?:a|di|da|con)?\s*(?:16|sedici)\b)/i.test(norm)) {
    return 16;
  }
  if (norm.includes('pentadecagon') || norm.includes('15 lati') || norm.includes('quindici lati') || /(?:base\s+(?:a|di|da|con)?\s*(?:15|quindici)\b)/i.test(norm)) {
    return 15;
  }
  if (norm.includes('tetradecagon') || norm.includes('14 lati') || norm.includes('quattordici lati') || /(?:base\s+(?:a|di|da|con)?\s*(?:14|quattordici)\b)/i.test(norm)) {
    return 14;
  }
  if (norm.includes('tridecagon') || norm.includes('13 lati') || norm.includes('tredici lati') || /(?:base\s+(?:a|di|da|con)?\s*(?:13|tredici)\b)/i.test(norm)) {
    return 13;
  }
  if (norm.includes('dodecagon') || norm.includes('12 lati') || norm.includes('dodici lati') || /(?:base\s+(?:a|di|da|con)?\s*(?:12|dodici)\b)/i.test(norm)) {
    return 12;
  }
  if (norm.includes('endecagon') || norm.includes('undecagon') || norm.includes('11 lati') || norm.includes('undici lati') || /(?:base\s+(?:a|di|da|con)?\s*(?:11|undici)\b)/i.test(norm)) {
    return 11;
  }

  // 2. 10 lati (assicurandosi che non sia preceduto da lettere di prefissi)
  if (/(?<![a-z])decagon/i.test(norm) || norm.includes('10 lati') || norm.includes('dieci lati') || /(?:base\s+(?:a|di|da|con)?\s*(?:10|dieci)\b)/i.test(norm)) {
    return 10;
  }

  // 3. 9 lati
  if (norm.includes('ennagon') || norm.includes('nonagon') || norm.includes('9 lati') || norm.includes('nove lati') || /(?:base\s+(?:a|di|da|con)?\s*(?:9|nove)\b)/i.test(norm)) {
    return 9;
  }

  // 4. 8 lati
  if (norm.includes('ottagon') || norm.includes('8 lati') || norm.includes('otto lati') || /(?:base\s+(?:a|di|da|con)?\s*(?:8|otto)\b)/i.test(norm)) {
    return 8;
  }

  // 5. 7 lati
  if (norm.includes('ettagon') || norm.includes('eptagon') || norm.includes('7 lati') || norm.includes('sette lati') || /(?:base\s+(?:a|di|da|con)?\s*(?:7|sette)\b)/i.test(norm)) {
    return 7;
  }

  // 6. 6 lati
  if (norm.includes('esagon') || norm.includes('6 lati') || norm.includes('sei lati') || /(?:base\s+(?:a|di|da|con)?\s*(?:6|sei)\b)/i.test(norm)) {
    return 6;
  }

  // 7. 5 lati
  if (norm.includes('pentagon') || norm.includes('5 lati') || norm.includes('cinque lati') || /(?:base\s+(?:a|di|da|con)?\s*(?:5|cinque)\b)/i.test(norm)) {
    return 5;
  }

  // 8. 4 lati
  if (
    norm.includes('quadrangol') ||
    norm.includes('quadrat') ||
    norm.includes('4 lati') ||
    norm.includes('quattro lati') ||
    /(?:base\s+(?:a|di|da|con)?\s*(?:4|quattro)\b)/i.test(norm)
  ) {
    return 4;
  }

  // 9. 3 lati
  if (
    norm.includes('triangol') ||
    norm.includes('triangolo') ||
    norm.includes('tetraedro') ||
    norm.includes('3 lati') ||
    norm.includes('tre lati') ||
    /(?:base\s+(?:a|di|da|con)?\s*(?:3|tre)\b)/i.test(norm)
  ) {
    return 3;
  }

  // 10. Regex numerica generica per espressioni come "con base di 14 lati", "a base di 18 lati", "a 15 lati", "con base di 12"
  // Distingue rigorosamente i lati della base da facce e spigoli complessivi
  const baseExplicitMatch = norm.match(/(?:con\s+base\s+(?:di|da|a)?\s*|a\s+base\s+(?:di|da)?\s*|base\s+(?:di|da|a|con)?\s*|a\s+)(\d{1,2})(?:\s*lati|\b)(?!\s*(?:facce|spigoli))/i);
  if (baseExplicitMatch) {
    const n = parseInt(baseExplicitMatch[1], 10);
    if (n >= 3 && n <= 20) return n;
  }

  return null;
}

/**
 * Estrae numeri associati a parole chiave (es. "lato 40 mm", "altezza 75", "raggio 25")
 */
export function extractMetricNumber(
  text: string,
  keywords: string[]
): number | undefined {
  for (const kw of keywords) {
    const pattern = new RegExp(
      `${kw}\\s*(?:di|da|pari\\s*a|=|:)?\\s*(\\d+(?:[.,]\\d+)?)\\s*(mm|cm)?`,
      'i'
    );
    const match = text.match(pattern);
    if (match) {
      let val = parseFloat(match[1].replace(',', '.'));
      const unit = match[2]?.toLowerCase();
      // Se l'unità è cm o valore piccolo tipico da centimetro (<= 15), converti in mm
      if (unit === 'cm' || (unit !== 'mm' && val <= 15 && val > 0)) {
        val *= 10;
      }
      return Math.round(val);
    }
  }
  return undefined;
}

/**
 * Calcola il nome e il sottotipo corretto per piramidi e prismi poligonali (3..20 lati)
 */
function getPolygonalSolidInfo(
  kind: 'prism' | 'pyramid',
  sides: number
): { subtype: SolidSubtype; category: SolidCategory; name: string } {
  const prefix = kind === 'prism' ? 'Prisma' : 'Piramide';

  const names: Record<number, string> = {
    3: 'Triangolare',
    4: 'Quadrangolare',
    5: 'Pentagonale',
    6: 'Esagonale',
    7: 'Ettagonale',
    8: 'Ottagonale',
    9: 'Ennagonale',
    10: 'Decagonale',
    11: 'Endecagonale',
    12: 'Dodecagonale',
    13: 'Tridecagonale',
    14: 'Tetradecagonale',
    15: 'Pentadecagonale',
    16: 'Esadecagonale',
    17: 'Ettadecagonale',
    18: 'Ottadecagonale',
    19: 'Ennadecagonale',
    20: 'Icosagonale',
  };

  const adj = names[sides] || `a ${sides} Lati`;
  const name = `${prefix} ${adj}`;

  if (kind === 'prism') {
    switch (sides) {
      case 3:
        return { subtype: 'prism_triangular', category: 'prism', name };
      case 4:
        return { subtype: 'prism_quadrangular', category: 'prism', name };
      case 5:
        return { subtype: 'prism_pentagonal', category: 'prism', name };
      case 6:
        return { subtype: 'prism_hexagonal', category: 'prism', name };
      default:
        return { subtype: 'prism_generic', category: 'prism', name };
    }
  } else {
    switch (sides) {
      case 3:
        return { subtype: 'pyramid_triangular', category: 'pyramid', name };
      case 4:
        return { subtype: 'pyramid_quadrangular', category: 'pyramid', name };
      case 5:
        return { subtype: 'pyramid_pentagonal', category: 'pyramid', name };
      case 6:
        return { subtype: 'pyramid_hexagonal', category: 'pyramid', name };
      default:
        return { subtype: 'pyramid_generic', category: 'pyramid', name };
    }
  }
}

/**
 * Segmenta e identifica i solidi e le relazioni spaziali reciproche presenti nella traccia
 */
export function parseSolidsAndSpatialRelations(norm: string): ParsedSolidClause[] {
  // Lista di connettori spaziali e le loro relazioni reciproche
  // NOTA BENE:
  // - «sormontato da» B => B è sopra A
  // - «sopra» B / «poggiato sopra» B / «appoggiato su» B => A è sopra B
  // - «sotto» B / «al di sotto di» B => A è sotto B
  // - «accanto a» B / «a fianco di» B / «vicino a» B / «affiancato a» B => affiancati, z=0
  const relationPatterns = [
    { regex: /\s+(?:sormontat[oa]\s+(?:da|con))\s+/i, type: 'SURMOUNTED_BY' as SpatialRelationType },
    { regex: /\s+(?:appoggiat[oa]\s+sopra|poggiat[oa]\s+sopra|appoggiat[oa]\s+su(?:l)?|poggiat[oa]\s+su(?:l)?|posto\s+sopra|collocat[oa]\s+sopra|al\s+di\s+sopra\s+di|sopra(?:\s+a)?)\s+/i, type: 'ABOVE' as SpatialRelationType },
    { regex: /\s+(?:sotto(?:\s+a)?|al\s+di\s+sotto\s+di|posto\s+sotto|collocat[oa]\s+sotto)\s+/i, type: 'BELOW' as SpatialRelationType },
    { regex: /\s+(?:accanto\s+a(?:l)?|a\s+fianco\s+di|vicino\s+a(?:l)?|affiancat[oa]\s+a(?:l)?|insieme\s+a(?:l)?|con\s+a\s+fianco)\s+/i, type: 'BESIDE' as SpatialRelationType },
    { regex: /\s+e\s+(?:un[a']?\s+|il\s+|la\s+|lo\s+|i\s+|gli\s+|le\s+)?(?=(?:prisma|piramide|cilindro|cono|cubo|parallelepipedo|sfera|[a-z]+\s+(?:prisma|piramide)))/i, type: 'BESIDE' as SpatialRelationType },
    { regex: /\s+con\s+(?:un[a']?\s+|il\s+|la\s+|lo\s+|i\s+|gli\s+|le\s+)?(?=(?:prisma|piramide|cilindro|cono|cubo|parallelepipedo|sfera|[a-z]+\s+(?:prisma|piramide)))/i, type: 'BESIDE' as SpatialRelationType },
  ];

  // Identifica i punti di separazione trovando la prima relazione presente
  let splitIndex = -1;
  let splitLength = 0;
  let detectedRelation: SpatialRelationType = 'NONE';

  for (const pat of relationPatterns) {
    const match = norm.match(pat.regex);
    if (match && match.index !== undefined) {
      if (splitIndex === -1 || match.index < splitIndex) {
        splitIndex = match.index;
        splitLength = match[0].length;
        detectedRelation = pat.type;
      }
    }
  }

  // Se è presente la parola "affiancati" nella frase, la relazione reciproca è esplicitamente laterale (BESIDE)
  if (norm.includes('affiancat') || norm.includes('accanto') || norm.includes('a fianco') || norm.includes('vicin')) {
    if (detectedRelation === 'NONE' || detectedRelation === 'BESIDE') {
      detectedRelation = 'BESIDE';
    }
  }

  const rawChunks: { text: string; relation: SpatialRelationType }[] = [];
  if (splitIndex !== -1) {
    const firstPart = norm.substring(0, splitIndex).trim();
    const secondPart = norm.substring(splitIndex + splitLength).trim();
    rawChunks.push({ text: firstPart, relation: 'NONE' });
    rawChunks.push({ text: secondPart, relation: detectedRelation });
  } else {
    rawChunks.push({ text: norm, relation: 'NONE' });
  }

  const parsedClauses: ParsedSolidClause[] = [];

  for (const chunk of rawChunks) {
    const t = chunk.text;
    const sides = parsePolygonSideCount(t);

    let subtype: SolidSubtype | null = null;
    let category: SolidCategory = 'prism';
    let name = '';
    let effSides = sides || 4;

    // 1. Piramide
    if (t.includes('piramide')) {
      effSides = sides || 4; // default didattico per piramide: base quadrata (4 lati)
      const info = getPolygonalSolidInfo('pyramid', effSides);
      subtype = info.subtype;
      category = info.category;
      name = info.name;
    }
    // 2. Cilindro
    else if (t.includes('cilindr')) {
      subtype = 'cylinder';
      category = 'rotation';
      name = 'Cilindro Retto';
      effSides = 72;
    }
    // 3. Cono
    else if (t.includes('cono')) {
      subtype = 'cone';
      category = 'rotation';
      name = 'Cono Retto';
      effSides = 72;
    }
    // 4. Cubo
    else if (t.includes('cubo') || t.includes('cubico')) {
      subtype = 'prism_quadrangular';
      category = 'prism';
      name = 'Cubo';
      effSides = 4;
    }
    // 5. Parallelepipedo
    else if (
      t.includes('parallelepiped') ||
      t.includes('base rettangol') ||
      t.includes('rettangolo')
    ) {
      subtype = 'prism_quadrangular';
      category = 'prism';
      name = 'Parallelepipedo Rettangolo';
      effSides = 4;
    }
    // 6. Prisma
    else if (t.includes('prisma')) {
      effSides = sides || 6; // default didattico per prisma: base esagonale (6 lati)
      const info = getPolygonalSolidInfo('prism', effSides);
      subtype = info.subtype;
      category = info.category;
      name = info.name;
    }
    // 7. Poligono esplicito senza parola prisma/piramide ma con indicazione chiara
    else if (sides !== null) {
      // Se specifica ad es. "un esagono di altezza 80 mm" o "un pentagono estruso"
      const info = getPolygonalSolidInfo('prism', sides);
      subtype = info.subtype;
      category = info.category;
      name = info.name;
      effSides = sides;
    }

    if (subtype) {
      const entry = SOLID_CATALOG.find((c) => c.subtype === subtype);
      const defaultParams = entry
        ? entry.defaultParams
        : { sides: effSides, baseSide: 50, radius: 32, height: 75, apexOffsetX: 0, apexOffsetY: 0 };

      // Estrazione parametri dimensionali
      const extractedHeight = extractMetricNumber(t, ['altezza', 'alt', 'h']);
      const extractedBaseSide = extractMetricNumber(t, [
        'lato',
        'lato di base',
        'base',
        'spigolo',
        'spigolo di base',
      ]);
      const extractedRadius = extractMetricNumber(t, ['raggio', 'r']);
      const extractedDiameter = extractMetricNumber(t, ['diametro', 'd']);

      const params: Partial<SolidParameters> = {
        ...defaultParams,
        sides: effSides,
      };

      if (extractedHeight) params.height = extractedHeight;
      if (extractedBaseSide) {
        params.baseSide = extractedBaseSide;
        if (subtype === 'prism_quadrangular' && !t.includes('parallelepiped')) {
          params.baseWidth = extractedBaseSide;
          params.baseDepth = extractedBaseSide;
        }
      }
      if (extractedRadius) {
        params.radius = extractedRadius;
      } else if (extractedDiameter) {
        params.radius = Math.round(extractedDiameter / 2);
      }

      // Adatta cubo
      if (name === 'Cubo') {
        const cubeSide = extractedBaseSide || extractedHeight || 55;
        params.baseSide = cubeSide;
        params.baseWidth = cubeSide;
        params.baseDepth = cubeSide;
        params.height = cubeSide;
        params.useRectangularBase = false;
      }

      // Adatta parallelepipedo
      if (name === 'Parallelepipedo Rettangolo') {
        params.useRectangularBase = true;
        const widthMatch = t.match(/(\d+)\s*(?:x|per|\*)\s*(\d+)/i);
        if (widthMatch) {
          let w = parseInt(widthMatch[1], 10);
          let d = parseInt(widthMatch[2], 10);
          if (w <= 15) w *= 10;
          if (d <= 15) d *= 10;
          params.baseWidth = w;
          params.baseDepth = d;
        } else {
          params.baseWidth = extractedBaseSide || 65;
          params.baseDepth = 45;
        }
      }

      // Rotazione
      let rotZ = 0;
      const rotMatch = t.match(/ruotat[oa]\s*(?:di)?\s*(\d+)\s*(?:gradi|°)?/i);
      if (rotMatch) rotZ = parseInt(rotMatch[1], 10);

      // Quote di stacco esplicite (da PO, PV, PL)
      const distPO = extractMetricNumber(t, [
        'staccato dal po',
        'quota',
        'distanza dal po',
        'sospeso a',
        'staccato dal piano orizzontale',
      ]);
      const distPV = extractMetricNumber(t, [
        'staccato dal pv',
        'aggetto',
        'distanza dal pv',
        'staccato dal piano verticale',
      ]);
      const distPL = extractMetricNumber(t, [
        'staccato dal pl',
        'distanza dal pl',
        'staccato dal piano laterale',
      ]);

      const explicitPos: Partial<Vec3> = {};
      if (distPO !== undefined) explicitPos.z = distPO;
      if (distPV !== undefined) explicitPos.y = distPV;
      if (distPL !== undefined) explicitPos.x = distPL;

      // Se specificato "appoggiato sul PO", z deve essere 0
      if (
        t.includes('appoggiat') &&
        (t.includes('sul po') || t.includes('sul piano orizzontale') || t.includes('a terra'))
      ) {
        explicitPos.z = 0;
      }

      parsedClauses.push({
        rawClause: t,
        subtype,
        category,
        name,
        sides: effSides,
        params,
        explicitPos,
        explicitRotZ: rotZ,
        relationToPrevious: chunk.relation,
      });
    }
  }

  return parsedClauses;
}

/**
 * Identifica se è presente una sezione e i relativi parametri geometrici
 */
export function parseSectionInText(norm: string): ParsedSectionSpec | null {
  const isSectionMentioned =
    norm.includes('sezion') ||
    norm.includes('tagliat') ||
    norm.includes('piano di taglio') ||
    norm.includes('piano secante') ||
    norm.includes('traccia della sezione') ||
    norm.includes('tagliato da');

  if (!isSectionMentioned) return null;

  let preset: SectionPlaneOrientation = 'horizontal';
  let angleDeg = 30;
  let explicitMidpoint = false;

  if (
    norm.includes('metà') ||
    norm.includes('meta') ||
    norm.includes('centro') ||
    norm.includes('baricentr')
  ) {
    explicitMidpoint = true;
  }

  // Piano parallelo a PV (Frontale)
  if (
    norm.includes('parallelo al pv') ||
    norm.includes('parallelo a pv') ||
    norm.includes('piano verticale') ||
    norm.includes('frontale')
  ) {
    preset = 'vertical_front';
  }
  // Piano parallelo a PL (Laterale / di profilo)
  else if (
    norm.includes('parallelo al pl') ||
    norm.includes('parallelo a pl') ||
    norm.includes('piano laterale') ||
    norm.includes('di profilo')
  ) {
    preset = 'vertical_profile';
  }
  // Piano inclinato rispetto al PO o PV
  else if (
    norm.includes('inclinat') ||
    norm.includes('obliquo') ||
    norm.includes('gradi') ||
    norm.includes('°')
  ) {
    preset = 'inclined';
    const angleMatch = norm.match(/(?:inclinat[oa]|angolo)\s*(?:di)?\s*(\d+)\s*(?:gradi|°)?/i);
    if (angleMatch) {
      angleDeg = parseInt(angleMatch[1], 10);
    }
  }
  // Piano parallelo al PO (Orizzontale)
  else if (
    norm.includes('parallelo al po') ||
    norm.includes('parallelo a po') ||
    norm.includes('piano orizzontale') ||
    norm.includes('orizzontale')
  ) {
    preset = 'horizontal';
  }

  // Distanza esplicita del piano di taglio
  const explicitDistance = extractMetricNumber(norm, [
    'a distanza di',
    'a una distanza di',
    'distante',
    'a quota',
    'a mm',
  ]);

  let explicitDistanceAxis: 'x' | 'y' | 'z' | undefined = undefined;
  if (norm.includes('dal pv') || norm.includes('da pv')) {
    explicitDistanceAxis = 'y';
  } else if (norm.includes('dal pl') || norm.includes('da pl')) {
    explicitDistanceAxis = 'x';
  } else if (norm.includes('dal po') || norm.includes('da po') || norm.includes('quota')) {
    explicitDistanceAxis = 'z';
  }

  return {
    preset,
    angleDeg,
    explicitDistance,
    explicitDistanceAxis,
    explicitMidpoint,
  };
}

/**
 * Motore geometrico principale per l'interpretazione rigorosa della traccia in linguaggio naturale.
 * Risolve tutti i requisiti:
 * 1. Vocabolario esteso per poligoni di base: triangolare (3), quadrangolare (4), pentagonale (5),
 *    esagonale (6), ettagonale (7), ottagonale (8), ennagonale (9), decagonale (10).
 * 2. Comprensione semantica delle relazioni spaziali: «sopra», «sotto», «sormontato da», «accanto/vicino»,
 *    «appoggiato su», considerando l'ordine corretto dei solidi nella frase.
 * 3. Configurazione predefinita decentrata per sezioni PV e PL (non passante per la metà del solido).
 * 4. Rilevamento didattico delle ambiguità e richiesta di chiarimenti strutturati.
 */
export function interpretTraceToMongeScene(
  prompt: string,
  triedroSize = 200
): GenerationResult {
  const norm = normalizePrompt(prompt);

  // 1. Verifica input vuoto o troppo generico
  if (!norm || norm.length < 3) {
    return {
      success: false,
      sheetTitle: 'Costruzione Guidata nel Triedro',
      solids: [],
      sectionConfig: null,
      explanation: 'La traccia inserita è vuota. Descrivi il solido o la composizione da realizzare.',
      clarification: {
        isAmbiguous: true,
        message: 'Non hai inserito alcuna descrizione per la tavola. Puoi indicare ad esempio:',
        suggestions: [
          'Prisma a base pentagonale di lato 36 mm e altezza 80 mm appoggiato sul PO',
          'Piramide a base esagonale sormontata da un parallelepipedo',
          'Prisma esagonale sezionato con un piano parallelo al PV',
          'Cilindro retto e cono affiancati appoggiati sul PO',
        ],
      },
    };
  }

  // 2. Riconoscimento dei solidi e delle relazioni spaziali
  const clauses = parseSolidsAndSpatialRelations(norm);

  // 3. Verifica ambiguità: nessun solido identificato
  if (clauses.length === 0) {
    const isSectionOnly = norm.includes('sezion') || norm.includes('piano');
    if (isSectionOnly) {
      return {
        success: false,
        sheetTitle: 'Chiarimento Richiesto',
        solids: [],
        sectionConfig: null,
        explanation: 'Hai indicato un piano di sezione, ma non è specificato quale solido debba essere sezionato.',
        clarification: {
          isAmbiguous: true,
          message: 'Quale solido desideri sezionare? Specifica la forma geometrica della base:',
          suggestions: [
            'Prisma a base pentagonale sezionato con un piano parallelo al PV',
            'Piramide a base esagonale con sezione parallela al PL',
            'Prisma ettagonale sezionato con un piano orizzontale a quota 30 mm',
            'Cilindro retto sezionato con un piano inclinato a 30 gradi',
          ],
        },
      };
    }

    return {
      success: false,
      sheetTitle: 'Chiarimento Richiesto',
      solids: [],
      sectionConfig: null,
      explanation: 'Non è stato possibile identificare solidi geometrici nella descrizione fornita.',
      clarification: {
        isAmbiguous: true,
        message: 'Quale solido geometrico desideri realizzare? Puoi specificare:',
        suggestions: [
          'Prisma a base pentagonale appoggiato sul PO',
          'Piramide a base esagonale di lato 35 mm e altezza 80 mm',
          'Prisma ottagonale sormontato da una piramide quadrangolare',
          'Cilindro retto e parallelepipedo rettangolo affiancati',
        ],
      },
    };
  }

  // 4. Risoluzione della posizione geometrica 3D reciproca dei solidi
  // Ordine spaziale corretto:
  // - «A sormontato da B» -> A è sotto (z=0), B è sopra (z = z_A + h_A)
  // - «A sopra B» o «A appoggiato su B» o «A poggiato sopra B» -> B è sotto (z=0), A è sopra (z = z_B + h_B)
  // - «A sotto B» -> A è sotto (z=0), B è sopra (z = z_A + h_A)
  // - «A accanto a B» / «A a fianco di B» / «A vicino a B» -> entrambi a z=0, distanziati su X
  const S = triedroSize;
  const solidInstances: SolidInstance[] = [];

  if (clauses.length === 1) {
    // Solido singolo
    const c = clauses[0];
    const h = c.params.height || 75;
    const posX = c.explicitPos?.x ?? Math.round(S * 0.48);
    const posY = c.explicitPos?.y ?? Math.round(S * 0.48);
    const posZ = c.explicitPos?.z ?? 0;

    const fullParams: SolidParameters = {
      sides: c.sides,
      baseSide: c.params.baseSide || 50,
      baseWidth: c.params.baseWidth || (c.params.baseSide || 50),
      baseDepth: c.params.baseDepth || (c.params.baseSide || 50),
      useRectangularBase: c.params.useRectangularBase || false,
      radius: c.params.radius || Math.round((c.params.baseSide || 50) * 0.65),
      height: h,
      apexOffsetX: 0,
      apexOffsetY: 0,
    };

    solidInstances.push({
      id: `solid_${Date.now()}_0`,
      name: c.name,
      category: c.category,
      subtype: c.subtype,
      color: SOLID_PALETTE[0],
      visible: true,
      params: fullParams,
      transform: {
        position: { x: posX, y: posY, z: posZ },
        rotation: { x: 0, y: 0, z: c.explicitRotZ || 0 },
      },
    });
  } else if (clauses.length >= 2) {
    // Due o più solidi: valuta la relazione semantica reciproca
    const c0 = clauses[0];
    const c1 = clauses[1];
    const relation = c1.relationToPrevious;

    const h0 = c0.params.height || 75;
    const h1 = c1.params.height || 75;

    let pos0: Vec3 = { x: Math.round(S * 0.48), y: Math.round(S * 0.48), z: 0 };
    let pos1: Vec3 = { x: Math.round(S * 0.48), y: Math.round(S * 0.48), z: 0 };

    if (relation === 'SURMOUNTED_BY') {
      // Solido 0 è sormontato da Solido 1 -> Solido 0 sta sotto, Solido 1 sta sopra!
      pos0.z = c0.explicitPos?.z ?? 0;
      pos1.z = pos0.z + h0;
      pos1.x = pos0.x;
      pos1.y = pos0.y;
    } else if (relation === 'ABOVE') {
      // Solido 0 è sopra Solido 1 -> Solido 1 sta sotto, Solido 0 sta sopra!
      pos1.z = c1.explicitPos?.z ?? 0;
      pos0.z = pos1.z + h1;
      pos0.x = pos1.x;
      pos0.y = pos1.y;
    } else if (relation === 'BELOW') {
      // Solido 0 è sotto Solido 1 -> Solido 0 sta sotto, Solido 1 sta sopra!
      pos0.z = c0.explicitPos?.z ?? 0;
      pos1.z = pos0.z + h0;
      pos1.x = pos0.x;
      pos1.y = pos0.y;
    } else {
      // Affiancati lateralmente (BESIDE o congiunzione 'e')
      // Posiziona i due solidi affiancati lungo l'asse X senza sovrapposizione
      const gap = 16;
      const r0 = c0.params.useRectangularBase
        ? (c0.params.baseWidth || 60) / 2
        : Math.max(c0.params.radius || 30, (c0.params.baseSide || 50) / 2);
      const r1 = c1.params.useRectangularBase
        ? (c1.params.baseWidth || 60) / 2
        : Math.max(c1.params.radius || 30, (c1.params.baseSide || 50) / 2);

      const totalSpan = r0 * 2 + gap + r1 * 2;
      const startX = Math.round(S * 0.48 - totalSpan / 2 + r0);

      pos0.x = c0.explicitPos?.x ?? startX;
      pos0.y = c0.explicitPos?.y ?? Math.round(S * 0.48);
      pos0.z = c0.explicitPos?.z ?? 0;

      pos1.x = c1.explicitPos?.x ?? Math.round(pos0.x + r0 + gap + r1);
      pos1.y = c1.explicitPos?.y ?? Math.round(S * 0.48);
      pos1.z = c1.explicitPos?.z ?? 0;
    }

    // Costruisci le istanze
    const makeParams = (c: ParsedSolidClause, h: number): SolidParameters => ({
      sides: c.sides,
      baseSide: c.params.baseSide || 50,
      baseWidth: c.params.baseWidth || (c.params.baseSide || 50),
      baseDepth: c.params.baseDepth || (c.params.baseSide || 50),
      useRectangularBase: c.params.useRectangularBase || false,
      radius: c.params.radius || Math.round((c.params.baseSide || 50) * 0.65),
      height: h,
      apexOffsetX: 0,
      apexOffsetY: 0,
    });

    solidInstances.push({
      id: `solid_${Date.now()}_0`,
      name: c0.name,
      category: c0.category,
      subtype: c0.subtype,
      color: SOLID_PALETTE[0],
      visible: true,
      params: makeParams(c0, h0),
      transform: {
        position: pos0,
        rotation: { x: 0, y: 0, z: c0.explicitRotZ || 0 },
      },
    });

    solidInstances.push({
      id: `solid_${Date.now()}_1`,
      name: c1.name,
      category: c1.category,
      subtype: c1.subtype,
      color: SOLID_PALETTE[1],
      visible: true,
      params: makeParams(c1, h1),
      transform: {
        position: pos1,
        rotation: { x: 0, y: 0, z: c1.explicitRotZ || 0 },
      },
    });
  }

  // 5. Calcolo Bounding Box della composizione
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;

  for (const s of solidInstances) {
    const h = s.params.height;
    const r = s.params.useRectangularBase
      ? Math.max(s.params.baseWidth || 50, s.params.baseDepth || 50) / 2
      : Math.max(s.params.radius, s.params.baseSide / 2);

    const px = s.transform.position.x;
    const py = s.transform.position.y;
    const pz = s.transform.position.z;

    minX = Math.min(minX, px - r);
    maxX = Math.max(maxX, px + r);
    minY = Math.min(minY, py - r);
    maxY = Math.max(maxY, py + r);
    minZ = Math.min(minZ, pz);
    maxZ = Math.max(maxZ, pz + h);
  }

  // 6. Riconoscimento e configurazione della Sezione (Requisito 3)
  const parsedSection = parseSectionInText(norm);
  let sectionConfig: SectionPlaneConfig | null = null;
  let explanationText = '';

  if (parsedSection) {
    const preset = parsedSection.preset;
    let rotationDeg: Vec3 = { x: 0, y: 0, z: 0 };
    let origin: Vec3 = {
      x: Math.round((minX + maxX) / 2),
      y: Math.round((minY + maxY) / 2),
      z: Math.round((minZ + maxZ) / 2),
    };

    const solidsCenterX = Math.round((minX + maxX) / 2);
    const solidsCenterY = Math.round((minY + maxY) / 2);
    const solidsMidZ = Math.round((minZ + maxZ) / 2);
    const widthX = maxX - minX;
    const depthY = maxY - minY;
    const heightZ = maxZ - minZ;

    switch (preset) {
      case 'vertical_front': {
        // Sezione parallela al Piano Verticale (PV)
        rotationDeg = { x: -90, y: 0, z: 0 };

        // REQUISITO 3: Per le sezioni parallele al PV, imposta come configurazione predefinita
        // un piano di taglio NON passante per la metà del solido, scegliendo una posizione decentrata
        // (es. al 35% o 65% della profondità Y) che produca una sezione asimmetrica didatticamente significativa
        // e leggibile, intersecando comunque effettivamente il solido.
        if (parsedSection.explicitDistance && parsedSection.explicitDistanceAxis === 'y') {
          origin = { x: solidsCenterX, y: parsedSection.explicitDistance, z: solidsMidZ };
        } else if (parsedSection.explicitMidpoint) {
          origin = { x: solidsCenterX, y: solidsCenterY, z: solidsMidZ };
        } else {
          // Posizione decentrata didattica: al 35% della profondità Y
          const decenteredY = Math.round(minY + 0.35 * depthY);
          origin = { x: solidsCenterX, y: decenteredY, z: solidsMidZ };
        }
        break;
      }

      case 'vertical_profile': {
        // Sezione parallela al Piano Laterale (PL)
        rotationDeg = { x: 0, y: 90, z: 0 };

        // REQUISITO 3: Per le sezioni parallele al PL, imposta come configurazione predefinita
        // un piano di taglio NON passante per la metà del solido, scegliendo una posizione decentrata
        // (es. al 35% della larghezza X) che produca una sezione asimmetrica didatticamente significativa
        // e leggibile, intersecando comunque effettivamente il solido.
        if (parsedSection.explicitDistance && parsedSection.explicitDistanceAxis === 'x') {
          origin = { x: parsedSection.explicitDistance, y: solidsCenterY, z: solidsMidZ };
        } else if (parsedSection.explicitMidpoint) {
          origin = { x: solidsCenterX, y: solidsCenterY, z: solidsMidZ };
        } else {
          // Posizione decentrata didattica: al 35% della larghezza X
          const decenteredX = Math.round(minX + 0.35 * widthX);
          origin = { x: decenteredX, y: solidsCenterY, z: solidsMidZ };
        }
        break;
      }

      case 'inclined': {
        // Sezione con piano inclinato rispetto al PO o PV
        const angle = parsedSection.angleDeg || 30;
        rotationDeg = { x: angle, y: 0, z: 0 };
        // Centrato a mezza altezza per tagliare efficacemente la superficie laterale e le basi
        origin = { x: solidsCenterX, y: solidsCenterY, z: Math.round(minZ + 0.5 * heightZ) };
        break;
      }

      case 'horizontal':
      default: {
        // Sezione orizzontale parallela a PO
        rotationDeg = { x: 0, y: 0, z: 0 };
        const cutZ =
          parsedSection.explicitDistance && parsedSection.explicitDistanceAxis === 'z'
            ? parsedSection.explicitDistance
            : Math.round(minZ + 0.45 * heightZ);
        origin = { x: solidsCenterX, y: solidsCenterY, z: cutZ };
        break;
      }
    }

    const normal = computeSectionPlaneNormal(preset, rotationDeg, false);

    sectionConfig = {
      enabled: true,
      name: 'Piano di Sezione α-α',
      label: 'α',
      origin,
      normal,
      rotation: rotationDeg,
      orientationPreset: preset,
      viewMode: 'cut_away',
      showPlaneHelper: true,
      showCutAwayPart: false,
      showSectionSurface: true,
      showHatching: true,
      hatchAngleDeg: 45,
      hatchSpacingMm: 3,
      flipCutSide: false,
      color: '#F43F5E',
      opacity: 0.35,
      showPlaneIntersections: true,
      showSectionConstructionLines: true,
    };

    const orientDesc =
      preset === 'vertical_front'
        ? 'parallelo al PV (decentrato, non passante a metà)'
        : preset === 'vertical_profile'
        ? 'parallelo al PL (decentrato, non passante a metà)'
        : preset === 'inclined'
        ? `inclinato a ${parsedSection.angleDeg || 30}°`
        : 'parallelo al PO (orizzontale)';

    explanationText = `Generata composizione con ${solidInstances.map((s) => s.name).join(' e ')}, sezionata con piano ${orientDesc}.`;
  } else {
    explanationText = `Generata composizione con ${solidInstances.map((s) => s.name).join(' e ')} nel triedro di Monge.`;
  }

  // 7. Titolo per la tavola
  let sheetTitle = '';
  if (solidInstances.length === 1) {
    sheetTitle = `Proiezioni Ortogonali: ${solidInstances[0].name}`;
    if (sectionConfig) sheetTitle += ' Sezionato';
  } else {
    sheetTitle = `Gruppo di Solidi: ${solidInstances.map((s) => s.name).join(' + ')}`;
    if (sectionConfig) sheetTitle += ' (Sezione)';
  }

  return {
    success: true,
    sheetTitle,
    solids: solidInstances,
    sectionConfig,
    explanation: explanationText,
  };
}
