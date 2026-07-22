import { ModelPerformance } from '../types';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar } from 'recharts';
import { Zap, ShieldCheck, Cpu, Star, BarChart3, Award, Sparkles } from 'lucide-react';

interface PerformancePanelProps {
  realMetrics?: {
    speedMs?: number;
    tokensUsed?: number;
    modelUsed?: string;
  };
}

const MODEL_DATA_STATIC: ModelPerformance[] = [
  {
    id: 'gemini-3.5-flash',
    name: 'Gemini 3.5 Flash',
    speedMs: 1400,
    accuracy: 88,
    tokensUsed: 120,
    description: 'Son derece hızlı ve kaynak dostu genel amaçlı yapay zeka modeli. Çoklu ortam (resim + metin) analizlerini yüksek verimlilikle tamamlar.',
    suitability: 'Hızlı stil analizleri ve anlık prompt oluşturma işlemleri için idealdir.',
    supportedFeatures: ['Multimodal Analiz', 'Hızlı Yanıt (<1.5s)', 'Düşük Kaynak Tüketimi', 'JSON Schema Çıktısı']
  },
  {
    id: 'gemini-3.1-pro-preview',
    name: 'Gemini 3.1 Pro (Pre)',
    speedMs: 3800,
    accuracy: 96,
    tokensUsed: 350,
    description: 'Üstün muhakeme ve detaylı analiz yeteneğine sahip en güçlü metin ve çoklu ortam modeli. Sanatsal stilleri, kompozisyon kurallarını en ince ayrıntısına kadar çözer.',
    suitability: 'Karmaşık sanatsal replikasyonlar ve derinlemesine fırça/ışık analizi için en iyisi.',
    supportedFeatures: ['Gelişmiş Çoklu Ortam Muhakemesi', 'Kompozisyon Çözümleme', 'Derin Stil Çıkarımı', 'Gelişmiş Kodlama/Prompt Üretimi']
  },
  {
    id: 'gemini-3.1-flash-image',
    name: 'Imagen 3 (Görsel)',
    speedMs: 2500,
    accuracy: 92,
    tokensUsed: 250,
    description: 'Yüksek kaliteli, yüksek çözünürlüklü sanatsal görsel oluşturma modeli. Metin sadakati (metne bağlı kalma) ve fotogerçekçilik konusunda liderdir.',
    suitability: 'Stili birebir yansıtan, yüksek çözünürlüklü ve sanatsal çıktı görselleri üretmek için kullanılır.',
    supportedFeatures: ['Yüksek Çözünürlüklü Çıktı', 'Ayrıntılı Metin Sadakati', 'Gerçekçi Işık & Gölge', 'Çoklu Stil Desteği']
  }
];

