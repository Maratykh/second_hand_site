import React, { useState } from 'react';
import {
  Camera,
  Check,
  Clock,
  Copy,
  ExternalLink,
  MapPin,
  MessageCircle,
  Navigation,
  TrainFront,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BRAND_INFO } from '../types/store';
import { SafeImage } from '../components/SafeImage';

export const FindUsPage: React.FC = () => {
  const { heroSettings } = useStore();
  const [copied, setCopied] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  const findUsPhotos = heroSettings.findUsPhotos || [];

  const handleCopyAddress = () => {
    try {
      void navigator.clipboard.writeText(BRAND_INFO.address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10 sm:space-y-12">
      <section className="max-w-3xl space-y-2 border-b border-zinc-800/80 pb-6 sm:pb-8">
        <p className="text-xs text-zinc-500 tracking-[0.08em] uppercase">Шоурум в центре Минска</p>
        <h1 className="font-display text-4xl sm:text-6xl font-bold text-white uppercase tracking-tight leading-none">
          Как нас найти?
        </h1>
      </section>

      {/* Main Address + Two Zero-Cookie Map Links */}
      <section className="bg-[#111114] border border-zinc-800/80 p-5 sm:p-8 flex flex-col justify-between gap-6">
        <div className="space-y-4">
          <div className="flex items-center gap-2.5">
            <MapPin className="w-5 h-5 text-[#A3E635] shrink-0" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-white uppercase">
              Адрес и карты
            </h2>
          </div>

          <div className="space-y-1.5">
            <p className="text-lg sm:text-xl font-semibold text-white">{BRAND_INFO.address}</p>
            <p className="text-sm text-zinc-400">
              ст. метро Якуба Коласа, р-н Комаровского рынка
            </p>
          </div>

          <div className="flex items-start gap-2.5 text-sm text-zinc-300 pt-1">
            <Clock className="w-4 h-4 text-[#A3E635] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5">
              <p>{BRAND_INFO.hoursWeekdays}</p>
              <p>{BRAND_INFO.hoursWeekend}</p>
            </div>
          </div>
        </div>

        <div className="space-y-3 pt-4 border-t border-zinc-800/80">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a
              href={BRAND_INFO.yandexMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="neon-btn inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[44px] bg-[#A3E635] text-[#09090B] text-sm font-bold uppercase tracking-wider hover:bg-lime-300 transition-colors"
            >
              <Navigation className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Яндекс Карты</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </a>

            <a
              href={BRAND_INFO.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="neon-outline-btn inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[44px] border border-zinc-700 text-zinc-100 hover:border-[#A3E635] hover:text-[#A3E635] text-sm font-bold uppercase tracking-wider transition-colors"
            >
              <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Google Карты</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </a>
          </div>

          <button
            type="button"
            onClick={handleCopyAddress}
            className="inline-flex items-center gap-2 text-xs font-mono text-zinc-400 hover:text-white transition-colors cursor-pointer pt-1"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#A3E635]" aria-hidden="true" />
                <span className="text-[#A3E635]">Адрес скопирован в буфер обмена</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Скопировать адрес</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Step-by-step Walking Guide */}
      <section className="space-y-6 border-t border-zinc-800/80 pt-8 sm:pt-10">
        <div className="flex items-center gap-2.5">
          <TrainFront className="w-5 h-5 text-[#A3E635] shrink-0" aria-hidden="true" />
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white uppercase">
            Маршрут до офиса 308
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          <div className="bg-[#111114] border border-zinc-800/80 p-5 sm:p-6 space-y-2.5">
            <div className="flex items-baseline gap-2.5">
              <span className="font-mono text-sm font-semibold text-[#A3E635] shrink-0">01.</span>
              <h3 className="font-display text-lg font-bold text-white uppercase">
                Метро Площадь Якуба Коласа
              </h3>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Выход в сторону Комаровского рынка и улицы Веры Хоружей (около 3–5 минут пешком от метро).
            </p>
          </div>

          <div className="bg-[#111114] border border-zinc-800/80 p-5 sm:p-6 space-y-2.5">
            <div className="flex items-baseline gap-2.5">
              <span className="font-mono text-sm font-semibold text-[#A3E635] shrink-0">02.</span>
              <h3 className="font-display text-lg font-bold text-white uppercase">
                ул. Веры Хоружей 3
              </h3>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Главный вход по центру здания, со стороны дороги. Затем на третий этаж по лестнице!
            </p>
          </div>

          <div className="bg-[#111114] border border-zinc-800/80 p-5 sm:p-6 space-y-2.5">
            <div className="flex items-baseline gap-2.5">
              <span className="font-mono text-sm font-semibold text-[#A3E635] shrink-0">03.</span>
              <h3 className="font-display text-lg font-bold text-white uppercase">
                3-й этаж, офис 308
              </h3>
            </div>
            <p className="text-sm text-zinc-400 leading-relaxed">
              На 3-м этаже ориентируйтесь по нашим фиолетовым указателям, наша дверь будет вся в наклейках
            </p>
          </div>
        </div>
      </section>

      {/* Photo Guide Section (pinned from Admin -> Афиша / Фото-инструкция) */}
      {findUsPhotos.length > 0 && (
        <section className="space-y-4 border-t border-zinc-800/80 pt-8 sm:pt-10">
          <div className="flex items-center gap-2.5">
            <Camera className="w-5 h-5 text-[#A3E635] shrink-0" aria-hidden="true" />
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white uppercase">
              Фото-инструкция как добраться
            </h2>
          </div>

          <div className="flex gap-3 sm:gap-4 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 md:grid md:grid-cols-3 lg:grid-cols-4 md:overflow-visible">
            {findUsPhotos.map((src, idx) => (
              <button
                key={`${src}-${idx}`}
                type="button"
                onClick={() => setLightboxSrc(src)}
                aria-label={`Фото-инструкция: шаг ${idx + 1}`}
                className="relative snap-start shrink-0 w-[68vw] sm:w-[240px] md:w-auto aspect-[3/4] bg-[#141417] border border-zinc-800 hover:border-[#A3E635] overflow-hidden transition-colors cursor-pointer group"
              >
                <span className="absolute top-2.5 left-2.5 z-10 px-2 py-0.5 bg-[#09090B]/90 border border-[#A3E635]/50 text-[#A3E635] font-mono text-xs font-bold">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <SafeImage
                  src={src}
                  alt={`Как добраться — фото ${idx + 1}`}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Help / Contact Box (placed below walking guide & photo-instruction) */}
      <section className="bg-[#111114] border border-zinc-800/80 p-5 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <div className="flex items-center gap-2.5">
            <MessageCircle className="w-5 h-5 text-[#A3E635] shrink-0" aria-hidden="true" />
            <h2 className="font-display text-xl font-bold text-white uppercase">
              Не можете найти вход?
            </h2>
          </div>
          <p className="text-sm text-zinc-300 leading-relaxed">
            В здании несколько входов и переходов. Если возникнут вопросы по дороге — смело пишите в Telegram.
          </p>
        </div>

        <a
          href={BRAND_INFO.supportUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 px-5 py-3.5 min-h-[44px] border border-zinc-700 hover:border-[#A3E635] text-sm font-semibold text-white hover:text-[#A3E635] transition-colors shrink-0"
        >
          <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Написать {BRAND_INFO.supportHandle}</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        </a>
      </section>

      {lightboxSrc && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxSrc(null)}
          className="fixed inset-0 z-[70] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxSrc(null)}
            aria-label="Закрыть фото"
            className="absolute top-4 right-4 p-2.5 bg-zinc-900 border border-zinc-700 text-white hover:border-[#A3E635] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxSrc}
            alt="Фото-инструкция как нас найти"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-[92vw] object-contain border border-zinc-800 shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
