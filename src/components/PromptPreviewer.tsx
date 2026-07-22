import React, { useState, useEffect } from 'react';
import { Sliders, Sparkles, HelpCircle, RefreshCw, FileText, BarChart2, Check, ArrowRightLeft } from 'lucide-react';
import { ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, BarChart, Bar, XAxis, Cell } from 'recharts';

interface PromptPreviewerProps {
  prompt: string;
  onChange: (compiledPrompt: string) => void;
  label?: string;
}

interface Segment {
  text: string;
  weight: number;
}

export default function PromptPreviewer({ prompt, onChange, label = "Akıllı Prompt Önizleme & Ağırlık Ayarlayıcı" }: PromptPreviewerProps) {
  // Parsing and state initialization
  const [segments, setSegments] = useState<{
    style: Segment;
    subject: Segment;
    character: Segment;
    lighting: Segment;
  }>({
    style: { text: '', weight: 1.0 },
    subject: { text: '', weight: 1.0 },
    character: { text: '', weight: 1.0 },
    lighting: { text: '', weight: 1.0 }
  });

  const [formatMode, setFormatMode] = useState<'natural' | 'tagged'>('natural');
  const [showTooltip, setShowTooltip] = useState<string | null>(null);

  // Helper to split any incoming prompt into 4 distinct segments based on keywords
  const parsePrompt = (promptText: string) => {
    if (!promptText) return;

    // Split by commas or periods but preserve punctuation context
    const clauses = promptText.split(/[,.]+/).map(c => c.trim()).filter(Boolean);
    
    const styleParts: string[] = [];
    const subjectParts: string[] = [];
    const characterParts: string[] = [];
    const lightingParts: string[] = [];

    const lightingKeywords = [
      "lighting", "light", "illumination", "shadow", "bokeh", "lens", "f/", 
      "volumetric", "sunlight", "golden hour", "studio", "neon", "glow", 
      "backlight", "rim", "ray", "dramatic", "flare", "shimmer", "exposure", "glowing"
    ];
    
    const characterKeywords = [
      "character", "person", "man", "woman", "girl", "boy", "model", "facial", 
      "face", "hair", "skin", "clothing", "features", "eyes", "pose", "posture", 
      "jacket", "dress", "suit", "look", "beard", "smile", "gaze", "portrait"
    ];
    
    const styleKeywords = [
      "masterpiece", "style", "textures", "detailed", "realistic", "resolution", 
      "8k", "render", "engine", "illustration", "cinematic", "photorealistic", 
      "painting", "art", "canvas", "palette", "color", "unreal", "fidelity", 
      "exquisite", "photograph", "hyperrealistic", "watercolor", "sketch", "oil", 
      "vibrant", "moody", "contrast", "shot", "lens", "camera"
    ];

    clauses.forEach(clause => {
      const lower = clause.toLowerCase();
      
      const isLighting = lightingKeywords.some(kw => lower.includes(kw));
      const isCharacter = characterKeywords.some(kw => lower.includes(kw));
      const isStyle = styleKeywords.some(kw => lower.includes(kw));
      
      if (isCharacter) {
        characterParts.push(clause);
      } else if (isLighting) {
        lightingParts.push(clause);
      } else if (isStyle) {
        styleParts.push(clause);
      } else {
        subjectParts.push(clause);
      }
    });

    // Make sure we fall back to sensible defaults if one segment is empty
    setSegments(prev => ({
      style: { text: styleParts.join(", ") || 'cinematic masterpiece, 8k resolution, highly detailed', weight: prev.style.weight },
      subject: { text: subjectParts.join(", ") || 'a majestic scenery', weight: prev.subject.weight },
      character: { text: characterParts.join(", ") || 'a mysterious figure with dynamic posture', weight: prev.character.weight },
      lighting: { text: lightingParts.join(", ") || 'dramatic volumetric lighting with golden hour glow', weight: prev.lighting.weight }
    }));
  };

  // Run parser on mount and when initial prompt changes
  useEffect(() => {
    // Only auto-parse on mount or when segments are completely unpopulated to prevent wiping out user's active edits
    const isUnpopulated = !segments.style.text && !segments.subject.text && !segments.character.text && !segments.lighting.text;
    if (isUnpopulated && prompt) {
      parsePrompt(prompt);
    }
  }, [prompt]);

  // Manually trigger a fresh re-parse of the current outer prompt
  const handleManualReset = () => {
    if (window.confirm("Bölümlerde yaptığınız değişiklikler sıfırlanacak ve ana prompt yeniden çözümlenecektir. Devam edilsin mi?")) {
      parsePrompt(prompt);
    }
  };

  // Compile prompt in real-time based on segments, weights, and current formatMode
  useEffect(() => {
    const { style, subject, character, lighting } = segments;
    
    let finalString = '';

    if (formatMode === 'tagged') {
      // Compiled with Stable Diffusion/Imagen mathematical weighting tag format
      const parts = [];
      if (style.text.trim()) parts.push(`(style: ${style.text.trim()} : ${style.weight.toFixed(1)})`);
      if (subject.text.trim()) parts.push(`(subject: ${subject.text.trim()} : ${subject.weight.toFixed(1)})`);
      if (character.text.trim()) parts.push(`(character: ${character.text.trim()} : ${character.weight.toFixed(1)})`);
      if (lighting.text.trim()) parts.push(`(lighting: ${lighting.text.trim()} : ${lighting.weight.toFixed(1)})`);
      
      finalString = parts.join(", ");
    } else {
      // Natural Language Ordering: Compile based on weight ranking
      // Words closer to the beginning of the prompt are treated as higher priority by generators
      const activeParts = [
        { key: 'style', data: style, label: 'stil' },
        { key: 'subject', data: subject, label: 'konu' },
        { key: 'character', data: character, label: 'karakter' },
        { key: 'lighting', data: lighting, label: 'aydınlatma' }
      ]
        .filter(p => p.data.text.trim() !== '')
        .sort((a, b) => b.data.weight - a.data.weight); // Sort descending

      finalString = activeParts.map(p => {
        // Appends subtle modifier words if weight is extreme to naturally guide standard LLMs
        const txt = p.data.text.trim();
        if (p.data.weight >= 1.6) {
          return `extremely prominent ${txt}`;
        } else if (p.data.weight >= 1.3) {
          return `prominent ${txt}`;
        } else if (p.data.weight <= 0.4) {
          return `subtle minimal ${txt}`;
        } else if (p.data.weight <= 0.7) {
          return `subtle ${txt}`;
        }
        return txt;
      }).join(", ");
    }

    // Call callback to sync with parent
    if (finalString) {
      onChange(finalString);
    }
  }, [segments, formatMode]);

  const updateWeight = (key: 'style' | 'subject' | 'character' | 'lighting', weight: number) => {
    setSegments(prev => ({
      ...prev,
      [key]: { ...prev[key], weight }
    }));
  };

  const updateText = (key: 'style' | 'subject' | 'character' | 'lighting', text: string) => {
    setSegments(prev => ({
      ...prev,
      [key]: { ...prev[key], text }
    }));
  };

  // Compute percentage visual impact based on weights
  const totalWeight = segments.style.weight + segments.subject.weight + segments.character.weight + segments.lighting.weight;
  const impactData = [
    { subject: 'Stil', value: Math.round((segments.style.weight / totalWeight) * 100), color: '#3B82F6', raw: segments.style.weight },
    { subject: 'Konu', value: Math.round((segments.subject.weight / totalWeight) * 100), color: '#F59E0B', raw: segments.subject.weight },
    { subject: 'Karakter', value: Math.round((segments.character.weight / totalWeight) * 100), color: '#06B6D4', raw: segments.character.weight },
    { subject: 'Aydınlatma', value: Math.round((segments.lighting.weight / totalWeight) * 100), color: '#10B981', raw: segments.lighting.weight }
  ];

  return (
    <div className="bg-[#12141A] border border-[#2A2D35] p-5 rounded-md shadow-lg flex flex-col gap-4">
      {/* Title block */}
      <div className="flex items-center justify-between border-b border-[#2A2D35] pb-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 bg-indigo-950/40 border border-indigo-500/30 rounded flex items-center justify-center">
            <Sliders size={13} className="text-indigo-400" />
          </div>
          <div>
            <h4 className="text-xs font-bold text-white tracking-tight">{label}</h4>
            <p className="text-[10px] text-[#888DA0]">Karmaşık prompt parçalarının oluşturulan görsel üzerindeki ağırlığını test edin.</p>
          </div>
        </div>

        <button 
          onClick={handleManualReset}
          className="flex items-center gap-1 px-2 py-1 bg-[#1A1D24] hover:bg-[#20242D] border border-[#2A2D35] text-[10px] text-[#888DA0] hover:text-white rounded transition"
          title="Parçaları ana prompttan tekrar ayrıştır"
        >
          <RefreshCw size={10} />
          <span>Ayrıştır</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Interactive Weight Sliders and Sub-textareas */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          
          {/* 1. STİL (Style) */}
          <div className="bg-[#0F1116] border border-[#2A2D35] p-3 rounded flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-blue-400 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                Stil Ağırlığı (Style)
              </span>
              <span className="text-[10px] font-mono font-bold bg-blue-950/30 border border-blue-900/40 px-1.5 py-0.5 text-blue-400 rounded">
                {segments.style.weight.toFixed(1)}x
              </span>
            </div>
            <input 
              type="range" 
              min="0.1" 
              max="2.0" 
              step="0.1"
              value={segments.style.weight}
              onChange={(e) => updateWeight('style', parseFloat(e.target.value))}
              className="w-full h-1 bg-[#222530] rounded-lg appearance-none cursor-pointer accent-blue-500"
            />
            <textarea
              value={segments.style.text}
              onChange={(e) => updateText('style', e.target.value)}
              placeholder="Sanatsal stil tanımlamaları (örn: oil painting, hyperrealistic)"
              className="w-full h-11 bg-[#12141A] text-slate-300 text-[10px] rounded p-1.5 border border-[#1E2026] focus:outline-none focus:border-blue-500 transition resize-none font-mono leading-normal"
            />
          </div>

          {/* 2. KONU (Subject) */}
          <div className="bg-[#0F1116] border border-[#2A2D35] p-3 rounded flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-amber-500 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                Konu Ağırlığı (Subject)
              </span>
              <span className="text-[10px] font-mono font-bold bg-amber-950/30 border border-amber-900/40 px-1.5 py-0.5 text-amber-400 rounded">
                {segments.subject.weight.toFixed(1)}x
              </span>
            </div>
            <input 
              type="range" 
              min="0.1" 
              max="2.0" 
              step="0.1"
              value={segments.subject.weight}
              onChange={(e) => updateWeight('subject', parseFloat(e.target.value))}
              className="w-full h-1 bg-[#222530] rounded-lg appearance-none cursor-pointer accent-amber-500"
            />
            <textarea
              value={segments.subject.text}
              onChange={(e) => updateText('subject', e.target.value)}
              placeholder="Ana konu veya arka plan elementleri (örn: a majestic castle, dense forest)"
              className="w-full h-11 bg-[#12141A] text-slate-300 text-[10px] rounded p-1.5 border border-[#1E2026] focus:outline-none focus:border-amber-500 transition resize-none font-mono leading-normal"
            />
          </div>

          {/* 3. KARAKTER (Character) */}
          <div className="bg-[#0F1116] border border-[#2A2D35] p-3 rounded flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-cyan-400 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-500"></span>
                Karakter Ağırlığı (Character)
              </span>
              <span className="text-[10px] font-mono font-bold bg-cyan-950/30 border border-cyan-900/40 px-1.5 py-0.5 text-cyan-400 rounded">
                {segments.character.weight.toFixed(1)}x
              </span>
            </div>
            <input 
              type="range" 
              min="0.1" 
              max="2.0" 
              step="0.1"
              value={segments.character.weight}
              onChange={(e) => updateWeight('character', parseFloat(e.target.value))}
              className="w-full h-1 bg-[#222530] rounded-lg appearance-none cursor-pointer accent-cyan-500"
            />
            <textarea
              value={segments.character.text}
              onChange={(e) => updateText('character', e.target.value)}
              placeholder="Kişi özellikleri ve portre detayları (örn: a warrior with braided hair, deep gaze)"
              className="w-full h-11 bg-[#12141A] text-slate-300 text-[10px] rounded p-1.5 border border-[#1E2026] focus:outline-none focus:border-cyan-500 transition resize-none font-mono leading-normal"
            />
          </div>

          {/* 4. AYDINLATMA (Lighting) */}
          <div className="bg-[#0F1116] border border-[#2A2D35] p-3 rounded flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                Aydınlatma Ağırlığı (Lighting)
              </span>
              <span className="text-[10px] font-mono font-bold bg-emerald-950/30 border border-emerald-900/40 px-1.5 py-0.5 text-emerald-400 rounded">
                {segments.lighting.weight.toFixed(1)}x
              </span>
            </div>
            <input 
              type="range" 
              min="0.1" 
              max="2.0" 
              step="0.1"
              value={segments.lighting.weight}
              onChange={(e) => updateWeight('lighting', parseFloat(e.target.value))}
              className="w-full h-1 bg-[#222530] rounded-lg appearance-none cursor-pointer accent-emerald-500"
            />
            <textarea
              value={segments.lighting.text}
              onChange={(e) => updateText('lighting', e.target.value)}
              placeholder="Işıklandırma ve kamera açıları (örn: volumetric lighting, cinematic rim light)"
              className="w-full h-11 bg-[#12141A] text-slate-300 text-[10px] rounded p-1.5 border border-[#1E2026] focus:outline-none focus:border-emerald-500 transition resize-none font-mono leading-normal"
            />
          </div>

        </div>

        {/* Right Column: Visual Estimation Charts & Dynamic Color-Coded Preview */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          
          {/* Visual Estimation Chart Card */}
          <div className="bg-[#0F1116] border border-[#2A2D35] p-3 rounded-md flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h5 className="text-[10px] font-bold text-[#888DA0] uppercase tracking-wider flex items-center gap-1">
                <BarChart2 size={11} className="text-indigo-400" />
                Görsel Etki Tahmin Grafiği
              </h5>
              
              <div className="relative">
                <button
                  onMouseEnter={() => setShowTooltip('chart')}
                  onMouseLeave={() => setShowTooltip(null)}
                  onClick={() => setShowTooltip(prev => prev === 'chart' ? null : 'chart')}
                  className="text-slate-400 hover:text-white transition"
                >
                  <HelpCircle size={11} />
                </button>
                {showTooltip === 'chart' && (
                  <div className="absolute right-0 bottom-5 w-48 bg-[#1A1D24] border border-[#2A2D35] p-2 rounded text-[9px] text-[#888DA0] leading-relaxed shadow-xl z-50">
                    Ağırlıklar arasındaki oranlar, modelin görseli üretirken hangi bölüme ne kadar odaklanacağını gösterir. Yüksek oranlı bölüm nihai resimde baskın karakter taşır.
                  </div>
                )}
              </div>
            </div>

            {/* Horizontal Bar Visualizer */}
            <div className="flex flex-col gap-2">
              {impactData.map((item) => (
                <div key={item.subject} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-semibold text-slate-300">{item.subject}</span>
                    <span className="font-mono text-[9px] text-slate-400">Etki Oranı: <strong style={{ color: item.color }}>{item.value}%</strong></span>
                  </div>
                  <div className="w-full h-2 bg-[#12141A] rounded overflow-hidden">
                    <div 
                      className="h-full rounded transition-all duration-300"
                      style={{ 
                        width: `${item.value}%`, 
                        backgroundColor: item.color 
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Compiled Output Preview Card */}
          <div className="bg-[#0F1116] border border-[#2A2D35] p-3 rounded-md flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h5 className="text-[10px] font-bold text-[#888DA0] uppercase tracking-wider flex items-center gap-1">
                <FileText size={11} className="text-indigo-400" />
                Nihai Prompt Önizlemesi
              </h5>

              {/* Format Switcher */}
              <button
                onClick={() => setFormatMode(prev => prev === 'natural' ? 'tagged' : 'natural')}
                className="flex items-center gap-1 px-1.5 py-0.5 bg-[#12141A] hover:bg-[#1A1D24] border border-[#2A2D35] rounded text-[9px] font-bold text-indigo-400 hover:text-indigo-300 transition"
              >
                <ArrowRightLeft size={9} />
                <span>{formatMode === 'natural' ? 'Sözcük Vurgulu' : 'Matematiksel'}</span>
              </button>
            </div>

            {/* Live Render with Segment Colors */}
            <div className="bg-[#12141A] border border-[#1E2026] rounded p-2.5 text-[10px] font-mono leading-relaxed text-slate-300 min-h-[90px] max-h-[140px] overflow-y-auto whitespace-pre-wrap select-text">
              {formatMode === 'tagged' ? (
                <>
                  {segments.style.text.trim() && (
                    <span className="text-blue-400 font-semibold">{`(style: ${segments.style.text.trim()} : ${segments.style.weight.toFixed(1)})`}</span>
                  )}
                  {segments.subject.text.trim() && (
                    <>
                      {segments.style.text.trim() && <span className="text-[#888DA0]">, </span>}
                      <span className="text-amber-500 font-semibold">{`(subject: ${segments.subject.text.trim()} : ${segments.subject.weight.toFixed(1)})`}</span>
                    </>
                  )}
                  {segments.character.text.trim() && (
                    <>
                      {(segments.style.text.trim() || segments.subject.text.trim()) && <span className="text-[#888DA0]">, </span>}
                      <span className="text-cyan-400 font-semibold">{`(character: ${segments.character.text.trim()} : ${segments.character.weight.toFixed(1)})`}</span>
                    </>
                  )}
                  {segments.lighting.text.trim() && (
                    <>
                      {(segments.style.text.trim() || segments.subject.text.trim() || segments.character.text.trim()) && <span className="text-[#888DA0]">, </span>}
                      <span className="text-emerald-400 font-semibold">{`(lighting: ${segments.lighting.text.trim()} : ${segments.lighting.weight.toFixed(1)})`}</span>
                    </>
                  )}
                </>
              ) : (
                // Natural language sorted flow
                [
                  { key: 'style', data: segments.style, color: 'text-blue-400' },
                  { key: 'subject', data: segments.subject, color: 'text-amber-500' },
                  { key: 'character', data: segments.character, color: 'text-cyan-400' },
                  { key: 'lighting', data: segments.lighting, color: 'text-emerald-400' }
                ]
                  .filter(p => p.data.text.trim() !== '')
                  .sort((a, b) => b.data.weight - a.data.weight)
                  .map((item, idx, arr) => {
                    const txt = item.data.text.trim();
                    let prefix = '';
                    if (item.data.weight >= 1.6) prefix = 'extremely prominent ';
                    else if (item.data.weight >= 1.3) prefix = 'prominent ';
                    else if (item.data.weight <= 0.4) prefix = 'subtle minimal ';
                    else if (item.data.weight <= 0.7) prefix = 'subtle ';

                    return (
                      <span key={item.key}>
                        {idx > 0 && <span className="text-[#888DA0]">, </span>}
                        {prefix && <span className="text-slate-400/80 italic">{prefix}</span>}
                        <span className={`${item.color} font-semibold`}>{txt}</span>
                      </span>
                    );
                  })
              )}
            </div>

            {/* Explanatory Footer */}
            <div className="text-[9px] text-[#5C6170] leading-normal bg-[#12141A]/50 p-2 rounded flex gap-1.5 items-start">
              <Sparkles size={11} className="text-indigo-400 mt-0.5 shrink-0" />
              <span>
                {formatMode === 'natural' 
                  ? "Sözcük Vurgulu Modda: Yüksek ağırlıklı bölümler en başa taşınır ve başına vurgu sıfatları eklenir."
                  : "Matematiksel Modda: Bölümler Stable Diffusion/Imagen standart ağırlık etiketleri olan (bölüm:ağırlık) formatında düzenlenir."
                }
              </span>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
