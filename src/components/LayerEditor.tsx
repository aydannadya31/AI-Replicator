import React, { useState, useEffect, useRef } from 'react';
import { Layer, LayerType, LayerFilterSettings } from '../types';
import { Plus, Trash2, Eye, EyeOff, ArrowUp, ArrowDown, Download, Layers, Sliders, Type, Image as ImageIcon, Paintbrush } from 'lucide-react';

interface LayerEditorProps {
  initialImage?: string; // base64 or URL
  onLayersChange?: (layers: Layer[]) => void;
  layers: Layer[];
  setLayers: React.Dispatch<React.SetStateAction<Layer[]>>;
}

const DEFAULT_FILTERS: LayerFilterSettings = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  blur: 0,
  grayscale: 0,
  hueRotate: 0,
};

export default function LayerEditor({ initialImage, onLayersChange, layers, setLayers }: LayerEditorProps) {
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Initialize with a default image layer if initialImage changes
  useEffect(() => {
    if (initialImage) {
      const imageLayerExists = layers.some(l => l.type === 'image' && l.content === initialImage);
      if (!imageLayerExists) {
        const newLayer: Layer = {
          id: 'base-img-' + Date.now(),
          name: 'Ana Görsel',
          type: 'image',
          visible: true,
          opacity: 1,
          content: initialImage,
          x: 0,
          y: 0,
          width: 500,
          height: 500,
          filter: { ...DEFAULT_FILTERS }
        };
        setLayers([newLayer, ...layers.filter(l => l.id !== 'default-bg')]);
        setSelectedLayerId(newLayer.id);
      }
    }
  }, [initialImage]);

  // Set up a default empty solid layer if none exist
  useEffect(() => {
    if (layers.length === 0) {
      setLayers([
        {
          id: 'default-bg',
          name: 'Arka Plan',
          type: 'solid',
          visible: true,
          opacity: 1,
          content: '#0f172a',
          x: 0,
          y: 0,
          width: 500,
          height: 500
        }
      ]);
    }
  }, []);

  // Sync back to parent
  useEffect(() => {
    if (onLayersChange) {
      onLayersChange(layers);
    }
    drawCanvas();
  }, [layers]);

  // Redraw canvas on change
  const drawCanvas = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Draw visible layers from bottom to top
    // (layers[0] is typically top or bottom? Let's make layers array represent top-to-bottom, so we draw in reverse order)
    const visibleLayers = [...layers].reverse().filter(l => l.visible);

    for (const layer of visibleLayers) {
      ctx.save();
      ctx.globalAlpha = layer.opacity;

      if (layer.type === 'solid') {
        ctx.fillStyle = layer.content;
        ctx.fillRect(layer.x, layer.y, layer.width, layer.height);
      } 
      else if (layer.type === 'image') {
        try {
          const img = await loadImage(layer.content);
          
          // Apply filters if any
          if (layer.filter) {
            const f = layer.filter;
            ctx.filter = `brightness(${f.brightness}%) contrast(${f.contrast}%) saturate(${f.saturation}%) blur(${f.blur}px) grayscale(${f.grayscale}%) hue-rotate(${f.hueRotate}deg)`;
          }

          ctx.drawImage(img, layer.x, layer.y, layer.width, layer.height);
        } catch (e) {
          console.error("Failed to draw image layer:", e);
        }
      } 
      else if (layer.type === 'text') {
        ctx.fillStyle = layer.color || '#ffffff';
        const fontSize = layer.fontSize || 30;
        ctx.font = `bold ${fontSize}px Inter, sans-serif`;
        ctx.textBaseline = 'top';
        ctx.fillText(layer.content, layer.x, layer.y);
      }
      else if (layer.type === 'filter') {
        // Overlay a color or filter adjustment onto the entire viewport
        if (layer.filter) {
          const f = layer.filter;
          // Apply a general canvas filter overlay
          ctx.filter = `brightness(${f.brightness}%) contrast(${f.contrast}%) saturate(${f.saturation}%) blur(${f.blur}px) grayscale(${f.grayscale}%) hue-rotate(${f.hueRotate}deg)`;
          
          // To draw the filter effect, copy current canvas, apply filter and draw
          const tempCanvas = document.createElement('canvas');
          tempCanvas.width = canvas.width;
          tempCanvas.height = canvas.height;
          const tempCtx = tempCanvas.getContext('2d');
          if (tempCtx) {
            // Draw previous layers onto temp canvas
            tempCtx.drawImage(canvas, 0, 0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(tempCanvas, 0, 0);
          }
        }
      }

      ctx.restore();
    }
  };

  // Helper to load image asynchronously
  const loadImage = (src: string): Promise<HTMLImageElement> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = (e) => reject(e);
      img.src = src;
    });
  };

  const handleAddTextLayer = () => {
    const textLayer: Layer = {
      id: 'text-' + Date.now(),
      name: 'Yazı Katmanı',
      type: 'text',
      visible: true,
      opacity: 1,
      content: 'Stil Replikasyonu',
      x: 50,
      y: 100,
      width: 300,
      height: 50,
      fontSize: 32,
      color: '#ffffff'
    };
    setLayers([textLayer, ...layers]);
    setSelectedLayerId(textLayer.id);
  };

  const handleAddFilterLayer = () => {
    const filterLayer: Layer = {
      id: 'filter-' + Date.now(),
      name: 'Efekt Katmanı',
      type: 'filter',
      visible: true,
      opacity: 1,
      content: 'Filter',
      x: 0,
      y: 0,
      width: 500,
      height: 500,
      filter: { ...DEFAULT_FILTERS }
    };
    setLayers([filterLayer, ...layers]);
    setSelectedLayerId(filterLayer.id);
  };

  const handleAddSolidLayer = () => {
    const solidLayer: Layer = {
      id: 'solid-' + Date.now(),
      name: 'Renk Dolgusu',
      type: 'solid',
      visible: true,
      opacity: 0.5,
      content: '#3b82f6',
      x: 0,
      y: 0,
      width: 500,
      height: 500
    };
    setLayers([solidLayer, ...layers]);
    setSelectedLayerId(solidLayer.id);
  };

  const handleDeleteLayer = (id: string) => {
    setLayers(layers.filter(l => l.id !== id));
    if (selectedLayerId === id) setSelectedLayerId(null);
  };

  const toggleVisibility = (id: string) => {
    setLayers(layers.map(l => l.id === id ? { ...l, visible: !l.visible } : l));
  };

  const updateOpacity = (id: string, opacity: number) => {
    setLayers(layers.map(l => l.id === id ? { ...l, opacity } : l));
  };

  const moveLayerUp = (index: number) => {
    if (index === 0) return; // Already on top
    const newLayers = [...layers];
    const temp = newLayers[index];
    newLayers[index] = newLayers[index - 1];
    newLayers[index - 1] = temp;
    setLayers(newLayers);
  };

  const moveLayerDown = (index: number) => {
    if (index === layers.length - 1) return; // Already at bottom
    const newLayers = [...layers];
    const temp = newLayers[index];
    newLayers[index] = newLayers[index + 1];
    newLayers[index + 1] = temp;
    setLayers(newLayers);
  };

  const handleUpdateLayerProperty = (id: string, prop: keyof Layer, value: any) => {
    setLayers(layers.map(l => l.id === id ? { ...l, [prop]: value } : l));
  };

  const handleUpdateFilterProperty = (id: string, filterProp: keyof LayerFilterSettings, value: number) => {
    setLayers(layers.map(l => {
      if (l.id === id && l.filter) {
        return {
          ...l,
          filter: {
            ...l.filter,
            [filterProp]: value
          }
        };
      }
      return l;
    }));
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'stil-replikasyonu-tasarim.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const selectedLayer = layers.find(l => l.id === selectedLayerId);

  return (
    <div id="layer-editor-panel" className="grid grid-cols-1 lg:grid-cols-12 gap-5 bg-[#12141A] border border-[#2A2D35] p-4 rounded-md shadow-sm">
      {/* Canvas view (7 columns) */}
      <div className="lg:col-span-7 flex flex-col items-center justify-center bg-[#0F1116] p-3 rounded border border-[#2A2D35] relative group">
        <div className="absolute top-3 left-3 z-10 bg-[#12141A]/90 backdrop-blur text-[10px] px-2 py-1 rounded border border-[#2A2D35] text-slate-300 flex items-center gap-1.5">
          <Layers size={11} className="text-emerald-400" />
          <span className="font-mono">CANVAS_VIEW: 500x500</span>
        </div>
        <div className="relative overflow-hidden w-[500px] h-[500px] max-w-full aspect-square flex items-center justify-center">
          <canvas
            id="workspace-layer-canvas"
            ref={canvasRef}
            width={500}
            height={500}
            className="rounded border border-[#2A2D35] w-full h-full object-contain bg-black/40"
          />
        </div>
        <div className="mt-3 flex gap-2 w-full max-w-[500px]">
          <button
            onClick={handleDownload}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white font-medium rounded text-xs transition"
          >
            <Download size={13} />
            Tasarlanmış Görseli İndir
          </button>
        </div>
      </div>

      {/* Layers controls (5 columns) */}
      <div className="lg:col-span-5 flex flex-col gap-4">
        <div className="bg-[#0F1116] border border-[#2A2D35] rounded p-3">
          <h4 className="text-[10px] font-bold text-[#5C6170] uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Plus size={13} className="text-emerald-400" />
            Yeni Katman Ekle
          </h4>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              onClick={handleAddTextLayer}
              className="flex flex-col items-center gap-1 p-2 bg-[#12141A] hover:bg-[#1A1D24] rounded text-slate-300 text-[11px] border border-[#2A2D35] transition"
            >
              <Type size={14} className="text-sky-400" />
              Yazı Katmanı
            </button>
            <button
              onClick={handleAddSolidLayer}
              className="flex flex-col items-center gap-1 p-2 bg-[#12141A] hover:bg-[#1A1D24] rounded text-slate-300 text-[11px] border border-[#2A2D35] transition"
            >
              <Paintbrush size={14} className="text-pink-400" />
              Renk Dolgusu
            </button>
            <button
              onClick={handleAddFilterLayer}
              className="flex flex-col items-center gap-1 p-2 bg-[#12141A] hover:bg-[#1A1D24] rounded text-slate-300 text-[11px] border border-[#2A2D35] transition"
            >
              <Sliders size={14} className="text-indigo-400" />
              Efekt Katmanı
            </button>
          </div>
        </div>

        {/* Layers Stack */}
        <div className="flex-1 flex flex-col min-h-[180px]">
          <h4 className="text-[10px] font-bold text-[#5C6170] uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
            <Layers size={13} className="text-emerald-400" />
            Katman Yönetimi
          </h4>
          <div className="flex-1 overflow-y-auto max-h-[220px] border border-[#2A2D35] bg-[#0F1116]/20 rounded p-1.5 flex flex-col gap-1">
            {layers.map((layer, index) => (
              <div
                key={layer.id}
                onClick={() => setSelectedLayerId(layer.id)}
                className={`flex items-center justify-between p-2 rounded text-xs cursor-pointer transition border ${
                  selectedLayerId === layer.id
                    ? 'bg-[#2A2D35] border-indigo-500/50 text-white'
                    : 'bg-[#0F1116]/60 border-[#2A2D35]/60 text-slate-300 hover:bg-[#1A1D24]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {layer.type === 'image' && <ImageIcon size={13} className="text-emerald-400 flex-shrink-0" />}
                  {layer.type === 'text' && <Type size={13} className="text-sky-400 flex-shrink-0" />}
                  {layer.type === 'solid' && <Paintbrush size={13} className="text-pink-400 flex-shrink-0" />}
                  {layer.type === 'filter' && <Sliders size={13} className="text-indigo-400 flex-shrink-0" />}
                  
                  <span className="truncate font-medium">{layer.name}</span>
                </div>

                <div className="flex items-center gap-1 flex-shrink-0" onClick={e => e.stopPropagation()}>
                  {/* Visibility */}
                  <button
                    onClick={() => toggleVisibility(layer.id)}
                    className="p-1 text-[#888DA0] hover:text-white rounded"
                    title={layer.visible ? "Gizle" : "Göster"}
                  >
                    {layer.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                  </button>

                  {/* Ordering */}
                  <button
                    onClick={() => moveLayerUp(index)}
                    disabled={index === 0}
                    className="p-0.5 text-[#888DA0] hover:text-white disabled:opacity-30 rounded"
                    title="Yukarı Taşı"
                  >
                    <ArrowUp size={12} />
                  </button>
                  <button
                    onClick={() => moveLayerDown(index)}
                    disabled={index === layers.length - 1}
                    className="p-0.5 text-[#888DA0] hover:text-white disabled:opacity-30 rounded"
                    title="Aşağı Taşı"
                  >
                    <ArrowDown size={12} />
                  </button>

                  {/* Delete */}
                  {layers.length > 1 && (
                    <button
                      onClick={() => handleDeleteLayer(layer.id)}
                      className="p-1 text-red-400 hover:text-red-300 hover:bg-red-950/20 rounded"
                      title="Sil"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Selected Layer Properties */}
        {selectedLayer ? (
          <div className="bg-[#0F1116] border border-[#2A2D35] rounded p-3 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-[#2A2D35] pb-1.5">
              <span className="text-[10px] font-bold text-[#5C6170] uppercase tracking-wider">Seçili Katman Ayarları</span>
              <span className="text-[9px] text-[#888DA0] font-mono bg-[#12141A] px-1.5 py-0.2 rounded border border-[#2A2D35]">
                {selectedLayer.type === 'image' && 'Görsel'}
                {selectedLayer.type === 'text' && 'Yazı'}
                {selectedLayer.type === 'solid' && 'Düz Renk'}
                {selectedLayer.type === 'filter' && 'Filtre'}
              </span>
            </div>

            {/* General Opacity */}
            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-[11px] text-[#888DA0]">
                <span>Katman Opaklığı</span>
                <span className="font-mono">{Math.round(selectedLayer.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={selectedLayer.opacity}
                onChange={(e) => updateOpacity(selectedLayer.id, parseFloat(e.target.value))}
                className="w-full accent-indigo-500 h-1 bg-[#1A1D24] rounded cursor-pointer"
              />
            </div>

            {/* Positioning for elements that can move */}
            {selectedLayer.type !== 'filter' && (
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-0.5">
                  <label className="text-[10px] text-[#5C6170]">X Pozisyonu (px)</label>
                  <input
                    type="number"
                    value={selectedLayer.x}
                    onChange={(e) => handleUpdateLayerProperty(selectedLayer.id, 'x', parseInt(e.target.value) || 0)}
                    className="bg-[#12141A] text-slate-200 border border-[#2A2D35] rounded px-2 py-0.5 text-xs focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  <label className="text-[10px] text-[#5C6170]">Y Pozisyonu (px)</label>
                  <input
                    type="number"
                    value={selectedLayer.y}
                    onChange={(e) => handleUpdateLayerProperty(selectedLayer.id, 'y', parseInt(e.target.value) || 0)}
                    className="bg-[#12141A] text-slate-200 border border-[#2A2D35] rounded px-2 py-0.5 text-xs focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}

            {/* Width and Height for resizeable elements */}
            {(selectedLayer.type === 'image' || selectedLayer.type === 'solid') && (
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-0.5">
                  <label className="text-[10px] text-[#5C6170]">Genişlik (px)</label>
                  <input
                    type="number"
                    value={selectedLayer.width}
                    onChange={(e) => handleUpdateLayerProperty(selectedLayer.id, 'width', parseInt(e.target.value) || 0)}
                    className="bg-[#12141A] text-slate-200 border border-[#2A2D35] rounded px-2 py-0.5 text-xs focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  <label className="text-[10px] text-[#5C6170]">Yükseklik (px)</label>
                  <input
                    type="number"
                    value={selectedLayer.height}
                    onChange={(e) => handleUpdateLayerProperty(selectedLayer.id, 'height', parseInt(e.target.value) || 0)}
                    className="bg-[#12141A] text-slate-200 border border-[#2A2D35] rounded px-2 py-0.5 text-xs focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}

            {/* Custom attributes for Text Layer */}
            {selectedLayer.type === 'text' && (
              <div className="flex flex-col gap-2">
                <div className="flex flex-col gap-0.5">
                  <label className="text-[10px] text-[#5C6170]">Yazı İçeriği</label>
                  <input
                    type="text"
                    value={selectedLayer.content}
                    onChange={(e) => handleUpdateLayerProperty(selectedLayer.id, 'content', e.target.value)}
                    className="bg-[#12141A] text-slate-200 border border-[#2A2D35] rounded px-2 py-1 text-xs focus:outline-none focus:border-indigo-500"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="flex flex-col gap-0.5">
                    <label className="text-[10px] text-[#5C6170]">Yazı Boyutu (px)</label>
                    <input
                      type="number"
                      value={selectedLayer.fontSize || 30}
                      onChange={(e) => handleUpdateLayerProperty(selectedLayer.id, 'fontSize', parseInt(e.target.value) || 12)}
                      className="bg-[#12141A] text-slate-200 border border-[#2A2D35] rounded px-2 py-0.5 text-xs focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <label className="text-[10px] text-[#5C6170]">Yazı Rengi</label>
                    <div className="flex gap-1 items-center">
                      <input
                        type="color"
                        value={selectedLayer.color || '#ffffff'}
                        onChange={(e) => handleUpdateLayerProperty(selectedLayer.id, 'color', e.target.value)}
                        className="bg-[#12141A] border border-[#2A2D35] h-7 w-8 rounded cursor-pointer p-0.5"
                      />
                      <input
                        type="text"
                        value={selectedLayer.color || '#ffffff'}
                        onChange={(e) => handleUpdateLayerProperty(selectedLayer.id, 'color', e.target.value)}
                        className="bg-[#12141A] text-slate-300 font-mono text-[11px] border border-[#2A2D35] rounded px-1.5 py-0.5 w-full"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Custom color picker for Solid Layer */}
            {selectedLayer.type === 'solid' && (
              <div className="flex flex-col gap-0.5">
                <label className="text-[10px] text-[#5C6170]">Dolgu Rengi</label>
                <div className="flex gap-1.5 items-center">
                  <input
                    type="color"
                    value={selectedLayer.content}
                    onChange={(e) => handleUpdateLayerProperty(selectedLayer.id, 'content', e.target.value)}
                    className="bg-[#12141A] border border-[#2A2D35] h-8 w-10 rounded cursor-pointer p-0.5"
                  />
                  <input
                    type="text"
                    value={selectedLayer.content}
                    onChange={(e) => handleUpdateLayerProperty(selectedLayer.id, 'content', e.target.value)}
                    className="bg-[#12141A] text-slate-200 font-mono text-xs border border-[#2A2D35] rounded px-2 py-1 w-full focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}

            {/* Image & Filter Adjustments (Sliders) */}
            {(selectedLayer.type === 'image' || selectedLayer.type === 'filter') && selectedLayer.filter && (
              <div className="flex flex-col gap-2 max-h-[180px] overflow-y-auto pr-1">
                <div className="text-[10px] font-bold text-[#5C6170] uppercase tracking-wider mb-1">Efekt Ayarları</div>
                
                {/* Brightness */}
                <div className="flex flex-col gap-0.5">
                  <div className="flex justify-between text-[11px] text-[#888DA0]">
                    <span>Parlaklık</span>
                    <span>{selectedLayer.filter.brightness}%</span>
                  </div>
                  <input
                    type="range" min="0" max="200" value={selectedLayer.filter.brightness}
                    onChange={(e) => handleUpdateFilterProperty(selectedLayer.id, 'brightness', parseInt(e.target.value))}
                    className="w-full accent-indigo-500 h-1 bg-[#12141A]"
                  />
                </div>

                {/* Contrast */}
                <div className="flex flex-col gap-0.5">
                  <div className="flex justify-between text-[11px] text-[#888DA0]">
                    <span>Kontrast</span>
                    <span>{selectedLayer.filter.contrast}%</span>
                  </div>
                  <input
                    type="range" min="0" max="200" value={selectedLayer.filter.contrast}
                    onChange={(e) => handleUpdateFilterProperty(selectedLayer.id, 'contrast', parseInt(e.target.value))}
                    className="w-full accent-indigo-500 h-1 bg-[#12141A]"
                  />
                </div>

                {/* Saturation */}
                <div className="flex flex-col gap-0.5">
                  <div className="flex justify-between text-[11px] text-[#888DA0]">
                    <span>Doygunluk</span>
                    <span>{selectedLayer.filter.saturation}%</span>
                  </div>
                  <input
                    type="range" min="0" max="200" value={selectedLayer.filter.saturation}
                    onChange={(e) => handleUpdateFilterProperty(selectedLayer.id, 'saturation', parseInt(e.target.value))}
                    className="w-full accent-indigo-500 h-1 bg-[#12141A]"
                  />
                </div>

                {/* Blur */}
                <div className="flex flex-col gap-0.5">
                  <div className="flex justify-between text-[11px] text-[#888DA0]">
                    <span>Bulanıklık</span>
                    <span>{selectedLayer.filter.blur}px</span>
                  </div>
                  <input
                    type="range" min="0" max="20" value={selectedLayer.filter.blur}
                    onChange={(e) => handleUpdateFilterProperty(selectedLayer.id, 'blur', parseInt(e.target.value))}
                    className="w-full accent-indigo-500 h-1 bg-[#12141A]"
                  />
                </div>

                {/* Grayscale */}
                <div className="flex flex-col gap-0.5">
                  <div className="flex justify-between text-[11px] text-[#888DA0]">
                    <span>Siyah Beyaz</span>
                    <span>{selectedLayer.filter.grayscale}%</span>
                  </div>
                  <input
                    type="range" min="0" max="100" value={selectedLayer.filter.grayscale}
                    onChange={(e) => handleUpdateFilterProperty(selectedLayer.id, 'grayscale', parseInt(e.target.value))}
                    className="w-full accent-indigo-500 h-1 bg-[#12141A]"
                  />
                </div>

                {/* Hue Rotate */}
                <div className="flex flex-col gap-0.5">
                  <div className="flex justify-between text-[11px] text-[#888DA0]">
                    <span>Renk Tonu Dönüşü</span>
                    <span>{selectedLayer.filter.hueRotate}°</span>
                  </div>
                  <input
                    type="range" min="0" max="360" value={selectedLayer.filter.hueRotate}
                    onChange={(e) => handleUpdateFilterProperty(selectedLayer.id, 'hueRotate', parseInt(e.target.value))}
                    className="w-full accent-indigo-500 h-1 bg-[#12141A]"
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-[#0F1116]/40 border border-[#2A2D35] rounded p-4 text-center text-[#888DA0] text-xs flex items-center justify-center min-h-[100px]">
            Düzenlemek ve ayarlarını görmek için listeden bir katmana tıklayın.
          </div>
        )}
      </div>
    </div>
  );
}
