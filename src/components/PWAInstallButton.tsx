import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-[#E5A93C]/40 bg-[#E5A93C]/12 px-3 py-1.5 text-xs font-semibold text-[#F0BA52] transition-colors hover:bg-[#E5A93C]/20"
      >
        <Download size={15} />
        <span className="hidden sm:inline">دانان ل سەر ئامیرەی</span>
        <span className="sm:hidden">دانان</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/10 bg-[#1C2028] px-3 py-1.5 text-xs font-medium text-[#F4F2EE] transition-colors hover:bg-[#252A34]"
        >
          <Download size={14} />
          <span>دانان</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center" dir="rtl">
            <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#15181E] p-6">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-display text-base font-bold text-[#F4F2EE]">
                  دانانا بەرنامەی ل سەر ئایفۆنێ
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-[#9BA3B0] hover:bg-white/5 hover:text-[#F4F2EE]"
                  aria-label="گرتن"
                >
                  <X size={18} />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-sm leading-relaxed text-[#C7CCD6]">
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#E5A93C]/20 text-xs font-bold text-[#E5A93C] tabular-nums">
                    1
                  </span>
                  <span>
                    دوگما <Share className="mx-1 inline h-4 w-4 text-[#E5A93C]" /> (Share) ل خوارێ یا Safari بگرە.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[#E5A93C]/20 text-xs font-bold text-[#E5A93C] tabular-nums">
                    2
                  </span>
                  <span>
                    بژاردەیا <strong>Add to Home Screen</strong> هەلبژێرە دا ل دەمێ بێ خەت ژی ڤەبیت.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 min-h-[44px] w-full rounded-xl bg-[#E5A93C] text-sm font-semibold text-[#0C0E12] transition-colors hover:bg-[#F0BA52]"
              >
                باشە، تێگەهشتم
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
