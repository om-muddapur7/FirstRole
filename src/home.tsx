import { ArrowRight, ArrowUpRight, ListChecks, ScanSearch, Search } from 'lucide-react';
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
          <h1 id="home-title">Your first tech role <em>in India.</em></h1>
          <p>Find internships and graduate jobs open to freshers, including remote roles that hire in India.</p>
          <form action="/jobs" className="hero-search" role="search">
            <Search size={20} aria-hidden="true" />
            <input type="search" name="q" aria-label="Search jobs" placeholder="Role, company or skill" />
            <button className="primary-button">Search <ArrowRight size={17} aria-hidden="true" /></button>
          </form>
          <a className="home-text-link" href="/jobs">Browse all jobs <ArrowUpRight size={16} aria-hidden="true" /></a>
        </div>
        <aside className="role-index" aria-label="Explore roles">
          <h2>Explore by role</h2>
          {[
            ['internship', 'Internships'], ['frontend', 'Frontend development'],
            ['backend', 'Backend development'], ['data', 'Data and analytics'], ['design', 'Design'],
          ].map(([category, label]) => <a key={category} href={`/jobs?category=${category}`}>
            {label}<ArrowUpRight size={18} aria-hidden="true" />
          </a>)}
        </aside>
      </section>

      <section id="about" className="home-about" aria-labelledby="about-title">
        <h2 id="about-title">Who can apply?</h2>
        <p>FirstRole helps freshers find internships, graduate programmes, and jobs open to people with up to one year of experience. Each listing explains why it qualifies, so you can decide where to apply.</p>
      </section>

      <section id="features" className="home-features" aria-labelledby="features-title">
        <h2 id="features-title">How it works</h2>
        <ul className="home-feature-grid">
          {features.map(({ icon: Icon, title, description }) => (
            <li className="home-feature" key={title}>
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
