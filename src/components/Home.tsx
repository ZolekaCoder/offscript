"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Clapperboard, Lightbulb, Loader2, Mic, Plus, Presentation } from "lucide-react";
import { api } from "@/lib/client";
import { Toast } from "./Toast";
import { Time } from "./Time";

type Project = { id: string; name: string; synthetic: boolean; created_at: string; step: string; current: boolean };

const FLOW = [
  { icon: Mic, th: "th-strategy", title: "Founder brief", text: "You answer a few questions about your business, in your own words.", x: "2%", y: "4%", r: "-2deg" },
  { icon: Presentation, th: "th-story", title: "Story discovery", text: "Your story, laid out as chapters built only from what you told us.", x: "50%", y: "12%", r: "1.5deg" },
  { icon: Lightbulb, th: "th-ideas", title: "Content ideas", text: "Diaries, POVs, experiments, behind the scenes. Not generic tips.", x: "8%", y: "38%", r: "1deg" },
  { icon: Clapperboard, th: "th-film", title: "Filming plan", text: "Shoots grouped so one session feeds several posts.", x: "54%", y: "46%", r: "-1.5deg" },
  { icon: CalendarDays, th: "th-cal", title: "Content calendar", text: "When to film and when to post, once you approve it.", x: "22%", y: "72%", r: "-0.5deg" },
];

export function Home({ projects }: { projects: Project[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<null | "create" | "example" | string>(null);
  const [toast, setToast] = useState<string | null>(null);

  async function go(action: "create" | "example" | "open", id?: string) {
    setBusy(id ?? action);
    try {
      const r = await api<{ id: string; fresh?: boolean }>("/api/projects", "POST", { action, id });
      if (action === "create") router.push("/onboarding");
      else if (action === "example") router.push(r.fresh ? "/onboarding" : "/business");
      else router.push("/business");
      router.refresh();
    } catch (e) {
      setToast((e as Error).message);
      setBusy(null);
    }
  }

  const real = projects.filter((p) => !p.synthetic);
  return (
    <div className="home">
      <nav className="home-nav" aria-label="Offscript">
        <span className="brand">Offscript</span>
        <div className="r">
          {projects.length > 0 && <a className="btn secondary small hide-sm" href="#projects">Your projects</a>}
          <button className="btn small" onClick={() => go("create")} disabled={!!busy}>Start my content strategy</button>
        </div>
      </nav>

      <main>
        <section className="hero" aria-labelledby="hero-title">
          <div>
            <div className="card hero-card">
              <i className="pin" aria-hidden />
              <h1 id="hero-title">Build the company. We&rsquo;ll help you tell its story.</h1>
              <p>Tell Offscript about your business. It finds the story in your work, turns it into ideas you can actually film, and fits them into the hours you really have. You approve every step.</p>
            </div>
            <div className="hero-cta">
              <button className="btn big" onClick={() => go("create")} disabled={!!busy}>
                {busy === "create" ? <Loader2 size={18} className="spin" aria-hidden /> : null} Start my content strategy
              </button>
              <button className="btn big secondary" onClick={() => go("example")} disabled={!!busy}>
                {busy === "example" ? <Loader2 size={18} className="spin" aria-hidden /> : null} Explore an example project
              </button>
            </div>
            <p className="hero-note">For any business: a bakery, a salon, a clinic, a clothing label, software. Your project starts empty. The example is a fictional business and is clearly marked.</p>
          </div>

          <div className="flow" aria-label="How Offscript works, in five steps">
            <svg className="thread" viewBox="0 0 600 560" preserveAspectRatio="none" aria-hidden>
              <path d="M120 70 C 260 40, 330 70, 410 110 S 300 240, 180 260 S 420 300, 470 330 S 300 450, 250 470" />
            </svg>
            {FLOW.map((f, i) => (
              <div key={f.title} className={`card fcard ${f.th}`} style={{ left: f.x, top: f.y, ["--r" as string]: f.r, animationDelay: `${300 + i * 380}ms` }}>
                <i className="pin" aria-hidden />
                <div className="ic"><f.icon size={20} aria-hidden /></div>
                <strong>{f.title}</strong>
                <span>{f.text}</span>
              </div>
            ))}
          </div>
        </section>

        {projects.length > 0 && (
          <section className="projects" id="projects" aria-labelledby="projects-title">
            <h2 id="projects-title">Your projects</h2>
            <div className="project-grid">
              {projects.map((p) => (
                <button key={p.id} className={`pcard ${p.synthetic ? "th-ideas" : "th-story"}`} onClick={() => go("open", p.id)} disabled={!!busy}>
                  <strong>{p.name}</strong>
                  <span className="p-meta">{p.synthetic ? "Example project · fictional data" : `Started `}{!p.synthetic && <Time iso={p.created_at} />}</span>
                  <span className="p-meta">Where you are: <b>{p.step}</b>{p.current ? " · open now" : ""}</span>
                </button>
              ))}
              <button className="pcard new" onClick={() => go("create")} disabled={!!busy}>
                <Plus size={20} aria-hidden />
                <strong>{real.length ? "Start another business" : "Start my content strategy"}</strong>
              </button>
            </div>
          </section>
        )}

        <section className="home-how" aria-label="What to expect">
          <div><strong>About ten minutes of questions.</strong> Skip anything optional. You don&rsquo;t need a website; you can just describe what you do.</div>
          <div><strong>Nothing is made up.</strong> Every statement shows where it came from: your answers, customer notes, or a clearly marked assumption.</div>
          <div><strong>Runs on free AI on this computer.</strong> No paid services, nothing posted anywhere. Nothing is final until you approve it.</div>
        </section>
      </main>
      <Toast msg={toast} kind="error" onDone={() => setToast(null)} />
    </div>
  );
}
