import React, { useEffect, useState, useRef } from 'react';
import { audioEngine } from '../audio/AudioEngine';

// Global memory cache for processed gold emblem data URL
let cachedGoldLogoUrl = null;
let processingPromise = null;

export function loadAndProcessLogo(src = '/logo-zo.png') {
  if (cachedGoldLogoUrl) return Promise.resolve(cachedGoldLogoUrl);
  if (processingPromise) return processingPromise;

  processingPromise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = src;

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const size = Math.min(img.naturalWidth || 512, 1024);
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');

        // Draw source logo (white dragon monogram on black)
        ctx.drawImage(img, 0, 0, size, size);
        const imgData = ctx.getImageData(0, 0, size, size);
        const data = imgData.data;

        // Convert brightness to alpha channel (removing black background)
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          // Perceptual luminance
          const luminance = (r * 0.299 + g * 0.587 + b * 0.114) / 255;

          // Smooth thresholding for clean anti-aliased edges
          const alpha = Math.min(255, Math.max(0, (luminance - 0.06) / 0.94 * 255));
          data[i + 3] = alpha;
        }
        ctx.putImageData(imgData, 0, 0);

        // Apply luxurious multi-stop metallic gold gradient
        ctx.globalCompositeOperation = 'source-in';
        const grad = ctx.createLinearGradient(0, 0, size * 0.9, size);
        grad.addColorStop(0.00, '#FFF5C2'); // Highlight
        grad.addColorStop(0.20, '#F3E5AB'); // Champagne gold
        grad.addColorStop(0.50, '#D4AF37'); // Imperial gold
        grad.addColorStop(0.80, '#B38B18'); // Antique brass
        grad.addColorStop(1.00, '#755407'); // Deep shadow bronze
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, size, size);

        const dataUrl = canvas.toDataURL('image/png');
        cachedGoldLogoUrl = dataUrl;
        resolve(dataUrl);
      } catch (e) {
        console.warn('Canvas logo processing fallback:', e);
        // Fallback to original image if canvas security restricts
        cachedGoldLogoUrl = src;
        resolve(src);
      }
    };

    img.onerror = () => {
      resolve(src);
    };
  });

  return processingPromise;
}

export default function BrandLogo({
  size = 48,
  className = '',
  glow = false,
  glowIntensity = 'normal',
  bassReact = false,
  watermark = false,
  style = {},
  onClick
}) {
  const [logoSrc, setLogoSrc] = useState(cachedGoldLogoUrl || null);
  const [bassScale, setBassScale] = useState(1);
  const [bassGlow, setBassGlow] = useState(0);
  const animFrameRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    if (!cachedGoldLogoUrl) {
      loadAndProcessLogo().then((url) => {
        if (mounted) setLogoSrc(url);
      });
    } else {
      setLogoSrc(cachedGoldLogoUrl);
    }
    return () => {
      mounted = false;
    };
  }, []);

  // React to bass frequencies if requested
  useEffect(() => {
    if (!bassReact) return;

    let prevBass = 0;
    const loop = () => {
      const freq = audioEngine.getFrequencyData();
      if (freq && freq.length > 0) {
        // Average the lowest 4 sub/bass bins (approx 30Hz - 180Hz)
        const bassVal = (freq[0] + freq[1] + freq[2] + freq[3]) / (4 * 255);
        // Smooth lerp
        const currentBass = prevBass + (bassVal - prevBass) * 0.2;
        prevBass = currentBass;

        setBassScale(1 + currentBass * 0.12);
        setBassGlow(currentBass * 28);
      }
      animFrameRef.current = requestAnimationFrame(loop);
    };

    animFrameRef.current = requestAnimationFrame(loop);
    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [bassReact]);

  const glowStyles = glow
    ? glowIntensity === 'high'
      ? { filter: `drop-shadow(0 0 20px rgba(212, 175, 55, 0.75)) drop-shadow(0 0 35px rgba(243, 229, 171, 0.45))` }
      : { filter: `drop-shadow(0 0 12px rgba(212, 175, 55, 0.4))` }
    : bassReact && bassGlow > 2
    ? { filter: `drop-shadow(0 0 ${bassGlow}px rgba(212, 175, 55, 0.65))` }
    : {};

  const watermarkStyle = watermark
    ? { opacity: 0.08, filter: 'grayscale(30%)' }
    : {};

  return (
    <div
      onClick={onClick}
      className={`relative inline-flex items-center justify-center select-none ${onClick ? 'cursor-pointer' : ''} ${className}`}
      style={{
        width: typeof size === 'number' ? `${size}px` : size,
        height: typeof size === 'number' ? `${size}px` : size,
        transform: bassReact ? `scale(${bassScale})` : undefined,
        transition: bassReact ? 'transform 0.06s ease-out' : 'all 0.3s ease',
        ...style
      }}
    >
      {logoSrc ? (
        <img
          src={logoSrc}
          alt="Zolotaya Orda Emblem"
          className="w-full h-full object-contain pointer-events-none transition-all duration-300"
          style={{
            ...glowStyles,
            ...watermarkStyle
          }}
          loading="eager"
        />
      ) : (
        // Subtle fallback monogram placeholder while canvas processes
        <div
          className="w-full h-full flex items-center justify-center font-cinzel font-bold text-[#D4AF37] opacity-60 animate-pulse"
          style={{ fontSize: typeof size === 'number' ? `${size * 0.4}px` : '18px' }}
        >
          ZO
        </div>
      )}
    </div>
  );
}
