"use client";
import { MapPinCheck, Plus, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
export default function Navbar() {
  const path = usePathname(),
    [open, setOpen] = useState(false);
  return (
    <header className="top">
      <div className="wrap nav">
        <Link href="/" className="brand">
          <span>
            <MapPinCheck size={24} />
          </span>
          CivicSafe
        </Link>
        <nav className={open ? "links show" : "links"}>
          {[
            ["/", "Overview"],
            ["/dashboard", "Track report"],
            ["/transparency", "Case map & data"],
            ["/about", "About"],
            ["/contact", "Contact"],
          ].map(([href, name]) => (
            <Link
              key={href}
              aria-current={path === href ? "page" : undefined}
              href={href}
            >
              {name}
            </Link>
          ))}
        </nav>
        <Link href="/report" className="primary">
          <Plus size={17} />
          Report issue
        </Link>
        <button
          type="button"
          className="toggle"
          aria-label="Navigation"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}
