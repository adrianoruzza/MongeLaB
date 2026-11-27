import 'dotenv/config';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import path from 'path';
import { fileURLToPath } from 'url';
import { interpretTraceToMongeScene } from './src/engine/promptGeneratorEngine';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  let portArg = 3000;
  const pIdx = process.argv.indexOf('--port');
  if (pIdx !== -1 && process.argv[pIdx + 1]) {
    portArg = Number(process.argv[pIdx + 1]) || 3000;
  }
  const PORT = Number(process.env.PORT) || portArg;

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '100kb' }));

  // Inizializzazione opzionale Google GenAI (attiva solo se GEMINI_API_KEY è configurata sul server)
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const geminiModel = process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';
  const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

  // Endpoint opzionale per l'interpretazione semantica lato server
  app.post('/api/ai/generate-plate', async (req, res) => {
    const rawPrompt = req.body?.prompt;
    const rawTriedroSize = Number(req.body?.triedroSize);
    const triedroSize =
      Number.isFinite(rawTriedroSize) && rawTriedroSize >= 50 && rawTriedroSize <= 1000
        ? rawTriedroSize
        : 200;

    if (typeof rawPrompt !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Traccia mancante o non valida',
      });
    }

    const prompt = rawPrompt.trim();
    if (prompt.length === 0 || prompt.length > 2000) {
      return res.status(400).json({
        success: false,
        error: 'La traccia deve contenere tra 1 e 2000 caratteri',
      });
    }

    // Helper per costruire il risultato geometrico tramite il motore locale integrato
    const getFallbackData = () => {
      const fallbackResult = interpretTraceToMongeScene(prompt, triedroSize);
      return {
        isAmbiguous: Boolean(fallbackResult.clarification?.isAmbiguous),
        clarificationMessage: fallbackResult.clarification?.message || '',
        clarificationSuggestions: fallbackResult.clarification?.suggestions || [],
        sheetTitle: fallbackResult.sheetTitle,
        explanation: fallbackResult.explanation,
        solids: fallbackResult.solids.map((s) => ({
          name: s.name,
          subtype: s.subtype,
          category: s.category,
          baseSide: s.params.baseSide,
          baseWidth: s.params.baseWidth,
          baseDepth: s.params.baseDepth,
          useRectangularBase: s.params.useRectangularBase,
          radius: s.params.radius,
          height: s.params.height,
          posX: s.transform?.position?.x ?? 0,
          posY: s.transform?.position?.y ?? 0,
          posZ: s.transform?.position?.z ?? 0,
          rotZ: s.transform?.rotation?.z ?? 0,
        })),
        hasSection: Boolean(fallbackResult.sectionConfig),
        sectionPreset: fallbackResult.sectionConfig?.orientationPreset || '',
        sectionAngleDeg: fallbackResult.sectionConfig?.rotation?.x || 0,
        sectionDecentered: true,
      };
    };

    if (!ai) {
      return res.json({
        success: true,
        data: getFallbackData(),
      });
    }

    try {
      const systemInstruction = `Sei l'assistente esperto di Geometria Descrittiva (metodo di Gaspard Monge) del software didattico MongeLab.
Il tuo compito è interpretare la traccia fornita dallo studente in italiano e tradurla nelle specifiche geometriche per generare la composizione 3D e le relative proiezioni ortogonali nel triedro di Monge (PO, PV, PL).

REGOLE ESSENZIALI:
1. VOCABOLARIO FORME E NUMERO DI LATI DELLA BASE (DA 3 A 20 LATI):
   - 3 lati: «triangolo», «triangolare», «a 3 lati», «a tre lati» ('prism_triangular' o 'pyramid_triangular')
   - 4 lati: «quadrato», «quadrangolare», «a 4 lati», «a quattro lati» ('prism_quadrangular' o 'pyramid_quadrangular')
   - 5 lati: «pentagono», «pentagonale», «a 5 lati», «a cinque lati» ('prism_pentagonal' o 'pyramid_pentagonal')
   - 6 lati: «esagono», «esagonale», «a 6 lati», «a sei lati» ('prism_hexagonal' o 'pyramid_hexagonal')
   - 7 lati: «ettagono», «ettagonale», «eptagono», «eptagonale», «a 7 lati», «a sette lati» ('prism_generic' o 'pyramid_generic' con sides=7)
   - 8 lati: «ottagono», «ottagonale», «a 8 lati», «a otto lati» ('prism_generic' o 'pyramid_generic' con sides=8)
   - 9 lati: «ennagono», «ennagonale», «nonagono», «nonagonale», «a 9 lati», «a nove lati» ('prism_generic' o 'pyramid_generic' con sides=9)
   - 10 lati: «decagono», «decagonale», «a 10 lati», «a dieci lati» ('prism_generic' o 'pyramid_generic' con sides=10)
   - 11 lati: «endecagono», «endecagonale», «undecagono», «undecagonale», «a 11 lati», «a undici lati» ('prism_generic' o 'pyramid_generic' con sides=11)
   - 12 lati: «dodecagono», «dodecagonale», «a 12 lati», «a dodici lati» ('prism_generic' o 'pyramid_generic' con sides=12)
   - 13 lati: «tridecagono», «tridecagonale», «a 13 lati», «a tredici lati» ('prism_generic' o 'pyramid_generic' con sides=13)
   - 14 lati: «tetradecagono», «tetradecagonale», «a 14 lati», «a quattordici lati» ('prism_generic' o 'pyramid_generic' con sides=14)
   - 15 lati: «pentadecagono», «pentadecagonale», «a 15 lati», «a quindici lati» ('prism_generic' o 'pyramid_generic' con sides=15)
   - 16 lati: «esadecagono», «esadecagonale», «a 16 lati», «a sedici lati» ('prism_generic' o 'pyramid_generic' con sides=16)
   - 17 lati: «ettadecagono», «ettadecagonale», «eptadecagono», «eptadecagonale», «a 17 lati», «a diciassette lati» ('prism_generic' o 'pyramid_generic' con sides=17)
   - 18 lati: «ottadecagono», «ottadecagonale», «a 18 lati», «a diciotto lati» ('prism_generic' o 'pyramid_generic' con sides=18)
   - 19 lati: «ennadecagono», «ennadecagonale», «a 19 lati», «a diciannove lati» ('prism_generic' o 'pyramid_generic' con sides=19)
   - 20 lati: «icosagono», «icosagonale», «a 20 lati», «a venti lati» ('prism_generic' o 'pyramid_generic' con sides=20)
   - Considera perfettamente equivalenti espressioni come «prisma esagonale», «prisma con base esagonale», «prisma con base di 6 lati» e «prisma a base di 6 lati».
   - Distingui rigorosamente il numero di lati della base da quello complessivo di facce e spigoli del solido (es. una piramide esagonale ha 6 lati di base, ma 7 facce e 12 spigoli; non confondere le facce con la base)!

2. RELAZIONI SPAZIALI RECIPROCHE (ATTENZIONE RIGOROSA ALL'ORDINE DELLA FRASE):
   - «A sopra B» o «A appoggiato su B» o «A poggiato sopra B» → il solido A si trova SOPRA il solido B: z_B = 0, z_A = z_B + altezza_B.
   - «A sotto B» → il solido A si trova SOTTO il solido B: z_A = 0, z_B = z_A + altezza_A.
   - «A sormontato da B» → il solido di riferimento A si trova SOTTO, mentre B lo sormonta e sta SOPRA: z_A = 0, z_B = z_A + altezza_A.
   - «A accanto a B», «A vicino a B» o «A a fianco di B» → i solidi sono collocati lateralmente sull'asse X, entrambi appoggiati sul PO (z = 0), SENZA sovrapporli automaticamente!
   - «appoggiato sul PO» → z = 0.

3. AMBIGUITÀ E COMPLETEZZA:
   - Se la traccia è ambigua o incompleta (es. "disegna un solido", "fai una sezione", input generico o privo di solidi riconoscibili), imposta isAmbiguous a true, spiega con chiarezza didattica cosa manca e fornisci 3 o 4 suggerimenti concreti di tracce ben formulate.

4. PIANI DI SEZIONE (REQUISITO DIDATTICO FONDAMENTALE):
   - Per sezioni parallele a PV ('vertical_front') o a PL ('vertical_profile'), salvo diversa indicazione esplicita nella traccia (es. "passante per il centro" o "a metà"), il piano di taglio NON deve passare per la metà del solido: posizionalo in modo decentrato (es. al 35% o 65% della profondità Y per PV, o della larghezza X per PL) in modo da intersecare comunque effettivamente il solido producendo una sezione asimmetrica didatticamente significativa e leggibile.
   - Per sezioni inclinate ('inclined'), imposta l'angolo richiesto (default 30°) e posiziona il piano a mezza altezza del solido per tagliare le facce laterali.
   - Per sezioni orizzontali ('horizontal'), parallele a PO.`;

      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Timeout richiesta Gemini')), 12000)
      );

      const generatePromise = ai.models.generateContent({
        model: geminiModel,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isAmbiguous: { type: Type.BOOLEAN },
              clarificationMessage: { type: Type.STRING },
              clarificationSuggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              sheetTitle: { type: Type.STRING },
              explanation: { type: Type.STRING },
              solids: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    subtype: { type: Type.STRING },
                    category: { type: Type.STRING },
                    baseSide: { type: Type.NUMBER },
                    baseWidth: { type: Type.NUMBER },
                    baseDepth: { type: Type.NUMBER },
                    useRectangularBase: { type: Type.BOOLEAN },
                    radius: { type: Type.NUMBER },
                    height: { type: Type.NUMBER },
                    posX: { type: Type.NUMBER },
                    posY: { type: Type.NUMBER },
                    posZ: { type: Type.NUMBER },
                    rotZ: { type: Type.NUMBER },
                  },
                  required: ['name', 'subtype', 'category', 'height', 'posX', 'posY', 'posZ'],
                },
              },
              hasSection: { type: Type.BOOLEAN },
              sectionPreset: { type: Type.STRING },
              sectionAngleDeg: { type: Type.NUMBER },
              sectionDecentered: { type: Type.BOOLEAN },
              explicitCutCoordinate: { type: Type.NUMBER },
              explicitCutAxis: { type: Type.STRING },
            },
            required: ['isAmbiguous', 'sheetTitle', 'solids', 'hasSection'],
          },
        },
      });

      const response: any = await Promise.race([generatePromise, timeoutPromise]);

      const parsed = JSON.parse(response.text || '{}');
      return res.json({
        success: true,
        data: parsed,
      });
    } catch {
      console.warn('[MongeLab Server] Fallback su motore geometrico locale integrato.');
      return res.json({
        success: true,
        data: getFallbackData(),
      });
    }
  });

  // Integrazione Vite in modalità Middleware con disattivazione esplicita di HMR
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(path.join(__dirname, 'dist'), {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'manifest.webmanifest' ||
            base === 'version.json' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'favicon.ico'
          ) {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[MongeLab Full-Stack] Server attivo su http://0.0.0.0:${PORT}`);
  });
}

startServer();
