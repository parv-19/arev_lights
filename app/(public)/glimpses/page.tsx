import { Instagram } from "lucide-react";
import SectionReveal from "@/components/shared/SectionReveal";
import InstagramProfileGrid from "@/components/public/media/InstagramProfileGrid";
import dbConnect from "@/lib/db";
import SiteSettings from "@/models/SiteSettings";
import { getInstagramProfileUrl } from "@/lib/socialEmbeds";

export const dynamic = "force-dynamic";

async function getProfileUrl() {
  try {
    await dbConnect();
    const settings = (await SiteSettings.findOne({}).select("socialLinks.instagram").lean()) as {
      socialLinks?: { instagram?: string };
    } | null;
    return getInstagramProfileUrl(settings?.socialLinks?.instagram);
  } catch {
    return "";
  }
}

export default async function GlimpsesPage() {
  const profileUrl = await getProfileUrl();

  return (
    <>
      {/* Hero */}
      <section className="pt-20 pb-14 bg-surface border-b border-border">
        <div className="container-custom text-center">
          <SectionReveal>
            <div className="flex items-center justify-center gap-3 mb-4">
              <div className="gold-line" />
              <span className="section-label">Our Work</span>
              <div className="gold-line" />
            </div>
            <h1 className="heading-display mb-4">Project Glimpses</h1>
            <p className="text-muted max-w-lg mx-auto">
              Watch our lighting installations come to life — real projects, real spaces, curated by AREV Lights.
            </p>
          </SectionReveal>
        </div>
      </section>

      <section className="section-padding bg-primary">
        <div className="container-custom">
          {profileUrl ? (
            <InstagramProfileGrid profileUrl={profileUrl} />
          ) : (
            <div className="text-center py-24">
              <Instagram size={40} className="text-muted mx-auto mb-4" />
              <p className="text-muted">New project glimpses coming soon. Check back shortly!</p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
