import { CoffeeLink } from "./Coffee";
import { InstallCadence } from "./InstallCadence";
import { useTranslation } from "react-i18next";
import { useEffect, useState, useRef, type CSSProperties } from "react";
import {
  ArrowRight,
  ArrowDown,
  ChartNoAxesCombined,
  Check,
  History,
  LayoutGrid,
  Menu,
  Plus,
  RotateCcw,
  X,
  CalendarDays,
} from "lucide-react";
import { tr, fmt, locale, LanguagePicker } from "./i18n";
import { ThemeToggle } from "./Theme";
import { Liquid } from "./Overview";
import "./landing.css";

const examples = [
  {
    title: "Steps",
    icon: "steps.svg",
    unit: "steps",
    color: "#77e9c2",
    goal: 10000,
    add: 500,
    values: [
      2200, 4900, 3700, 6200, 5500, 7000, 4600, 5900, 4200, 5800, 5000, 6900,
      6500, 8240,
    ],
  },
  {
    title: "Reading",
    icon: "books.png",
    unit: "pages",
    color: "#c1a0ff",
    goal: 30,
    add: 5,
    values: [9, 17, 14, 24, 16, 11, 22, 17, 27, 19, 25, 15, 20, 24],
  },
  {
    title: "Water",
    icon: "droplet.png",
    unit: "L",
    color: "#76c6ff",
    goal: 2.5,
    add: 0.25,
    values: [
      0.5, 1.1, 0.8, 1.5, 1.35, 1.85, 1.6, 1.1, 1.55, 1.3, 1.6, 2.1, 1.65, 2,
    ],
  },
];
function Spark({ index, values }: { index: number; values: number[] }) {
  const y = values.map(
    (n) => 72 - (64 * n) / Math.max(examples[index].goal, ...values),
  );
  const path = y
    .slice(1)
    .reduce(
      (d, v, i) =>
        d +
        " C" +
        (i * 20 + 10) +
        " " +
        y[i] +
        " " +
        (i * 20 + 10) +
        " " +
        v +
        " " +
        (i * 20 + 20) +
        " " +
        v,
      "M0 " + y[0],
    );
  return (
    <svg
      className="spark"
      viewBox="-5 0 270 76"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {index === 1 ? (
        y.map((v, i) => (
          <rect
            key={i}
            x={i * 19 + 1}
            y={v}
            width="12"
            height={75 - v}
            fill="currentColor"
            rx="3"
          />
        ))
      ) : (
        <>
          <defs>
            <linearGradient id={"shade" + index} x2="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".33" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={path + " V76 H0 Z"} fill={"url(#shade" + index + ")"} />
          <path
            d={path}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            vectorEffect="non-scaling-stroke"
          />
          <circle cx={260} cy={y.at(-1)} r={4} fill="currentColor" />
        </>
      )}
    </svg>
  );
}

function Preview() {
  const [tab, select] = useState(0);
  const [logs, log] = useState(() => examples.map(() => 0));
  const tabs = ["Overview", "Insights", "History"];
  return (
    <div id="preview" className="sample">
      <div className="sample-head">
        <div className="sample-tabs">
          {tabs.map((name, i) => {
            const Icon = [LayoutGrid, ChartNoAxesCombined, History][i];
            return (
              <button
                key={name}
                aria-pressed={tab === i}
                onClick={() => select(i)}
              >
                <Icon size={16} />
                {tr(name)}
              </button>
            );
          })}
        </div>
        <div className="sample-note">
          {tr("Sample data")}
          <button
            title={tr("Reset preview")}
            aria-label={tr("Reset preview")}
            disabled={!logs.some(Boolean) && tab === 0}
            onClick={() => {
              log(examples.map(() => 0));
              select(0);
            }}
          >
            <RotateCcw size={15} />
          </button>
        </div>
      </div>
      <div className="sample-grid" key={tab}>
        {examples.map((item, i) => {
          const unit = tr(item.unit),
            name = tr(item.title);
          const additions = logs[i];
          const value = item.values[13] + item.add * additions;
          const history = [...item.values.slice(0, 13), value];
          const mean = history.reduce((a, b) => a + b) / history.length;
          const amount = fmt(item.add) + " " + unit;
          return (
            <div
              className="sample-card"
              key={name}
              style={{ "--tone": item.color } as CSSProperties}
            >
              <div className="sample-name">
                <img src={"/emoji/" + item.icon} alt="" />
                {name}
                {tab === 0 && (
                  <button
                    title={tr("Add {{amount}}", { amount })}
                    aria-label={tr("Add {{amount}}", { amount })}
                    onClick={() =>
                      log((prev) => prev.map((n, j) => (j === i ? n + 1 : n)))
                    }
                  >
                    <Plus size={19} />
                  </button>
                )}
              </div>
              {tab === 2 ? (
                <div className="sample-history">
                  {history
                    .slice(-3)
                    .reverse()
                    .map((n, j) => (
                      <div key={j}>
                        <CalendarDays size={16} />
                        {tr(["Today", "Yesterday", "Two days ago"][j])}
                        <span>
                          {fmt(n)} {unit}
                        </span>
                      </div>
                    ))}
                </div>
              ) : (
                <>
                  <div className="sample-value" aria-live="polite">
                    <span key={value}>
                      {tab === 0 ? fmt(value) : fmt(+mean.toFixed(2))}
                    </span>{" "}
                    {tab === 0 && "/ " + fmt(item.goal)} {unit}
                  </div>
                  <Spark index={i} values={history} />
                  <div className="sample-progress">
                    {tab === 0 ? (
                      <>
                        <span>
                          {value >= item.goal ? (
                            <Check size={16} />
                          ) : (
                            Math.floor((value / item.goal) * 100) + "%"
                          )}
                        </span>
                        {tr("Daily goal")}
                        <Liquid
                          value={value}
                          tracker={{
                            name,
                            unit,
                            goal: item.goal,
                            weekly: false,
                          }}
                        />
                      </>
                    ) : (
                      tr("Average over 14 days")
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
      <p>
        {tr(
          [
            "Try the + buttons to log a sample entry.",
            "See how your entries change each daily average.",
            "Review your last three days at a glance.",
          ][tab],
        )}
      </p>
    </div>
  );
}

const steps = [
  [
    "running_shoe",
    "Choose a habit",
    "Pick an activity or create your own. Track walks in steps, runs in kilometers or reading in pages.",
  ],
  [
    "calendar",
    "Set your pace",
    "Choose a daily or weekly goal. You can also skip the target and simply see what happens.",
  ],
  [
    "chart_increasing",
    "See what changes",
    "Log a little each day. Compare two habits to see how they change together over time.",
  ],
];
const questions = [
  [
    "Is Cadence free?",
    "Yes. You can create an account, track your habits and explore your progress for free.",
  ],
  [
    "Can I track something unusual?",
    "Yes. Create a tracker with your own name, unit, schedule and chart. You can change them later.",
  ],
  [
    "Can I use Cadence on my phone?",
    "Yes. Open webcadence.app in your mobile browser and sign in to see the same trackers you use on your computer.",
  ],
  [
    "Will the sample entries appear in my account?",
    "No. The preview runs in this page only. Your own dashboard starts with the activities you choose.",
  ],
];
function Brand() {
  return (
    <a className="brand" href="#top">
      <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true">
        <path
          d="M4 17v4m7-10v16M18 6v24m7-18v12m7-9v5"
          fill="none"
          stroke="#82f1ca"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </svg>
      Cadence
    </a>
  );
}

export function Landing({ local = false }: { local?: boolean }) {
  useTranslation();
  const [menu, toggle] = useState(false);
  const root = useRef<HTMLElement>(null);
  const language = locale();
  useEffect(() => {
    document.title = tr("Cadence · Daily habit tracker & weekly goals");
    return () => {
      document.title = "Cadence · " + tr("Personal tracker");
    };
  }, [language]);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (items) =>
        items.forEach((item) => {
          if (item.isIntersecting) {
            item.target.classList.add("shown");
            observer.unobserve(item.target);
          }
        }),
      { threshold: 0.1 },
    );
    root.current
      ?.querySelectorAll(".reveal")
      .forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  const join = local ? "/app" : "/register";
  const start = (
    <a className="join" href={join}>
      {tr(local ? "Explore demo" : "Get started free")}
      <ArrowRight size={19} />
    </a>
  );
  return (
    <main
      className="landing"
      id="top"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === "Escape") toggle(false);
      }}
    >
      <div className="panorama" aria-hidden="true">
        <div className="horizon" />
      </div>
      <div className="mast">
        <Brand />
        <div
          id="site-links"
          className={"mast-links" + (menu ? " open" : "")}
          onClick={() => toggle(false)}
        >
          <a href="#preview">{tr("Product")}</a>
          <a href="#how">{tr("How it works")}</a>
          <a href="#faq">FAQ</a>
        </div>
        <div className="mast-end">
          <LanguagePicker />
          <a href={local ? "/app" : "/login"}>
            {tr(local ? "Dashboard" : "Sign in")}
          </a>
          <a className="mast-start" href={join}>
            {tr(local ? "Explore demo" : "Get started")}
          </a>
          <button
            className="site-menu"
            aria-label={tr("Menu")}
            aria-controls="site-links"
            aria-expanded={menu}
            onClick={() => toggle(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </div>
      <div className="hero-copy">
        <h1>
          {tr("Find your")} <em>{tr("rhythm.")}</em>
        </h1>
        <p>
          {tr(
            "Track and customize your habits, set daily and weekly goals, and watch small steps add up.",
          )}
        </p>
        <div className="hero-actions">
          {start}
          <a href="#preview" className="try">
            <ArrowDown size={18} />
            {tr("Try the preview")}
          </a>
        </div>
      </div>
      <Preview />
      <div id="how" className="story reveal">
        <div className="kicker">{tr("How it works")}</div>
        <h2>{tr("One day at a time.")}</h2>
        <div className="story-steps">
          {steps.map(([icon, title, body], i) => (
            <div key={title}>
              <div className="step-art">
                <img alt="" loading="lazy" src={"/emoji/" + icon + ".png"} />
                <span>0{i + 1}</span>
              </div>
              <h3>{tr(title)}</h3>
              <p>{tr(body)}</p>
            </div>
          ))}
        </div>
      </div>
      <div id="faq" className="questions reveal">
        <h2>{tr("Common questions")}</h2>
        <div>
          {questions.map(([question, answer]) => (
            <details key={question}>
              <summary>
                {tr(question)}
                <Plus size={20} />
              </summary>
              <p>{tr(answer)}</p>
            </details>
          ))}
        </div>
      </div>
      <div className="closing reveal">
        <h2>{tr("Start with one small step.")}</h2>
        {start}
        <InstallCadence />
      </div>
      <footer>
        <Brand />
        <ThemeToggle />
        <a href={locale() === "fr" ? "/privacy-fr" : "/privacy"}>{tr("Privacy")}</a>
        <CoffeeLink />
        <a href="#top">{tr("Back to top")} ↑</a>
      </footer>
    </main>
  );
}
