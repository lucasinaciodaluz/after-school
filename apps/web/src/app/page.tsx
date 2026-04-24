import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <header className="w-full px-6 py-6 sm:px-10">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <span className="font-serif text-xl tracking-tight">
            After School
          </span>
          <Link
            href="/onboarding"
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            Começar
          </Link>
        </div>
      </header>

      <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-6 py-20 text-center sm:px-10">
        <span className="mb-6 rounded-full bg-muted px-4 py-1.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Pré-alfabetização em casa
        </span>

        <h1 className="font-serif text-4xl leading-[1.1] tracking-tight sm:text-6xl">
          Um caminho no ritmo
          <br />
          <span className="italic">da sua família.</span>
        </h1>

        <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground sm:text-xl">
          Atividades, leituras e rotinas sugeridas com carinho — adaptadas à
          idade, aptidões e rotina do seu filho. Para pais que querem a
          segurança de estar no caminho certo, sem virar um fardo.
        </p>

        <div className="mt-10 flex flex-col items-center gap-3 sm:flex-row">
          <Link
            href="/onboarding"
            className={buttonVariants({
              size: "lg",
              className: "h-12 rounded-full px-8 text-base",
            })}
          >
            Começar agora
          </Link>
          <Link
            href="#como-funciona"
            className={buttonVariants({
              variant: "ghost",
              size: "lg",
              className: "h-12 rounded-full px-8 text-base",
            })}
          >
            Como funciona
          </Link>
        </div>
      </section>

      <section
        id="como-funciona"
        className="mx-auto w-full max-w-5xl px-6 py-20 sm:px-10"
      >
        <div className="grid gap-8 sm:grid-cols-3">
          {[
            {
              n: "01",
              t: "Conte-nos sobre seu filho",
              d: "Idade, aptidões que você percebe, rotina da semana. Nada de questionário longo.",
            },
            {
              n: "02",
              t: "Receba sugestões personalizadas",
              d: "A IA propõe atividades simples de 10–20 minutos, usando o que você já tem em casa.",
            },
            {
              n: "03",
              t: "Acompanhe, sem peso",
              d: "Marque o que funcionou. As próximas sugestões aprendem com a rotina real da família.",
            },
          ].map((step) => (
            <div key={step.n} className="flex flex-col gap-3">
              <span className="font-serif text-sm text-primary">{step.n}</span>
              <h3 className="font-serif text-xl">{step.t}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {step.d}
              </p>
            </div>
          ))}
        </div>
      </section>

      <footer className="w-full border-t border-border/60 px-6 py-6 sm:px-10">
        <div className="mx-auto flex max-w-5xl items-center justify-between text-xs text-muted-foreground">
          <span>After School</span>
          <span>Feito com cuidado.</span>
        </div>
      </footer>
    </main>
  );
}
