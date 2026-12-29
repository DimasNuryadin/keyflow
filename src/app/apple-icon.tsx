import { ImageResponse } from 'next/og';

export const dynamic = 'force-static';
export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

/**
 * Generated 180×180 Apple Touch Icon for iOS/iPadOS home screens.
 */
export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#0B0C10',
        borderRadius: '38px',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
        }}
      >
        <div
          style={{
            width: '24px',
            height: '82px',
            borderRadius: '12px',
            background: '#E8E4DC',
          }}
        />
        <div
          style={{
            width: '24px',
            height: '116px',
            borderRadius: '12px',
            background: 'linear-gradient(180deg, #F59E0B 0%, #EF4444 60%, #B91C1C 100%)',
          }}
        />
        <div
          style={{
            width: '24px',
            height: '70px',
            borderRadius: '12px',
            background: 'rgba(232,228,220,0.58)',
          }}
        />
      </div>
    </div>,
    { ...size },
  );
}
