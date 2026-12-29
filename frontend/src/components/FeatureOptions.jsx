import React, { useState } from "react";
import { Info } from "lucide-react";
import { AboutDetails, BUTTON, useAbout, useVideo, VideoButton, VideoPlayer } from "./FeatureParts";

const searchLink = (title) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(`website ${title} demo`)}`;

// "About Feature" and "Feature Video" on the freelancer's card. Nothing has to be typed.
export default function FeatureOptions({ item, info, onVideoUrl, loadAbout, loadVideo }) {
  const about = useAbout(() => loadAbout(item), `${item.title}|${item.benefit}`);
  const [ownVideo, setOwnVideo] = useState(false);

  const link = item.video_url || "";
  // The server's details are out of date while there are unsaved edits
  const saved =
    info && info.title === item.title && info.benefit === item.benefit && info.video_url === link;

  const explanation = saved ? info.explanation : { what: item.benefit, help: "" };
  let video = null;
  if (saved) video = info.video;
  else if (link.startsWith("https://")) video = { kind: "link", url: link };
  else if (item.title) video = { kind: "search", url: searchLink(item.title) };

  const player = useVideo(video, () => loadVideo(item), `${item.title}|${link}`);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={about.toggle} aria-expanded={about.open} className={BUTTON}>
          <Info className="w-3.5 h-3.5" />
          About Feature
        </button>
        <VideoButton player={player} />
        <button
          type="button"
          onClick={() => setOwnVideo((v) => !v)}
          aria-expanded={ownVideo}
          className="ml-auto text-[11px] text-slate-400 underline hover:text-indigobrand-700"
        >
          Use my own video
        </button>
      </div>

      {about.open && (
        <div className="rounded-xl bg-white border border-slate-200 p-3">
          <AboutDetails about={about} fallback={explanation} price={item.extra_amount} showSource />
        </div>
      )}

      <VideoPlayer player={player} title={item.title} showNote />

      {ownVideo && (
        <div className="space-y-1">
          <input
            type="url"
            value={link}
            onChange={(e) => onVideoUrl(e.target.value.trim())}
            placeholder="Paste an https:// video link, then press Save"
            aria-label={`Your video link for ${item.title}`}
            className="input-clean py-1.5 text-xs"
          />
          {link && !link.startsWith("https://") && (
            <p className="text-[11px] text-coralbrand-700">The link must start with https://</p>
          )}
        </div>
      )}
    </div>
  );
}
