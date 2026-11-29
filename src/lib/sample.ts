import { EMPTY_TRACKING, type Insights, type IntakeInput, type Proposal, type Sections } from "./types";

/** The Orange Moon Spa scenario used by "Fill demo data". */
export const DEMO_INTAKE: IntakeInput = {
  clientName: "Lena Ortiz",
  // Left blank on purpose: Approve and send emails this address, so type one you own when demoing.
  clientEmail: "",
  companyName: "Orange Moon Spa",
  industry: "Health & wellness / day spa",
  budget: "$5,000",
  timeline: "30 days",
  notes: `Discovery call w/ Lena (owner) - Orange Moon Spa, 2 locations (Midtown + Lakeside)

- current site is ~8 yrs old, Wix template, looks dated, "embarrassing" per Lena
- biggest pain: booking is phone only!! front desk misses calls when busy, lost bookings on weekends
- they use Vagaro for scheduling in-store but never connected it to the site
- ~70% of traffic is mobile (she checked analytics), site is basically broken on phones, menu overlaps
- wants to show up when people search "massage near me" / "day spa [city]" - competitor Serenity Spa ranks above them even tho reviews are worse
- 4.8 stars on Google w/ 300+ reviews, not shown anywhere on site
- services: massage, facials, body wraps, couples packages, gift cards (gift cards big at holidays - wants them online before Mother's Day)
- has decent photos from a shoot last year, no copywriter, Lena will write some but "hates writing"
- budget around 5k, could stretch a little "if it's worth it"
- wants it live in 30 days, before spring promo
- decision: Lena + business partner Marcus (handles money, skeptical of agencies after last bad experience w/ a dev who disappeared)
- wants to be able to update prices + specials herself
- nice to have: newsletter signup, maybe blog later`,
};

export const SAMPLE_TITLE = "Website Redesign & Online Booking Proposal for Orange Moon Spa";

export const SAMPLE_SECTIONS: Sections = {
  executive_summary: `Orange Moon Spa has earned a 4.8-star reputation across two locations, but its website is costing it bookings. Most visitors arrive on a phone, the current site breaks on mobile, and the only way to book is a phone call that the front desk can't always answer, especially on busy weekends.

We propose a fast, mobile-first redesign that turns the website into Orange Moon's best front desk: **24/7 online booking through your existing Vagaro account**, online gift card sales, your Google reviews front and center, and local SEO built to outrank competitors for searches like "day spa near me." The new site launches in **30 days**, in time for your spring promotion, and you'll be able to update prices and specials yourself without calling a developer.`,
  client_objectives: `- **Capture bookings around the clock:** let clients book any service at either location without calling, so no weekend booking goes to voicemail.
- **Look as good as the spa feels:** replace the dated template with a calm, premium design that matches the in-store experience.
- **Win local search:** rank for "massage near me," "day spa Midtown," and "day spa Lakeside," ahead of Serenity Spa.
- **Turn reviews into trust:** surface the 4.8-star rating and 300+ Google reviews where they influence decisions.
- **Sell gift cards online:** open a new revenue channel before Mother's Day and the holiday rush.
- **Stay in control:** give Lena a simple way to update prices, specials and seasonal packages herself.`,
  project_overview: `This project replaces the current Wix site with a modern, mobile-first website built on a platform Lena can edit herself. The site will connect directly to Orange Moon's Vagaro account, so online bookings land in the same calendar the front desk already uses, with no double entry and no new software to learn.

Every page is designed for a phone first, since roughly 70% of visitors are on mobile. Each location gets its own optimized page for local search, and the homepage leads with what new clients care about most: the services, the reviews, and a single "Book now" button that is never more than a thumb away.`,
  scope_of_work: `- **Discovery and content plan (Week 1):** confirm the page list, service menu and pricing structure; collect photos and brand assets; agree on the booking flow.
- **Design:** a homepage, a services menu, two location pages, a gift card page, an about page and a contact page, designed mobile-first with a premium, calming visual style.
- **Development:** build on a no-code-friendly CMS (Webflow or Squarespace, chosen together in Week 1) with an easy editor for prices and specials.
- **Booking integration:** embed and style Vagaro online booking for both locations, with "Book now" calls to action on every page.
- **Gift cards:** set up Vagaro's online gift card sales and a dedicated gift card landing page.
- **Local SEO foundation:** location pages, page titles and meta descriptions, LocalBusiness schema markup, Google Business Profile links, and a sitemap.
- **Reviews:** a live Google reviews section on the homepage and location pages.
- **Copywriting support:** we write first drafts of all page copy from your notes and service menu; you review and approve.
- **Launch:** domain connection, redirects from old URLs, analytics setup, and a speed and mobile check before going live.`,
  deliverables: `- A fully responsive website of about 7 pages, live on your domain
- Online booking for both locations, connected to your Vagaro calendar
- An online gift card page, live before Mother's Day
- Local SEO setup for Midtown and Lakeside, including schema markup and Google Business Profile links
- A homepage Google reviews section showing your 4.8-star rating
- Professionally written page copy, drafted by us and approved by you
- Newsletter signup form connected to your email tool
- A 30-minute recorded training session on updating prices, specials and photos
- Two weeks of post-launch support for fixes and small changes`,
  timeline: `- **Week 1 - Discovery & content:** kickoff call, platform choice, page list, photo selection, copy questionnaire.
- **Week 2 - Design:** homepage and inner page designs, one round of revisions, copy drafts delivered.
- **Week 3 - Build:** development, Vagaro booking and gift card integration, SEO setup, copy finalized.
- **Week 4 - Review & launch:** your review round, fixes, redirects, launch, and the training session.
- **Weeks 5-6 - Support:** two weeks of post-launch support while real bookings come in.

Launch lands on **day 30**, provided feedback comes back within two business days at each review point.`,
  pricing: `We recommend the **Growth** package. It covers everything on your must-have list and fits the $5,000 budget with a small, clearly optional stretch.

- **Essentials - $3,900:** mobile-first redesign of 5 pages, Vagaro booking embed, Google reviews section, basic SEO setup. You provide final copy.
- **Growth (recommended) - $5,000:** everything in Essentials, plus 7 pages, dedicated location pages for local SEO, online gift cards, copywriting for all pages, newsletter signup, training, and two weeks of support.
- **Premium - $6,800:** everything in Growth, plus 3 months of monthly SEO content (one blog post per month), a seasonal promotions landing page template, and a 90-day performance review with recommendations.

**Payment terms:** 40% to start, 30% at design approval, 30% at launch. Every payment is tied to a visible milestone, so you only pay as work is delivered.`,
  assumptions: `- Orange Moon Spa will keep its Vagaro account and grant us admin access for the integration.
- Existing photos from last year's shoot will be used; no new photography is included.
- Hosting and platform fees (about $25-$40 per month) are paid directly by Orange Moon Spa.
- Lena or Marcus will provide feedback within two business days at each review point to hold the 30-day timeline.
- The service menu and pricing will be supplied in Week 1.
- A blog is out of scope for this phase but the site will be built so one can be added later.`,
  next_steps: `1. **Review this proposal** with Marcus and pick a package.
2. **Book a 20-minute call** this week so we can answer any questions together.
3. **Sign and send the first payment** to reserve our start date.
4. **Kick off within 3 business days**, starting the 30-day clock toward your spring promo launch.

To protect the Mother's Day gift card window, we recommend confirming by the end of next week.`,
};

