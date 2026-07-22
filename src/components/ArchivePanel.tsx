import React, { useState, useEffect } from 'react';
import { ArchiveItem } from '../types';
import { listArchivesFromDrive, downloadArchiveFromDrive, deleteArchiveFromDrive } from '../lib/googleDrive';
import { Search, Tag, Folder, Calendar, RefreshCw, Trash2, Eye, ExternalLink, Loader2, AlertCircle, Sparkles } from 'lucide-react';

interface ArchivePanelProps {
  accessToken: string;
  folderId: string;
  onRestoreArchive: (archive: ArchiveItem) => void;
  refreshTrigger: number;
}

export default function ArchivePanel({ accessToken, folderId, onRestoreArchive, refreshTrigger }: ArchivePanelProps) {
  const [archives, setArchives] = useState<ArchiveItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Hepsi');
  const [selectedTag, setSelectedTag] = useState<string>('Hepsi');

  // Load list of archives from Drive or Local Storage fallback
  const loadArchives = async () => {
    if (!accessToken || !folderId) {
      // Demo / Local storage mode fallback
      setLoading(true);
      setError(null);
      try {
        const localArchivesJson = localStorage.getItem('chimera_local_archives');
        if (localArchivesJson) {
          const parsed = JSON.parse(localArchivesJson);
          setArchives(parsed);
        } else {
          setArchives([]);
        }
      } catch (err: any) {
        console.error("Error loading local archives:", err);
        setError("Yerel arşiv kayıtları yüklenirken bir hata oluştu: " + err.message);
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    setError(null);
    try {
      // 1. List JSON files inside folder
      const files = await listArchivesFromDrive(accessToken, folderId);
      
      // 2. Fetch content for each file to populate UI with full details
      const fetchedItems: ArchiveItem[] = [];
      
      // We can parallelize the download of archives to speed it up!
      const downloadPromises = files.map(async (file: any) => {
        try {
          const content = await downloadArchiveFromDrive(accessToken, file.id);
          return {
            ...content,
            id: file.id, // Store file ID for restoring/deleting
          } as ArchiveItem;
        } catch (downloadErr) {
          console.error(`Failed to download archive file ${file.name}:`, downloadErr);
          return null;
        }
      });

      const results = await Promise.all(downloadPromises);
      for (const item of results) {
        if (item) fetchedItems.push(item);
      }

      setArchives(fetchedItems);
    } catch (err: any) {
      console.error("Error loading archives from Drive:", err);
      setError("Google Drive arşiv kayıtları yüklenirken bir hata oluştu: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadArchives();
  }, [accessToken, folderId, refreshTrigger]);

  const handleDelete = async (id: string, title: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Avoid triggering restore on click
    const isDemoMode = !accessToken || !folderId;
    const confirmed = window.confirm(
      isDemoMode 
        ? `'${title}' adlı arşivi tarayıcınızın yerel belleğinden kalıcı olarak silmek istediğinize emin misiniz?` 
        : `'${title}' adlı arşivi kalıcı olarak Google Drive hesabınızdan silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`
    );
    if (!confirmed) return;

    try {
      setLoading(true);
      if (isDemoMode) {
        // Delete from local storage
        const localArchivesJson = localStorage.getItem('chimera_local_archives');
        if (localArchivesJson) {
          const parsed = JSON.parse(localArchivesJson);
          const filtered = parsed.filter((a: any) => a.id !== id);
          localStorage.setItem('chimera_local_archives', JSON.stringify(filtered));
          setArchives(filtered);
        }
        alert("Arşiv başarıyla silindi.");
        return;
      }

      await deleteArchiveFromDrive(accessToken, id);
      setArchives(archives.filter(a => a.id !== id));
      alert("Arşiv başarıyla silindi.");
    } catch (err: any) {
      alert("Arşiv silinemedi: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  // Extract all categories and tags for filter dropdowns
  const categories = ['Hepsi', ...Array.from(new Set(archives.map(a => a.category).filter(Boolean)))];
  const tags = ['Hepsi', ...Array.from(new Set(archives.flatMap(a => a.tags || []).filter(Boolean)))];

  // Filter archives based on criteria
  const filteredArchives = archives.filter(archive => {
    const matchesSearch = 
      archive.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      archive.prompt.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (archive.tags && archive.tags.some(t => t.toLowerCase().includes(searchTerm.toLowerCase())));
      
    const matchesCategory = selectedCategory === 'Hepsi' || archive.category === selectedCategory;
    const matchesTag = selectedTag === 'Hepsi' || (archive.tags && archive.tags.includes(selectedTag));

    return matchesSearch && matchesCategory && matchesTag;
  });

  return (
    <div id="google-drive-archives-panel" className="bg-[#12141A] border border-[#2A2D35] p-4 rounded-md shadow-sm flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#2A2D35] pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <Folder className="text-amber-400" size={14} />
            Google Drive Bulut Arşivi
          </h3>
          <p className="text-[#888DA0] text-[11px] mt-0.5">
            Kayıtlarınız doğrudan Google Drive hesabınızdaki <span className="text-emerald-400 font-semibold font-mono text-[10px]">AI Style Replication Studio</span> klasöründe güvenle barındırılır.
          </p>
        </div>
        
        <button
          onClick={loadArchives}
          disabled={loading}
          className="self-start sm:self-auto flex items-center gap-1.5 px-2.5 py-1.5 bg-[#2A2D35] hover:bg-[#333742] active:bg-[#1A1D24] text-slate-200 text-xs font-semibold rounded border border-[#333742] transition disabled:opacity-50"
        >
          {loading ? <Loader2 className="animate-spin h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Yenile
        </button>
      </div>

      {/* Search and Filters Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        {/* Search */}
        <div className="md:col-span-6 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 h-3.5 w-3.5" />
          <input
            type="text"
            placeholder="Başlık, prompt veya etiketlerde ara..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[#0F1116] text-slate-200 border border-[#2A2D35] rounded pl-9 pr-3 py-1.5 text-xs focus:outline-none focus:border-indigo-500 transition"
          />
        </div>

        {/* Category Filter */}
        <div className="md:col-span-3 flex items-center gap-2 bg-[#0F1116] border border-[#2A2D35] rounded px-2.5 py-0.5">
          <Folder className="text-slate-500 h-3.5 w-3.5 flex-shrink-0" />
          <div className="flex-1">
            <div className="text-[8px] uppercase font-bold text-[#5C6170]">Kategori</div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full bg-transparent text-slate-200 text-xs border-none outline-none p-0 cursor-pointer"
            >
              {categories.map((cat, idx) => (
                <option key={idx} value={cat} className="bg-[#12141A] text-slate-200">{cat}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Tag Filter */}
        <div className="md:col-span-3 flex items-center gap-2 bg-[#0F1116] border border-[#2A2D35] rounded px-2.5 py-0.5">
          <Tag className="text-slate-500 h-3.5 w-3.5 flex-shrink-0" />
          <div className="flex-1">
            <div className="text-[8px] uppercase font-bold text-[#5C6170]">Etiket</div>
            <select
              value={selectedTag}
              onChange={(e) => setSelectedTag(e.target.value)}
              className="w-full bg-transparent text-slate-200 text-xs border-none outline-none p-0 cursor-pointer"
            >
              {tags.map((t, idx) => (
                <option key={idx} value={t} className="bg-[#12141A] text-slate-200">{t}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Archives List / Grid */}
      {loading && archives.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 gap-2">
          <Loader2 className="animate-spin h-6 w-6 text-indigo-500" />
          <span className="text-[#888DA0] text-xs">Google Drive bağlanılıyor ve arşivler alınıyor...</span>
        </div>
      ) : error ? (
        <div className="bg-red-950/20 border border-red-900/50 rounded p-3 flex gap-2.5 text-red-300">
          <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
          <p className="text-xs">{error}</p>
        </div>
      ) : filteredArchives.length === 0 ? (
        <div className="border border-dashed border-[#2A2D35] rounded py-10 px-4 text-center flex flex-col items-center justify-center gap-2 bg-[#0F1116]/20">
          <Folder className="h-8 w-8 text-[#5C6170] mb-0.5" />
          <h4 className="text-slate-300 font-semibold text-xs">Arşiv Bulunamadı</h4>
          <p className="text-[#888DA0] text-[11px] max-w-sm">
            {archives.length === 0 
              ? 'Henüz hiçbir tasarımınızı arşivlemediniz. Yukarıdaki editörden prompt oluşturup "Arşivle" butonuyla ilk kaydınızı oluşturun!'
              : 'Seçilen arama kriterlerine uygun arşiv kaydı bulunamadı.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 overflow-y-auto max-h-[480px] pr-1">
          {filteredArchives.map((archive) => (
            <div
              key={archive.id}
              onClick={() => onRestoreArchive(archive)}
              className="group relative bg-[#0F1116]/80 border border-[#2A2D35] rounded p-3 hover:border-indigo-500/50 hover:bg-[#1A1D24] transition cursor-pointer flex flex-col justify-between gap-3 overflow-hidden"
            >
              {/* Card visual contents */}
              <div className="flex flex-col gap-2.5">
                {/* Images row */}
                <div className="grid grid-cols-3 gap-1.5 h-16 overflow-hidden rounded">
                  {/* Result image (larger) */}
                  <div className="col-span-2 bg-[#12141A] border border-[#2A2D35] overflow-hidden relative">
                    <img 
                      src={archive.generatedImage || "https://picsum.photos/seed/placeholder/200/200"} 
                      alt={archive.title} 
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      referrerPolicy="no-referrer"
                    />
                    <div className="absolute top-1 left-1 bg-black/80 px-1 py-0.2 rounded text-[7px] font-bold text-emerald-400">SONUÇ</div>
                  </div>
                  {/* Analyzed input image */}
                  <div className="col-span-1 flex flex-col gap-1">
                    <div className="h-[28px] bg-[#12141A] border border-[#2A2D35] overflow-hidden relative rounded">
                      <img 
                        src={archive.analyzedImage} 
                        alt="Analiz" 
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    {archive.referenceImage ? (
                      <div className="h-[28px] bg-[#12141A] border border-[#2A2D35] overflow-hidden relative rounded">
                        <img 
                          src={archive.referenceImage} 
                          alt="Referans" 
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                    ) : (
                      <div className="h-[28px] bg-[#12141A]/30 border border-[#2A2D35]/50 flex items-center justify-center rounded">
                        <span className="text-[7px] text-[#5C6170] font-bold">YOK</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Archive details */}
                <div>
                  <div className="flex items-start justify-between gap-1.5">
                    <h4 className="text-xs font-semibold text-slate-200 line-clamp-1 group-hover:text-indigo-400 transition">
                      {archive.title}
                    </h4>
                    {archive.category && (
                      <span className="text-[9px] font-semibold bg-[#12141A] text-slate-400 border border-[#2A2D35] px-1.5 py-0.5 rounded flex items-center gap-0.5">
                        <Folder size={8} className="text-amber-400" />
                        {archive.category}
                      </span>
                    )}
                  </div>
                  
                  {/* Prompt preview */}
                  <p className="text-[#888DA0] text-[10px] line-clamp-2 mt-1 italic leading-snug">
                    "{archive.prompt}"
                  </p>
                </div>
              </div>

              {/* Tags, date and controls footer */}
              <div className="border-t border-[#2A2D35] pt-2 flex flex-col gap-1.5">
                {/* Tags row */}
                {archive.tags && archive.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {archive.tags.slice(0, 3).map((tag, tIdx) => (
                      <span key={tIdx} className="text-[8px] font-medium px-1 py-0.5 bg-[#12141A] border border-[#2A2D35]/50 text-slate-400 rounded flex items-center gap-0.5">
                        <Tag size={7} className="text-emerald-400" />
                        {tag}
                      </span>
                    ))}
                    {archive.tags.length > 3 && (
                      <span className="text-[8px] font-medium px-1 py-0.5 bg-[#12141A] text-slate-500 rounded">
                        +{archive.tags.length - 3}
                      </span>
                    )}
                  </div>
                )}

                {/* Date & action row */}
                <div className="flex items-center justify-between text-[9px] text-[#888DA0] mt-0.5">
                  <div className="flex items-center gap-1">
                    <Calendar size={10} />
                    <span>{new Date(archive.createdAt).toLocaleDateString('tr-TR')}</span>
                  </div>
                  
                  <div className="flex items-center gap-1">
                    <span className="text-[8px] font-mono bg-[#12141A] px-1.5 py-0.2 rounded text-indigo-400 border border-[#2A2D35] mr-1.5">
                      {archive.modelUsed}
                    </span>
                    <button
                      onClick={(e) => handleDelete(archive.id!, archive.title, e)}
                      className="p-1 text-[#5C6170] hover:text-red-400 hover:bg-red-950/20 rounded transition"
                      title="Arşivi Google Drive'dan Sil"
                    >
                      <Trash2 size={11} />
                    </button>
                    <span className="p-0.5 text-[#5C6170] group-hover:text-indigo-400 transition">
                      <ExternalLink size={10} />
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
