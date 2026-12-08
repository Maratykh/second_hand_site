import React from 'react';
import { BRAND_INFO } from '../types/store';
import { CurrencyToggle } from './CurrencyToggle';
import type { AppRoute } from './Header';

interface FooterProps {
  onNavigate: (route: AppRoute) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  return (
    <footer className="border-t border-zinc-800/80 bg-[#0B0B0E] mt-20">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Brand Column */}
          <div className="space-y-3">
            <p className="font-display text-xl font-bold tracking-[0.06em] uppercase text-white">
              {BRAND_INFO.name}
            </p>
            <p className="text-sm text-zinc-400 leading-relaxed max-w-xs">
              {BRAND_INFO.tagline}
            </p>
            <div className="pt-1 text-xs text-zinc-500 space-y-0.5">
              <p>Отправка Белпочтой и Европочтой по РБ</p>
              <p>СДЭКом в РФ</p>
            </div>
            <div className="pt-2 flex items-center gap-2.5">
              <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                Валюта:
              </span>
              <CurrencyToggle />
            </div>
          </div>

          {/* Physical Address & Working Hours */}
          <div className="space-y-3">
            <h2 className="font-display text-sm font-semibold tracking-[0.08em] uppercase text-zinc-200">
              Шоурум в Минске
            </h2>
            <address className="not-italic text-sm text-zinc-400 space-y-2 leading-relaxed">
              <p className="text-zinc-200">{BRAND_INFO.address}</p>
              <p>{BRAND_INFO.hoursWeekdays}</p>
              <p>{BRAND_INFO.hoursWeekend}</p>
            </address>
          </div>

          {/* Navigation */}
          <div className="space-y-3">
            <h2 className="font-display text-sm font-semibold tracking-[0.08em] uppercase text-zinc-200">
              Разделы
            </h2>
            <ul className="space-y-2 text-sm text-zinc-400">
              <li>
                <a
                  href="/catalog"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate({ page: 'catalog' });
                  }}
                  className="hover:text-white transition-colors"
                >
                  Каталог винтажа
                </a>
              </li>
              <li>
                <a
                  href="/cart"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate({ page: 'cart' });
                  }}
                  className="hover:text-white transition-colors"
                >
                  Корзина
                </a>
              </li>
              <li>
                <a
                  href="/find-us"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate({ page: 'find-us' });
                  }}
                  className="hover:text-white transition-colors"
                >
                  Как нас найти?
                </a>
              </li>
              <li>
                <a
                  href="/about"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate({ page: 'about' });
                  }}
                  className="hover:text-white transition-colors"
                >
                  О проекте и доставка
                </a>
              </li>
              <li>
                <a
                  href="/admin"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate({ page: 'admin' });
                  }}
                  className="hover:text-white transition-colors"
                >
                  Панель администратора
                </a>
              </li>
            </ul>
          </div>

          {/* Socials & Support */}
          <div className="space-y-3">
            <h2 className="font-display text-sm font-semibold tracking-[0.08em] uppercase text-zinc-200">
              Соцсети и поддержка
            </h2>
            <ul className="space-y-2 text-sm text-zinc-400">
              <li>
                <a
                  href={BRAND_INFO.socials.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#A3E635] transition-colors"
                >
                  Instagram: @lavkazombie
                </a>
              </li>
              <li>
                <a
                  href={BRAND_INFO.socials.telegram}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#A3E635] transition-colors"
                >
                  Telegram: t.me/lavkazombie
                </a>
              </li>
              <li>
                <a
                  href={BRAND_INFO.socials.tiktokUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#A3E635] transition-colors"
                >
                  TikTok: {BRAND_INFO.socials.tiktok}
                </a>
              </li>
              <li>
                <a
                  href={BRAND_INFO.socials.vk}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[#A3E635] transition-colors"
                >
                  VK: vk.com/public139575762
                </a>
              </li>
              <li className="pt-1 text-zinc-300">
                Поддержка:{' '}
                <a
                  href={BRAND_INFO.supportUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline decoration-zinc-600 hover:text-[#A3E635] hover:decoration-[#A3E635] transition-colors"
                >
                  {BRAND_INFO.supportHandle}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-zinc-800/70 space-y-2.5 text-xs text-zinc-500">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <p>
              © {new Date().getFullYear()} {BRAND_INFO.name} ({BRAND_INFO.latinName}). Все права защищены.
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p>{BRAND_INFO.address}</p>
              <span aria-hidden="true" className="hidden sm:inline text-zinc-700">·</span>
              <p>
                Разработка{' '}
                <a
                  href="https://t.me/marat_yakhimovich"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-zinc-400 hover:text-[#A3E635] transition-colors"
                >
                  @marat_yakhimovich
                </a>
              </p>
            </div>
          </div>
          <p className="text-[11px] text-zinc-500/80 leading-relaxed">
            {BRAND_INFO.legal.owner} · УНП {BRAND_INFO.legal.unp} · {BRAND_INFO.legal.registryInfo}
          </p>
          <p className="text-[11px] text-zinc-600 leading-relaxed">
            Информация на сайте носит ознакомительный характер и не является публичной офертой.
          </p>
        </div>
      </div>
    </footer>
  );
};
