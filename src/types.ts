export type ModelType = 'gemini-3.5-flash' | 'gemini-3.1-pro-preview' | 'gemini-3.1-flash-lite-image' | 'gemini-3.1-flash-image';

export interface ModelPerformance {
  id: ModelType;
  name: string;
  speedMs: number;
  accuracy: number; // percentage, e.g. 95
  tokensUsed: number;
  description: string;
  suitability: string;
  supportedFeatures: string[];
}

export type LayerType = 'image' | 'text' | 'filter' | 'solid';

export interface LayerFilterSettings {
  brightness: number; // 0 to 200 (100 default)
  contrast: number; // 0 to 200 (100 default)
  saturation: number; // 0 to 200 (100 default)
  blur: number; // 0 to 20 px
  grayscale: number; // 0 to 100
  hueRotate: number; // 0 to 360
}

export interface Layer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  opacity: number; // 0 to 1
  content: string; // Base64 image, text string, color hex
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize?: number;
  color?: string;
  filter?: LayerFilterSettings;
}

export interface ArchiveItem {
  id?: string; // Drive file ID
  title: string;
  analyzedImage: string; // Base64 or placeholder
  referenceImage?: string; // Base64 or placeholder
  prompt: string;
  reshapedPrompt?: string;
  reshapeAnalysis?: string;
  currentStep?: number;
  generatedImage: string; // Base64 or placeholder
  category: string;
  tags: string[];
  layers: Layer[];
  createdAt: string;
  modelUsed: ModelType;
}
