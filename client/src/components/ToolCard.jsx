import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export default function ToolCard({ tool, index = 0 }) {
  const Icon = tool.icon;
  return (
    <Link
      to={`/tool/${tool.id}`}
      className="group relative flex animate-fade-up flex-col rounded-2xl border border-gray-100 bg-white p-6 shadow-card transition duration-200 hover:-translate-y-1 hover:border-transparent hover:shadow-hover"
      style={{ animationDelay: `${index * 60}ms` }}
    >
      <span
        className="grid h-12 w-12 place-items-center rounded-xl transition group-hover:scale-110"
        style={{ backgroundColor: `${tool.color}15`, color: tool.color }}
      >
        <Icon size={24} />
      </span>

      <h3 className="mt-4 font-heading text-lg font-bold text-ink">{tool.title}</h3>
      <p className="mt-1.5 flex-1 text-sm leading-relaxed text-gray-500">{tool.description}</p>

      <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand opacity-0 transition group-hover:opacity-100">
        Open tool
        <ArrowRight size={15} className="transition group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}
