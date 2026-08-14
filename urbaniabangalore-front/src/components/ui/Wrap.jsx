export function Wrap({ children, className = "" }) {
  return (
    <div className={`w-[min(1180px,calc(100%-48px))] mx-auto ${className}`}>
      {children}
    </div>
  );
}