// The front page of an installation, and the face of the project. It is rendered at build time and
// calls no API, so it loads for anyone.
import type { Metadata } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import Link from "next/link";
import { Board } from "@/components/landing/board";
import { HAS_SERVER, REPO } from "@/lib/site";
import { cn } from "@/lib/utils";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display" });

export const metadata: Metadata = {
  title: "Ticket Alerts: a phone alert when your shows open for booking",
  description:
    "Open source, self-hosted. Watch a movie or theatre, say which shows count, and get an alert the moment they can be booked.",
};

const STEPS = [
  {
    title: "Paste a link",
    text: "A movie page or a theatre page. The theatre, city and open dates fill themselves in.",
  },
  {
    title: "Say what counts",
    text: "Dates, even ones not open yet. Formats, languages, a time window. Preview it first.",
  },
  {
    title: "Get the alert",
    text: "Through ntfy, which can ring past Do Not Disturb, or your browser. Once per show.",
  },
];

const LIMITS = [
  "It never books or pays. The alert hands you to the booking page.",
  "It reads only public showtime pages, at most 12 a minute, however many people use it.",
  "It does not pick rows or seats.",
  "It is for you and a few friends, not a public service.",
];

const COMMANDS = [
  `git clone ${REPO}.git && cd ticket-alerts`,
  "pnpm install",
  "docker compose -f docker-compose.dev.yml up -d --wait",
  "pnpm demo",
];

const heading = "font-(family-name:--font-display) font-bold tracking-tight text-balance";
const BUTTON =
  "rounded-lg px-5 py-3 font-medium focus-visible:outline-2 focus-visible:outline-offset-2";

export default function LandingPage() {
  return (
    <div className={display.variable}>
      <div className="bg-[#1c1440] text-[#f6f4ff]">
        <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          <p className={cn(heading, "text-lg")}>Ticket Alerts</p>
          <nav className="flex items-center gap-5 text-sm">
            <a href={REPO} className="underline-offset-4 hover:underline">
              GitHub
            </a>
            <Link href="/watches" className="rounded-lg border border-white/30 px-3.5 py-2">
              {HAS_SERVER ? "Open app" : "Open demo"}
            </Link>
          </nav>
        </header>

        <main className="mx-auto max-w-6xl px-5 pt-8 pb-20 sm:pt-12">
          <h1 className={cn(heading, "max-w-3xl text-4xl leading-[1.05] sm:text-7xl")}>
            Hear it the minute your seats go on sale.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-[#cbc5ee]">
            Booking sites tell you a film is out in your city. Ticket Alerts waits for the theatre,
            date, screen and hour you actually want.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {!HAS_SERVER && (
              <Link href="/watches" className={cn(BUTTON, "bg-[#ff6a4d] text-[#1c1440]")}>
                Try the demo
              </Link>
            )}
            <a
              href="#run"
              className={cn(
                BUTTON,
                HAS_SERVER ? "bg-[#ff6a4d] text-[#1c1440]" : "border border-white/30",
              )}
            >
              Run it yourself
            </a>
            <a href={REPO} className={cn(BUTTON, "border border-white/30")}>
              Read the code
            </a>
          </div>

          <section aria-label="Try a rule" className="mt-12">
            <Board />
            <p className="mt-6 text-sm text-[#a9a3c9]">
              A made-up film and theatres, so you can try the rule here.
            </p>
          </section>
        </main>
      </div>

      <div className="mx-auto grid max-w-6xl gap-20 px-5 py-20">
        <section aria-labelledby="how">
          <h2 id="how" className={cn(heading, "text-3xl sm:text-4xl")}>
            Set it up once
          </h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className="border-t-2 border-primary pt-4">
                <h3 className={cn(heading, "text-xl")}>
                  {index + 1}. {step.title}
                </h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="limits" className="grid gap-6 md:grid-cols-[1fr_2fr]">
          <h2 id="limits" className={cn(heading, "text-3xl sm:text-4xl")}>
            What it will not do
          </h2>
          <ul className="grid gap-3 text-lg leading-relaxed">
            {LIMITS.map((limit) => (
              <li key={limit} className="border-b pb-3">
                {limit}
              </li>
            ))}
          </ul>
        </section>

        <section id="run" aria-labelledby="run-title" className="grid scroll-mt-6 gap-5">
          <h2 id="run-title" className={cn(heading, "text-3xl sm:text-4xl")}>
            Run it yourself
          </h2>
          <p className="max-w-xl leading-relaxed text-muted-foreground">
            You need Node 24, pnpm 10 and Docker. The demo books nothing and contacts no booking
            site. For a real server, one script installs a release on Ubuntu.
          </p>
          <pre className="overflow-x-auto rounded-xl bg-[#1c1440] p-5 text-sm leading-7 text-[#f6f4ff]">
            <code>{COMMANDS.join("\n")}</code>
          </pre>
          <a href={`${REPO}#readme`} className="justify-self-start underline underline-offset-4">
            Full instructions in the README
          </a>
        </section>
      </div>

      <footer className="border-t">
        <p className="mx-auto max-w-6xl px-5 py-8 text-sm text-muted-foreground">
          Free and open source under the <a href={`${REPO}/blob/main/LICENSE`}>MIT license</a>. Not
          affiliated with or endorsed by BookMyShow.
        </p>
      </footer>
    </div>
  );
}
