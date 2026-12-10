interface AmbientBackdropProps {
  variant: 'hero' | 'workspace';
}

export function AmbientBackdrop({ variant }: AmbientBackdropProps) {
  const isHero = variant === 'hero';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#fbfcfe]"
    >
      {/* Unified Soft Radial Wash */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${
          isHero ? 'opacity-100' : 'opacity-65'
        }`}
        style={{
          background:
            'radial-gradient(ellipse 80% 50% at 20% 0%, rgba(99, 102, 241, 0.08), transparent 65%), radial-gradient(ellipse 70% 50% at 85% 10%, rgba(139, 92, 246, 0.07), transparent 60%), radial-gradient(ellipse 90% 45% at 50% 95%, rgba(59, 130, 246, 0.05), transparent 70%)',
        }}
      />

      {/* Subtle Technological Grid Texture */}
      <div
        className={`app-ambient-grid absolute inset-0 transition-opacity duration-500 ${
          isHero ? 'opacity-95' : 'opacity-45'
        }`}
      />

      {/* Soft Blurred Floating Gradient Orbs */}
      <div
        className={`home-orb-animate absolute -top-28 left-[6%] h-96 w-96 rounded-full bg-indigo-200/35 blur-3xl transition-opacity duration-500 ${
          isHero ? 'opacity-100' : 'opacity-40'
        }`}
      />
      <div
        className={`home-orb-animate-delayed absolute top-12 right-[4%] h-[26rem] w-[26rem] rounded-full bg-violet-200/30 blur-3xl transition-opacity duration-500 ${
          isHero ? 'opacity-100' : 'opacity-35'
        }`}
      />
      <div
        className={`absolute bottom-[-6rem] left-[38%] h-80 w-80 rounded-full bg-blue-100/40 blur-3xl transition-opacity duration-500 ${
          isHero ? 'opacity-90' : 'opacity-35'
        }`}
      />

      {/* Subtle Desktop-Only 3D Geometric Glass Accents */}
      <div
        className={`hidden lg:block [perspective:1100px] transition-opacity duration-500 ${
          isHero ? 'opacity-100' : 'opacity-25'
        }`}
      >
        <div className="home-shape-float absolute top-28 left-[47%] h-14 w-14 rounded-xl border border-indigo-200/50 bg-white/45 backdrop-blur-sm shadow-xs" />
        <div className="home-shape-float absolute bottom-24 right-[4%] h-16 w-16 rounded-2xl border border-violet-200/50 bg-indigo-50/40 backdrop-blur-sm shadow-xs [animation-delay:1.5s]" />
      </div>
    </div>
  );
}
