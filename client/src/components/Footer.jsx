import { Link } from 'react-router-dom';
import { tools } from '../tools';

export default function Footer() {
  return (
    <footer className="mt-20 border-t border-gray-100 bg-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2 md:grid-cols-4">
        <div className="sm:col-span-2 md:col-span-1">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-white font-heading font-extrabold">
              P
            </span>
            <span className="font-heading text-lg font-extrabold">
              PDF<span className="text-brand">ly</span>
            </span>
          </div>
          <p className="mt-3 max-w-xs text-sm text-gray-500">
            Every tool you need to work with PDFs and documents, in one place. Free and easy to use.
          </p>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-ink">Convert</h4>
          <ul className="mt-3 space-y-2 text-sm text-gray-500">
            {tools.slice(0, 2).concat(tools[5]).map((t) => (
              <li key={t.id}>
                <Link to={`/tool/${t.id}`} className="hover:text-brand">
                  {t.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-ink">Organize</h4>
          <ul className="mt-3 space-y-2 text-sm text-gray-500">
            {tools.slice(2, 5).map((t) => (
              <li key={t.id}>
                <Link to={`/tool/${t.id}`} className="hover:text-brand">
                  {t.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-ink">About</h4>
          <ul className="mt-3 space-y-2 text-sm text-gray-500">
            <li>Files are processed securely</li>
            <li>Auto-deleted after 10 minutes</li>
            <li>50MB max file size</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-gray-100 py-5 text-center text-sm text-gray-400">
        © {new Date().getFullYear()} PDFly. Built as an iLovePDF-style demo.
      </div>
    </footer>
  );
}
