"use client";

import { AnimatePresence, motion, useScroll, useTransform } from "framer-motion";
import {
  ArrowDown,
  ArrowLeft,
  Bug,
  CheckCircle2,
  Mail,
  MapPin,
  MessageSquare,
  QuestionMarkIcon,
  Send,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import type { GeoCity } from "@/app/api/cities/route";
import { loadLastCity, ROME_CITY } from "../CityLocationBootstrap";

interface ContactChannel {
  title: string;
  description: string;
  topicValue: string;
  icon: typeof MessageSquare;
  accent: string;
}

const CONTACT_CHANNELS: ContactChannel[] = [
  {
    title: "Forecast Feedback",
    description: "Spot a forecast glitch, or layout issue? Share what happened.",
    topicValue: "Forecast Feedback",
    icon: MessageSquare,
    accent: "text-teal-400",
  },
  {
    title: "Radar/Map Issue",
    description: "Any problems with the weather radar? Share what happened.",
    topicValue: "Radar & Map Issue",
    icon: Bug,
    accent: "text-purple-400",
  },
  {
    title: "Feature Request",
    description: "Tell us what you'd like to see added.",
    topicValue: "Feature Request",
    icon: Mail,
    accent: "text-sky-400",
  },
  {
    title: "General Question",
    description: "Queries about anything.",
    topicValue: "General Question",
    icon: QuestionMarkIcon,
    accent: "text-pink-400",
  },
];

function buildCityDashboardUrl(city: GeoCity): string {
  const params = new URLSearchParams();
  params.set("city", city.name);
  if (city.state) params.set("state", city.state);
  params.set("country", city.country);
  params.set("lat", String(city.lat));
  params.set("lon", String(city.lon));
  return `/?${params.toString()}`;
}

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.12,
    },
  },
};

const cardVariants = {
  hidden: { opacity: 0, y: 18, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: "spring" as const,
      stiffness: 260,
      damping: 24,
    },
  },
};

