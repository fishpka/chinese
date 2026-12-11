export default function Hero({ messages }) {
  return (
    <section className="hero-section mx-auto grid max-w-7xl px-5 pb-6 pt-7 sm:px-8 lg:px-12 lg:pb-10 lg:pt-14">
      <div>
        <p className="label">
          {messages.heroLabel}
        </p>
        <h1 className="mt-3 max-w-4xl text-[clamp(1.75rem,4.4vw,3.9rem)] font-medium leading-[1.08] tracking-[-0.045em]">
          {messages.heroTitle}
          <span className="block text-accent dark:text-accent-soft">{messages.heroAccent}</span>
        </h1>
        <p className="mt-3 max-w-xl text-base leading-8 text-muted dark:text-muted-dark sm:text-lg">
          {messages.heroBody}
        </p>
      </div>
    </section>
  );
}

export function SearchMethod({ messages }) {
  return (
    <aside id="method" className="scroll-mt-28 mt-12 border-t border-line pt-6 dark:border-line-dark">
      <h2 className="text-lg font-medium">{messages.methodLabel}</h2>
      <p className="mt-2 max-w-prose text-sm leading-7 text-muted dark:text-muted-dark">{messages.method}</p>
    </aside>
  );
}
