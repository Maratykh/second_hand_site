import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ClipboardPaste,
  Copy,
  FileDown,
  ImagePlus,
  Loader2,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { ProductCategory, ProductStatus } from '../../types/store';
import { CATEGORY_SUBCATEGORIES, PRODUCT_CATEGORIES, resolveProductSubCategoryKey } from '../../types/store';
import {
  AI_DROP_MASTER_PROMPT,
  type ParsedAiDropDraft,
  parseAiDropJsonDetailed,
} from '../../utils/aiDropParser';
import { buildDropPdfFromFiles } from '../../utils/dropPdfBuilder';

interface AdminAiImportModalProps {
  onClose: () => void;
}

interface AttachedFileItem {
  id: string;
  file: File;
  previewUrl: string;
}

export const AdminAiImportModal: React.FC<AdminAiImportModalProps> = ({ onClose }) => {
  const { uploadProductImage, saveProduct, showToast } = useStore();

  const [files, setFiles] = useState<AttachedFileItem[]>([]);
  const [jsonInput, setJsonInput] = useState('');
  const [drafts, setDrafts] = useState<ParsedAiDropDraft[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parseTruncated, setParseTruncated] = useState(false);
  const [publishMode, setPublishMode] = useState<ProductStatus>('published');
  const [promptCopied, setPromptCopied] = useState(false);
  const [showPromptText, setShowPromptText] = useState(false);

  const [importing, setImporting] = useState(false);
  const [buildingPdf, setBuildingPdf] = useState(false);
  const [pdfProgressText, setPdfProgressText] = useState('');
  const [progressText, setProgressText] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const filesRef = React.useRef<AttachedFileItem[]>(files);
  filesRef.current = files;

  useEffect(() => {
    return () => {
      for (const f of filesRef.current) {
        URL.revokeObjectURL(f.previewUrl);
      }
    };
  }, []);

  // Automatically parse JSON whenever text or attached photo count updates
  useEffect(() => {
    if (!jsonInput.trim()) {
      setDrafts([]);
      setParseError(null);
      setParseTruncated(false);
      return;
    }
    try {
      const result = parseAiDropJsonDetailed(jsonInput, files.length);
      setDrafts(result.drafts);
      setParseError(null);
      setParseTruncated(result.wasTruncated);
    } catch (err) {
      setDrafts([]);
      setParseTruncated(false);
      setParseError(err instanceof Error ? err.message : 'Не удалось разобрать JSON.');
    }
  }, [jsonInput, files.length]);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(AI_DROP_MASTER_PROMPT);
      setPromptCopied(true);
      showToast('Мастер-промпт скопирован! Отправьте его нейросети вместе с фото.');
      window.setTimeout(() => setPromptCopied(false), 2500);
    } catch {
      setShowPromptText(true);
      showToast('Скопируйте текст промпта из открывшегося окна ниже');
    }
  };

  const handlePasteJson = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) setJsonInput(text);
    } catch {
      showToast('Вставьте JSON вручную в текстовое поле');
    }
  };

  const buildAttachedItems = (selected: File[]): AttachedFileItem[] =>
    selected.map((file, idx) => ({
      id: `${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      file,
      previewUrl: URL.createObjectURL(file),
    }));

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;
    setFiles((prev) => [...prev, ...buildAttachedItems(selected)]);
    e.target.value = '';
  };

  const handleRemoveFile = (id: string) => {
    setFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
  };

  const generateAndDownloadPdf = async (targetFiles: AttachedFileItem[]) => {
    if (targetFiles.length === 0) return;
    setBuildingPdf(true);
    setSubmitError(null);
    try {
      const pdfBlob = await buildDropPdfFromFiles(
        targetFiles.map((item) => item.file),
        {
          maxDim: 1024,
          quality: 0.78,
          onProgress: (cur, total) => setPdfProgressText(`Склейка PDF: ${cur} / ${total}`),
        }
      );
      const url = URL.createObjectURL(pdfBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `lavka-drop-${targetFiles.length}-foto.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10000);
      const sizeMb = (pdfBlob.size / (1024 * 1024)).toFixed(1);
      showToast(`PDF (${targetFiles.length} фото, ${sizeMb} МБ) скачан! Закиньте его в Gemini с промптом.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Не удалось собрать PDF');
    } finally {
      setBuildingPdf(false);
      setPdfProgressText('');
    }
  };

  const handleBatchPdfFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    if (selected.length === 0) return;
    const merged = [...files, ...buildAttachedItems(selected)];
    setFiles(merged);
    await generateAndDownloadPdf(merged);
  };

  const handleClearFiles = () => {
    for (const f of files) URL.revokeObjectURL(f.previewUrl);
    setFiles([]);
  };

  const updateDraft = (tempId: string, patch: Partial<ParsedAiDropDraft>) => {
    setDrafts((prev) => prev.map((d) => (d.tempId === tempId ? { ...d, ...patch } : d)));
  };

  const toggleDraftPhotoIndex = (tempId: string, oneBasedIndex: number) => {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.tempId !== tempId) return d;
        const exists = d.photoIndices.includes(oneBasedIndex);
        const next = exists
          ? d.photoIndices.filter((n) => n !== oneBasedIndex)
          : [...d.photoIndices, oneBasedIndex];
        return { ...d, photoIndices: next };
      })
    );
  };

  const removeDraft = (tempId: string) => {
    setDrafts((prev) => prev.filter((d) => d.tempId !== tempId));
  };

  const readyToSaveCount = useMemo(
    () =>
      drafts.filter(
        (d) =>
          d.photoIndices.some((n) => n >= 1 && n <= files.length) &&
          (publishMode === 'draft' || (d.title.trim().length >= 2 && d.price > 0))
      ).length,
    [drafts, files.length, publishMode]
  );

  const handleImportAll = async () => {
    setSubmitError(null);
    if (files.length === 0) {
      setSubmitError('Шаг 2: прикрепите хотя бы одно фото вещей.');
      return;
    }
    if (drafts.length === 0) {
      setSubmitError('Шаг 3: вставьте валидный код (JSON) от нейросети.');
      return;
    }

    const itemsToCreate = drafts.filter((d) =>
      d.photoIndices.some((n) => n >= 1 && n <= files.length)
    );
    if (itemsToCreate.length === 0) {
      setSubmitError('Ни у одной карточки не выбраны прикреплённые фото.');
      return;
    }

    if (publishMode === 'published') {
      const incomplete = itemsToCreate.find((d) => !d.title.trim() || d.price <= 0);
      if (incomplete) {
        setSubmitError(
          `Укажите цену (> 0) и название для «${incomplete.title || 'новой позиции'}» либо выберите режим «Сохранить как черновики».`
        );
        return;
      }
    }

    setImporting(true);
    try {
      // Upload each unique referenced file once in high resolution
      const usedIndices = Array.from(
        new Set(
          itemsToCreate.flatMap((d) =>
            d.photoIndices.filter((n) => n >= 1 && n <= files.length)
          )
        )
      ).sort((a, b) => a - b);

      const uploadedUrlByIndex = new Map<number, string>();
      for (let i = 0; i < usedIndices.length; i++) {
        const photoIdx = usedIndices[i];
        setProgressText(`Загружаю фото ${i + 1} из ${usedIndices.length}...`);
        const fileItem = files[photoIdx - 1];
        const uploadedUrl = await uploadProductImage(fileItem.file, {
          maxDim: 1600,
          quality: 0.88,
        });
        uploadedUrlByIndex.set(photoIdx, uploadedUrl);
      }

      let savedCount = 0;
      for (let i = 0; i < itemsToCreate.length; i++) {
        const d = itemsToCreate[i];
        setProgressText(`Сохраняю карточку ${i + 1} из ${itemsToCreate.length}...`);
        const resolvedUrls = d.photoIndices
          .map((n) => uploadedUrlByIndex.get(n))
          .filter((u): u is string => Boolean(u));
        if (resolvedUrls.length === 0) continue;

        await saveProduct({
          title: d.title.trim(),
          description: d.description.trim(),
          price: d.price,
          currency: 'BYN',
          category: d.category,
          ...(d.subCategory ? { subCategory: d.subCategory } : {}),
          sizes: d.sizes.length > 0 ? d.sizes : ['ONE SIZE'],
          images: resolvedUrls,
          era: d.era,
          condition: d.condition,
          ...(d.measurements ? { measurements: d.measurements } : {}),
          status: publishMode,
          inStock: true,
          featured: d.featured,
        });
        savedCount++;
      }

      showToast(
        publishMode === 'published'
          ? `Опубликовано на витрину: ${savedCount} шт.`
          : `Сохранено в черновики: ${savedCount} шт.`
      );
      onClose();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Ошибка при загрузке фото или сохранении товаров.'
      );
    } finally {
      setImporting(false);
      setProgressText('');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Дроп-импорт по фото"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
    >
      <div className="bg-[#111114] border border-zinc-800 w-full max-w-4xl max-h-[94vh] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-zinc-800 bg-[#0D0D10]">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-[#A3E635]" />
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white uppercase">
                AI Дроп-импорт (из любой нейросети)
              </h2>
              <p className="text-[11px] text-zinc-400">
                Фото загружаются сразу в локальное хранилище сайта в высоком качестве
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            aria-label="Закрыть"
            className="p-2 text-zinc-400 hover:text-white border border-zinc-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Step 1: Master Prompt */}
          <div className="bg-[#09090B] border border-zinc-800/80 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-mono font-bold uppercase text-[#A3E635]">
                  Шаг 1. Мастер-промпт для ChatGPT / Gemini / Claude
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Отправьте фото вещей в любую нейронку вместе с этим промптом — она вернёт готовый код.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPromptText((v) => !v)}
                  className="px-3 py-2 bg-[#18181B] border border-zinc-700 text-xs text-zinc-300 hover:text-white cursor-pointer"
                >
                  {showPromptText ? 'Скрыть текст' : 'Посмотреть'}
                </button>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#A3E635] text-[#09090B] text-xs font-bold hover:bg-lime-300 cursor-pointer"
                >
                  {promptCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{promptCopied ? 'Скопировано' : 'Скопировать промпт'}</span>
                </button>
              </div>
            </div>

            {showPromptText && (
              <textarea
                readOnly
                value={AI_DROP_MASTER_PROMPT}
                rows={7}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full bg-[#111114] border border-zinc-800 p-3 text-[11px] font-mono text-zinc-300 focus:outline-none"
              />
            )}
          </div>

          {/* Step 2: Upload the same photos */}
          <div className="bg-[#09090B] border border-zinc-800/80 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-mono font-bold uppercase text-[#A3E635]">
                  Шаг 2. Прикрепите те же фото в том же порядке ({files.length})
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Номера #1, #2, #3... свяжутся с полем <code className="text-zinc-200">"photos"</code> в коде. Для обхода лимита в 10 фото выберите весь дроп (50–90 шт.) и нажмите «Склеить в PDF для ИИ» — на каждой странице пропечатается её точный номер.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {files.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearFiles}
                    disabled={buildingPdf || importing}
                    className="px-3 py-2 text-xs text-red-400 hover:text-red-300 border border-red-900/50 cursor-pointer disabled:opacity-50"
                  >
                    Очистить ({files.length})
                  </button>
                )}

                {files.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => void generateAndDownloadPdf(files)}
                    disabled={buildingPdf || importing}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#A3E635]/15 hover:bg-[#A3E635]/25 border border-[#A3E635] text-xs font-bold text-[#A3E635] cursor-pointer disabled:opacity-50"
                  >
                    {buildingPdf ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FileDown className="w-4 h-4" />
                    )}
                    <span>
                      {buildingPdf
                        ? pdfProgressText || 'Сборка PDF...'
                        : `Склеить в PDF для ИИ (${files.length})`}
                    </span>
                  </button>
                ) : (
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#A3E635]/15 hover:bg-[#A3E635]/25 border border-[#A3E635] text-xs font-bold text-[#A3E635] cursor-pointer">
                    {buildingPdf ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FileDown className="w-4 h-4" />
                    )}
                    <span>{buildingPdf ? pdfProgressText || 'Сборка PDF...' : '50+ фото → PDF для ИИ'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={buildingPdf || importing}
                      onChange={(e) => void handleBatchPdfFilesSelected(e)}
                      className="hidden"
                    />
                  </label>
                )}

                <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#18181B] hover:bg-zinc-800 border border-zinc-700 hover:border-[#A3E635] text-xs font-semibold text-white cursor-pointer">
                  <ImagePlus className="w-4 h-4 text-[#A3E635]" />
                  <span>Выбрать фото</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={buildingPdf || importing}
                    onChange={handleFilesSelected}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {files.length > 0 && (
              <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2 pt-1">
                {files.map((item, idx) => (
                  <div
                    key={item.id}
                    className="relative aspect-[3/4] bg-[#141417] border border-zinc-700 overflow-hidden group"
                  >
                    <img
                      src={item.previewUrl}
                      alt={`Фото ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute top-1 left-1 px-1.5 py-0.5 bg-[#A3E635] text-[#09090B] font-mono text-[10px] font-bold">
                      #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(item.id)}
                      aria-label={`Удалить фото #${idx + 1}`}
                      className="absolute top-1 right-1 p-1 bg-black/80 text-zinc-300 hover:text-red-400 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Step 3: Paste strict AI JSON code */}
          <div className="bg-[#09090B] border border-zinc-800/80 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-mono font-bold uppercase text-[#A3E635]">
                  Шаг 3. Вставьте код (JSON) от нейросети
                </p>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Можно вставлять ответ целиком с ```json ... ``` — парсер сам достанет код.
                </p>
              </div>
              <button
                type="button"
                onClick={handlePasteJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#18181B] border border-zinc-700 hover:border-[#A3E635] text-xs text-zinc-200 cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-[#A3E635]" />
                <span>Вставить из буфера</span>
              </button>
            </div>

            <textarea
              value={jsonInput}
              onChange={(e) => setJsonInput(e.target.value)}
              rows={5}
              placeholder='[ { "title": "Nike Vintage Hoodie", "category": "hoodies", "sizes": ["L"], "price": 115, "photos": [1] } ]'
              className="w-full bg-[#111114] border border-zinc-800 p-3 text-xs font-mono text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-[#A3E635]"
            />

            {parseError && (
              <div className="flex items-start gap-2 p-3 bg-red-950/30 border border-red-900/60 text-xs text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{parseError}</span>
              </div>
            )}

            {parseTruncated && drafts.length > 0 && (
              <div className="flex items-start gap-2 p-3 bg-amber-950/30 border border-amber-700/60 text-xs text-amber-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                <span>
                  Ответ нейросети обрезался на хвосте, но удалось восстановить{' '}
                  <strong>{drafts.length}</strong> готовых карточек! Вы можете загрузить их прямо
                  сейчас, а остаток (например{' '}
                  <code>
                    «Продолжи JSON начиная с #{Math.max(...drafts.flatMap((d) => d.photoIndices), drafts.length) + 1}»
                  </code>
                  ) дозапросить и доклеить ниже в это же поле.
                </span>
              </div>
            )}
          </div>

          {/* Parsed Cards Preview & Quick Edit */}
          {drafts.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-mono font-bold uppercase text-white">
                  Предпросмотр карточек ({drafts.length})
                </h3>
                <div className="flex items-center gap-1 bg-[#09090B] border border-zinc-800 p-1">
                  <button
                    type="button"
                    onClick={() => setPublishMode('published')}
                    className={`px-3 py-1 text-xs font-semibold cursor-pointer ${
                      publishMode === 'published'
                        ? 'bg-[#A3E635] text-[#09090B]'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Сразу опубликовать
                  </button>
                  <button
                    type="button"
                    onClick={() => setPublishMode('draft')}
                    className={`px-3 py-1 text-xs font-semibold cursor-pointer ${
                      publishMode === 'draft'
                        ? 'bg-zinc-200 text-[#09090B]'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    В черновики
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {drafts.map((d) => (
                  <div
                    key={d.tempId}
                    className="bg-[#09090B] border border-zinc-800 p-3.5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row gap-3">
                      {/* Linked photos */}
                      <div className="flex flex-wrap gap-1.5 sm:w-44 shrink-0">
                        {d.photoIndices.map((idx) => {
                          const f = files[idx - 1];
                          return (
                            <div
                              key={idx}
                              className="w-14 h-18 bg-[#141417] border border-zinc-700 overflow-hidden relative"
                            >
                              {f ? (
                                <img
                                  src={f.previewUrl}
                                  alt={`#${idx}`}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-[10px] text-red-400 font-mono text-center p-1">
                                  нет #{idx}
                                </div>
                              )}
                              <span className="absolute top-0.5 left-0.5 px-1 bg-black/85 text-[#A3E635] font-mono text-[9px] font-bold">
                                #{idx}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      {/* Editable fields */}
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <div className="sm:col-span-6">
                          <label className="text-[10px] uppercase text-zinc-500 block mb-1">
                            Название
                          </label>
                          <input
                            type="text"
                            value={d.title}
                            onChange={(e) => updateDraft(d.tempId, { title: e.target.value })}
                            className="w-full bg-[#111114] border border-zinc-800 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#A3E635]"
                          />
                        </div>
                        <div className="sm:col-span-3 space-y-1.5">
                          <div>
                            <label className="text-[10px] uppercase text-zinc-500 block mb-1">
                              Категория
                            </label>
                            <select
                              value={d.category}
                              onChange={(e) =>
                                updateDraft(d.tempId, {
                                  category: e.target.value as ProductCategory,
                                  subCategory: undefined,
                                })
                              }
                              className="w-full bg-[#111114] border border-zinc-800 px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#A3E635]"
                            >
                              {PRODUCT_CATEGORIES.map((c) => (
                                <option key={c.key} value={c.key}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          {(CATEGORY_SUBCATEGORIES[d.category] || []).length > 0 && (
                            <div>
                              <label className="text-[10px] uppercase text-zinc-500 block mb-1">
                                Подвкладка
                              </label>
                              <select
                                value={d.subCategory || ''}
                                onChange={(e) =>
                                  updateDraft(d.tempId, {
                                    subCategory: e.target.value || undefined,
                                  })
                                }
                                className="w-full bg-[#111114] border border-zinc-800 px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#A3E635]"
                              >
                                <option value="">
                                  {(() => {
                                    const subDefs = CATEGORY_SUBCATEGORIES[d.category] || [];
                                    const autoKey = resolveProductSubCategoryKey({
                                      category: d.category,
                                      title: d.title,
                                      description: d.description,
                                    });
                                    const lbl = subDefs.find((s) => s.key === autoKey)?.label;
                                    return lbl ? `Авто (${lbl})` : 'Авто по названию';
                                  })()}
                                </option>
                                {(CATEGORY_SUBCATEGORIES[d.category] || []).map((s) => (
                                  <option key={s.key} value={s.key}>
                                    {s.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>
                        <div className="grid grid-cols-2 sm:col-span-3 gap-2">
                          <div>
                            <label className="text-[10px] uppercase text-zinc-500 block mb-1">
                              Размер
                            </label>
                            <input
                              type="text"
                              value={d.sizes.join(', ')}
                              onChange={(e) =>
                                updateDraft(d.tempId, {
                                  sizes: e.target.value
                                    .split(',')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                })
                              }
                              className="w-full bg-[#111114] border border-zinc-800 px-2 py-1.5 text-xs font-mono text-white focus:outline-none focus:border-[#A3E635]"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] uppercase text-zinc-500 block mb-1">
                              Цена BYN
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={d.price}
                              onChange={(e) =>
                                updateDraft(d.tempId, {
                                  price: Math.max(0, parseInt(e.target.value || '0', 10) || 0),
                                })
                              }
                              className="w-full bg-[#111114] border border-zinc-800 px-2 py-1.5 text-xs font-mono text-[#A3E635] font-bold focus:outline-none focus:border-[#A3E635]"
                            />
                          </div>
                        </div>

                        <div className="sm:col-span-12">
                          <input
                            type="text"
                            value={d.description}
                            onChange={(e) => updateDraft(d.tempId, { description: e.target.value })}
                            placeholder="Описание (опционально, по умолчанию пусто)..."
                            className="w-full bg-[#111114] border border-zinc-800 px-2.5 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-[#A3E635]"
                          />
                        </div>

                        {/* Photo reassignment pills when multiple files attached */}
                        {files.length > 0 && (
                          <div className="sm:col-span-12 flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-[10px] text-zinc-500 mr-1">Привязка фото:</span>
                              {files.map((_, idx) => {
                                const n = idx + 1;
                                const active = d.photoIndices.includes(n);
                                return (
                                  <button
                                    key={n}
                                    type="button"
                                    onClick={() => toggleDraftPhotoIndex(d.tempId, n)}
                                    className={`px-2 py-0.5 text-[10px] font-mono border cursor-pointer ${
                                      active
                                        ? 'bg-[#A3E635] text-[#09090B] border-[#A3E635] font-bold'
                                        : 'bg-[#18181B] text-zinc-400 border-zinc-800'
                                    }`}
                                  >
                                    #{n}
                                  </button>
                                );
                              })}
                            </div>
                            <button
                              type="button"
                              onClick={() => removeDraft(d.tempId)}
                              className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Убрать</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {submitError && (
            <div className="flex items-start gap-2 p-3 bg-red-950/30 border border-red-900/60 text-xs text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{submitError}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 border-t border-zinc-800 bg-[#0D0D10] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <span className="text-xs text-zinc-400 font-mono">
            {importing ? progressText : `Готово к загрузке: ${readyToSaveCount} позиций`}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={importing}
              className="px-4 py-2.5 border border-zinc-700 text-xs text-zinc-300 hover:text-white cursor-pointer"
            >
              Отмена
            </button>
            <button
              type="button"
              disabled={importing || readyToSaveCount === 0}
              onClick={handleImportAll}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#A3E635] disabled:bg-zinc-800 disabled:text-zinc-500 text-[#09090B] text-xs font-bold uppercase tracking-wider hover:bg-lime-300 cursor-pointer"
            >
              {importing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Загрузка...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Загрузить на сайт ({readyToSaveCount})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
