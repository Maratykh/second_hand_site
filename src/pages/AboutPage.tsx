import React, { useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Truck,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BRAND_INFO, DEFAULT_STORE_PHOTOS, DELIVERY_METHODS } from '../types/store';
import { SafeImage } from '../components/SafeImage';

export const AboutPage: React.FC = () => {
  const { heroSettings } = useStore();
  const sliderRef = useRef<HTMLDivElement>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  const galleryPhotos =
    heroSettings.storePhotos && heroSettings.storePhotos.length > 0
      ? heroSettings.storePhotos
      : DEFAULT_STORE_PHOTOS;

  const scrollGallery = (dir: -1 | 1) => {
    const el = sliderRef.current;
    if (!el) return;
    const step = Math.max(240, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10 sm:space-y-14">
      <section className="max-w-3xl space-y-4 border-b border-zinc-800/80 pb-6 sm:pb-8">
        <p className="text-xs text-zinc-500 tracking-[0.08em] uppercase">О проекте</p>
        <h1 className="font-display text-4xl sm:text-5xl font-bold text-white uppercase tracking-tight">
          {BRAND_INFO.name} ({BRAND_INFO.latinName})
        </h1>
        <p className="text-base sm:text-lg text-zinc-300 leading-relaxed">
          {BRAND_INFO.tagline}
        </p>
        <p className="text-sm text-zinc-400 leading-relaxed">
          Мы вручную отбираем аутентичную винтажную одежду 80-х, 90-х и Y2K: от тяжёлых кожаных косух и американского ворквера до редких графических футболок и денима. Каждую неделю выкладываем большой свежий дроп в нашем шоуруме в Минске, на сайте и в группе ВКонтакте.
        </p>
      </section>

      {/* Swipeable Showroom Gallery */}
      {galleryPhotos.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs text-zinc-500 tracking-[0.08em] uppercase">Внутри шоурума</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white uppercase mt-0.5">
                Фотографии магазина
              </h2>
            </div>

            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => scrollGallery(-1)}
                aria-label="Предыдущие фото"
                className="w-10 h-10 flex items-center justify-center bg-[#111114] border border-zinc-800 hover:border-[#A3E635] text-zinc-300 hover:text-[#A3E635] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollGallery(1)}
                aria-label="Следующие фото"
                className="w-10 h-10 flex items-center justify-center bg-[#111114] border border-zinc-800 hover:border-[#A3E635] text-zinc-300 hover:text-[#A3E635] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            ref={sliderRef}
            className="flex gap-3 sm:gap-4 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-2 -mx-4 px-4 sm:mx-0 sm:px-0"
          >
            {galleryPhotos.map((src, idx) => (
              <button
                key={`${src}-${idx}`}
                type="button"
                onClick={() => setLightboxSrc(src)}
                aria-label={`Открыть фото шоурума ${idx + 1}`}
                className="snap-start shrink-0 w-[62vw] sm:w-[240px] md:w-[260px] aspect-[3/4] bg-[#141417] border border-zinc-800 hover:border-[#A3E635] overflow-hidden transition-colors cursor-pointer group"
              >
                <SafeImage
                  src={src}
                  alt={`Шоурум Лавка Зомби — фото ${idx + 1}`}
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-[#111114] border border-zinc-800/80 p-6 space-y-3">
          <div className="flex items-center gap-2.5">
            <MapPin className="w-5 h-5 text-[#A3E635] shrink-0" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-white uppercase">Адрес шоурума</h2>
          </div>
          <p className="text-sm text-zinc-200 leading-relaxed">{BRAND_INFO.address}</p>
          <p className="text-xs text-zinc-500">
            ст. метро Якуба Коласа, р-н Комаровского рынка
          </p>
        </div>

        <div className="bg-[#111114] border border-zinc-800/80 p-6 space-y-3">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-[#A3E635] shrink-0" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-white uppercase">Режим работы</h2>
          </div>
          <div className="text-sm text-zinc-200 space-y-1">
            <p>{BRAND_INFO.hoursWeekdays}</p>
            <p>{BRAND_INFO.hoursWeekend}</p>
          </div>
        </div>

        <div className="bg-[#111114] border border-zinc-800/80 p-6 space-y-3">
          <div className="flex items-center gap-2.5">
            <MessageCircle className="w-5 h-5 text-[#A3E635] shrink-0" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-white uppercase">Поддержка и замеры</h2>
          </div>
          <p className="text-sm text-zinc-300 leading-relaxed">
            Нужны точные замеры, дополнительные фото или помощь с заказом? Напишите напрямую:
          </p>
          <a
            href={BRAND_INFO.supportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#A3E635] hover:underline"
          >
            <span>{BRAND_INFO.supportHandle}</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 border-t border-zinc-800/80 pt-10">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center gap-2.5">
            <Truck className="w-5 h-5 text-[#A3E635]" aria-hidden="true" />
            <h2 className="font-display text-2xl font-bold text-white uppercase">Доставка</h2>
          </div>
          <p className="text-sm text-zinc-400">
            Отправка Белпочтой и Европочтой по РБ и СДЭКом в РФ
          </p>
          <div className="divide-y divide-zinc-800/80 border border-zinc-800/80 bg-[#111114]">
            {DELIVERY_METHODS.map((m) => (
              <div key={m.key} className="p-4 sm:p-5">
                <p className="text-sm font-semibold text-white">{m.label}</p>
                <p className="text-xs text-zinc-400 mt-1">{m.note}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-display text-2xl font-bold text-white uppercase">Наши площадки</h2>
          <div className="divide-y divide-zinc-800/80 border border-zinc-800/80 bg-[#111114]">
            <a
              href={BRAND_INFO.socials.instagram}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between p-4 hover:bg-[#18181B] transition-colors"
            >
              <div>
                <p className="text-sm font-semibold text-white">Instagram</p>
                <p className="text-xs text-zinc-400">@lavkazombie</p>
              </div>
              <ExternalLink className="w-4 h-4 text-zinc-500" aria-hidden="true" />
            </a>
            <a
              href={BRAND_INFO.socials.telegram}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between p-4 hover:bg-[#18181B] transition-colors"
            >
              <div>
                <p className="text-sm font-semibold text-white">Telegram</p>
                <p className="text-xs text-zinc-400">t.me/lavkazombie</p>
              </div>
              <ExternalLink className="w-4 h-4 text-zinc-500" aria-hidden="true" />
            </a>
            <a
              href={BRAND_INFO.socials.tiktokUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between p-4 hover:bg-[#18181B] transition-colors"
            >
              <div>
                <p className="text-sm font-semibold text-white">TikTok</p>
                <p className="text-xs text-zinc-400">{BRAND_INFO.socials.tiktok}</p>
              </div>
              <ExternalLink className="w-4 h-4 text-zinc-500" aria-hidden="true" />
            </a>
            <a
              href={BRAND_INFO.socials.vk}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between p-4 hover:bg-[#18181B] transition-colors"
            >
              <div>
                <p className="text-sm font-semibold text-white">VK</p>
                <p className="text-xs text-zinc-400">vk.com/public139575762</p>
              </div>
              <ExternalLink className="w-4 h-4 text-zinc-500" aria-hidden="true" />
            </a>
          </div>
        </div>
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
            alt="Шоурум Лавка Зомби"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-[92vw] object-contain border border-zinc-800 shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
