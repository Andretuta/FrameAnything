// SVG Spinners, 3-dots-fade (MIT). CSS permite interromper o movimento nas preferências do estúdio.
export function ThreeDots({ size = 22 }: { size?: number }) {
  return <svg className="st-tres-pontos" width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="4" cy="12" r="3"/><circle cx="12" cy="12" r="3"/><circle cx="20" cy="12" r="3"/>
  </svg>;
}
