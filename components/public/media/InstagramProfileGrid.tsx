"use client";

import { useEffect } from "react";
import { ArrowUpRight } from "lucide-react";

type InstagramWindow = Window & {
  instgrm?: { Embeds?: { process: () => void } };
};

// Same id as InstagramEmbed so the script is only loaded once per page.
const INSTAGRAM_EMBED_SCRIPT_ID = "instagram-embed-script";

function processInstagramEmbeds() {
  (window as InstagramWindow).instgrm?.Embeds?.process?.();
}

/**
 * Instagram's official profile embed (no API token needed) — shows the latest
 * posts of the profile automatically. The profile header (avatar, followers,
 * posts count) and the empty footer are cropped off so only the grid shows.
 *
 * If Instagram changes its header size, tweak `cropTop` / `cropBottom`.
 */
export default function InstagramProfileGrid({
  profileUrl,
  cropTop = 127,
  cropBottom = 51,
}: {
  profileUrl: string;
  cropTop?: number;
  cropBottom?: number;
}) {
  useEffect(() => {
    processInstagramEmbeds();

    const existingScript = document.getElementById(INSTAGRAM_EMBED_SCRIPT_ID);
    if (existingScript) {
      existingScript.addEventListener("load", processInstagramEmbeds);
      return () => existingScript.removeEventListener("load", processInstagramEmbeds);
    }

    const script = document.createElement("script");
    script.id = INSTAGRAM_EMBED_SCRIPT_ID;
    script.async = true;
    script.src = "https://www.instagram.com/embed.js";
    script.addEventListener("load", processInstagramEmbeds);
    document.body.appendChild(script);

    return () => script.removeEventListener("load", processInstagramEmbeds);
  }, [profileUrl]);

  return (
    <div className="flex flex-col items-center">
      <div
        className="ig-profile-grid w-full max-w-[540px] overflow-hidden rounded-xl border border-border bg-primary"
        style={
          {
            "--ig-crop-top": `${cropTop}px`,
            "--ig-crop-bottom": `${cropBottom}px`,
          } as React.CSSProperties
        }
      >
        <blockquote
          key={profileUrl}
          className="instagram-media"
          data-instgrm-permalink={profileUrl}
          data-instgrm-version="14"
        >
          <a
            href={profileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block p-6 text-center text-sm text-accent underline underline-offset-4"
          >
            View our latest projects on Instagram
          </a>
        </blockquote>
      </div>

      <a
        href={profileUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="btn-outline-gold mt-8 inline-flex items-center gap-2"
      >
        View Instagram profile <ArrowUpRight size={15} />
      </a>
    </div>
  );
}
