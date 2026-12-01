export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <rect width="40" height="40" rx="11" fill="#053874" />
      <text x="20" y="25.5" textAnchor="middle" fontFamily="Inter, system-ui, sans-serif" fontSize="15" fontWeight="900" fill="#ffffff">JK</text>
    </svg>
  );
}
