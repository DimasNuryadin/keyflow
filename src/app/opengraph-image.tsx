import { ImageResponse } from 'next/og';

export const dynamic = 'force-static';
export const alt = 'Keyflow — MIDI Piano Visualizer & Learning Studio';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/**
 * Dynamic Open Graph social preview card (1200×630) for search & social sharing.
 */
export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background:
          'radial-gradient(ellipse 70% 55% at 50% 85%, rgba(239,68,68,0.28), #040406 72%)',
        color: '#E8E4DC',
        fontFamily: 'sans-serif',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '24px',
          marginBottom: '28px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '88px',
            height: '88px',
            borderRadius: '22px',
            background: '#0D0F14',
            border: '2px solid rgba(255,255,255,0.14)',
            gap: '8px',
          }}
        >
          <div
            style={{
              width: '12px',
              height: '38px',
              borderRadius: '6px',
              background: '#E8E4DC',
            }}
          />
          <div
            style={{
              width: '12px',
              height: '54px',
              borderRadius: '6px',
              background: 'linear-gradient(180deg, #F59E0B 0%, #EF4444 100%)',
            }}
          />
          <div
            style={{
              width: '12px',
              height: '32px',
              borderRadius: '6px',
              background: 'rgba(232,228,220,0.58)',
            }}
          />
        </div>
        <div
          style={{
            fontSize: '76px',
            fontWeight: 700,
            letterSpacing: '-0.04em',
            color: '#E8E4DC',
          }}
        >
          Keyflow
        </div>
      </div>

      <div
        style={{
          fontSize: '30px',
          color: '#9DA2B0',
          textAlign: 'center',
          maxWidth: '820px',
          lineHeight: 1.35,
        }}
      >
        MIDI Piano Visualizer & Interactive Music Learning Studio
      </div>

      <div
        style={{
          display: 'flex',
          gap: '16px',
          marginTop: '44px',
          fontSize: '18px',
          color: '#D4D0C8',
        }}
      >
        <span
          style={{
            padding: '8px 18px',
            borderRadius: '999px',
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.12)',
          }}
        >
          Elemental FX
        </span>
        <span
          style={{
            padding: '8px 18px',
            borderRadius: '999px',
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.12)',
          }}
        >
          Web MIDI + QWERTY
        </span>
        <span
          style={{
            padding: '8px 18px',
            borderRadius: '999px',
            background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.12)',
          }}
        >
          Grand Staff Sync
        </span>
      </div>
    </div>,
    { ...size },
  );
}
