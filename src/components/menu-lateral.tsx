import Link from "next/link";
import type { ReactNode } from "react";
import { AlternadorDeTema } from "./alternador-de-tema";
import { MarcaJano } from "./marca-jano";
import { NavegacaoPrincipal } from "./navegacao-principal";

/**
 * O menu encostado na borda esquerda, da altura da janela (TRES-01).
 *
 * Ele substitui a pílula do topo e a coluna de navegação que morava dentro dos
 * 1.024 px. Com o menu na borda, a largura que sobrava dos dois lados num
 * monitor grande passa a ser do conteúdo.
 *
 * **Uma estrutura, dois arranjos.** A partir de 768 px é uma coluna da
 * altura da janela, presa ao rolar: marca, áreas e, no pé, o importar, o nome
 * e o tema. Presa porque a coluna de ação da Visão geral é alta, e um menu da
 * altura da página levaria o pé para baixo da dobra. Abaixo disso vira a barra do
 * topo, com a marca de um lado e o pé do outro. As áreas continuam na barra
 * fixa de baixo, como sempre foram no celular, porque o polegar alcança a base
 * da tela (TRES-01, AC 9).
 *
 * **A barra do topo é uma linha só.** O importar mostra o ícone no celular, e o
 * nome da pessoa é o único que encolhe, cortado com reticências. Quebrando em
 * duas linhas ela tomava do conteúdo a altura de outra barra.
 *
 * **O importar chega pronto, por `importar`.** Ele precisa de dados do banco e
 * de server actions, que são da camada `app`; o menu só decide onde ele fica.
 *
 * **Nada aqui é `h1`, `h3` ou `role="status"` visível.** Outras telas os
 * consultam sem escopo, e o menu está em todas elas.
 */
export function MenuLateral({
  nomeDaPessoa,
  importar,
}: {
  readonly nomeDaPessoa: string;
  readonly importar: ReactNode;
}) {
  return (
    <aside
      aria-label="Menu do Jano"
      className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 md:sticky md:top-0 md:h-dvh md:w-60 md:shrink-0 md:flex-col md:items-stretch md:justify-start md:gap-6 md:self-start md:overflow-y-auto md:border-r md:border-b-0 md:py-5"
    >
      {/* A marca leva para a home do ano, que é a porta de entrada do app. */}
      <Link
        href="/"
        className="flex min-h-11 shrink-0 items-center gap-2 rounded-pill text-[17px] font-medium tracking-[-0.02em] transition-colors duration-200 hover:text-primary-texto md:px-3"
      >
        <MarcaJano tamanho={24} />
        Jano
      </Link>

      <NavegacaoPrincipal />

      <div className="flex min-w-0 items-center gap-2 md:mt-auto md:flex-col md:items-stretch">
        {importar}
        <div className="flex min-w-0 items-center gap-3 md:justify-between md:pl-3">
          <p className="min-w-0 text-[15px] text-ink-muted max-md:truncate">{nomeDaPessoa}</p>
          <AlternadorDeTema />
        </div>
      </div>
    </aside>
  );
}
