import type { ReactNode } from 'react';

interface WorkbenchCardProps {
  children: ReactNode;
  className?: string;
}

export function WorkbenchCard({ children, className = '' }: WorkbenchCardProps) {
  return <div className={`liquid-glass ${className}`}>{children}</div>;
}
