import React, { useState } from "react";
import { ExternalLink, Loader2, PlayCircle, X } from "lucide-react";
import { formatINR } from "../lib/api";

// Shared by the client form and the freelancer's dashboard.
export const BUTTON =
  "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigobrand-700 hover:bg-indigobrand-50 transition";

// Asks the server for Gemini's text each time the panel is opened on new wording.
export function useAbout(load, wording) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(null); // { wording, data }

  async function toggle() {
    setOpen(!open);
    const have = saved?.wording === wording && saved.data.source === "gemini";
    if (open || busy || have) return;
    setBusy(true);
    let data;
    try {
      data = await load();
    } catch (err) {
      data = { source: "fixed", note: err.message };
    }
    setSaved({ wording, data });
    setBusy(false);
  }

  return { open, toggle, busy, data: saved?.wording === wording ? saved.data : null };
}

function CloseButton({ onClick, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title="Close"
      className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-navy-900 transition"
    >
      <X className="w-4 h-4" />
    </button>
  );
}

export function AboutDetails({ about, fallback, price, showSource }) {
  const explanation = about.data?.what ? about.data : fallback;
  return (
    <div className="flex items-start gap-2">
      <dl className="flex-1 space-y-1.5 text-xs text-slate-600">
        {about.busy ? (
          <div className="flex items-center gap-1.5 text-slate-500">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Asking Gemini...
          </div>
        ) : (
          <>
            <div>
              <dt className="inline font-semibold text-navy-900">What it does: </dt>
              <dd className="inline">{explanation?.what}</dd>
            </div>
            {explanation?.help && (
              <div>
                <dt className="inline font-semibold text-navy-900">How it can help: </dt>
                <dd className="inline">{explanation.help}</dd>
              </div>
            )}
          </>
        )}
        <div>
          <dt className="inline font-semibold text-navy-900">Price: </dt>
          <dd className="inline">
            {Number(price) > 0 ? formatINR(price) : "Your developer will confirm this."}
          </dd>
        </div>
        {showSource && !about.busy && about.data && (
          <div className="text-[11px] text-slate-400">
            {about.data.source === "gemini"
              ? "Written by Gemini"
              : `Standard description. ${about.data.note || ""}`}
          </div>
        )}
      </dl>
      <CloseButton onClick={about.toggle} label="Close About Feature" />
    </div>
  );
}

// Finds the video on the first click, then plays it in the page.
export function useVideo(video, load, wording) {
  const [watching, setWatching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState(null); // { wording, video }
  const current = found?.wording === wording ? found.video : video;

  async function toggle() {
    setWatching(!watching);
    if (watching || busy || current?.kind !== "search") return;
    setBusy(true);
    let result = null;
    try {
      result = (await load()).video;
    } catch (err) {
      result = { ...current, note: err.message };
    }
    setFound({ wording, video: result || current });
    setBusy(false);
  }

  return { video: current, watching, busy, searched: found?.wording === wording, toggle };
}

export function VideoButton({ player }) {
  const { video, watching, busy, toggle } = player;
  if (!video) return null;
  if (video.kind === "link") {
    return (
      <a href={video.url} target="_blank" rel="noopener noreferrer" className={BUTTON}>
        <PlayCircle className="w-3.5 h-3.5" />
        Feature Video
        <ExternalLink className="w-3 h-3" />
      </a>
    );
  }
  return (
    <button type="button" onClick={toggle} aria-expanded={watching} className={BUTTON}>
      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlayCircle className="w-3.5 h-3.5" />}
      {watching ? "Close video" : "Feature Video"}
    </button>
  );
}

export function VideoPlayer({ player, title, showNote }) {
  const { video, watching, busy, searched, toggle } = player;
  if (!watching || busy) return null;
  if (video?.kind === "search" && searched) {
    return (
      <div className="flex items-start gap-2">
        <p className="flex-1 text-xs text-slate-500">
          No suitable video could be loaded. {showNote && video.note}{" "}
          <a href={video.url} target="_blank" rel="noopener noreferrer" className="underline">
            Search on YouTube
          </a>
        </p>
        <CloseButton onClick={toggle} label="Close video" />
      </div>
    );
  }
  if (video?.kind !== "youtube") return null;
  return (
    <div className="space-y-1.5">
      <div className="flex justify-end">
        <CloseButton onClick={toggle} label="Close video" />
      </div>
      {video.match === "reference" && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <span className="font-semibold">Reference video:</span> we could not find an exact match for this
          feature. This video shows a similar approach and is for reference only.
        </p>
      )}
      <iframe
        src={`${video.embed_url}?autoplay=1&rel=0`}
        title={`Video about ${title}`}
        className="w-full aspect-video rounded-xl border border-slate-200"
        referrerPolicy="strict-origin-when-cross-origin"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
      />
    </div>
  );
}