import React from "react";
import Navbar from "./components/Navbar";
import Hero from "./sections/Hero";
import AboutUs from "./sections/AboutUs";
import Services from "./sections/Services";
import VideoShowcase from "./sections/VideoShowcase";
import PromoBanners from "./sections/PromoBanners";
import HowItWorks from "./sections/HowItWorks";
import SponsoredReel from "./sections/SponsoredReel";
import FAQ from "./sections/FAQ";
import Footer from "./sections/Footer";
import PopularNearYou from "./sections/PopularNearYou";
import { DesktopDiscoveries } from "./components/HomeDiscoveries";
import MobileBottomNav from "./portal/components/MobileBottomNav";

function App() {
  return (
    <div className="min-h-dvh bg-brand-light text-brand-dark pt-[calc(5rem+env(safe-area-inset-top,0px))] pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] md:pb-0 overflow-x-clip">
      <Navbar />

      <main>
        <Hero />
        {/* Storefront-only sections — the mobile storefront already covers
            these, so they stay desktop-only. */}
        <div className="hidden 2xl:block">
          <DesktopDiscoveries />
          <PopularNearYou />
          <Services />
          <PromoBanners />
          <VideoShowcase />
        </div>

        {/* These three are the destinations of the shared navbar's anchored
            links ("How It Works", "About", "FAQ"). They must exist at every
            breakpoint or those links have nothing to scroll to on phones and
            tablets, where the mobile storefront replaces the desktop page. */}
        <HowItWorks />
        <div className="hidden 2xl:block">
          <SponsoredReel />
        </div>
        <AboutUs />
        <FAQ />
        <Footer />
      </main>

      <MobileBottomNav />
    </div>
  );
}

export default App;
