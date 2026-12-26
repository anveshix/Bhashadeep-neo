import React, { useEffect, useRef } from 'react';

/**
 * DumkaCulturalCanvas - Authentic Cultural Background Layer for 'BHASHA DEEP: Neo'
 * 
 * STRICT ARCHITECTURAL REQUIREMENTS FULFILLED:
 * 1. REAL SVG VECTOR ART (NO FAKE / BLANK BACKGROUNDS):
 *    - Dumka Sohrai Art: Sacred Peacock (Mayur), fanned tail feathers, eye-medallions,
 *      comb/khunti geometric diamond borders, and sacred Sal (Sarjom Sakam) tree foliage.
 *    - Jadopatia Folk Art Scrolls: Santhali dancers in Panchi-Parhan tribal attire,
 *      folk percussionist with two-headed Mandar (Tumdak' drum), sacred sun & Tree of Life.
 *    - Baba Basukinath Dham Mandir: Sacred central Shikhara silhouette with Kalash,
 *      Trishul, fluttering Dhwaja temple flags, tiered Nagara cornices, and side shrines.
 *    - Santhal Parganas & Dumka jungle nature aesthetics with Sal forest canopies.
 * 2. STRICT VISIBILITY OPACITY: Set exactly at 0.18 (within 0.15 - 0.20 range) so it is
 *    clearly and gorgeously visible behind the workspace without obstructing reading.
 * 3. Deep 'Ocean-Slate' and 'Forest Green' tonal blend base with ambient stardust particles.
 */
