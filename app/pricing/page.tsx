import Navbar from "@/components/site/Navbar";
import Footer from "@/components/site/Footer";
import PricingSection from "@/components/PricingSection";

export const metadata = {
  title: "Pricing · GradLeap",
  description:
    "GradLeap is free for students and employers. Colleges upgrade to Placement Pro for outcome reporting and exports.",
  alternates: { canonical: "/pricing" },
};

export default function PricingPage() {
  return (
    <>
      <Navbar />
      <main>
        <PricingSection />
      </main>
      <Footer />
    </>
  );
}
