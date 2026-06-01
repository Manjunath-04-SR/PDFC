import { Link } from 'react-router-dom';
import { ShieldCheck, Zap, Clock } from 'lucide-react';
import { tools } from '../tools';
import ToolCard from '../components/ToolCard';

export default function Home() {
  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-brand/10 blur-3xl" />
        </div>
        <div className="mx-auto max-w-3xl px-4 pb-4 pt-16 text-center md:pt-24">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/10 px-3 py-1 text-xs font-semibold text-brand">
            <Zap size={13} /> Fast, free & secure
          </span>
          <h1 className="mt-5 font-heading text-4xl font-extrabold leading-tight tracking-tight text-ink md:text-5xl">
            Every tool you need to <span className="text-brand">work with PDFs</span>
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base text-gray-500 md:text-lg">
            Convert, merge, split and compress your documents in seconds. All the tools you need,
            100% free and easy to use.
          </p>
          <div className="mt-7 flex items-center justify-center gap-3">
            <a href="#tools" className="btn-primary">
              Explore tools
            </a>
            <Link to="/tool/word-to-pdf" className="btn-ghost">
              Word → PDF
            </Link>
          </div>
        </div>
      </section>

      {/* Tool grid */}
      <section id="tools" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-12 md:py-16">
        <h2 className="font-heading text-2xl font-bold text-ink">Choose a tool</h2>
        <p className="mt-1 text-sm text-gray-500">Pick what you need and upload your file.</p>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map((tool, i) => (
            <ToolCard key={tool.id} tool={tool} index={i} />
          ))}
        </div>
      </section>

      {/* Trust strip */}
      <section className="mx-auto max-w-6xl px-4 pb-4">
        <div className="grid gap-5 rounded-3xl bg-white p-6 shadow-card sm:grid-cols-3 md:p-8">
          <Feature icon={ShieldCheck} title="Secure by default" text="Your files are processed privately and never shared." />
          <Feature icon={Clock} title="Auto-deleted" text="Uploads are removed from our servers after 10 minutes." />
          <Feature icon={Zap} title="No sign-up" text="Use every tool instantly — no account required." />
        </div>
      </section>
    </div>
  );
}

function Feature({ icon: Icon, title, text }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
        <Icon size={22} />
      </span>
      <div>
        <h3 className="font-heading text-base font-bold text-ink">{title}</h3>
        <p className="mt-0.5 text-sm text-gray-500">{text}</p>
      </div>
    </div>
  );
}
