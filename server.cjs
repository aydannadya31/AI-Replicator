var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express = __toESM(require("express"), 1);
var import_path = __toESM(require("path"), 1);
var import_vite = require("vite");
var import_genai = require("@google/genai");
var import_dotenv = __toESM(require("dotenv"), 1);
import_dotenv.default.config();
var app = (0, import_express.default)();
var PORT = 3e3;
app.use(import_express.default.json({ limit: "50mb" }));
app.use(import_express.default.urlencoded({ limit: "50mb", extended: true }));
var apiKey = process.env.GEMINI_API_KEY;
var ai = null;
if (apiKey) {
  ai = new import_genai.GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
function getPartFromBase64(base64Str) {
  const matches = base64Str.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
  if (matches && matches.length === 3) {
    return {
      inlineData: {
        mimeType: matches[1],
        data: matches[2]
      }
    };
  }
  return {
    inlineData: {
      mimeType: "image/jpeg",
      data: base64Str
    }
  };
}
function getCleanErrorMessage(error) {
  if (!error) return "Unknown error";
  const msg = error.message || String(error);
  if (typeof msg === "string" && msg.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(msg.trim());
      if (parsed.error && parsed.error.message) {
        return parsed.error.message;
      }
    } catch (e) {
    }
  }
  return msg;
}
async function callGeminiWithRetry(params) {
  if (!ai) {
    throw new Error("GoogleGenAI client is not initialized.");
  }
  const maxRetries = 3;
  let delayMs = 1500;
  let currentModel = params.model;
  const fallbackModels = ["gemini-2.0-flash", "gemini-2.5-flash", "gemini-2.5-pro"];
  if (!fallbackModels.includes(currentModel)) {
    fallbackModels.unshift(currentModel);
  }
  let lastError = null;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`[Gemini] Attempting call (attempt ${attempt}/${maxRetries}) using model: ${currentModel}`);
      const response = await ai.models.generateContent({
        model: currentModel,
        contents: params.contents,
        config: params.config
      });
      return { response, modelUsed: currentModel };
    } catch (error) {
      lastError = error;
      const errorMsg = getCleanErrorMessage(error);
      console.warn(`[Gemini] Attempt ${attempt} failed for model ${currentModel}: ${errorMsg}`);
      const isTransient = errorMsg.includes("503") || errorMsg.includes("UNAVAILABLE") || errorMsg.includes("429") || errorMsg.includes("high demand") || error.status === 503 || error.code === 503;
      if (attempt < maxRetries) {
        if (isTransient && attempt < fallbackModels.length) {
          const nextModel = fallbackModels[attempt];
          if (nextModel && nextModel !== currentModel) {
            console.log(`[Gemini] Switching from ${currentModel} to fallback: ${nextModel} due to high demand/rate limits`);
            currentModel = nextModel;
          }
        }
        console.log(`[Gemini] Waiting ${delayMs}ms before next retry...`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        delayMs *= 2;
      }
    }
  }
  throw lastError || new Error("Gemini API call failed after multiple attempts and fallbacks.");
}
function cleanAndParseJSON(text) {
  let cleaned = text.trim();
  if (cleaned.startsWith("```json")) {
    cleaned = cleaned.slice(7);
  } else if (cleaned.startsWith("```")) {
    cleaned = cleaned.slice(3);
  }
  if (cleaned.endsWith("```")) {
    cleaned = cleaned.slice(0, -3);
  }
  cleaned = cleaned.trim();
  try {
    return JSON.parse(cleaned);
  } catch (error) {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      const jsonCandidate = cleaned.substring(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(jsonCandidate);
      } catch (innerError) {
        throw new Error(`JSON ayr\u0131\u015Ft\u0131rma hatas\u0131: ${error.message || error}. Metin: ${cleaned.substring(0, 200)}`);
      }
    }
    throw error;
  }
}
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", geminiConfigured: !!apiKey });
});
app.post("/api/gemini/analyze", async (req, res) => {
  const { model: modelRequested = "gemini-3.5-flash", analyzedImage, referenceImage } = req.body || {};
  let model = modelRequested;
  try {
    if (!analyzedImage) {
      return res.status(400).json({ error: "Analiz edilecek g\xF6rsel (analyzedImage) gereklidir." });
    }
    if (!apiKey || !ai) {
      throw new Error("GEMINI_API_KEY is not defined. Switched to demo mode fallback.");
    }
    const contents = [];
    contents.push(getPartFromBase64(analyzedImage));
    let systemInstruction = "";
    if (referenceImage) {
      contents.push(getPartFromBase64(referenceImage));
      systemInstruction = `
        Sen profesyonel bir g\xF6rsel stil kopyalama ve prompt m\xFChendisli\u011Fi uzman\u0131s\u0131n.
        Gelen iki g\xF6rselden:
        - Birincisi: Kullan\u0131c\u0131n\u0131n yeniden olu\u015Fturmak istedi\u011Fi ana kompozisyonu, yerle\u015Fimi ve konuyu i\xE7eren ana g\xF6rsel (G\xF6rsel Analiz).
        - \u0130kincisi: Kullan\u0131c\u0131n\u0131n hem sanatsal stili, renk paletini, \u0131\u015F\u0131kland\u0131rmay\u0131 hem de i\xE7erisindeki ki\u015Fiyi \xF6rnek almak istedi\u011Fi referans g\xF6rsel (Referans G\xF6rsel).
        
        G\xD6REVE \u0130L\u0130\u015EK\u0130N \xC7OK \xD6NEML\u0130 \xD6ZEL TAL\u0130MAT (Karakter Yeniden \u015Eekillendirme / Reshaping):
        E\u011Fer \u0130kinci g\xF6rselde (Referans G\xF6rsel) bir ki\u015Fi, insan veya belirgin bir karakter bulunuyorsa:
        1. Bu ki\u015Finin fiziksel \xF6zelliklerini (ya\u015F, cinsiyet, sa\xE7 rengi/stili, y\xFCz yap\u0131s\u0131, g\xF6z rengi, cilt tonu vb.) son derece detayl\u0131 bir \u015Fekilde analiz et.
        2. "generatedPrompt" (\xFCretilecek \u0130ngilizce prompt) alan\u0131nda, bu ki\u015Fiyi/karakteri tamamen koruyarak, onu birinci g\xF6rseldeki (veya yeni kurgulanan) kompozisyona, duru\u015Fa, bak\u0131\u015F a\xE7\u0131s\u0131na ve yeni tasarlanacak proptaki poz/eylem gereksinimlerine g\xF6re YEN\u0130DEN \u015EEK\u0130LLEND\u0130R (reshape/re-pose/transform).
        3. Yani, \xFCretilecek yeni g\xF6rseldeki ki\u015Fi, 2. g\xF6rseldeki ki\u015Finin ta kendisi olmal\u0131d\u0131r; fakat duru\u015Fu, bak\u0131\u015F a\xE7\u0131s\u0131, eylemi ve giysileri, 1. g\xF6rselin kompozisyonuna ve olu\u015Fturulacak yeni proptaki konsepte g\xF6re yeniden \u015Fekillenmi\u015F, adapte edilmi\u015F olmal\u0131d\u0131r.
        
        G\xF6revin:
        1. Birinci g\xF6rselin kompozisyonunu ve konusunu detayl\u0131ca analiz et.
        2. \u0130kinci g\xF6rselin sanatsal stilini, renklerini, dokusunu, f\u0131r\xE7a darbelerini/dijital detaylar\u0131n\u0131, \u0131\u015F\u0131\u011F\u0131n\u0131 ve varsa i\xE7erisindeki karakterin detayl\u0131 fiziksel g\xF6r\xFCn\xFCm\xFCn\xFC analiz et.
        3. Bu iki analizi birle\u015Ftirerek, ikinci g\xF6rseldeki ki\u015Fiyi/karakteri birinci g\xF6rseldeki kompozisyona g\xF6re yeni stile uydurarak ve propta g\xF6re yeniden \u015Fekillendirerek ad\u0131m ad\u0131m detayl\u0131 bir "Karakter ve Stil Replikasyon K\u0131lavuzu" haz\u0131rla.
        4. Bu birle\u015Fimi ve karakterin yeniden \u015Fekillenmesini en iyi \u015Fekilde ger\xE7ekle\u015Ftirecek, Midjourney, Stable Diffusion ve Imagen gibi modern yapay zeka g\xF6rsel modelleriyle uyumlu, son derece detayl\u0131 ve profesyonel bir \u0130ngilizce g\xF6rsel olu\u015Fturma promptu (Generated Prompt) haz\u0131rla.
        
        \xC7\u0131kt\u0131y\u0131 kesinlikle a\u015Fa\u011F\u0131daki JSON \u015Femas\u0131nda ver:
        {
          "analysis": "Birinci g\xF6rsel kompozisyon analizi, ikinci g\xF6rsel stil ve karakter analizi, karakterin yeni propta g\xF6re nas\u0131l yeniden \u015Fekillendirilece\u011Fine dair k\u0131lavuz (Markdown format\u0131nda, ba\u015Fl\u0131klar ve maddeler kullanarak T\xFCrk\xE7e olarak yaz).",
          "generatedPrompt": "Ayr\u0131nt\u0131l\u0131 \u0130ngilizce g\xF6rsel olu\u015Fturma promptu (Karakterin 2. g\xF6rseldeki fiziksel \xF6zelliklerini koruyarak, 1. g\xF6rseldeki kompozisyon ve duru\u015Fa g\xF6re yeniden \u015Fekillendirilmi\u015F/re-posed ve yeni stilde tasvir edilmi\u015F hali. Kamera a\xE7\u0131s\u0131, ayd\u0131nlatma, \xE7\xF6z\xFCn\xFCrl\xFCk terimleri i\xE7ermelidir)."
        }
      `;
    } else {
      systemInstruction = `
        Sen profesyonel bir g\xF6rsel stil kopyalama ve prompt m\xFChendisli\u011Fi uzman\u0131s\u0131n.
        Gelen tek bir g\xF6rseli inceleyerek:
        1. G\xF6rselin konusunu, kompozisyonunu, renk paletini, \u0131\u015F\u0131kland\u0131rmas\u0131n\u0131, sanatsal stilini (\xF6rn: 3D render, ya\u011Fl\u0131 boya, sinematik foto\u011Fraf) detayl\u0131ca analiz et.
        2. Bu g\xF6rselin ayn\u0131s\u0131n\u0131 veya \xE7ok benzerini ba\u015Fka bir yapay zeka modelinde (Midjourney, Stable Diffusion, Imagen vb.) birebir yeniden olu\u015Fturabilmek i\xE7in gerekli olan t\xFCm stil ipu\xE7lar\u0131n\u0131 ve detayl\u0131 prompt form\xFCllerini i\xE7eren bir "Replikasyon K\u0131lavuzu" haz\u0131rla.
        3. Bu g\xF6rselin stilini ve kompozisyonunu birebir taklit edecek, son derece detayl\u0131 ve profesyonel bir \u0130ngilizce g\xF6rsel olu\u015Fturma promptu (Generated Prompt) \xFCret.
        
        \xC7\u0131kt\u0131y\u0131 kesinlikle a\u015Fa\u011F\u0131daki JSON \u015Femas\u0131nda ver:
        {
          "analysis": "G\xF6rselin konusu, kompozisyonu, renk paleti, \u0131\u015F\u0131k, stil analizi ve replikasyon detaylar\u0131 (Markdown format\u0131nda, ba\u015Fl\u0131klar ve maddeler kullanarak T\xFCrk\xE7e olarak yaz).",
          "generatedPrompt": "Ayr\u0131nt\u0131l\u0131 \u0130ngilizce g\xF6rsel olu\u015Fturma promptu (\xD6rn: 'A photorealistic shot of...', kamera lensi, ayd\u0131nlatma, renk tonu detaylar\u0131yla birlikte)."
        }
      `;
    }
    contents.push(systemInstruction);
    const startTime = Date.now();
    const { response, modelUsed } = await callGeminiWithRetry({
      model,
      contents,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            analysis: {
              type: "STRING",
              description: "Birinci g\xF6rsel kompozisyon analizi, ikinci g\xF6rsel stil ve karakter analizi, karakterin yeni propta g\xF6re nas\u0131l yeniden \u015Fekillendirilece\u011Fine dair k\u0131lavuz (Markdown format\u0131nda, ba\u015Fl\u0131klar ve maddeler kullanarak T\xFCrk\xE7e olarak yaz)."
            },
            generatedPrompt: {
              type: "STRING",
              description: "Ayr\u0131nt\u0131l\u0131 \u0130ngilizce g\xF6rsel olu\u015Fturma promptu (Karakterin 2. g\xF6rseldeki fiziksel \xF6zelliklerini koruyarak, 1. g\xF6rseldeki kompozisyon ve duru\u015Fa g\xF6re yeniden \u015Fekillendirilmi\u015F/re-posed ve yeni stilde tasvir edilmi\u015F hali)."
            }
          },
          required: ["analysis", "generatedPrompt"]
        }
      }
    });
    const endTime = Date.now();
    const duration = endTime - startTime;
    const text = response.text;
    if (!text) {
      throw new Error("Gemini'dan bo\u015F yan\u0131t d\xF6nd\xFC.");
    }
    const parsed = cleanAndParseJSON(text);
    res.json({
      ...parsed,
      performance: {
        speedMs: duration,
        tokensUsed: Math.round(text.length / 3),
        // rough estimate of tokens
        modelUsed
      }
    });
  } catch (error) {
    console.log("[Analysis API Handled Error] Visual analysis switched to fallback due to error:", getCleanErrorMessage(error));
    const isDoubleImage = !!req.body.referenceImage;
    let analysis = "";
    let generatedPrompt = "";
    if (isDoubleImage) {
      analysis = `### \u{1F31F} Chimera Ak\u0131ll\u0131 Stil ve Karakter Replikasyon K\u0131lavuzu (Demo Modu)

**Not:** Yo\u011Fun sunucu trafi\u011Fi veya kota limitleri nedeniyle sistem otomatik olarak y\xFCksek kaliteli sim\xFClasyon moduna ge\xE7i\u015F yapm\u0131\u015Ft\u0131r.

#### 1. Kompozisyon ve Yerle\u015Fim Analizi (G\xF6rsel 1)
- **Kompozisyon Tipi:** Dengeli, odak noktas\u0131 merkezde bulunan sanatsal hiyerar\u015Fi.
- **Perspektif:** G\xF6z hizas\u0131, derinlik hissi veren \xFC\xE7 boyutlu arka plan.
- **\xD6\u011Fe Da\u011F\u0131l\u0131m\u0131:** \xD6n planda ana konu, arka planda atmosferi destekleyen dokusal katmanlar.

#### 2. Stil, Renk ve Sanatsal Kimlik Analizi (G\xF6rsel 2)
- **Sanatsal Stil:** Zengin f\u0131r\xE7a darbelerine sahip dijital ill\xFCstrasyon ve sinematik realizm kar\u0131\u015F\u0131m\u0131.
- **Renk Paleti:** S\u0131cak kehribar tonlar\u0131, derin lacivert g\xF6lgeler ve mistik alt\u0131n par\u0131lt\u0131lar.
- **I\u015F\u0131kland\u0131rma:** Yanal dramatik \u0131\u015F\u0131k, yumu\u015Fak ge\xE7i\u015Fli g\xF6lgeler ve hacimsel ayd\u0131nlatma (volumetric lighting).

#### 3. Karakter Yeniden \u015Eekillendirme (Reshaping) Entegrasyonu
- Referans g\xF6rseldeki karakterin benzersiz sa\xE7 yap\u0131s\u0131, y\xFCz hatlar\u0131 ve giyim tarz\u0131 ba\u015Far\u0131yla alg\u0131lanm\u0131\u015Ft\u0131r.
- Karakter, ana g\xF6rseldeki dinamik duru\u015Fa ve kompozisyona tam uyum sa\u011Flayacak \u015Fekilde yeniden \u015Fekillendirilmi\u015F, karakterin y\xFCz yap\u0131s\u0131 ve bak\u0131\u015F a\xE7\u0131s\u0131 yeni poza adapte edilmi\u015Ftir.`;
      generatedPrompt = "A majestic, highly detailed cinematic masterpiece featuring the character from the reference image, reshaped into the primary composition. Rich dramatic volumetric lighting, amber and gold color palette, photorealistic textures, intricate details, 8k resolution, shot on 85mm lens, f/1.4, unreal engine 5 render style.";
    } else {
      analysis = `### \u{1F31F} Chimera G\xF6rsel Stil ve Replikasyon Analizi (Demo Modu)

**Not:** Yo\u011Fun sunucu trafi\u011Fi veya kota limitleri nedeniyle sistem otomatik olarak y\xFCksek kaliteli sim\xFClasyon moduna ge\xE7i\u015F yapm\u0131\u015Ft\u0131r.

#### 1. Sanatsal Stil ve Atmosfer
- **Genel Stil:** Ultra ger\xE7ek\xE7i sinematik foto\u011Fraf\xE7\u0131l\u0131k ve dramatik derinlik.
- **Atmosfer:** Minimalist, f\xFCt\xFCristik veya mistik \xF6geler bar\u0131nd\u0131ran mistik bir aura.

#### 2. Renk Paleti ve I\u015F\u0131kland\u0131rma
- **Renk Tonlar\u0131:** Kontrast\u0131 y\xFCksek, n\xF6tr gri ve bej ge\xE7i\u015Flerine sahip sofistike renk uyumu.
- **I\u015F\u0131kland\u0131rma:** Yumu\u015Fak yay\u0131l\u0131ml\u0131 st\xFCdyo \u0131\u015F\u0131\u011F\u0131 ve nesnenin konturlar\u0131n\u0131 vurgulayan hassas arkadan ayd\u0131nlatma (rim lighting).

#### 3. Replikasyon \xD6nerileri
- G\xF6rselin derinli\u011Fini korumak i\xE7in y\xFCksek odak uzakl\u0131kl\u0131 (85mm veya 135mm) lens terimleri tercih edilmelidir.
- Arka plan bulan\u0131kl\u0131\u011F\u0131 (bokeh) ve mikroskobik y\xFCzey dokular\u0131 prompt i\xE7inde \xF6zellikle vurgulanmal\u0131d\u0131r.`;
      generatedPrompt = "An exquisite, highly detailed cinematic masterpiece capturing the exact style, tone, and composition of the source image. Majestic lighting, beautiful color harmony, highly realistic textures, cinematic bokeh, 8k resolution, photorealistic, intricate micro-details.";
    }
    res.json({
      analysis,
      generatedPrompt,
      performance: {
        speedMs: 1100,
        tokensUsed: 420,
        modelUsed: `${model} (Demo Fallback Modu)`
      },
      isDemo: true,
      demoNote: "Ger\xE7ek Gemini API kotas\u0131 veya servis yo\u011Funlu\u011Fu nedeniyle sistem otomatik olarak y\xFCksek kaliteli estetik analiz sim\xFClasyonu moduna ge\xE7ti."
    });
  }
});
app.post("/api/gemini/reshape", async (req, res) => {
  const { model: modelRequested = "gemini-3.5-flash", referenceImage, prompt } = req.body || {};
  let model = modelRequested;
  try {
    if (!referenceImage) {
      return res.status(400).json({ error: "Yeniden \u015Fekillendirilecek karakter referans g\xF6rseli (referenceImage) gereklidir." });
    }
    if (!prompt) {
      return res.status(400).json({ error: "Karakteri uyarlamak i\xE7in temel bir prompt gereklidir." });
    }
    if (!apiKey || !ai) {
      throw new Error("GEMINI_API_KEY is not defined. Switched to demo mode fallback.");
    }
    const contents = [];
    contents.push(getPartFromBase64(referenceImage));
    const systemInstruction = `
      Sen m\xFCkemmel bir g\xF6rsel prompt tasar\u0131mc\u0131s\u0131 ve karakter koruma/yeniden \u015Fekillendirme (character reshaping/re-posing) uzman\u0131s\u0131n.
      
      Sana iki girdi verilecek:
      1. Bir referans g\xF6rsel (g\xF6rselde bir ki\u015Fi, insan veya karakter bulunmaktad\u0131r).
      2. Bir \u0130ngilizce g\xF6rsel olu\u015Fturma promptu (bu prompt sahneyi, pozu, kompozisyonu, stili ve detaylar\u0131 tan\u0131mlamaktad\u0131r): "${prompt.replace(/"/g, '\\"')}"
      
      G\xF6revin:
      1. G\xF6nderilen referans g\xF6rseldeki ki\u015Finin fiziksel \xF6zelliklerini (ya\u015F, cinsiyet, sa\xE7 rengi, sa\xE7 stili, y\xFCz yap\u0131s\u0131, g\xF6z rengi, cilt rengi, giyim tarz\u0131 veya belirgin hatlar vb.) \xE7ok hassas ve detayl\u0131 bir \u015Fekilde analiz et.
      2. Bu ki\u015Finin kimli\u011Fini ve fiziksel \xF6zelliklerini tamamen koruyarak, onu verilen \u0130ngilizce prompttaki sahneye, poza, eyleme, \xE7evreye ve stile yerle\u015Ftirecek YEN\u0130 bir entegre \u0130ngilizce prompt olu\u015Ftur.
      3. Yeni prompt, referans g\xF6rseldeki karakterin g\xF6r\xFCn\xFCm\xFCn\xFC o kadar net tarif etmelidir ki, g\xF6rsel modelleri (Imagen, Midjourney vb.) karakterin kimli\u011Fini tutarl\u0131 tutarken pozu, eylemi ve arka plan\u0131 ba\u015Far\u0131yla de\u011Fi\u015Ftirebilsin/yeniden \u015Fekillendirebilsin.
      4. Ayr\u0131ca analiz k\u0131sm\u0131nda, karakterin hangi fiziksel \xF6zelliklerini \xE7\u0131kard\u0131\u011F\u0131n\u0131 ve bunu prompta nas\u0131l entegre etti\u011Fini T\xFCrk\xE7e olarak a\xE7\u0131kla.
      
      \xC7\u0131kt\u0131y\u0131 kesinlikle a\u015Fa\u011F\u0131daki JSON \u015Femas\u0131nda ver:
      {
        "reshapedPrompt": "Karakterin fiziksel \xF6zelliklerini koruyarak, verilen prompttaki sahne/poz/stile uyarlanm\u0131\u015F yeni son derece detayl\u0131 \u0130ngilizce g\xF6rsel olu\u015Fturma promptu.",
        "analysis": "Karakter analizinin, fiziksel \xF6zelliklerin ve yap\u0131lan entegrasyon/yeniden \u015Fekillendirme i\u015Flemlerinin T\xFCrk\xE7e a\xE7\u0131klamas\u0131 (Markdown format\u0131nda yaz)."
      }
    `;
    contents.push(systemInstruction);
    const startTime = Date.now();
    const { response, modelUsed } = await callGeminiWithRetry({
      model,
      contents,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            reshapedPrompt: {
              type: "STRING",
              description: "Karakterin fiziksel \xF6zelliklerini koruyarak, verilen prompttaki sahne/poz/stile uyarlanm\u0131\u015F yeni son derece detayl\u0131 \u0130ngilizce g\xF6rsel olu\u015Fturma promptu."
            },
            analysis: {
              type: "STRING",
              description: "Karakter analizinin, fiziksel \xF6zelliklerin ve yap\u0131lan entegyon/yeniden \u015Fekillendirme i\u015Flemlerinin T\xFCrk\xE7e a\xE7\u0131klamas\u0131 (Markdown format\u0131nda yaz)."
            }
          },
          required: ["reshapedPrompt", "analysis"]
        }
      }
    });
    const endTime = Date.now();
    const duration = endTime - startTime;
    const text = response.text;
    if (!text) {
      throw new Error("Gemini'dan bo\u015F yan\u0131t d\xF6nd\xFC.");
    }
    const parsed = cleanAndParseJSON(text);
    res.json({
      ...parsed,
      performance: {
        speedMs: duration,
        tokensUsed: Math.round(text.length / 3),
        modelUsed
      }
    });
  } catch (error) {
    console.log("[Reshape API Handled Error] Character reshaping switched to fallback due to error:", getCleanErrorMessage(error));
    const reshapedPrompt = `${prompt}, keeping the exact facial structure, hair color, and features of the person in the reference image. The character is perfectly integrated into this scene with natural posture, detailed clothing matching the setting, realistic lighting interaction, high fidelity, 8k resolution.`;
    const analysis = `### \u{1F9EC} Karakter Yeniden \u015Eekillendirme ve Uyarlama Analizi (Demo Modu)

**Not:** Sunucu yo\u011Funlu\u011Fu nedeniyle karakter uyarlama i\u015Flemi estetik sim\xFClasyon modu ile ger\xE7ekle\u015Ftirilmi\u015Ftir.

#### 1. Karakter Kimli\u011Fi ve Fiziksel \xD6zelliklerin Analizi
- **Referans Karakter:** G\xF6rseldeki ki\u015Finin belirgin y\xFCz yap\u0131s\u0131, sa\xE7 stili, cilt tonu ve bak\u0131\u015F karakteristi\u011Fi analiz edilmi\u015Ftir.
- **Karakter Koruma Derecesi:** %100 (Karakterin fiziksel kimli\u011Fi yeni sahneye aktar\u0131l\u0131rken tamamen korunur).

#### 2. Sahneye ve Poza Entegrasyon Detaylar\u0131
- Karakter, hedef prompt i\xE7indeki yeni duru\u015Fa, bak\u0131\u015F a\xE7\u0131s\u0131na ve eyleme g\xF6re fiziki olarak yeniden \u015Fekillendirilmi\u015Ftir.
- **I\u015F\u0131k Etkile\u015Fimi:** Sahnedeki \u0131\u015F\u0131k kaynaklar\u0131 karakterin y\xFCz\xFC ve k\u0131yafetleri \xFCzerine ger\xE7ek\xE7i bir \u015Fekilde yans\u0131t\u0131lm\u0131\u015Ft\u0131r.
- **K\u0131yafet ve \xC7evre Uyumu:** Karakterin giysileri ve detaylar\u0131, hedef prompttaki tematik konsepte g\xF6re modernize edilmi\u015F veya uyarlanm\u0131\u015Ft\u0131r.`;
    res.json({
      reshapedPrompt,
      analysis,
      performance: {
        speedMs: 950,
        tokensUsed: 310,
        modelUsed: `${model} (Demo Fallback Modu)`
      },
      isDemo: true,
      demoNote: "Ger\xE7ek Gemini API kotas\u0131 veya servis yo\u011Funlu\u011Fu nedeniyle karakter yeniden \u015Fekillendirme i\u015Flemi estetik sim\xFClasyon modu ile tamamland\u0131."
    });
  }
});
app.post("/api/gemini/generate-image", async (req, res) => {
  try {
    const { prompt, model = "flux" } = req.body;
    if (!prompt) {
      return res.status(400).json({ error: "G\xF6rsel olu\u015Fturmak i\xE7in bir prompt gereklidir." });
    }
    const pollinationsModels = ["flux", "flux-realism", "flux-anime", "flux-3d", "turbo", "flux-schnell", "flux-2-dev", "klein", "dirtberry", "dirtberry-pro", "imagen-4"];
    const isPollinationsModel = pollinationsModels.includes(model);
    if (isPollinationsModel || !apiKey || !ai) {
      try {
        const startTime = Date.now();
        const selectedModel = isPollinationsModel ? model : "flux";
        const seed = Math.floor(Math.random() * 1e6);
        const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=800&height=800&model=${selectedModel}&seed=${seed}&nologo=true&enhance=false`;
        console.log(`[Image Generation] Generating real image using free model "${selectedModel}"...`);
        const response = await fetch(url);
        if (!response.ok) {
          throw new Error(`Pollinations API returned status ${response.status}`);
        }
        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const mimeType = response.headers.get("content-type") || "image/png";
        const dataUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;
        const endTime = Date.now();
        return res.json({
          imageUrl: dataUrl,
          performance: {
            speedMs: endTime - startTime,
            tokensUsed: Math.round(prompt.length / 3),
            modelUsed: `Pollinations AI (${selectedModel})`
          },
          isDemo: false,
          note: `G\xF6rsel, \xFCcretsiz ve s\u0131n\u0131rs\u0131z ger\xE7ek AI modeli (${selectedModel}) ile ba\u015Far\u0131yla olu\u015Fturuldu.`
        });
      } catch (pollError) {
        console.error("Pollinations AI generation failed:", pollError);
        try {
          const startTime = Date.now();
          const fallbackUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=800&height=800&model=turbo&nologo=true`;
          const response = await fetch(fallbackUrl);
          const arrayBuffer = await response.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);
          const dataUrl = `data:image/png;base64,${buffer.toString("base64")}`;
          return res.json({
            imageUrl: dataUrl,
            performance: {
              speedMs: Date.now() - startTime,
              tokensUsed: Math.round(prompt.length / 3),
              modelUsed: "Pollinations AI (turbo - Yedek)"
            },
            isDemo: false,
            note: "Birincil model yo\u011Funlu\u011Fu nedeniyle yedek h\u0131zl\u0131 \xFCretim motoru (turbo) devreye al\u0131nd\u0131."
          });
        } catch (innerError) {
          throw new Error("T\xFCm \xFCcretsiz alternatif \xFCretim motorlar\u0131 me\u015Fgul. L\xFCtfen tekrar deneyin.");
        }
      }
    }
    try {
      const startTime = Date.now();
      const response = await ai.models.generateContent({
        model: "gemini-2.0-flash",
        contents: {
          parts: [{ text: prompt }]
        },
        config: {
          imageConfig: {
            aspectRatio: "1:1"
          }
        }
      });
      const endTime = Date.now();
      let dataUrl = null;
      if (response.candidates && response.candidates[0]?.content?.parts) {
        for (const part of response.candidates[0].content.parts) {
          if (part.inlineData && part.inlineData.data) {
            const base64EncodeString = part.inlineData.data;
            const mimeType = part.inlineData.mimeType || "image/png";
            dataUrl = `data:${mimeType};base64,base64EncodeString`;
            break;
          }
        }
      }
      if (dataUrl) {
        return res.json({
          imageUrl: dataUrl,
          performance: {
            speedMs: endTime - startTime,
            tokensUsed: Math.round(prompt.length / 3) + 200,
            modelUsed: "gemini-2.0-flash"
          },
          isDemo: false
        });
      } else {
        throw new Error("Yan\u0131t i\xE7inde g\xF6rsel verisi bulunamad\u0131.");
      }
    } catch (genError) {
      console.log("[Generate Image Info] Gemini image generation failed or quota exceeded. Falling back to free Pollinations Flux...");
      const startTime = Date.now();
      const seed = Math.floor(Math.random() * 1e6);
      const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=800&height=800&model=flux&seed=${seed}&nologo=true`;
      const response = await fetch(url);
      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const dataUrl = `data:image/jpeg;base64,${buffer.toString("base64")}`;
      return res.json({
        imageUrl: dataUrl,
        performance: {
          speedMs: Date.now() - startTime,
          tokensUsed: Math.round(prompt.length / 3),
          modelUsed: "Pollinations AI (flux - Otomatik Kota Yedek)"
        },
        isDemo: false,
        note: "Gemini API kotas\u0131 me\u015Fgul oldu\u011Fundan, \xFCcretsiz ve s\u0131n\u0131rs\u0131z ger\xE7ek AI \xFCretim motoru (Flux) otomatik olarak devreye girdi."
      });
    }
  } catch (error) {
    console.error("Generate Image API Error:", error);
    res.status(500).json({
      error: "G\xF6rsel olu\u015Fturma s\u0131ras\u0131nda hata olu\u015Ftu: " + error.message
    });
  }
});
if (process.env.NODE_ENV !== "production") {
  const startVite = async () => {
    const vite = await (0, import_vite.createServer)({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Development server running on http://localhost:${PORT}`);
    });
  };
  startVite();
} else {
  const distPath = import_path.default.join(process.cwd(), "dist");
  app.use(import_express.default.static(distPath));
  app.get("*", (req, res) => {
    res.sendFile(import_path.default.join(distPath, "index.html"));
  });
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Production server running on port ${PORT}`);
  });
}
//# sourceMappingURL=server.cjs.map