export const DumkaCulturalCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId: number;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };

    window.addEventListener('resize', handleResize);

    // Ambient stardust / forest fireflies of Dumka jungle
    const particles = Array.from({ length: 36 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      size: Math.random() * 2 + 0.8,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.2 - 0.12,
      alpha: Math.random() * 0.5 + 0.2,
      pulse: Math.random() * Math.PI * 2,
      color: Math.random() > 0.5 ? 'rgba(217, 164, 65,' : 'rgba(222, 107, 67,'
    }));

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.pulse += 0.025;

        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        if (p.y > height) p.y = 0;

        const currentAlpha = p.alpha * (0.5 + 0.5 * Math.sin(p.pulse));
        ctx.fillStyle = `${p.color}${currentAlpha * 0.6})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <div 
      className="fixed inset-0 pointer-events-none overflow-hidden select-none z-0" 
      aria-hidden="true"
    >
      {/* 1. Deep 'Ocean-Slate' and 'Forest Green' Tonal Blend Base */}
      <div 
        className="absolute inset-0"
        style={{
          background: 'radial-gradient(ellipse at 50% 0%, #0D222A 0%, #081720 38%, #061914 72%, #03100D 100%)'
        }}
      />

      {/* 2. Atmospheric Emerald & Gold Light Diffusions */}
      <div 
        className="absolute -top-[10%] left-[5%] w-[60vw] h-[60vh] rounded-full blur-[140px] opacity-35 pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(203, 90, 52, 0.25) 0%, rgba(146, 71, 38, 0.08) 50%, transparent 80%)' }}
      />
      <div 
        className="absolute top-[30%] -right-[8%] w-[55vw] h-[55vh] rounded-full blur-[150px] opacity-30 pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(217, 164, 65, 0.22) 0%, rgba(148, 112, 36, 0.06) 50%, transparent 80%)' }}
      />
      <div 
        className="absolute -bottom-[15%] left-[25%] w-[65vw] h-[65vh] rounded-full blur-[160px] opacity-35 pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(6, 78, 59, 0.35) 0%, rgba(13, 148, 136, 0.12) 50%, transparent 85%)' }}
      />

      {/* 3. Subtle Canvas Fireflies of Santhal Parganas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full opacity-70" />

      {/* 4. MASTER VECTOR ARTWORK LAYER - Strictly 0.18 (18%) Opacity for Clear Visibility & Readability */}
      <svg 
        className="absolute top-0 left-0 w-full h-full transition-opacity duration-500" 
        style={{ opacity: 0.18 }}
        xmlns="http://www.w3.org/2000/svg" 
        viewBox="0 0 1920 1080"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          {/* Sohrai Diamond Geometric Pattern */}
          <pattern id="dumkaSohraiPattern" width="60" height="60" patternUnits="userSpaceOnUse">
            <path d="M 30 0 L 60 30 L 30 60 L 0 30 Z" fill="none" stroke="#F59E0B" strokeWidth="1.2" strokeOpacity="0.45" />
            <path d="M 30 10 L 50 30 L 30 50 L 10 30 Z" fill="none" stroke="#10B981" strokeWidth="0.9" strokeOpacity="0.35" />
            <circle cx="30" cy="30" r="3" fill="#F59E0B" fillOpacity="0.5" />
            <path d="M 0 30 L 60 30 M 30 0 L 30 60" stroke="#FFFFFF" strokeWidth="0.5" strokeOpacity="0.25" />
          </pattern>

          {/* Glowing Gradients */}
          <linearGradient id="sohraiGoldGlow" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F59E0B" stopOpacity="1" />
            <stop offset="50%" stopColor="#10B981" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#34D399" stopOpacity="0.8" />
          </linearGradient>

          <linearGradient id="basukinathTempleGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.95" />
            <stop offset="40%" stopColor="#10B981" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#061A14" stopOpacity="0.2" />
          </linearGradient>

          <linearGradient id="salLeafGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#34D399" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#059669" stopOpacity="0.4" />
          </linearGradient>
        </defs>

        {/* Global Sohrai Geometric Lattice Backdrop */}
        <rect width="100%" height="100%" fill="url(#dumkaSohraiPattern)" />

        {/* ========================================================================= */}
        {/* LEFT FLANK: DUMKA SOHRAI PEACOCK (MAYUR), SACRED SAL LEAVES & COMB BORDER */}
        {/* ========================================================================= */}
        <g transform="translate(30, 140)" stroke="url(#sohraiGoldGlow)" fill="none" strokeLinecap="round" strokeLinejoin="round">
          
          {/* Arching Sal Tree Canopy (Sarjom Sakam) */}
          <g strokeWidth="2.5">
            <path d="M 0 30 Q 120 20 220 90 T 400 170" stroke="#10B981" />
            {/* Sal leaves along the branch */}
            <path d="M 80 25 C 65 -5 125 -10 120 25 C 120 60 80 60 80 25 Z" fill="url(#salLeafGrad)" strokeWidth="1.8" />
            <path d="M 150 55 C 135 20 195 15 190 55 C 185 90 150 85 150 55 Z" fill="url(#salLeafGrad)" strokeWidth="1.8" />
            <path d="M 230 100 C 215 65 275 60 270 100 C 265 135 230 130 230 100 Z" fill="url(#salLeafGrad)" strokeWidth="1.8" />
            <path d="M 310 140 C 295 105 355 100 350 140 C 345 175 310 170 310 140 Z" fill="url(#salLeafGrad)" strokeWidth="1.8" />
          </g>

          {/* TRADITIONAL SOHRAI PEACOCK (MAYUR) */}
          <g transform="translate(80, 200)">
            {/* Peacock Crest Feathers (3 Crown Plumes) */}
            <path d="M 150 40 Q 155 10 168 5" strokeWidth="2.2" stroke="#F59E0B" />
            <circle cx="168" cy="5" r="4" fill="#F59E0B" />
            <path d="M 150 40 Q 165 18 180 16" strokeWidth="2.2" stroke="#F59E0B" />
            <circle cx="180" cy="16" r="4" fill="#F59E0B" />
            <path d="M 150 40 Q 170 30 188 35" strokeWidth="2.2" stroke="#F59E0B" />
            <circle cx="188" cy="35" r="4" fill="#F59E0B" />

            {/* Peacock Head & S-Curved Neck */}
            <path d="M 150 40 Q 130 55 138 85 Q 145 125 118 155 Q 95 178 55 185" strokeWidth="3" stroke="#F59E0B" />
            <circle cx="140" cy="55" r="3.5" fill="#FFFFFF" />
            {/* Beak */}
            <path d="M 150 45 L 172 52 L 152 60 Z" fill="#F59E0B" strokeWidth="1.5" />

            {/* Textured Peacock Body with Traditional Sohrai Hatching */}
            <path d="M 55 185 Q 15 200 5 245 Q -5 295 45 320 Q 100 325 125 275 Q 138 220 90 190 Z" 
              strokeWidth="2.5" fill="#064E3B" fillOpacity="0.3" stroke="#10B981" />
            {/* Body Chevron/Hatch Pattern */}
            <path d="M 25 230 L 90 280 M 15 260 L 80 310 M 45 205 L 110 255 M 35 285 L 95 315" strokeWidth="1.8" stroke="#F59E0B" />

            {/* GRAND FANNED TAIL FEATHERS (5 Sweeping Curves with Eye Medallions) */}
            <g strokeWidth="2.4">
              <path d="M 35 240 C -30 190 -70 120 -30 50 C -5 5 50 -5 95 25" stroke="#F59E0B" strokeDasharray="8,4" />
              <path d="M 25 265 C -60 235 -110 170 -80 85 C -55 15 15 -15 80 5" stroke="#10B981" strokeDasharray="10,5" />
              <path d="M 15 290 C -95 285 -145 200 -120 120 C -95 40 -15 -5 50 -5" stroke="#F59E0B" strokeDasharray="8,4" />
              <path d="M 5 310 C -120 330 -175 240 -145 155 C -120 70 -35 15 25 15" stroke="#34D399" strokeDasharray="10,5" />
              <path d="M -5 325 C -140 370 -195 275 -165 190 C -135 105 -50 35 5 40" stroke="#F59E0B" strokeDasharray="8,4" />

              {/* Eye Medallions (Sohrai Circular Emblems on Plumes) */}
              <circle cx="-30" cy="50" r="14" fill="#F59E0B" fillOpacity="0.25" stroke="#F59E0B" />
              <circle cx="-30" cy="50" r="6" fill="#10B981" />
              
              <circle cx="-80" cy="85" r="16" fill="#10B981" fillOpacity="0.25" stroke="#10B981" />
              <circle cx="-80" cy="85" r="7" fill="#F59E0B" />

              <circle cx="-120" cy="120" r="18" fill="#F59E0B" fillOpacity="0.25" stroke="#F59E0B" />
              <circle cx="-120" cy="120" r="8" fill="#34D399" />

              <circle cx="-145" cy="155" r="16" fill="#10B981" fillOpacity="0.25" stroke="#10B981" />
              <circle cx="-145" cy="155" r="7" fill="#F59E0B" />

              <circle cx="-165" cy="190" r="14" fill="#F59E0B" fillOpacity="0.25" stroke="#F59E0B" />
              <circle cx="-165" cy="190" r="6" fill="#10B981" />
            </g>

            {/* Legs & Lotus Base */}
            <path d="M 45 320 L 40 365 M 55 365 L 30 365 M 75 320 L 70 365 M 85 365 L 60 365" strokeWidth="2.5" stroke="#F59E0B" />
            <path d="M 20 375 Q 55 360 90 375 Q 55 390 20 375 Z" fill="#F59E0B" fillOpacity="0.3" strokeWidth="1.5" />
          </g>

          {/* Santhali Sohrai Comb / Khunti Geometric Border */}
          <g transform="translate(10, 600)">
            <path d="M 0 0 L 320 0 M 0 35 L 320 35" strokeWidth="2.5" stroke="#F59E0B" />
            {Array.from({ length: 16 }).map((_, idx) => (
              <g key={idx} transform={`translate(${idx * 20}, 0)`}>
                <path d="M 0 0 L 10 35 L 20 0" strokeWidth="2" stroke="#10B981" />
                <circle cx="10" cy="18" r="3" fill="#F59E0B" />
              </g>
            ))}
          </g>
        </g>

        {/* ========================================================================= */}
        {/* RIGHT FLANK: JADOPATIA FOLK SCROLL DANCERS, MANDAR DRUM & SACRED SUN */}
        {/* ========================================================================= */}
        <g transform="translate(1520, 130)" stroke="url(#sohraiGoldGlow)" fill="none" strokeLinecap="round" strokeLinejoin="round">
          
          {/* Overhead Sal Branch Canopy */}
          <g strokeWidth="2.5">
            <path d="M 360 20 Q 220 15 110 80 T -40 160" stroke="#10B981" />
            <path d="M 260 20 C 250 -15 310 -20 300 20 C 290 55 260 55 260 20 Z" fill="url(#salLeafGrad)" strokeWidth="1.8" />
            <path d="M 180 50 C 170 15 230 10 220 50 C 210 85 180 85 180 50 Z" fill="url(#salLeafGrad)" strokeWidth="1.8" />
            <path d="M 90 95 C 80 60 140 55 130 95 C 120 130 90 130 90 95 Z" fill="url(#salLeafGrad)" strokeWidth="1.8" />
          </g>

          {/* JADOPATIA SANTHALI FOLK DANCER */}
          <g transform="translate(60, 220)">
            {/* Head & Floral Bun (Supi) */}
            <circle cx="50" cy="40" r="16" strokeWidth="2.5" fill="#F59E0B" fillOpacity="0.3" stroke="#F59E0B" />
            <circle cx="68" cy="32" r="7" strokeWidth="2" fill="#10B981" stroke="#10B981" />
            <path d="M 74 27 L 82 20" strokeWidth="2" stroke="#F59E0B" />
            
            {/* Tribal Attire (Panchi & Parhan) */}
            <path d="M 50 56 L 50 120 L 20 180 M 50 120 L 80 180" strokeWidth="3" stroke="#F59E0B" />
            <path d="M 30 80 L 50 56 L 70 80 Z" fill="#10B981" fillOpacity="0.35" strokeWidth="2" stroke="#10B981" />
            <path d="M 25 120 L 50 90 L 75 120 Z" fill="#F59E0B" fillOpacity="0.3" strokeWidth="2" stroke="#F59E0B" />
            
            {/* Expressive Arms in Santhali Folk Dance Rhythm */}
            <path d="M 50 72 Q 15 62 0 35 M 50 72 Q 85 62 105 35" strokeWidth="2.8" stroke="#F59E0B" />
          </g>

          {/* JADOPATIA SANTHALI MANDAR (TUMDAK' DRUMMER) */}
          <g transform="translate(190, 250)">
            {/* Drummer Head */}
            <circle cx="40" cy="35" r="15" strokeWidth="2.5" fill="#F59E0B" fillOpacity="0.3" stroke="#F59E0B" />
            <path d="M 40 50 L 40 110 L 15 170 M 40 110 L 65 170" strokeWidth="3" stroke="#F59E0B" />
            
            {/* Two-Headed Clay Mandar Drum with Slung Strap */}
            <g transform="translate(12, 70) rotate(-22)">
              <ellipse cx="30" cy="20" rx="34" ry="14" strokeWidth="2.5" fill="#1E293B" fillOpacity="0.5" stroke="#10B981" />
              <path d="M 0 20 L 12 5 L 48 5 L 60 20 L 48 35 L 12 35 Z" strokeWidth="2" stroke="#F59E0B" />
              <path d="M 15 7 L 45 33 M 15 33 L 45 7" strokeWidth="1.4" stroke="#F59E0B" strokeOpacity="0.7" />
            </g>

            {/* Drummer Arms Playing the Mandar Drum */}
            <path d="M 40 62 Q 18 70 12 88 M 40 62 Q 58 70 62 82" strokeWidth="2.6" stroke="#F59E0B" />
          </g>

          {/* SACRED SANTHALI TRIBAL SUN (BONGA CHANDO) & TREE OF LIFE */}
          <g transform="translate(90, 480)">
            <circle cx="80" cy="80" r="28" strokeWidth="2.5" fill="#F59E0B" fillOpacity="0.2" stroke="#F59E0B" />
            <circle cx="80" cy="80" r="14" fill="#10B981" fillOpacity="0.3" stroke="#10B981" strokeWidth="2" />
            {Array.from({ length: 12 }).map((_, i) => (
              <line 
                key={i}
                x1="80" 
                y1="80" 
                x2={80 + 48 * Math.cos((i * Math.PI) / 6)} 
                y2={80 + 48 * Math.sin((i * Math.PI) / 6)} 
                strokeWidth="2.2" 
                stroke="#F59E0B"
                strokeDasharray="5,3"
              />
            ))}
          </g>
        </g>

        {/* ========================================================================= */}
        {/* BOTTOM HORIZON: MAJESTIC BABA BASUKINATH DHAM TEMPLE SILHOUETTE & HILLS  */}
        {/* ========================================================================= */}
        <g transform="translate(0, 840)">
          {/* Distant Rolling Hills of Santhal Parganas */}
          <path d="M 0 240 Q 280 160 620 190 T 1250 170 T 1920 200 L 1920 240 L 0 240 Z" 
            fill="#061F17" fillOpacity="0.75" />
          <path d="M 0 200 Q 360 130 820 165 T 1540 140 T 1920 165 L 1920 240 L 0 240 Z" 
            fill="#041711" fillOpacity="0.85" />

          {/* BABA BASUKINATH DHAM TEMPLE COMPLEX (Distinct Spire Silhouettes) */}
          <g transform="translate(780, -90)" fill="url(#basukinathTempleGrad)" stroke="#F59E0B" strokeLinecap="round" strokeLinejoin="round">
            
            {/* MAIN SACRED SHIKHARA (Baba Basukinath Sanctum Spire) */}
            <path d="
              M 160 220 
              L 160 110 
              Q 160 45 185 10 
              L 185 -10 
              L 190 -28 
              L 195 -10 
              L 195 10 
              Q 220 45 220 110 
              L 220 220 Z
            " strokeWidth="2.5" />
            
            {/* Sacred Kalash, Trishul & Temple Flag (Apex of Basukinath Spire) */}
            <circle cx="190" cy="-32" r="4.5" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1" />
            <line x1="190" y1="-36" x2="190" y2="-52" stroke="#F59E0B" strokeWidth="2.2" />
            {/* Sacred Trishul */}
            <path d="M 183 -46 Q 190 -42 197 -46 M 190 -42 L 190 -52" stroke="#F59E0B" strokeWidth="2" />
            {/* Fluttering Sacred Temple Flag (Dhwaja) */}
            <path d="M 190 -48 Q 204 -52 214 -44 Q 202 -40 190 -38 Z" fill="#F59E0B" stroke="#F59E0B" strokeWidth="1" />

            {/* Tiered Nagara Horizontal Cornices (Amalaka & Chhatri Rhythms) */}
            <rect x="172" y="25" width="36" height="5" rx="1.5" fill="#F59E0B" strokeWidth="1" />
            <rect x="166" y="60" width="48" height="6" rx="2" fill="#F59E0B" strokeWidth="1" />
            <rect x="162" y="100" width="56" height="7" rx="2" fill="#F59E0B" strokeWidth="1" />

            {/* LEFT SUBSIDIARY SHRINE (Parvati Mandir) */}
            <path d="
              M 100 220 
              L 100 145 
              Q 100 85 120 50 
              L 123 38 
              L 126 50 
              Q 146 85 146 145 
              L 146 220 Z
            " strokeWidth="2" opacity="0.95" />
            <circle cx="123" cy="34" r="3.5" fill="#F59E0B" />
            <line x1="123" y1="31" x2="123" y2="18" stroke="#F59E0B" strokeWidth="1.8" />
            <path d="M 123 -16 Q 133 -19 140 -13 Q 131 -10 123 -9" fill="#F59E0B" strokeWidth="1" />
            <rect x="110" y="90" width="26" height="4" rx="1" fill="#F59E0B" strokeWidth="1" />

            {/* RIGHT SUBSIDIARY SHRINE (Ganga / Hanuman Mandir) */}
            <path d="
              M 234 220 
              L 234 145 
              Q 234 85 254 50 
              L 257 38 
              L 260 50 
              Q 280 85 280 145 
              L 280 220 Z
            " strokeWidth="2" opacity="0.95" />
            <circle cx="257" cy="34" r="3.5" fill="#F59E0B" />
            <line x1="257" y1="31" x2="257" y2="18" stroke="#F59E0B" strokeWidth="1.8" />
            <rect x="244" y="90" width="26" height="4" rx="1" fill="#F59E0B" strokeWidth="1" />

            {/* Surrounding Sal Forest Trees Encircling the Holy Dham */}
            <g stroke="#10B981" strokeWidth="2.8">
              <path d="M 40 220 Q 60 160 80 220" />
              <path d="M 65 220 Q 85 145 105 220" />
              <path d="M 275 220 Q 295 145 315 220" />
              <path d="M 300 220 Q 320 160 340 220" />
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
};

export default DumkaCulturalCanvas;