export const SAMPLE_INSIGHTS: Insights = {
  score: 84,
  strengths: [
    "Ties every feature to a pain Lena named, like missed weekend calls and the site breaking on phones.",
    "Uses Vagaro instead of new software, which removes a big adoption risk.",
    "Pricing is anchored to the $5,000 budget, with a clear recommended tier.",
    "Milestone-based payments speak directly to Marcus's trust concerns.",
  ],
  weaknesses: [
    "No proof of past results, such as a similar spa or local business you've helped.",
    "The timeline depends on fast feedback, but there's no plan if feedback is late.",
    "The SEO promise to outrank Serenity Spa isn't backed by a measurable target.",
  ],
  recommendations: [
    "Add one short case study or testimonial from a similar local business.",
    "Name a success metric, for example online bookings per week after 60 days.",
    "Add a line on what happens if the client's feedback runs late, so the 30-day date stays credible.",
    "Offer a short call with Marcus to address his past bad experience directly.",
  ],
  objections: [
    {
      objection: "We got burned by a developer who disappeared. How do we know you'll finish?",
      explanation:
        "Marcus controls the budget and is skeptical after a bad agency experience. Trust, not price, is the real barrier.",
      response:
        "That's a fair worry. Payments are tied to milestones you can see, so you never pay ahead of the work. You'll get a weekly update every Friday, and the site is built in your own account from day one, so you own everything even if we part ways.",
    },
    {
      objection: "Can't we just add a booking button to our current site for less?",
      explanation:
        "A quick fix looks cheaper, but it doesn't solve the mobile layout, the missing reviews, or local search.",
      response:
        "You could, and it would help a little. But 70% of your visitors are on phones and the current site breaks there, so many would never reach the button. The redesign fixes booking, mobile and search together, which is where the lost revenue is.",
    },
    {
      objection: "Will we actually be able to update it ourselves?",
      explanation:
        "Lena wants control over prices and specials and doesn't want to depend on a developer for small changes.",
      response:
        "Yes. We'll build on an editor made for non-technical owners, record a 30-minute training on exactly the updates you'll make, and stay on call for two weeks after launch while you get comfortable.",
    },
  ],
};

export const SAMPLE_PROPOSAL: Proposal = {
  id: "sample",
  createdAt: Date.UTC(2026, 10, 28),
  updatedAt: Date.UTC(2026, 10, 28),
  title: SAMPLE_TITLE,
  intake: DEMO_INTAKE,
  sections: SAMPLE_SECTIONS,
  insights: SAMPLE_INSIGHTS,
  source: "sample",
  tracking: EMPTY_TRACKING,
  brand: null,
  inWorkspace: false,
  feedback: [],
};
