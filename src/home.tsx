import { ArrowRight, ArrowUpRight, ListChecks, ScanSearch } from 'lucide-react';
import { useEffect } from 'react';

const features = [
  { icon: ScanSearch, title: 'Find roles you qualify for', description: 'Search internships and junior roles by skill, location, and work mode.' },
  { icon: ArrowUpRight, title: 'Apply on the company site', description: 'Sign in to open the employer’s application page and submit your application there.' },
  { icon: ListChecks, title: 'Keep your shortlist organised', description: 'Select jobs for your application queue and save the details you often reuse on this browser.' },
];

export function Home() {
  useEffect(() => {
    const section = window.location.hash;
    if (section === '#about' || section === '#features') document.getElementById(section.slice(1))?.scrollIntoView();
  }, []);

  return (
    <main id="main" className="shell home">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <h1 id="home-title">Find your first <em>role in tech.</em></h1>
          <p>Internships and early-career tech jobs for applicants in India, with both on-site and remote options.</p>
          <div className="home-actions">
            <a className="primary-button" href="/jobs">Browse jobs <ArrowRight size={19} aria-hidden="true" /></a>
            <a className="home-text-link" href="#features">Explore features <ArrowUpRight size={16} aria-hidden="true" /></a>
          </div>
        </div>
        <img className="home-hero-image" src="/firstrole-hero.jpg" alt="" width="1200" height="960" fetchPriority="high" />
      </section>

      <section id="about" className="home-about" aria-labelledby="about-title">
        <h2 id="about-title">About FirstRole</h2>
        <p>FirstRole helps freshers find internships, graduate programmes, and jobs open to people with up to one year of experience. Each listing explains why it qualifies, so you can decide where to apply.</p>
      </section>

      <section id="features" className="home-features" aria-labelledby="features-title">
        <h2 id="features-title">Features</h2>
        <ul className="home-feature-grid">
          {features.map(({ icon: Icon, title, description }) => (
            <li className="glass-panel home-feature" key={title}>
              <span className="notice-icon" aria-hidden="true"><Icon size={22} /></span>
              <h3>{title}</h3>
              <p>{description}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="home-pricing" aria-labelledby="home-pricing-title">
        <div>
          <h2 id="home-pricing-title">Every job is free to browse</h2>
          <p>Instant Telegram alerts are planned for Pro.</p>
        </div>
        <a href="/pricing" className="home-text-link">See pricing <ArrowRight size={18} aria-hidden="true" /></a>
      </section>
    </main>
  );
}
