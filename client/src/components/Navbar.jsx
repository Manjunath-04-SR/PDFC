import { Link, NavLink } from 'react-router-dom';
import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { tools } from '../tools';

export default function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-gray-100 bg-white/90 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
        <Link to="/" className="flex items-center gap-2" onClick={() => setOpen(false)}>
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-white font-heading font-extrabold">
            P
          </span>
          <span className="font-heading text-xl font-extrabold tracking-tight">
            PDF<span className="text-brand">ly</span>
          </span>
        </Link>

        {/* Desktop links */}
        <ul className="hidden items-center gap-1 md:flex">
          {tools.map((t) => (
            <li key={t.id}>
              <NavLink
                to={`/tool/${t.id}`}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive ? 'text-brand' : 'text-gray-600 hover:text-brand'
                  }`
                }
              >
                {t.short}
              </NavLink>
            </li>
          ))}
        </ul>

        {/* Mobile toggle */}
        <button
          className="grid h-10 w-10 place-items-center rounded-lg text-ink md:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-label="Toggle menu"
        >
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </nav>

      {/* Mobile menu */}
      {open && (
        <ul className="grid gap-1 border-t border-gray-100 bg-white px-4 py-3 md:hidden">
          {tools.map((t) => (
            <li key={t.id}>
              <NavLink
                to={`/tool/${t.id}`}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `block rounded-lg px-3 py-2.5 text-sm font-medium ${
                    isActive ? 'bg-mist text-brand' : 'text-gray-700'
                  }`
                }
              >
                {t.title}
              </NavLink>
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}
