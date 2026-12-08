import type { Metadata } from "next";
import SectionReveal from "@/components/shared/SectionReveal";
import ReviewForm from "@/components/public/review/ReviewForm";

// Shareable link for customers: https://arevlights.com/review
export const metadata: Metadata = {
  title: "Write a Review – AREV Lights",
  description: "Share your experience with Arev Lighting Solutions on Google. It takes less than a minute.",
  openGraph: {
    title: "Arev Lighting Solutions – Write a Review",
    description: "Share your experience with us on Google. It takes less than a minute.",
    url: "/review",
    siteName: "Arev Lighting Solutions",
    type: "website",
    images: ["/logo_white.png"],
  },
  robots: { index: false, follow: true },
};

export default function ReviewPage() {
  return (
    <section className="bg-primary pt-28 pb-20 sm:pt-32">
      <div className="container-custom">
        <SectionReveal className="mb-10 text-center">
          <div className="mb-4 flex items-center justify-center gap-3">
            <div className="gold-line" />
            <span className="section-label">Your Feedback</span>
            <div className="gold-line" />
          </div>
          <h1 className="heading-display">Arev Lighting Solutions</h1>
          <p className="mx-auto mt-4 max-w-md text-muted">
            Thank you for choosing us. Your review helps others find the right lighting.
          </p>
        </SectionReveal>

        <ReviewForm />
      </div>
    </section>
  );
}
