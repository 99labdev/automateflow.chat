import Header from '@/components/Header';
import Story from '@/components/Story';
import Pricing from '@/components/Pricing';
import FAQ from '@/components/FAQ';
import CTA from '@/components/CTA';
import Footer from '@/components/Footer';

export default function Home() {
  return (
    <main>
      <Header />
      <Story />
      <Pricing />
      <FAQ />
      <CTA />
      <Footer />
    </main>
  );
}
