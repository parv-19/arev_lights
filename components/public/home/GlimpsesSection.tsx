import SectionReveal from "@/components/shared/SectionReveal";
import InstagramProfileGrid from "@/components/public/media/InstagramProfileGrid";
import { getInstagramProfileUrl } from "@/lib/socialEmbeds";

// Instagram link comes from Admin → Settings → Social Links → Instagram.
export default function GlimpsesSection({ instagramUrl }: { instagramUrl?: string }) {
  const profileUrl = getInstagramProfileUrl(instagramUrl);
  if (!profileUrl) return null;

  return (
    <section className="section-padding bg-primary border-y border-border">
      <div className="container-custom">
        <SectionReveal className="text-center mb-14">
          <div className="flex items-center justify-center gap-3 mb-4">
            <div className="gold-line" />
            <span className="section-label">Our Work</span>
            <div className="gold-line" />
          </div>
          <h2 className="heading-display">Project Glimpses</h2>
          <p className="text-muted mt-4 max-w-lg mx-auto">
            A peek into our lighting installations — from luxury villas and hotels to commercial spaces across India.
          </p>
        </SectionReveal>

        <InstagramProfileGrid profileUrl={profileUrl} />
      </div>
    </section>
  );
}