export default function PerformancePanel({ realMetrics }: PerformancePanelProps) {
  // Update static data with actual session metrics if available to make the charts interactive and real!
  const data = MODEL_DATA_STATIC.map(m => {
    if (realMetrics && realMetrics.modelUsed) {
      if (realMetrics.modelUsed.includes(m.id) && realMetrics.speedMs) {
        return {
          ...m,
          speedMs: realMetrics.speedMs,
          tokensUsed: realMetrics.tokensUsed || m.tokensUsed
        };
      }
    }
    return m;
  });

  // Recharts data for speed (lower is better, let's plot "Speed Factor" or raw MS)
  const speedChartData = data.map(m => ({
    name: m.name,
    'Yanıt Süresi (ms)': m.speedMs,
  }));

  const accuracyChartData = data.map(m => ({
    name: m.name,
    'Başarı / Doğruluk Skoru (%)': m.accuracy,
  }));

  // Radar chart data to compare Flash vs Pro
  const radarData = [
    { subject: 'Hız', Flash: 95, Pro: 40, Imagen: 70 },
    { subject: 'Detay Analizi', Flash: 75, Pro: 98, Imagen: 85 },
    { subject: 'Işık & Renk', Flash: 80, Pro: 95, Imagen: 90 },
    { subject: 'Metin Sadakati', Flash: 70, Pro: 90, Imagen: 95 },
    { subject: 'Maliyet Verimi', Flash: 99, Pro: 50, Imagen: 80 },
  ];

  return (
    <div id="performance-analysis-panel" className="flex flex-col gap-5 bg-[#12141A] border border-[#2A2D35] p-4 rounded-md shadow-sm">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#2A2D35] pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <BarChart3 className="text-indigo-400" size={14} />
            Yapay Zeka Modelleri Performans Analiz Paneli
          </h3>
          <p className="text-[#888DA0] text-[11px] mt-0.5">
            Görsel analiz ve görsel üretimi aşamalarında kullanılan modellerin hız, doğruluk ve verimlilik karşılaştırması.
          </p>
        </div>
        
        {realMetrics && realMetrics.speedMs && (
          <div className="bg-indigo-950/20 border border-indigo-900 px-3 py-1.5 rounded flex items-center gap-2">
            <Zap className="text-indigo-400 h-4 w-4 animate-pulse" />
            <div>
              <div className="text-[8px] uppercase font-bold text-indigo-400 tracking-wider">Son Yapılan İşlem Hızı</div>
              <div className="text-xs font-semibold text-white">
                {realMetrics.speedMs} ms ({realMetrics.modelUsed})
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Speed & Accuracy Bar Chart */}
        <div className="bg-[#0F1116] border border-[#2A2D35] p-3 rounded h-[260px] flex flex-col">
          <h4 className="text-xs font-semibold text-slate-300 mb-2 flex items-center gap-2">
            <Zap size={13} className="text-amber-400" />
            Yanıt Süresi Karşılaştırması (ms) - <span className="text-[10px] text-[#888DA0]">Düşük olan daha hızlıdır</span>
          </h4>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={speedChartData} margin={{ top: 10, right: 10, left: -25, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#22252e" />
                <XAxis dataKey="name" stroke="#5c6170" fontSize={10} />
                <YAxis stroke="#5c6170" fontSize={10} unit=" ms" />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#12141a', borderColor: '#2a2d35', color: '#e0e0e0' }}
                  itemStyle={{ color: '#fbbf24' }}
                />
                <Bar dataKey="Yanıt Süresi (ms)" fill="#fbbf24" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Accuracy Comparison */}
        <div className="bg-[#0F1116] border border-[#2A2D35] p-3 rounded h-[260px] flex flex-col">
          <h4 className="text-xs font-semibold text-slate-300 mb-2 flex items-center gap-2">
            <ShieldCheck size={13} className="text-emerald-400" />
            Stil Replikasyonu & Doğruluk Skoru (%) - <span className="text-[10px] text-[#888DA0]">Yüksek olan daha başarılıdır</span>
          </h4>
          <div className="flex-1 min-h-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={accuracyChartData} margin={{ top: 10, right: 10, left: -25, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#22252e" />
                <XAxis dataKey="name" stroke="#5c6170" fontSize={10} />
                <YAxis stroke="#5c6170" fontSize={10} unit="%" domain={[0, 100]} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#12141a', borderColor: '#2a2d35', color: '#e0e0e0' }}
                  itemStyle={{ color: '#10b981' }}
                />
                <Bar dataKey="Başarı / Doğruluk Skoru (%)" fill="#10b981" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Radar Matrix Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        {/* Radar Chart (5 cols) */}
        <div className="lg:col-span-5 bg-[#0F1116] border border-[#2A2D35] p-3 rounded flex flex-col items-center h-[260px] justify-center">
          <h4 className="text-xs font-semibold text-slate-300 mb-1 self-start flex items-center gap-2">
            <Award size={13} className="text-indigo-400" />
            Karakteristik Yetenek Matrisi
          </h4>
          <div className="w-full h-full min-h-0 flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="65%" data={radarData}>
                <PolarGrid stroke="#22252e" />
                <PolarAngleAxis dataKey="subject" stroke="#888da0" fontSize={9} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} fontSize={7} stroke="#2a2d35" />
                <Radar name="Flash" dataKey="Flash" stroke="#38bdf8" fill="#38bdf8" fillOpacity={0.15} />
                <Radar name="Pro" dataKey="Pro" stroke="#818cf8" fill="#818cf8" fillOpacity={0.15} />
                <Radar name="Imagen" dataKey="Imagen" stroke="#10b981" fill="#10b981" fillOpacity={0.1} />
                <Legend wrapperStyle={{ fontSize: 9, marginTop: 5 }} />
                <Tooltip contentStyle={{ backgroundColor: '#12141a', borderColor: '#2a2d35', color: '#e0e0e0' }} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Detailed model description cards (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <h4 className="text-xs font-semibold text-slate-300 flex items-center gap-2">
            <Cpu size={13} className="text-slate-400" />
            Model Karşılaştırma Analizi ve Öneriler
          </h4>
          
          <div className="flex flex-col gap-2 max-h-[220px] overflow-y-auto pr-1">
            {data.map(model => (
              <div key={model.id} className="p-2.5 bg-[#0F1116]/80 border border-[#2A2D35] rounded hover:border-[#333742] transition">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-xs text-slate-200">{model.name}</span>
                    <span className={`text-[8px] font-bold px-1.5 py-0.2 rounded uppercase tracking-wider ${
                      model.id === 'gemini-3.5-flash' 
                        ? 'bg-sky-950/40 text-sky-400 border border-sky-800/30' 
                        : model.id === 'gemini-3.1-pro-preview'
                        ? 'bg-indigo-950/40 text-indigo-400 border border-indigo-800/30'
                        : 'bg-emerald-950/40 text-emerald-400 border border-emerald-800/30'
                    }`}>
                      {model.id === 'gemini-3.5-flash' ? 'Hızlı' : model.id === 'gemini-3.1-pro-preview' ? 'Muhakeme' : 'Üretim'}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5 text-amber-400 text-[10px]">
                    <Star size={10} fill="currentColor" />
                    <span className="font-semibold">{m_rating(model.accuracy)}</span>
                  </div>
                </div>
                <p className="text-[11px] text-[#888DA0] leading-snug mb-1.5">{model.description}</p>
                <div className="text-[10px] text-slate-300 bg-[#12141A] p-1.5 rounded border border-[#2A2D35]">
                  <span className="text-indigo-400 font-semibold">Öneri:</span> {model.suitability}
                </div>
                
                {/* Features chips */}
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {model.supportedFeatures.map((f, i) => (
                    <span key={i} className="text-[8px] font-medium px-1.5 py-0.2 bg-[#12141A] border border-[#2A2D35] text-slate-400 rounded">
                      {f}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Convert percentage accuracy to star rating string
function m_rating(acc: number) {
  if (acc >= 95) return "5.0 / 5.0 (Kusursuz)";
  if (acc >= 90) return "4.6 / 5.0 (Çok İyi)";
  if (acc >= 85) return "4.2 / 5.0 (İyi)";
  return "3.8 / 5.0 (Standart)";
}
