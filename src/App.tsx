import React, { useState, useEffect, useRef } from 'react';
import { User } from 'firebase/auth';
import { 
  initAuth, 
  googleSignIn, 
  logout, 
  getOrCreateFolder, 
  uploadArchiveToDrive 
} from './lib/googleDrive';
import { ArchiveItem, Layer, ModelType } from './types';
import LayerEditor from './components/LayerEditor';
import PerformancePanel from './components/PerformancePanel';
import ArchivePanel from './components/ArchivePanel';
import PromptPreviewer from './components/PromptPreviewer';
import { 
  Sparkles, 
  Layers, 
  Folder, 
  BarChart3, 
  Cloud, 
  LogOut, 
  Upload, 
  ArrowRight, 
  Play, 
  Tag, 
  Bookmark, 
  Plus, 
  Loader2, 
  User as UserIcon, 
  FileImage, 
  Eye, 
  Grid,
  Info,
  CheckCircle,
  HelpCircle,
  ExternalLink
} from 'lucide-react';

export default function App() {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [driveFolderId, setDriveFolderId] = useState<string | null>(null);

  // App UI Navigation
  const [activeTab, setActiveTab] = useState<'workshop' | 'layers' | 'performance' | 'archive'>('workshop');

  // Input images state
  const [analyzedImage, setAnalyzedImage] = useState<string | null>(null);
  const [referenceImage, setReferenceImage] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<ModelType>('gemini-2.0-flash');

  // Analysis result
  const [loadingAnalysis, setLoadingAnalysis] = useState<boolean>(false);
  const [analysisResult, setAnalysisResult] = useState<string>('');
  const [editablePrompt, setEditablePrompt] = useState<string>('');

  // Generation result
  const [loadingGeneration, setLoadingGeneration] = useState<boolean>(false);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [isDemoGeneration, setIsDemoGeneration] = useState<boolean>(false);
  const [demoNote, setDemoNote] = useState<string>('');
  const [imageGenModel, setImageGenModel] = useState<string>('flux');

  // Layer Editor State
  const [layers, setLayers] = useState<Layer[]>([]);

  // Performance metrics tracking
  const [performanceMetrics, setPerformanceMetrics] = useState<{
    speedMs?: number;
    tokensUsed?: number;
    modelUsed?: string;
  } | undefined>(undefined);

  // Archive modal states
  const [archiveModalOpen, setArchiveModalOpen] = useState<boolean>(false);
  const [archiveTitle, setArchiveTitle] = useState<string>('');
  const [archiveCategory, setArchiveCategory] = useState<string>('Stil Replikasyonu');
  const [archiveTags, setArchiveTags] = useState<string>('ai, style, transfer');
  const [isArchiving, setIsArchiving] = useState<boolean>(false);
  const [refreshArchiveTrigger, setRefreshArchiveTrigger] = useState<number>(0);

  // 4-Step Wizard states
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [loadingReshape, setLoadingReshape] = useState<boolean>(false);
  const [reshapedPrompt, setReshapedPrompt] = useState<string>('');
  const [reshapeAnalysis, setReshapeAnalysis] = useState<string>('');

  // Drag and drop states
  const [isDraggingAnalyze, setIsDraggingAnalyze] = useState<boolean>(false);
  const [isDraggingReference, setIsDraggingReference] = useState<boolean>(false);

  // Refs for hidden inputs
  const analyzeInputRef = useRef<HTMLInputElement | null>(null);
  const referenceInputRef = useRef<HTMLInputElement | null>(null);

  // 1. Initialize Auth on load
  useEffect(() => {
    initAuth(
      (currentUser, token) => {
        setUser(currentUser);
        setAccessToken(token);
        setNeedsAuth(false);
      },
      () => {
        setNeedsAuth(true);
      }
    );
  }, []);

  // 2. Fetch Drive folder ID when access token changes
  useEffect(() => {
    const fetchFolder = async () => {
      if (accessToken) {
        try {
          const folderId = await getOrCreateFolder(accessToken);
          setDriveFolderId(folderId);
        } catch (err) {
          console.error("Error getting/creating drive folder:", err);
        }
      }
    };
    fetchFolder();
  }, [accessToken]);

  // Handle Google Sign-In
  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setAccessToken(result.accessToken);
        setUser(result.user);
        setNeedsAuth(false);
      }
    } catch (err: any) {
      console.error('Google Sign-In failed:', err);
      let friendlyMessage = err?.message || 'Giriş işlemi sırasında beklenmeyen bir hata oluştu.';
      if (friendlyMessage.includes('popup-closed-by-user') || friendlyMessage.includes('cancelled-by-user')) {
        friendlyMessage = 'Giriş penceresi kapatıldı. Lütfen tekrar deneyin veya "Giriş Yapmadan Demo Modu ile Başla" seçeneğini kullanın.';
      }
      setAuthError(friendlyMessage);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    const confirmed = window.confirm("Oturumu kapatmak istediğinize emin misiniz?");
    if (!confirmed) return;
    await logout();
    setUser(null);
    setAccessToken(null);
    setNeedsAuth(true);
    setDriveFolderId(null);
  };

  // Convert File to base64 helper
  const handleFileChange = (file: File, type: 'analyze' | 'reference') => {
    if (!file.type.startsWith('image/')) {
      alert("Lütfen geçerli bir görsel dosyası yükleyin.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const base64Str = e.target?.result as string;
      if (type === 'analyze') {
        setAnalyzedImage(base64Str);
      } else {
        setReferenceImage(base64Str);
      }
    };
    reader.readAsDataURL(file);
  };

  // Safe JSON parsing helper to prevent unexpected token '<' (HTML) errors
  const safeParseJSON = async (response: Response): Promise<any> => {
    const contentType = response.headers.get('content-type');
    if (!contentType || !contentType.includes('application/json')) {
      const text = await response.text();
      throw new Error(`Sunucu geçersiz formatta (HTML/Düz Metin) yanıt verdi. İlk 100 karakter: ${text.substring(0, 100)}`);
    }
    return await response.json();
  };

  // Drag and Drop handlers
  const onDragOver = (e: React.DragEvent, type: 'analyze' | 'reference') => {
    e.preventDefault();
    if (type === 'analyze') setIsDraggingAnalyze(true);
    else setIsDraggingReference(true);
  };

  const onDragLeave = (type: 'analyze' | 'reference') => {
    if (type === 'analyze') setIsDraggingAnalyze(false);
    else setIsDraggingReference(false);
  };

  const onDrop = (e: React.DragEvent, type: 'analyze' | 'reference') => {
    e.preventDefault();
    if (type === 'analyze') setIsDraggingAnalyze(false);
    else setIsDraggingReference(false);

    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFileChange(file, type);
    }
  };

  // 3. Style Analysis Handler
  const handleAnalyzeStyle = async () => {
    if (!analyzedImage) {
      alert("Lütfen önce analiz edilecek bir görsel yükleyin.");
      return;
    }

    setLoadingAnalysis(true);
    setAnalysisResult('');
    setEditablePrompt('');
    try {
      const response = await fetch('/api/gemini/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          analyzedImage,
          referenceImage: referenceImage || undefined,
          model: selectedModel
        })
      });

      if (!response.ok) {
        let errMsg = 'Analiz başarısız oldu.';
        try {
          const contentType = response.headers.get('content-type');
          if (contentType && contentType.includes('application/json')) {
            const errData = await response.json();
            errMsg = errData.error || errMsg;
          } else {
            const textText = await response.text();
            errMsg = textText.substring(0, 120) || errMsg;
          }
        } catch (e) {
          errMsg = `Sunucu hatası (Durum kodu: ${response.status})`;
        }
        throw new Error(errMsg);
      }

      const data = await safeParseJSON(response);
      setAnalysisResult(data.analysis || '');
      setEditablePrompt(data.generatedPrompt || '');
      setCurrentStep(2); // Advance to step 2 automatically
      
      // Save performance metrics
      if (data.performance) {
        setPerformanceMetrics({
          speedMs: data.performance.speedMs,
          tokensUsed: data.performance.tokensUsed,
          modelUsed: data.performance.modelUsed
        });
      }
    } catch (err: any) {
      console.error(err);
      alert("Hata: " + err.message);
    } finally {
      setLoadingAnalysis(false);
    }
  };

  // 4. Image Generation Handler
  const handleGenerateImage = async (promptToUse?: string) => {
    const finalPrompt = promptToUse || reshapedPrompt || editablePrompt;
    if (!finalPrompt) {
      alert("Lütfen görsel oluşturulabilmesi için geçerli bir prompt girin.");
      return;
    }

    setLoadingGeneration(true);
    setGeneratedImage(null);
    setIsDemoGeneration(false);
    setDemoNote('');
    try {
      const response = await fetch('/api/gemini/generate-image', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          prompt: finalPrompt,
          model: imageGenModel
        })
      });

      if (!response.ok) {
        let errMsg = 'Görsel oluşturma başarısız oldu.';
        try {
          const contentType = response.headers.get('content-type');
          if (contentType && contentType.includes('application/json')) {
            const errData = await response.json();
            errMsg = errData.error || errMsg;
          } else {
            const textText = await response.text();
            errMsg = textText.substring(0, 120) || errMsg;
          }
        } catch (e) {
          errMsg = `Sunucu hatası (Durum kodu: ${response.status})`;
        }
        throw new Error(errMsg);
      }

      const data = await safeParseJSON(response);
      setGeneratedImage(data.imageUrl);
      setIsDemoGeneration(data.isDemo);
      if (data.note) {
        setDemoNote(data.note);
      } else if (data.demoNote) {
        setDemoNote(data.demoNote);
      }

      if (data.performance) {
        setPerformanceMetrics({
          speedMs: data.performance.speedMs,
          tokensUsed: data.performance.tokensUsed,
          modelUsed: data.performance.modelUsed
        });
      }

      // Automatically populate initial layer editor
      // We also switch tab to Layers automatically to let users edit!
      setActiveTab('layers');
    } catch (err: any) {
      console.error(err);
      alert("Hata: " + err.message);
    } finally {
      setLoadingGeneration(false);
    }
  };

  // 5. Archiving to Google Drive & Local Storage Fallback Handler
  const handleArchive = async () => {
    if (!archiveTitle) {
      alert("Lütfen arşiv için bir başlık girin.");
      return;
    }

    setIsArchiving(true);
    try {
      // Create Archive Item JSON
      const archiveItem: ArchiveItem = {
        title: archiveTitle,
        analyzedImage: analyzedImage || '',
        referenceImage: referenceImage || undefined,
        prompt: editablePrompt,
        reshapedPrompt: reshapedPrompt || undefined,
        reshapeAnalysis: reshapeAnalysis || undefined,
        currentStep: currentStep,
        generatedImage: generatedImage || '',
        category: archiveCategory,
        tags: archiveTags.split(',').map(t => t.trim()).filter(Boolean),
        layers: layers,
        createdAt: new Date().toISOString(),
        modelUsed: selectedModel
      };

      const isDemoMode = !accessToken || !driveFolderId;

      if (isDemoMode) {
        // Fallback to localStorage in demo mode
        const localArchivesJson = localStorage.getItem('chimera_local_archives');
        const localArchives = localArchivesJson ? JSON.parse(localArchivesJson) : [];
        const newItem = {
          ...archiveItem,
          id: `local_${Date.now()}`
        };
        localArchives.unshift(newItem);
        localStorage.setItem('chimera_local_archives', JSON.stringify(localArchives));
        
        alert("Tasarımınız tarayıcı yerel belleğine başarıyla arşivlendi (Demo Modu)!");
        setArchiveModalOpen(false);
        setArchiveTitle('');
        setRefreshArchiveTrigger(prev => prev + 1);
        return;
      }

      const filename = `archive_${Date.now()}.json`;
      await uploadArchiveToDrive(accessToken, driveFolderId, filename, archiveItem);

      alert("Tasarımınız Google Drive hesabınıza başarıyla arşivlendi!");
      setArchiveModalOpen(false);
      setArchiveTitle('');
      
      // Trigger refresh on archive panel
      setRefreshArchiveTrigger(prev => prev + 1);
    } catch (err: any) {
      console.error("Archive error:", err);
      alert("Arşivleme başarısız oldu: " + err.message);
    } finally {
      setIsArchiving(false);
    }
  };

  // 5.5. Character Reshaping Handler
  const handleReshapeCharacter = async () => {
    if (!referenceImage) {
      alert("Lütfen önce 2. referans görseli (karakter referansı) yükleyin.");
      return;
    }
    if (!editablePrompt) {
      alert("Yeniden şekillendirme için bir temel prompt gereklidir (Aşama 2'de üretilen prompt).");
      return;
    }

    setLoadingReshape(true);
    setReshapeAnalysis('');
    setReshapedPrompt('');
    try {
      const response = await fetch('/api/gemini/reshape', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          referenceImage,
          prompt: editablePrompt,
          model: selectedModel
        })
      });

      if (!response.ok) {
        let errMsg = 'Yeniden şekillendirme başarısız oldu.';
        try {
          const contentType = response.headers.get('content-type');
          if (contentType && contentType.includes('application/json')) {
            const errData = await response.json();
            errMsg = errData.error || errMsg;
          } else {
            const textText = await response.text();
            errMsg = textText.substring(0, 120) || errMsg;
          }
        } catch (e) {
          errMsg = `Sunucu hatası (Durum kodu: ${response.status})`;
        }
        throw new Error(errMsg);
      }

      const data = await safeParseJSON(response);
      setReshapeAnalysis(data.analysis || '');
      setReshapedPrompt(data.reshapedPrompt || '');
      
      // Save performance metrics
      if (data.performance) {
        setPerformanceMetrics({
          speedMs: data.performance.speedMs,
          tokensUsed: data.performance.tokensUsed,
          modelUsed: data.performance.modelUsed
        });
      }

      // Advance to Step 4
      setCurrentStep(4);
    } catch (err: any) {
      console.error(err);
      alert("Hata: " + err.message);
    } finally {
      setLoadingReshape(false);
    }
  };

  // 6. Restore Archive Handler from Archive panel
  const handleRestoreArchive = (archive: ArchiveItem) => {
    const confirmRestore = window.confirm(`'${archive.title}' arşiv kaydını geri yüklemek istiyor musunuz? Geçerli çalışma alanınızdaki veriler güncellenecektir.`);
    if (!confirmRestore) return;

    if (archive.analyzedImage) setAnalyzedImage(archive.analyzedImage);
    if (archive.referenceImage) setReferenceImage(archive.referenceImage);
    if (archive.prompt) {
      setEditablePrompt(archive.prompt);
    }
    if (archive.reshapedPrompt) {
      setReshapedPrompt(archive.reshapedPrompt);
    } else {
      setReshapedPrompt('');
    }
    if (archive.reshapeAnalysis) {
      setReshapeAnalysis(archive.reshapeAnalysis);
    } else {
      setReshapeAnalysis('');
    }
    if (archive.currentStep) {
      setCurrentStep(archive.currentStep);
    } else {
      setCurrentStep(archive.generatedImage ? 4 : 2);
    }
    if (archive.generatedImage) {
      setGeneratedImage(archive.generatedImage);
    }
    if (archive.layers && archive.layers.length > 0) {
      setLayers(archive.layers);
    }
    if (archive.modelUsed) {
      setSelectedModel(archive.modelUsed);
    }

    alert("Arşiv başarıyla çalışma alanına geri yüklendi!");
    setActiveTab('workshop');
  };

  return (
    <div className="min-h-screen bg-[#0A0B0E] text-[#E0E0E0] flex flex-col font-sans select-none selection:bg-indigo-500/30">
      {/* Top Header Navigation */}
      <header className="h-14 border-b border-[#2A2D35] flex items-center justify-between px-4 bg-[#12141A] sticky top-0 z-40">
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-indigo-600 rounded flex items-center justify-center">
              <Sparkles className="text-white h-4 w-4 animate-pulse" />
            </div>
            <span className="font-bold tracking-tight text-base text-white">CHIMERA <span className="text-indigo-400">AI</span></span>
          </div>
          
          {/* Nav Tabs */}
          <nav className="flex bg-[#1A1D24] p-0.5 rounded border border-[#2A2D35] text-[11px] font-medium">
            <button
              onClick={() => setActiveTab('workshop')}
              className={`px-3 py-1 rounded transition ${
                activeTab === 'workshop' 
                  ? 'bg-[#2A2D35] text-white shadow-sm' 
                  : 'text-[#888DA0] hover:text-white'
              }`}
            >
              Atölye
            </button>
            <button
              onClick={() => setActiveTab('layers')}
              className={`px-3 py-1 rounded transition ${
                activeTab === 'layers' 
                  ? 'bg-[#2A2D35] text-white shadow-sm' 
                  : 'text-[#888DA0] hover:text-white'
              }`}
            >
              Katmanlar
            </button>
            <button
              onClick={() => setActiveTab('performance')}
              className={`px-3 py-1 rounded transition ${
                activeTab === 'performance' 
                  ? 'bg-[#2A2D35] text-white shadow-sm' 
                  : 'text-[#888DA0] hover:text-white'
              }`}
            >
              Performans
            </button>
            <button
              onClick={() => setActiveTab('archive')}
              className={`px-3 py-1 rounded transition ${
                activeTab === 'archive' 
                  ? 'bg-[#2A2D35] text-white shadow-sm' 
                  : 'text-[#888DA0] hover:text-white'
              }`}
            >
              Drive Arşivi
            </button>
          </nav>
        </div>

        {/* Auth / User Section */}
        <div className="flex items-center gap-4">
          {!user ? (
            <button
              onClick={handleLogin}
              disabled={isLoggingIn}
              className="flex items-center gap-2 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded shadow transition disabled:opacity-50"
            >
              {isLoggingIn ? (
                <Loader2 className="animate-spin h-3.5 w-3.5" />
              ) : (
                <Cloud className="h-3.5 w-3.5" />
              )}
              Google Bağlantısı
            </button>
          ) : (
            <div className="flex items-center gap-3 bg-[#1A1D24] border border-[#2A2D35] px-2.5 py-1 rounded">
              {user.photoURL ? (
                <img src={user.photoURL} alt={user.displayName || ""} className="h-5 w-5 rounded-full border border-[#333742]" referrerPolicy="no-referrer" />
              ) : (
                <div className="h-5 w-5 rounded-full bg-slate-800 flex items-center justify-center border border-slate-700">
                  <UserIcon size={10} className="text-slate-400" />
                </div>
              )}
              <div className="hidden md:block text-left">
                <div className="text-[10px] font-semibold text-white leading-none">{user.displayName}</div>
                <div className="text-[8px] text-[#888DA0] font-mono mt-0.5">{user.email}</div>
              </div>
              <button
                onClick={handleLogout}
                className="p-0.5 text-[#888DA0] hover:text-red-400 transition"
                title="Çıkış Yap"
              >
                <LogOut size={12} />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 flex flex-col gap-4">
        {needsAuth ? (
          /* Landing/Login Screen */
          <div className="flex-1 flex flex-col items-center justify-center text-center py-16 px-4 max-w-xl mx-auto">
            <div className="h-14 w-14 rounded bg-indigo-600 flex items-center justify-center shadow-lg mb-6">
              <Sparkles className="text-white h-7 w-7 animate-pulse" />
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">AI Stil Replikasyon Stüdyosu</h2>
            <p className="text-[#888DA0] text-xs mt-3 leading-relaxed">
              Yapay zeka modellerimiz ile görsellerinizi analiz edin, referans stiller kullanarak özel replikasyon formülleri oluşturun ve katmanlı tasarımlar yapın. Tüm çalışmalarınızı Google Drive bulut arşivinizde eş zamanlı olarak saklayın.
            </p>
            
            <div className="mt-6 flex flex-col gap-3 w-full">
              <button
                onClick={handleLogin}
                disabled={isLoggingIn}
                className="w-full flex items-center justify-center gap-2.5 px-5 py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs rounded transition shadow"
              >
                {isLoggingIn ? (
                  <Loader2 className="animate-spin h-4 w-4" />
                ) : (
                  <Cloud className="h-4 w-4" />
                )}
                Google Hesabımı Bağla ve Başla
              </button>

              <button
                onClick={() => {
                  setUser({
                    displayName: 'Ziyaretçi Sanatçı',
                    email: 'visitor@chimera.local',
                    photoURL: null
                  } as unknown as User);
                  setNeedsAuth(false);
                }}
                className="w-full flex items-center justify-center gap-2.5 px-5 py-3 bg-[#1A1D24] hover:bg-[#20242D] text-slate-300 border border-[#2A2D35] font-bold text-xs rounded transition shadow"
              >
                <Sparkles className="h-4 w-4 text-indigo-400" />
                Demo Modu ile Başla (Giriş Yapmadan)
              </button>
              
              {authError && (
                <div className="mt-1 p-3 bg-red-950/20 border border-red-900/40 rounded text-red-300 text-xs text-left flex flex-col gap-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-red-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping"></span>
                    Giriş Başarısız Oldu
                  </div>
                  <p className="text-[11px] leading-relaxed text-red-300/80">
                    {authError.includes('popup-closed-by-user') || authError.includes('popup-blocked') ? (
                      <>
                        Giriş penceresi kapatıldı veya tarayıcınız tarafından engellendi. Tarayıcınızın pop-up engelleyicisini devre dışı bırakın veya bu uygulamayı <strong>Yeni Sekmede</strong> açarak doğrudan çalıştırın.
                      </>
                    ) : (
                      authError
                    )}
                  </p>
                  <a 
                    href={window.location.href} 
                    target="_blank" 
                    rel="noreferrer"
                    className="mt-1 self-start inline-flex items-center gap-1.5 px-2.5 py-1 bg-red-900/30 hover:bg-red-900/50 border border-red-800/40 text-red-200 rounded text-[10px] font-bold transition"
                  >
                    <ExternalLink size={10} />
                    Uygulamayı Yeni Sekmede Aç
                  </a>
                </div>
              )}

              <span className="text-[9px] text-[#5C6170]">
                Giriş yapıldığında çalışmalara Google Drive erişimi (`drive.file` kapsamı) verilecektir.
              </span>
            </div>
          </div>
        ) : (
          /* Main Workspace Dashboard */
          <>
            {/* Tab Views */}
            {activeTab === 'workshop' && (
              <div className="flex flex-col gap-5">
                {/* Step Wizard Header */}
                <div className="bg-[#12141A] border border-[#2A2D35] p-4 rounded-md shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-sm font-bold text-white flex items-center gap-2">
                        <Sparkles className="text-indigo-400 h-4 w-4" />
                        Stil Transfer & Karakter Yeniden Şekillendirme
                      </h2>
                      <p className="text-[#888DA0] text-[11px] mt-0.5">
                        Görsellerinizin sanatsal stilini çıkarın, ardından karakterlerinizi bu yeni stile göre yeniden şekillendirin.
                      </p>
                    </div>
                    
                    {/* Model Selection */}
                    <div className="flex items-center gap-2 bg-[#0F1116] border border-[#2A2D35] p-1.5 rounded-md self-start sm:self-auto">
                      <span className="text-[9px] font-bold text-[#5C6170] uppercase px-1.5">Model</span>
                      <select
                        value={selectedModel}
                        onChange={(e) => setSelectedModel(e.target.value as ModelType)}
                        className="bg-[#12141A] border border-[#2A2D35] text-slate-200 text-[10px] rounded px-2 py-0.5 focus:outline-none focus:border-indigo-500 cursor-pointer font-semibold"
                      >
                        <option value="gemini-2.0-flash">✨ Gemini 2.0 Flash (Hızlı & Ücretsiz)</option>
                        <option value="gemini-2.5-flash">🔥 Gemini 2.5 Flash (Yeni Nesil & Ücretsiz)</option>
                        <option value="gemini-2.5-pro">⚡ Gemini 2.5 Pro (En Gelişmiş & Ücretsiz)</option>
                      </select>
                    </div>
                  </div>

                  {/* Visual Steps Indicator */}
                  <div className="grid grid-cols-4 gap-2 mt-5 relative">
                    {[
                      { step: 1, label: '1. Görsel', desc: 'Konu & Düzen' },
                      { step: 2, label: '2. Analiz', desc: 'Prompt Üretimi' },
                      { step: 3, label: '3. Referans', desc: 'Karakter Ekleme' },
                      { step: 4, label: '4. Şekillendirme', desc: 'Görsel Üretimi' }
                    ].map((s) => {
                      const isActive = currentStep === s.step;
                      const isCompleted = currentStep > s.step;
                      return (
                        <button
                          key={s.step}
                          onClick={() => {
                            // Only allow clicking steps that have been reached/completed
                            if (s.step <= currentStep || (s.step === 2 && analyzedImage && analysisResult) || (s.step === 3 && editablePrompt) || (s.step === 4 && reshapedPrompt)) {
                              setCurrentStep(s.step);
                            }
                          }}
                          disabled={s.step > currentStep && !(s.step === 2 && analyzedImage && analysisResult) && !(s.step === 3 && editablePrompt) && !(s.step === 4 && reshapedPrompt)}
                          className={`flex flex-col items-center justify-center p-2 rounded-md border text-center transition ${
                            isActive 
                              ? 'border-indigo-500 bg-indigo-950/10 text-white' 
                              : isCompleted 
                              ? 'border-[#2A2D35] bg-[#1A1D24] text-emerald-400 hover:bg-[#20242D]' 
                              : 'border-[#1E2026] bg-[#0F1116] text-[#5C6170] cursor-not-allowed'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${
                              isActive 
                                ? 'bg-indigo-600 text-white' 
                                : isCompleted 
                                ? 'bg-emerald-500 text-[#0F1116]' 
                                : 'bg-[#1E2026] text-[#5C6170]'
                            }`}>
                              {isCompleted ? '✓' : s.step}
                            </span>
                            <span className="text-[10px] font-bold tracking-tight hidden sm:inline">{s.label}</span>
                          </div>
                          <span className="text-[8px] font-medium text-[#888DA0] mt-0.5 hidden md:block">{s.desc}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Active Step Content */}
                {currentStep === 1 && (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
                    {/* Upload 1st Image */}
                    <div className="md:col-span-7 bg-[#12141A] border border-[#2A2D35] p-5 rounded-md flex flex-col justify-between">
                      <div>
                        <h3 className="text-xs font-bold text-slate-200 mb-1 flex items-center gap-2">
                          <FileImage size={14} className="text-emerald-400" />
                          Aşama 1: Konu ve Düzen Görseli Yükle
                        </h3>
                        <p className="text-[#888DA0] text-[11px] mb-4">
                          Replikasyon veya stil kopyalama işlemi için kompozisyon, düzen ve ana konu referansı alacağımız görseli yükleyin.
                        </p>

                        <div
                          onDragOver={(e) => onDragOver(e, 'analyze')}
                          onDragLeave={() => onDragLeave('analyze')}
                          onDrop={(e) => onDrop(e, 'analyze')}
                          onClick={() => analyzeInputRef.current?.click()}
                          className={`border border-dashed rounded-md p-4 text-center cursor-pointer transition flex flex-col items-center justify-center h-64 ${
                            isDraggingAnalyze 
                              ? 'border-emerald-500 bg-emerald-950/20' 
                              : analyzedImage 
                              ? 'border-[#333742] bg-[#0F1116] hover:bg-[#1A1D24]' 
                              : 'border-[#2A2D35] hover:border-[#333742] bg-[#0F1116]/40 hover:bg-[#0F1116]'
                          }`}
                        >
                          <input
                            type="file"
                            ref={analyzeInputRef}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleFileChange(file, 'analyze');
                            }}
                            className="hidden"
                            accept="image/*"
                          />
                          {analyzedImage ? (
                            <div className="relative w-full h-full flex items-center justify-center p-2">
                              <img 
                                src={analyzedImage} 
                                alt="Analyzed preview" 
                                className="max-h-full max-w-full rounded object-contain shadow-lg"
                                referrerPolicy="no-referrer"
                              />
                              <div className="absolute bottom-2.5 right-2.5 bg-black/85 px-2.5 py-1 text-[9px] text-emerald-400 font-bold rounded border border-emerald-900/30">
                                Değiştirmek İçin Tıklayın
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center gap-2.5 text-[#5C6170] p-6">
                              <div className="w-12 h-12 rounded-full bg-[#1A1D24] flex items-center justify-center border border-[#2A2D35] mb-1">
                                <Upload size={20} className="text-[#888DA0]" />
                              </div>
                              <span className="text-xs font-semibold text-slate-300">Konu Görselini Sürükleyin veya Tıklayın</span>
                              <span className="text-[10px] text-[#5C6170]">PNG, JPG, WEBP formatları desteklenir</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-5 pt-4 border-t border-[#1F2229] flex justify-end gap-3">
                        <button
                          onClick={handleAnalyzeStyle}
                          disabled={loadingAnalysis || !analyzedImage}
                          className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold rounded transition shadow-md"
                        >
                          {loadingAnalysis ? (
                            <>
                              <Loader2 className="animate-spin h-3.5 w-3.5" />
                              <span>Görsel Analiz Ediliyor...</span>
                            </>
                          ) : (
                            <>
                              <span>Analiz Et ve İlerle</span>
                              <ArrowRight size={13} />
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="md:col-span-5 bg-[#12141A] border border-[#2A2D35] p-5 rounded-md flex flex-col justify-between">
                      <div>
                        <h4 className="text-[10px] font-bold text-[#5C6170] uppercase tracking-wider mb-2.5">Aşama Rehberi</h4>
                        <div className="flex flex-col gap-4 text-xs text-slate-300 leading-relaxed">
                          <p>
                            Bu aşamada seçeceğiniz görsel, yeni oluşturulacak tasarımın ana iskeletini ve kompozisyonunu belirleyecektir.
                          </p>
                          <div className="p-3 bg-[#0F1116] border border-[#2A2D35] rounded text-[11px] text-[#888DA0] flex flex-col gap-2">
                            <span className="font-semibold text-slate-300">Öneriler:</span>
                            <ul className="list-disc list-inside space-y-1">
                              <li>Nesnelerin yerleşiminin belirgin olduğu yüksek kaliteli görseller tercih edin.</li>
                              <li>Duruş ve kadraj özellikleri net olan taslaklar çok daha verimli sonuç verir.</li>
                            </ul>
                          </div>
                        </div>
                      </div>
                      <div className="text-[10px] text-[#5C6170] italic">Chimera AI • Aşama 1/4</div>
                    </div>
                  </div>
                )}

                {currentStep === 2 && (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
                    <div className="md:col-span-7 bg-[#12141A] border border-[#2A2D35] p-5 rounded-md flex flex-col justify-between">
                      <div className="flex flex-col gap-4">
                        <div>
                          <h3 className="text-xs font-bold text-slate-200 mb-1 flex items-center gap-2">
                            <Sparkles size={14} className="text-sky-400" />
                            Aşama 2: Stil ve Prompt Analizi Sonucu
                          </h3>
                          <p className="text-[#888DA0] text-[11px]">
                            Yapay zeka görselinizi başarıyla analiz etti ve kopyalanabilir sanatsal prompt formülünü oluşturdu.
                          </p>
                        </div>

                        {/* Analysis Guide markdown-like display */}
                        {analysisResult && (
                          <div className="flex flex-col gap-1.5">
                            <label className="text-[10px] uppercase tracking-wider font-bold text-[#5C6170]">Analiz Raporu & Stil Kılavuzu</label>
                            <div className="bg-[#0F1116] border border-[#2A2D35] p-3 rounded text-xs text-slate-300 leading-relaxed max-h-[140px] overflow-y-auto whitespace-pre-wrap font-mono">
                              {analysisResult}
                            </div>
                          </div>
                        )}

                        {/* Prompt Editor */}
                        <div className="flex flex-col gap-1.5">
                          <div className="flex justify-between items-center">
                            <label className="text-[10px] uppercase tracking-wider font-bold text-[#5C6170]">Oluşturulan Stil Promptu (İngilizce)</label>
                            <span className="text-[8px] font-bold font-mono bg-[#0F1116] px-1.5 py-0.5 rounded text-indigo-400">DÜZENLENEBİLİR</span>
                          </div>
                          <textarea
                            value={editablePrompt}
                            onChange={(e) => setEditablePrompt(e.target.value)}
                            placeholder="Görsel stilini tanımlayan prompt..."
                            className="w-full h-24 bg-[#0F1116] text-slate-200 border border-[#2A2D35] rounded p-3 text-xs focus:outline-none focus:border-indigo-500 transition font-mono leading-relaxed resize-none"
                          />
                        </div>

                        {/* Prompt Preview & Weight Adjuster */}
                        <PromptPreviewer 
                          prompt={editablePrompt} 
                          onChange={setEditablePrompt} 
                          label="Aşama 2: Stil ve Görsel Ağırlık Ayarlayıcı" 
                        />
                      </div>

                      <div className="mt-5 pt-4 border-t border-[#1F2229] flex justify-between gap-3">
                        <button
                          onClick={() => setCurrentStep(1)}
                          className="px-3 py-2 border border-[#2A2D35] hover:bg-[#1A1D24] text-[#888DA0] hover:text-white text-xs font-semibold rounded transition"
                        >
                          Geri Dön
                        </button>
                        
                        <button
                          onClick={() => setCurrentStep(3)}
                          disabled={!editablePrompt}
                          className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-bold rounded transition shadow-md"
                        >
                          <span>Referans Karakter Ekle</span>
                          <ArrowRight size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="md:col-span-5 bg-[#12141A] border border-[#2A2D35] p-5 rounded-md flex flex-col justify-between">
                      <div>
                        <h4 className="text-[10px] font-bold text-[#5C6170] uppercase tracking-wider mb-2.5">Aşama Rehberi</h4>
                        <div className="flex flex-col gap-3 text-xs text-slate-300 leading-relaxed">
                          <p>
                            Oluşturulan İngilizce prompt, ilk görselin temasını, sanatsal üslubunu, aydınlatmasını ve kompozisyonunu model diliyle formüle eder.
                          </p>
                          <p className="text-[#888DA0] text-[11px]">
                            Eğer projenizde korunmasını istediğiniz özel bir insan yüzü veya karakter yoksa, doğrudan bu aşamada veya son aşamada görsel üretebilirsiniz. Karakterinizi korumak için <strong>"Referans Karakter Ekle"</strong> butonuna tıklayın.
                          </p>
                        </div>
                      </div>
                      <div className="text-[10px] text-[#5C6170] italic">Chimera AI • Aşama 2/4</div>
                    </div>
                  </div>
                )}

                {currentStep === 3 && (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
                    <div className="md:col-span-7 bg-[#12141A] border border-[#2A2D35] p-5 rounded-md flex flex-col justify-between">
                      <div>
                        <h3 className="text-xs font-bold text-slate-200 mb-1 flex items-center gap-2">
                          <Sparkles size={14} className="text-sky-400" />
                          Aşama 3: İkinci Referans Görsel (Karakter & Kişi)
                        </h3>
                        <p className="text-[#888DA0] text-[11px] mb-4">
                          Görseldeki kişinin kimliğini (saç, göz, yüz yapısı, yaş vb.) koruyarak, onu Aşama 2'de üretilen prompt konseptine göre yeniden şekillendirmek (reshape) için referans portresini yükleyin.
                        </p>

                        <div
                          onDragOver={(e) => onDragOver(e, 'reference')}
                          onDragLeave={() => onDragLeave('reference')}
                          onDrop={(e) => onDrop(e, 'reference')}
                          onClick={() => referenceInputRef.current?.click()}
                          className={`border border-dashed rounded-md p-4 text-center cursor-pointer transition flex flex-col items-center justify-center h-64 ${
                            isDraggingReference 
                              ? 'border-sky-500 bg-sky-950/20' 
                              : referenceImage 
                              ? 'border-[#333742] bg-[#0F1116] hover:bg-[#1A1D24]' 
                              : 'border-[#2A2D35] hover:border-[#333742] bg-[#0F1116]/40 hover:bg-[#0F1116]'
                          }`}
                        >
                          <input
                            type="file"
                            ref={referenceInputRef}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleFileChange(file, 'reference');
                            }}
                            className="hidden"
                            accept="image/*"
                          />
                          {referenceImage ? (
                            <div className="relative w-full h-full flex items-center justify-center p-2">
                              <img 
                                src={referenceImage} 
                                alt="Reference preview" 
                                className="max-h-full max-w-full rounded object-contain shadow-lg"
                                referrerPolicy="no-referrer"
                              />
                              <div className="absolute bottom-2.5 right-2.5 bg-black/85 px-2.5 py-1 text-[9px] text-sky-400 font-bold rounded border border-sky-900/30">
                                Değiştirmek İçin Tıklayın
                              </div>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center gap-2.5 text-[#5C6170] p-6">
                              <div className="w-12 h-12 rounded-full bg-[#1A1D24] flex items-center justify-center border border-[#2A2D35] mb-1">
                                <Upload size={20} className="text-[#888DA0]" />
                              </div>
                              <span className="text-xs font-semibold text-slate-300">Karakter / Kişi Görselini Sürükleyin veya Tıklayın</span>
                              <span className="text-[10px] text-[#5C6170]">Yüzün net göründüğü bir portre görseli tercih edilir</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-5 pt-4 border-t border-[#1F2229] flex justify-between gap-3">
                        <button
                          onClick={() => setCurrentStep(2)}
                          className="px-3 py-2 border border-[#2A2D35] hover:bg-[#1A1D24] text-[#888DA0] hover:text-white text-xs font-semibold rounded transition"
                        >
                          Geri Dön
                        </button>

                        <div className="flex gap-2">
                          {/* Skip/Direct Generate button */}
                          <button
                            onClick={() => {
                              setReshapedPrompt(editablePrompt);
                              setReshapeAnalysis('Yeniden şekillendirme pas geçildi. Doğrudan Aşama 2 promptu kullanılıyor.');
                              setCurrentStep(4);
                            }}
                            className="px-3 py-2.5 bg-[#2A2D35] hover:bg-[#333742] hover:text-white text-[#888DA0] text-xs font-semibold rounded border border-[#333742] transition"
                          >
                            Karaktersiz İlerle
                          </button>

                          <button
                            onClick={handleReshapeCharacter}
                            disabled={loadingReshape || !referenceImage}
                            className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-bold rounded transition shadow-md"
                          >
                            {loadingReshape ? (
                              <>
                                <Loader2 className="animate-spin h-3.5 w-3.5" />
                                <span>Karakter Entegre Ediliyor...</span>
                              </>
                            ) : (
                              <>
                                <span>Karakteri Yeniden Şekillendir</span>
                                <ArrowRight size={13} />
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="md:col-span-5 bg-[#12141A] border border-[#2A2D35] p-5 rounded-md flex flex-col justify-between">
                      <div>
                        <h4 className="text-[10px] font-bold text-[#5C6170] uppercase tracking-wider mb-2.5">Aşama Rehberi</h4>
                        <div className="flex flex-col gap-4 text-xs text-slate-300 leading-relaxed">
                          <p>
                            Bu aşamada yükleyeceğiniz referans görseldeki kişinin yüzü ve kimliği yapay zeka tarafından taranarak, Aşama 2'de çıkarılan stil promptuyla birleştirilecektir.
                          </p>
                          <div className="p-3 bg-[#0F1116] border border-[#2A2D35] rounded text-[11px] text-[#888DA0] flex flex-col gap-2">
                            <span className="font-semibold text-slate-300">Özellik:</span>
                            <p>
                              Oluşturulacak yeni görseldeki kişi, referans görseldeki kişinin ta kendisi olacaktır; ancak duruşu ve kıyafetleri Aşama 1'in kompozisyonuna uyum sağlayacak şekilde yeniden kurgulanacaktır.
                            </p>
                          </div>
                        </div>
                      </div>
                      <div className="text-[10px] text-[#5C6170] italic">Chimera AI • Aşama 3/4</div>
                    </div>
                  </div>
                )}

                {currentStep === 4 && (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
                    <div className="md:col-span-7 bg-[#12141A] border border-[#2A2D35] p-5 rounded-md flex flex-col justify-between">
                      <div className="flex flex-col gap-4">
                        <div>
                          <h3 className="text-xs font-bold text-slate-200 mb-1 flex items-center gap-2">
                            <CheckCircle size={14} className="text-emerald-400" />
                            Aşama 4: Yeniden Şekillendirilmiş Prompt & Görsel Üretimi
                          </h3>
                          <p className="text-[#888DA0] text-[11px]">
                            Seçtiğiniz karakter başarıyla yeni stilde ve kompozisyonda konumlandırılacak şekilde entegre edildi.
                          </p>
                        </div>

                        {/* Integration report */}
                        {reshapeAnalysis && (
                          <div className="flex flex-col gap-1.5">
                            <label className="text-[10px] uppercase tracking-wider font-bold text-[#5C6170]">Karakter Uyum Raporu</label>
                            <div className="bg-[#0F1116] border border-[#2A2D35] p-3 rounded text-xs text-slate-300 leading-relaxed max-h-[120px] overflow-y-auto whitespace-pre-wrap font-mono">
                              {reshapeAnalysis}
                            </div>
                          </div>
                        )}

                        {/* Reshaped Prompt Textarea */}
                        <div className="flex flex-col gap-1.5">
                          <div className="flex justify-between items-center">
                            <label className="text-[10px] uppercase tracking-wider font-bold text-[#5C6170]">Yeniden Şekillendirilmiş Nihai Prompt</label>
                            <span className="text-[8px] font-bold font-mono bg-[#0F1116] px-1.5 py-0.5 rounded text-indigo-400">DÜZENLENEBİLİR</span>
                          </div>
                          <textarea
                            value={reshapedPrompt || editablePrompt}
                            onChange={(e) => setReshapedPrompt(e.target.value)}
                            placeholder="Yeniden şekillendirilmiş prompt..."
                            className="w-full h-24 bg-[#0F1116] text-slate-200 border border-[#2A2D35] rounded p-3 text-xs focus:outline-none focus:border-indigo-500 transition font-mono leading-relaxed resize-none"
                          />
                        </div>

                        {/* Görsel Üretim Motoru Seçimi */}
                        <div className="flex flex-col gap-2 p-3 bg-[#1A1D24] border border-[#2A2D35] rounded-md">
                          <div className="flex justify-between items-center">
                            <label className="text-[10px] uppercase tracking-wider font-bold text-[#888DA0] flex items-center gap-1.5">
                              <Sparkles size={11} className="text-indigo-400" />
                              Görsel Üretim Motoru (Ücretsiz Alternatifler)
                            </label>
                            <span className="text-[8.5px] font-bold px-1.5 py-0.5 bg-emerald-950/20 border border-emerald-900/30 text-emerald-400 rounded-sm">SINIRSIZ & AKTİF</span>
                          </div>
                          
                          <select
                            value={imageGenModel}
                            onChange={(e) => setImageGenModel(e.target.value)}
                            className="w-full bg-[#0F1116] border border-[#2A2D35] text-slate-200 text-xs rounded p-2 focus:outline-none focus:border-indigo-500 cursor-pointer font-semibold"
                          >
                            <option value="flux">⚡ Flux (Hızlı & Ultra Kaliteli Genel Stil)</option>
                            <option value="flux-realism">📸 Flux Realism (Fotoğrafçı & Gerçekçi Portreler)</option>
                            <option value="flux-anime">🎨 Flux Anime (İllüstrasyon, Sanat & Çizgi Karakter)</option>
                            <option value="flux-3d">🎮 Flux 3D (CGI, Oyun Tasarımı & 3 Boyutlu Render)</option>
                            <option value="turbo">🚀 SDXL Turbo (Işık Hızında Sanatsal Replikasyon)</option>
                            <option value="flux-schnell">💨 Flux Schnell (Hızlı, Hafif & Verimli)</option>
                            <option value="flux-2-dev">🌟 Flux 2 Dev (Yeni Nesil Flux Önizleme)</option>
                            <option value="klein">🎯 Klein (4B Parametre, Hızlı & Modern)</option>
                            <option value="dirtberry">🌿 Dirtberry (Gerçekçi & Doğal Görseller)</option>
                            <option value="dirtberry-pro">💎 Dirtberry Pro (Yüksek Kalite Gerçekçilik)</option>
                            <option value="imagen-4">🖼️ Imagen 4 (Google'ın En Yeni Görsel Motoru)</option>
                          </select>
                          <p className="text-[10px] text-[#5C6170] leading-relaxed">
                            {imageGenModel === 'flux' && "Flux, karmaşık sahneleri, yazıları ve detayları en yüksek doğrulukla üreten ödüllü genel amaçlı bir motordur."}
                            {imageGenModel === 'flux-realism' && "Flux Realism, cilt dokusu, göz yansımaları ve stüdyo aydınlatması gibi fotoğraf özelliklerinde uzmanlaşmıştır."}
                            {imageGenModel === 'flux-anime' && "Flux Anime, çizgi roman, anime, dijital illüstrasyon ve sanatsal fırça darbelerinde benzersiz bir performans sergiler."}
                            {imageGenModel === 'flux-3d' && "Flux 3D, CGI animasyon, Unreal Engine tarzı oyun sahneleri ve karmaşık 3 boyutlu materyal derinliği sağlar."}
                            {imageGenModel === 'turbo' && "SDXL Turbo, saniyeler içinde stil transferi üreten ve yaratıcı hız gerektiren projelere uygun ultra hızlı bir motordur."}
                            {imageGenModel === 'flux-schnell' && "Flux Schnell, orijinal Flux'un hızlandırılmış sürümüdür; daha hızlı üretim, daha düşük kaynak tüketimi sunar."}
                            {imageGenModel === 'flux-2-dev' && "Flux 2 Dev, Flux'un bir sonraki nesil önizleme sürümüdür; gelişmiş kompozisyon ve stil anlayışı sunar."}
                            {imageGenModel === 'klein' && "Klein, yalnızca 4 milyar parametreyle hızlı ve modern görseller üreten verimli bir görsel motorudur."}
                            {imageGenModel === 'dirtberry' && "Dirtberry, doğal ve gerçekçi görseller konusunda uzmanlaşmış, hızlı üretim yapan bir modeldir."}
                            {imageGenModel === 'dirtberry-pro' && "Dirtberry Pro, yüksek kaliteli gerçekçilik, piksel sanatı ve karmaşık sahneler için geliştirilmiş premium modeldir."}
                            {imageGenModel === 'imagen-4' && "Imagen 4, Google'ın en yeni görsel üretim motorudur; fotogerçekçi çıktılar ve üstün metin anlayışı sunar."}
                          </p>
                        </div>

                        {/* Prompt Preview & Weight Adjuster */}
                        <PromptPreviewer 
                          prompt={reshapedPrompt || editablePrompt} 
                          onChange={(newVal) => setReshapedPrompt(newVal)} 
                          label="Aşama 4: Nihai Stil & Karakter Ağırlık Ayarlayıcı" 
                        />

                        {/* Action buttons */}
                        <div className="flex flex-col sm:flex-row gap-2 mt-2">
                          <button
                            onClick={() => handleGenerateImage(reshapedPrompt || editablePrompt)}
                            disabled={loadingGeneration}
                            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded transition disabled:opacity-50"
                          >
                            {loadingGeneration ? (
                              <>
                                <Loader2 className="animate-spin h-4 w-4" />
                                <span>Yapay Zeka Görsel Üretiyor...</span>
                              </>
                            ) : (
                              <>
                                <Play size={12} fill="currentColor" />
                                <span>Görseli Oluştur ({imageGenModel.toUpperCase()})</span>
                              </>
                            )}
                          </button>

                          {generatedImage && (
                            <button
                              onClick={() => setArchiveModalOpen(true)}
                              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-[#1A1D24] hover:bg-[#20242D] border border-[#2A2D35] text-slate-200 text-xs font-bold rounded transition"
                            >
                              <Cloud size={13} className="text-indigo-400" />
                              Drive Arşivine Kaydet
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-5 pt-4 border-t border-[#1F2229] flex justify-between gap-3">
                        <button
                          onClick={() => setCurrentStep(3)}
                          className="px-3 py-2 border border-[#2A2D35] hover:bg-[#1A1D24] text-[#888DA0] hover:text-white text-xs font-semibold rounded transition"
                        >
                          Geri Dön
                        </button>

                        <button
                          onClick={() => {
                            // Reset all and start over
                            setAnalyzedImage(null);
                            setReferenceImage(null);
                            setAnalysisResult('');
                            setEditablePrompt('');
                            setReshapedPrompt('');
                            setReshapeAnalysis('');
                            setGeneratedImage(null);
                            setCurrentStep(1);
                          }}
                          className="px-3 py-2 border border-red-900/30 bg-red-950/10 hover:bg-red-950/20 text-red-400 text-xs font-semibold rounded transition"
                        >
                          Sıfırla & Baştan Başla
                        </button>
                      </div>
                    </div>

                    <div className="md:col-span-5 bg-[#12141A] border border-[#2A2D35] p-5 rounded-md flex flex-col justify-between">
                      <div>
                        <h4 className="text-[10px] font-bold text-[#5C6170] uppercase tracking-wider mb-2.5">Oluşturulan Çıktı Görseli</h4>
                        
                        {generatedImage ? (
                          <div className="flex flex-col gap-3">
                            <div className="aspect-square w-full bg-[#0F1116] border border-[#2A2D35] rounded overflow-hidden relative group">
                              <img 
                                src={generatedImage} 
                                alt="Generated output" 
                                className="w-full h-full object-contain"
                                referrerPolicy="no-referrer"
                              />
                            </div>

                            {demoNote && (
                              <div className="bg-amber-950/20 border border-amber-900/50 rounded p-2.5 text-amber-300 text-[10px] leading-relaxed">
                                {demoNote}
                              </div>
                            )}

                            <button
                              onClick={() => setActiveTab('layers')}
                              className="w-full text-[11px] font-bold text-indigo-400 hover:text-indigo-300 flex items-center justify-center gap-1.5 bg-[#1A1D24] border border-[#2A2D35] py-2 rounded transition"
                            >
                              <Layers size={12} />
                              Katmanlarda Düzenle
                            </button>
                          </div>
                        ) : (
                          <div className="aspect-square w-full bg-[#0F1116]/60 border border-[#2A2D35] rounded border-dashed flex flex-col items-center justify-center p-6 text-center text-[#5C6170]">
                            <div className="w-10 h-10 rounded-full bg-[#1A1D24]/80 flex items-center justify-center mb-2">
                              <Play size={16} className="text-[#888DA0]" />
                            </div>
                            <span className="text-xs font-semibold text-slate-400">Henüz Görsel Üretilmedi</span>
                            <span className="text-[10px] max-w-[180px] mt-1 leading-normal">
                              Nihai promptu düzenleyip "Görseli Oluştur" butonuna basarak transfer işlemini başlatın.
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="text-[10px] text-[#5C6170] italic mt-4">Chimera AI • Aşama 4/4</div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Layer Editor Tab */}
            {activeTab === 'layers' && (
              <LayerEditor 
                initialImage={generatedImage || undefined}
                layers={layers}
                setLayers={setLayers}
              />
            )}

            {/* Performance tab */}
            {activeTab === 'performance' && (
              <PerformancePanel realMetrics={performanceMetrics} />
            )}

            {/* Archive tab */}
            {activeTab === 'archive' && (
              <ArchivePanel 
                accessToken={accessToken || ''} 
                folderId={driveFolderId || ''}
                onRestoreArchive={handleRestoreArchive}
                refreshTrigger={refreshArchiveTrigger}
              />
            )}
          </>
        )}
      </main>

      {/* Save Archive Modal Dialog */}
      {archiveModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#12141A] border border-[#2A2D35] rounded-md w-full max-w-md shadow-2xl p-5 flex flex-col gap-4 animate-in fade-in zoom-in duration-150">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#5C6170] flex items-center gap-2">
                <Cloud className="text-indigo-400" />
                {(!accessToken || !driveFolderId) ? "Yerel Arşive Kaydet" : "Google Drive Arşivine Kaydet"}
              </h3>
              <p className="text-xs text-[#888DA0] mt-1">
                {(!accessToken || !driveFolderId) 
                  ? "Tasarımınız tarayıcınızın yerel belleğine (Demo Modu) .json formatında aktarılacaktır."
                  : "Tasarımınız Google Drive hesabınızdaki özel klasörünüze .json formatında aktarılacaktır."}
              </p>
            </div>

            {/* Form Fields */}
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-[#5C6170]">Arşiv Başlığı</label>
                <input
                  type="text"
                  placeholder="Örn: Yağlı Boya Stil Transferi #1"
                  value={archiveTitle}
                  onChange={(e) => setArchiveTitle(e.target.value)}
                  className="bg-[#0F1116] text-[#E0E0E0] border border-[#2A2D35] rounded px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-[#5C6170]">Kategori</label>
                <select
                  value={archiveCategory}
                  onChange={(e) => setArchiveCategory(e.target.value)}
                  className="bg-[#0F1116] text-[#E0E0E0] border border-[#2A2D35] rounded px-3 py-2 text-xs focus:outline-none focus:border-indigo-500 cursor-pointer"
                >
                  <option value="Stil Replikasyonu">Stil Replikasyonu</option>
                  <option value="Karışık Kompozisyon">Karışık Kompozisyon</option>
                  <option value="Fırça & Yağlı Boya">Fırça & Yağlı Boya</option>
                  <option value="Fotogerçekçi Çekim">Fotogerçekçi Çekim</option>
                  <option value="Dijital Çizim / 3D">Dijital Çizim / 3D</option>
                  <option value="Özel Tasarım">Özel Tasarım</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[10px] uppercase font-bold text-[#5C6170]">Etiketler (Virgülle ayırın)</label>
                <input
                  type="text"
                  placeholder="ai, style, oilpainting, fantasy"
                  value={archiveTags}
                  onChange={(e) => setArchiveTags(e.target.value)}
                  className="bg-[#0F1116] text-[#E0E0E0] border border-[#2A2D35] rounded px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => setArchiveModalOpen(false)}
                className="flex-1 px-3 py-2 bg-[#2A2D35] hover:bg-[#333742] text-slate-300 text-xs font-semibold rounded transition"
              >
                İptal Et
              </button>
              <button
                onClick={handleArchive}
                disabled={isArchiving}
                className="flex-1 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-xs font-bold rounded transition flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                {isArchiving ? (
                  <>
                    <Loader2 className="animate-spin h-3.5 w-3.5" />
                    <span>Kaydediliyor...</span>
                  </>
                ) : (
                  <>
                    <span>Arşivle</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer Status Bar with High Density Theme Details */}
      <footer className="h-7 bg-[#12141A] border-t border-[#2A2D35] flex items-center px-4 justify-between text-[9px] font-mono tracking-tighter text-[#888DA0] mt-auto">
        <div className="flex gap-4">
          <span className="flex items-center gap-1 text-emerald-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
            SYSTEM READY
          </span>
          <span className="hidden sm:inline">CUDA_CORE: ACTIVE</span>
          <span className="hidden md:inline">MODEL_ACTIVE: {selectedModel.toUpperCase()}</span>
          <span>DRIVE_ENDPOINT: {driveFolderId ? `/AI_STYLE_REPLICATION/` : `OFFLINE_MODE`}</span>
        </div>
        <div className="flex gap-4">
          <span className="hidden sm:inline">ENCODING: FP16</span>
          <span className="hidden sm:inline">SAMPLES: 50/50</span>
          <span className={`animate-pulse ${driveFolderId ? 'text-green-400' : 'text-amber-400'}`}>
            ● {driveFolderId ? 'LIVE SYNC ACTIVE' : 'LOCAL SAVING'}
          </span>
        </div>
      </footer>
    </div>
  );
}
