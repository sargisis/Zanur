import type { ReactNode } from 'react'

// Строка «название - значение» внутри <dl className="facts">.
export default function Fact({ name, children }: { name: ReactNode; children?: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      {children !== undefined && <dd>{children}</dd>}
    </div>
  )
}
