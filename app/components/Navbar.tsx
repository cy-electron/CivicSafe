"use client";
// import { LanguagePicker } from "@/app/components/Language";
import { T } from "@/app/components/Language";
import { MapPinCheck, Plus, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
export default function Navbar() {
  const path = usePathname(),
    [open, setOpen] = useState(false);
  return (
    <header
      className="top"
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <div className="wrap nav">
        <Link href="/" className="brand">
          <span>
            <MapPinCheck size={24} />
          </span>
          CivicSafe
        </Link>
        <nav id="site-nav" className={open ? "links show" : "links"}>
          {[
            ["/", "Home"],
            ["/dashboard", "Track report"],
            ["/transparency", "Explore cases"],
            ["/about", "About"],
            ["/contact", "Contact"],
          ].map(([href, name]) => (
            <Link
              key={href}
              aria-current={path === href ? "page" : undefined}
              href={href}
            >
              <T text={name} />
            </Link>
          ))}
        </nav>
        <Link href="/report" className="primary">
          <Plus size={17} />
          <T text={"Report issue"} />
        </Link>
        {/* <LanguagePicker /> */}
        <button
          type="button"
          className="toggle"
          aria-label="Navigation"
          aria-controls="site-nav"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}
