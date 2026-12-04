import type { ReactNode } from 'react'
import { PAGE_NAMES, type WorkspacePage } from '../WorkspaceNav'
import './titulo-da-tela.css'

/**
 * O título grande da tela, como nos apps do iPhone (04/12/2026).
 *
 * No computador o nome da tela mora no topo. No celular o topo não tem espaço: com o botão
 * "Conectar Deriv" (ou um saldo grande) o nome sai de lá, e telas sem título próprio
 * (Relatórios, Gerenciamento, Multiplicadores) ficavam sem nome nenhum — os Multiplicadores eram
 * iguais ao Manual. Este título aparece só nesse caso (titulo-da-tela.css): nunca os dois juntos.
 * `children` vai à direita do título (o botão do relatório simulado, por exemplo).
 */
export function TituloDaTela({ tela, children }: { tela: WorkspacePage; children?: ReactNode }) {
  return (
    <div className="tt-grande">
      <h1>{PAGE_NAMES[tela]}</h1>
      {children}
    </div>
  )
}
