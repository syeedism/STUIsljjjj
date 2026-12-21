import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, FastForward } from 'lucide-react';
import { HourDropLogo } from './HourDropLogo';

export const INTRO_VIDEO_URL = '/assets/aistudio/gemini_generated_video_49396b8b_a37ad8f9.mp4';

interface IntroVideoSplashProps {
  targetLabel?: string;
  accentColor?: string;
  muted: boolean;
  onToggleMute: () => void;
  onComplete: () => void;
}

export const IntroVideoSplash: React.FC<IntroVideoSplashProps> = ({
  targetLabel,
  accentColor = '#f2b824',
  muted,
  onToggleMute,
  onComplete,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const completedRef = useRef(false);
  const [exiting, setExiting] = useState(false);

  const finish = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    setExiting(true);
    window.setTimeout(() => {
      onComplete();
    }, 260);
  };

  useEffect(() => {
    document.body.dataset.state = 'intro';
    const video = videoRef.current;
    if (video) {
      video.currentTime = 0;
      const playPromise = video.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // If autoplay with current audio policy is blocked, retry muted
          video.muted = true;
          video.play().catch(() => {
            window.setTimeout(finish, 1200);
          });
        });
      }
    }

    // Safety fallback in case media decoding stalls
    const safetyTimer = window.setTimeout(finish, 9800);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.clearTimeout(safetyTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0e0f11] transition-opacity duration-300 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="region"
      aria-label="HourDrop Studio Intro"
    >
      {/* Subtle matching radial studio glow behind vertical logo video */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `radial-gradient(circle at 50% 48%, ${accentColor}1f 0%, rgba(56,189,248,0.08) 32%, transparent 66%)`,
        }}
      />

      {/* Centered portrait video with soft horizontal edge melt so vertical edges blend cleanly */}
      <div className="relative h-full w-full flex items-center justify-center overflow-hidden">
        <div className="relative h-full max-h-screen flex items-center justify-center">
          <video
            ref={videoRef}
            src={INTRO_VIDEO_URL}
            className="h-full max-h-screen w-auto max-w-full object-contain"
            autoPlay
            playsInline
            muted={muted}
            preload="auto"
            onEnded={finish}
            onError={() => window.setTimeout(finish, 500)}
          />
          <div className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-[#0e0f11] to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-[#0e0f11] to-transparent" />
        </div>
      </div>

      {/* Bottom minimal overlay */}
      <div className="absolute bottom-6 left-0 right-0 flex items-center justify-between px-6 max-w-5xl mx-auto">
        <div className="flex items-center gap-2.5 text-left">
          <HourDropLogo size={32} />
          {targetLabel && (
            <div className="text-xs tracking-wider text-slate-400">
              Loading <span className="font-semibold text-white">{targetLabel}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute intro audio' : 'Mute intro audio'}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#12141a]/90 text-slate-200 hover:border-white/30 hover:text-white transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={finish}
            data-start="true"
            className="flex h-10 items-center gap-2 rounded-lg border border-white/20 bg-[#14161c]/95 px-4 text-sm font-medium text-white hover:bg-[#1e222b] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Skip Intro</span>
            <FastForward className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
