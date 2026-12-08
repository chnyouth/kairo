import { BACKGROUND_PRESETS } from '@bentodesk/shared';
import { useWorkbenchStore } from '../../stores/workbenchStore';

export function BackgroundLayer() {
  const theme = useWorkbenchStore((s) => s.theme);
  const background = useWorkbenchStore((s) => s.background);
  const nativeGlassSupported = useWorkbenchStore((s) => s.nativeGlassSupported);

  const preset =
    BACKGROUND_PRESETS.find((p) => p.id === background.presetId) ?? BACKGROUND_PRESETS[0];
  const presetCss = theme === 'dark' ? preset.darkCss : preset.lightCss;

  const isTransparent = background.type === 'transparent';
  const hasImage = background.type === 'image' && background.imageUrl.trim().length > 0;

  const blurPx = Math.max(0, Math.min(24, background.blur));
  const dimAlpha = Math.max(0, Math.min(75, background.dim)) / 100;

  let baseStyle: React.CSSProperties;
  if (isTransparent) {
    if (nativeGlassSupported) {
      baseStyle = { background: 'transparent' };
    } else {
      baseStyle = {
        background:
          theme === 'dark'
            ? 'radial-gradient(900px 600px at 18% 12%, rgba(99, 102, 241, 0.16), transparent 60%), radial-gradient(800px 540px at 82% 85%, rgba(14, 165, 233, 0.14), transparent 58%), linear-gradient(145deg, #10121a 0%, #161925 100%)'
            : 'radial-gradient(900px 600px at 18% 12%, rgba(56, 189, 248, 0.14), transparent 60%), radial-gradient(800px 540px at 82% 85%, rgba(129, 140, 248, 0.12), transparent 58%), linear-gradient(145deg, #edf1f7 0%, #f5f7fb 100%)',
      };
    }
  } else if (background.type === 'solid') {
    baseStyle = { background: background.solidColor || '#0b1120' };
  } else if (hasImage) {
    baseStyle = {
      backgroundImage: `url("${background.imageUrl}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundRepeat: 'no-repeat',
    };
  } else {
    baseStyle = { background: presetCss };
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden [contain:strict]" aria-hidden="true">
      <div
        className="absolute inset-0 transition-[background,filter] duration-300"
        style={{
          ...baseStyle,
          filter: !isTransparent && blurPx > 0 ? `blur(${blurPx}px)` : undefined,
          transform: !isTransparent && blurPx > 0 ? 'scale(1.06)' : undefined,
        }}
      />

      {dimAlpha > 0 && (
        <div
          className="absolute inset-0 transition-colors duration-200"
          style={{
            backgroundColor:
              theme === 'dark'
                ? `rgba(6, 10, 20, ${dimAlpha})`
                : `rgba(248, 250, 255, ${dimAlpha})`,
          }}
        />
      )}
    </div>
  );
}