export default function ContactPageClient() {
  const router = useRouter();
  const heroRef = useRef<HTMLDivElement>(null);
  const formSectionRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const focusTimerRef = useRef<number | null>(null);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });

  const orbY = useTransform(scrollYProgress, [0, 1], [0, 60]);
  const orbScale = useTransform(scrollYProgress, [0, 1], [1, 1.15]);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState("Forecast Feedback");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
      }
    };
  }, []);

  function scheduleFocus(delayMs: number) {
    if (focusTimerRef.current !== null) {
      window.clearTimeout(focusTimerRef.current);
    }

    focusTimerRef.current = window.setTimeout(() => {
      focusTimerRef.current = null;
      nameInputRef.current?.focus({ preventScroll: true });
    }, delayMs);
  }

  function handleJumpToForm(selectedTopic?: string) {
    if (selectedTopic) {
      setTopic(selectedTopic);
    }

    formSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });

    // If the confirmation card is showing, swap back to the form before focusing
    if (submitted) {
      setSubmitted(false);
      scheduleFocus(300);
    } else {
      scheduleFocus(400);
    }
  }

  function handleBackToForecast() {
    const lastCity = loadLastCity() ?? ROME_CITY;
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    router.push(buildCityDashboardUrl(lastCity), { scroll: true });
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (!name.trim() || !email.trim() || !message.trim()) return;

    setSending(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          topic,
          message: message.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "Could not send message.");
        return;
      }

      setSubmitted(true);
    } catch {
      setError("Network error while sending your message.");
    } finally {
      setSending(false);
    }
  }

  function handleReset() {
    setName("");
    setEmail("");
    setTopic("Forecast Feedback");
    setMessage("");
    setError(null);
    setSubmitted(false);
  }

  return (
    <main className="flex w-full flex-1 flex-col gap-6 px-4 pt-2 pb-10 text-white sm:px-6 lg:gap-8 lg:px-8 xl:px-10 2xl:px-12">
      <section
        ref={heroRef}
        className="bg-base-200/90 border-base-300/70 relative overflow-hidden rounded-2xl border p-6 shadow-sm sm:p-8 lg:p-10"
      >
        <motion.div
          style={{ y: orbY, scale: orbScale }}
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 h-64 w-64 rounded-full bg-purple-600/20 blur-3xl"
        />
        <motion.div
          animate={{ y: [0, -8, 0] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
          aria-hidden="true"
          className="pointer-events-none absolute right-8 bottom-4 hidden h-20 w-20 items-center justify-center rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-xs sm:flex"
        >
          <Mail className="h-9 w-9 text-purple-300" aria-hidden="true" />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
          className="relative z-10 max-w-2xl space-y-3"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-purple-400/25 bg-purple-500/15 px-3 py-1 text-xs font-medium text-purple-200">
            <MapPin className="h-3.5 w-3.5 text-purple-300" aria-hidden="true" />
            <span>We’d love to hear from you</span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">
            Get in Touch
          </h1>

          <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
            Have suggestions for new dashboard widgets, noticed an issue with radar tiles or city
            forecasts, or want to share general feedback? Send a note below.
          </p>

          <div className="pt-2">
            <motion.button
              type="button"
              onClick={() => handleJumpToForm()}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-xs font-semibold text-white shadow-md transition-colors hover:bg-purple-500 sm:text-sm"
            >
              <span>Write a Message</span>
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </motion.button>
          </div>
        </motion.div>
      </section>

      <section className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <motion.div
          ref={formSectionRef}
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: "some" }}
          transition={{ duration: 0.4 }}
          className="bg-base-200/90 border-base-300/70 rounded-2xl border p-5 shadow-sm sm:p-6 lg:p-7"
        >
          <h2 className="mb-4 text-lg font-semibold tracking-tight sm:text-xl">Send a Message</h2>

          <AnimatePresence mode="wait">
            {submitted ? (
              <motion.div
                key="confirmation"
                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: -8 }}
                transition={{ type: "spring", stiffness: 280, damping: 24 }}
                className="flex flex-col items-start gap-3 rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-5"
              >
                <div className="flex items-center gap-2.5 text-emerald-300">
                  <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <h3 className="text-sm font-semibold sm:text-base">Message sent</h3>
                </div>
                <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
                  Thanks, <span className="font-semibold text-white">{name}</span>. Your{" "}
                  <span className="font-medium text-purple-200">{topic.toLowerCase()}</span> note
                  has been sent.
                </p>
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleReset}
                  className="mt-1 rounded-xl border border-white/15 bg-slate-900/70 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 sm:text-sm"
                >
                  Send Another Note
                </motion.button>
              </motion.div>
            ) : (
              <motion.form
                key="form"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onSubmit={handleSubmit}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="contact-name"
                      className="block text-xs font-medium text-slate-300 sm:text-sm"
                    >
                      Name
                    </label>
                    <input
                      ref={nameInputRef}
                      id="contact-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your name"
                      className="bg-base-300/60 border-base-300 w-full rounded-xl border px-3.5 py-2.5 text-base text-white placeholder-slate-400 transition-colors outline-none focus:border-purple-400 sm:text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="contact-email"
                      className="block text-xs font-medium text-slate-300 sm:text-sm"
                    >
                      Email
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="bg-base-300/60 border-base-300 w-full rounded-xl border px-3.5 py-2.5 text-base text-white placeholder-slate-400 transition-colors outline-none focus:border-purple-400 sm:text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="contact-topic"
                    className="block text-xs font-medium text-slate-300 sm:text-sm"
                  >
                    Topic
                  </label>
                  <select
                    id="contact-topic"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    className="bg-base-300/60 border-base-300 w-full rounded-xl border px-3.5 py-2.5 text-base text-white transition-colors outline-none focus:border-purple-400 sm:text-sm"
                  >
                    {CONTACT_CHANNELS.map((channel) => (
                      <option key={channel.topicValue} value={channel.topicValue}>
                        {channel.topicValue}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="contact-message"
                    className="block text-xs font-medium text-slate-300 sm:text-sm"
                  >
                    Message
                  </label>
                  <textarea
                    id="contact-message"
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Tell us what you noticed or what you’d like to see..."
                    className="bg-base-300/60 border-base-300 w-full resize-none rounded-xl border px-3.5 py-2.5 text-base text-white placeholder-slate-400 transition-colors outline-none focus:border-purple-400 sm:text-sm"
                  />
                </div>

                {error && (
                  <p role="alert" className="text-xs text-rose-300 sm:text-sm">
                    {error}
                  </p>
                )}

                <motion.button
                  type="submit"
                  disabled={sending}
                  whileHover={sending ? undefined : { scale: 1.015 }}
                  whileTap={sending ? undefined : { scale: 0.98 }}
                  className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-5 py-2.5 text-xs font-semibold text-white shadow-md transition-colors hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  <span>{sending ? "Sending..." : "Send Message"}</span>
                </motion.button>
              </motion.form>
            )}
          </AnimatePresence>
        </motion.div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: "some" }}
          className="flex flex-col gap-4"
        >
          {CONTACT_CHANNELS.map((channel) => {
            const IconComponent = channel.icon;

            return (
              <motion.button
                key={channel.title}
                type="button"
                variants={cardVariants}
                whileHover={{ y: -4, transition: { duration: 0.2 } }}
                whileTap={{ scale: 0.99 }}
                onClick={() => handleJumpToForm(channel.topicValue)}
                className="bg-base-200/90 border-base-300/70 group w-full rounded-2xl border p-5 text-left shadow-sm transition-colors hover:border-purple-400/40 sm:p-6"
              >
                <div className="flex items-start gap-4">
                  <div className="bg-base-300/60 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-105">
                    <IconComponent className={`h-5 w-5 ${channel.accent}`} aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-white sm:text-base">
                      {channel.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
                      {channel.description}
                    </p>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </motion.div>
      </section>

      {/* Bottom-right Back to Forecast button */}
      <div className="mt-auto flex justify-end pt-2">
        <motion.button
          type="button"
          onClick={handleBackToForecast}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="bg-base-200/90 border-base-300/70 inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:border-purple-400/40 hover:bg-purple-600/20 sm:text-sm"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Forecast</span>
        </motion.button>
      </div>
    </main>
  );
}
