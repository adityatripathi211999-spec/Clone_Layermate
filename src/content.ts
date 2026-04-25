// ─────────────────────────────────────────────────────────────────────────────
// Layermate / src/content.ts
// Domain-aware content library so generated artifacts read as real product
// surfaces rather than placeholder text. The intent parser picks a domain
// from the prompt; the generators pull copy from this library.
// ─────────────────────────────────────────────────────────────────────────────

export type Domain =
  | "saas"
  | "ecommerce"
  | "fintech"
  | "health"
  | "travel"
  | "media"
  | "social"
  | "developer"
  | "education"
  | "generic";

export interface DomainCopy {
  productName: string;
  tagline: string;
  hero: { headline: string; subhead: string; primaryCta: string; secondaryCta: string };
  navItems: string[];
  features: Array<{ title: string; body: string }>;
  testimonials: Array<{ quote: string; author: string; role: string }>;
  pricingTiers: Array<{ name: string; price: string; tagline: string; cta: string; features: string[] }>;
  empty: { title: string; body: string; cta: string };
  loading: { title: string; body: string };
  error: { title: string; body: string; cta: string };
  cards: Array<{ title: string; body: string; meta: string; cta: string }>;
  formFields: Array<{ label: string; placeholder: string }>;
  kpis: Array<{ label: string; value: string; trend: string }>;
  activityItems: string[];
  personas: Array<{ name: string; role: string; quote: string; goals: string[]; frustrations: string[]; behaviors: string[] }>;
  journeyStages: Array<{ stage: string; action: string; thought: string; emotion: string; opportunity: string }>;
  kpiTree: { nsm: string; kgis: string[]; levers: string[] };
  sections: Array<{ title: string; body: string }>;
}

const SAAS: DomainCopy = {
  productName: "Northbeam",
  tagline: "Ship faster, together.",
  hero: {
    headline: "The collaboration surface your team actually opens",
    subhead: "Northbeam keeps design, product, and engineering in one document. No more screenshot ping-pong.",
    primaryCta: "Start free",
    secondaryCta: "Book a demo",
  },
  navItems: ["Product", "Solutions", "Customers", "Pricing", "Docs"],
  features: [
    { title: "One source of truth",   body: "Specs, mocks, and decisions live together. Anyone can catch up in two minutes." },
    { title: "Built for review",      body: "Inline comments resolve on merge. No more parallel threads in three tools." },
    { title: "Connects to your stack", body: "Slack, Linear, GitHub, Figma — context travels with the work." },
  ],
  testimonials: [
    { quote: "We cut our spec review cycle from 3 days to 6 hours.", author: "Mira Chen", role: "Head of Design, Lattice" },
    { quote: "Finally a tool the engineering team opens on their own.", author: "Devon Park", role: "PM, Ramp" },
  ],
  pricingTiers: [
    { name: "Starter",    price: "$0",     tagline: "For solo makers",    cta: "Get started",     features: ["Up to 3 projects", "Community support", "Basic exports"] },
    { name: "Standard",   price: "$12",    tagline: "For small teams",    cta: "Choose Standard", features: ["Unlimited projects", "Priority email support", "Slack + Linear"] },
    { name: "Pro",        price: "$29",    tagline: "Most popular",       cta: "Choose Pro",      features: ["Everything in Standard", "Advanced permissions", "Audit log", "Custom roles"] },
    { name: "Enterprise", price: "Custom", tagline: "For large orgs",     cta: "Talk to sales",   features: ["SSO + SCIM", "Dedicated CSM", "On-prem export"] },
  ],
  empty: { title: "Nothing here yet", body: "Create your first workspace to see boards, files, and activity at a glance.", cta: "Create workspace" },
  loading: { title: "Loading your workspace", body: "Just a moment — pulling fresh data." },
  error: { title: "Something went wrong", body: "We couldn't load this view. The team has been notified.", cta: "Try again" },
  cards: [
    { title: "Q3 product strategy",  body: "A one-page deck for the leadership offsite.",          meta: "Updated 2h ago", cta: "Open" },
    { title: "Onboarding redesign",  body: "Reduce time-to-first-value from 8 to 3 minutes.",     meta: "12 contributors", cta: "Open" },
    { title: "Mobile parity audit",  body: "Surfaces parity gaps between web and iOS.",           meta: "Draft",           cta: "Continue" },
    { title: "Pricing experiment",   body: "Hypothesis: usage-based wins for SMB segment.",       meta: "Live",            cta: "View results" },
    { title: "Brand refresh kickoff", body: "New wordmark, type, and palette for next quarter.",  meta: "Planning",        cta: "Open" },
    { title: "Customer interviews",  body: "12 conversations across PLG and sales-led customers.", meta: "Synthesizing",   cta: "Open" },
  ],
  formFields: [
    { label: "Workspace name", placeholder: "Northbeam" },
    { label: "Workspace URL",  placeholder: "northbeam.app/your-team" },
    { label: "Email address",  placeholder: "you@company.com" },
    { label: "Role",           placeholder: "Designer" },
  ],
  kpis: [
    { label: "MRR",                value: "$48,210", trend: "+8.4%" },
    { label: "Active workspaces",  value: "12,840",  trend: "+2.1%" },
    { label: "Weekly active users",value: "38,402",  trend: "+5.6%" },
    { label: "Churn",              value: "1.7%",    trend: "-0.3%" },
  ],
  activityItems: [
    "Anna invited Jordan to Northbeam",
    "Build #482 deployed to production",
    "New customer: Acme Co. signed up for Pro",
    "Weekly insights report generated",
    "Sasha resolved 3 spec comments in “Onboarding redesign”",
  ],
  personas: [{
    name: "Sasha Rivera",
    role: "Senior Product Designer",
    quote: "If a review takes more than two days, the work has gone cold.",
    goals: ["Get feedback while context is fresh", "Hand off without rewriting specs", "Fewer 1:1s, more shipped work"],
    frustrations: ["Slack threads that fragment decisions", "Stakeholders reviewing the wrong file", "Tools that demand setup"],
    behaviors: ["Reviews in 20-min focus blocks", "Prefers async over meetings", "Trusts peer recommendations over ads"],
  }],
  journeyStages: [
    { stage: "Awareness",     action: "Reads peer recommendation in design Slack",   thought: "Could this replace 3 of our tools?", emotion: "Curious",  opportunity: "Anchor on consolidation, not features" },
    { stage: "Consideration", action: "Compares with Notion + Figma + Linear",       thought: "Is the switch worth the friction?",  emotion: "Cautious", opportunity: "Show real customer migration story" },
    { stage: "Trial",         action: "Starts a workspace, invites 2 teammates",      thought: "Where's the magic?",                  emotion: "Hopeful",  opportunity: "First-win moment in <5 minutes" },
    { stage: "Activation",    action: "Files first PR with a Northbeam-linked spec",  thought: "Okay, this clicks.",                  emotion: "Satisfied", opportunity: "Trigger team-wide invite nudge" },
    { stage: "Loyalty",       action: "Recommends to a peer at another company",      thought: "I tell every team to try this.",      emotion: "Loyal",    opportunity: "Open referral program" },
  ],
  kpiTree: {
    nsm: "Weekly active workspaces with shipped work",
    kgis: ["New workspaces / wk", "Activation rate", "Weekly retention"],
    levers: ["Sign-ups", "Invite acceptance", "Time to first review", "Linear/GitHub link rate", "Spec resolve rate", "Support load"],
  },
  sections: [
    { title: "Built for collaboration", body: "Northbeam keeps work in one document so reviews resolve fast." },
    { title: "Loved by makers",        body: "Real customers say the things you'd hope they would." },
    { title: "Connect anything",       body: "Slack, Linear, GitHub, Figma. Bring your stack with you." },
  ],
};

const ECOMMERCE: DomainCopy = {
  productName: "Hearthloom",
  tagline: "Modern essentials, made to last.",
  hero: {
    headline: "Soft on the skin. Hard on the planet's bad habits.",
    subhead: "100% organic cotton. Carbon-neutral shipping. Free returns for 60 days.",
    primaryCta: "Shop the collection",
    secondaryCta: "Read our story",
  },
  navItems: ["New", "Bestsellers", "Bedding", "Apparel", "Sale"],
  features: [
    { title: "GOTS-certified cotton", body: "Traceable from farm to fold, with no synthetic finishes." },
    { title: "Free returns, 60 days", body: "Sleep on it. Wear it. If it isn't right, send it back on us." },
    { title: "Carbon-neutral shipping", body: "Every order offsets through verified reforestation projects." },
  ],
  testimonials: [
    { quote: "I retired three sets of sheets after the first night with these.", author: "Jess M.",   role: "Verified buyer" },
    { quote: "The towels feel better after 30 washes. Genuinely.",                 author: "Andre K.",  role: "Verified buyer" },
  ],
  pricingTiers: [
    { name: "Twin",  price: "$129", tagline: "For singles",  cta: "Add to cart", features: ["1 fitted sheet", "1 flat sheet", "1 pillowcase"] },
    { name: "Queen", price: "$179", tagline: "Most popular", cta: "Add to cart", features: ["1 fitted sheet", "1 flat sheet", "2 pillowcases"] },
    { name: "King",  price: "$199", tagline: "For sprawlers", cta: "Add to cart", features: ["1 fitted sheet", "1 flat sheet", "2 pillowcases"] },
  ],
  empty: { title: "Your cart is empty", body: "Find something you'll keep for years.", cta: "Shop bestsellers" },
  loading: { title: "Loading store", body: "Pulling fresh inventory…" },
  error: { title: "Order didn't go through", body: "Your card wasn't charged. Try again or use a different method.", cta: "Try again" },
  cards: [
    { title: "Heirloom Sheet Set",   body: "Sateen weave, 400 thread count.",          meta: "From $129", cta: "Shop now" },
    { title: "Loom Throw Blanket",   body: "Heavy waffle, woven in Portugal.",          meta: "$98",      cta: "Shop now" },
    { title: "Daybreak Bath Towel",  body: "Two-ply combed cotton, fast-drying.",       meta: "$32",      cta: "Shop now" },
    { title: "Cloud Pillow",         body: "Down-alternative with washable cover.",     meta: "$65",      cta: "Shop now" },
    { title: "Field Apron",          body: "Heavy canvas. Reinforced pockets.",         meta: "$48",      cta: "Shop now" },
    { title: "Linen Robe",           body: "Stonewashed, gets softer over time.",       meta: "$118",     cta: "Shop now" },
  ],
  formFields: [
    { label: "Shipping address", placeholder: "1234 Orchard Lane" },
    { label: "City",             placeholder: "Brooklyn" },
    { label: "Postal code",      placeholder: "11201" },
    { label: "Email",            placeholder: "you@inbox.com" },
  ],
  kpis: [
    { label: "Revenue",         value: "$284,120", trend: "+12.4%" },
    { label: "Orders today",    value: "642",      trend: "+8.0%"  },
    { label: "Conversion rate", value: "3.4%",     trend: "+0.4pp" },
    { label: "Returns",         value: "2.1%",     trend: "-0.2pp" },
  ],
  activityItems: [
    "Order #20214 shipped to Austin, TX",
    "Restock alert: Heirloom Sheet Set – Queen",
    "New 5-star review on Loom Throw",
    "Inventory sync from warehouse complete",
  ],
  personas: [{
    name: "Maya Patel",
    role: "First-time home buyer, 32",
    quote: "If it lasts five years, I don't mind paying more upfront.",
    goals: ["Build a home that feels grown-up", "Buy fewer, better things", "Trust the brand's claims"],
    frustrations: ["Greenwashing", "Confusing sizing", "Slow shipping"],
    behaviors: ["Reads three reviews before buying", "Shops on phone, checks out on laptop", "Saves wishlists for paydays"],
  }],
  journeyStages: [
    { stage: "Awareness",     action: "Sees ad on Instagram",                       thought: "Pretty packaging. Real?",         emotion: "Curious",  opportunity: "Lead with proof, not visuals" },
    { stage: "Consideration", action: "Compares with two competitors",              thought: "Is the price worth it?",          emotion: "Cautious", opportunity: "Side-by-side fabric comparison" },
    { stage: "Purchase",      action: "Adds queen set to cart, abandons",           thought: "I'll come back to this.",         emotion: "Hesitant", opportunity: "Cart-saver email with care guide" },
    { stage: "Use",           action: "Sleeps in new sheets",                       thought: "These are softer than expected.", emotion: "Delighted", opportunity: "Day-30 review request" },
    { stage: "Loyalty",       action: "Buys towel set as a gift",                   thought: "I trust this brand now.",         emotion: "Loyal",    opportunity: "Loyalty tier" },
  ],
  kpiTree: {
    nsm: "Repeat purchase rate within 90 days",
    kgis: ["First-order conversion", "Average order value", "Repeat rate"],
    levers: ["Ad CTR", "PDP add-to-cart", "Free shipping threshold", "Email open rate", "Review velocity", "Return rate"],
  },
  sections: [
    { title: "Made to outlast trends", body: "Materials and patterns chosen for years, not seasons." },
    { title: "Honest about how it's made", body: "Every product page lists the factory, the fiber, and the impact." },
    { title: "Loved by home-makers", body: "Over 28,000 verified five-star reviews and counting." },
  ],
};

const FINTECH: DomainCopy = {
  productName: "Northstar Capital",
  tagline: "Money that works while you don't.",
  hero: {
    headline: "Modern banking for people who want to stop checking",
    subhead: "Set up direct deposit and we'll route your money where it belongs — bills, savings, investing.",
    primaryCta: "Open an account",
    secondaryCta: "See how it works",
  },
  navItems: ["Personal", "Business", "Invest", "Pricing", "Help"],
  features: [
    { title: "Auto-routing",      body: "Deposit lands once. We split it across the buckets you set." },
    { title: "0.4% APY checking", body: "Pays interest on every dollar that sits in your account." },
    { title: "Fraud protection",  body: "We monitor charges in real time. Lock your card from your phone." },
  ],
  testimonials: [
    { quote: "I haven't logged into my old bank in eight months.", author: "Priya N.", role: "Customer since 2024" },
    { quote: "It's the first finance app my partner actually uses.", author: "Marcus T.", role: "Customer since 2023" },
  ],
  pricingTiers: [
    { name: "Personal",   price: "$0",     tagline: "Free forever",        cta: "Open account",   features: ["Checking + savings", "Free instant transfers", "Auto-routing"] },
    { name: "Plus",       price: "$8",     tagline: "More yield, more tools", cta: "Upgrade",     features: ["1.0% APY savings", "Premium card", "Priority support"] },
    { name: "Business",   price: "$24",    tagline: "For freelancers + LLCs", cta: "Open account", features: ["Tax-ready exports", "Multi-user roles", "Invoice tools"] },
  ],
  empty: { title: "No transactions yet", body: "Once your account is funded, you'll see activity here.", cta: "Set up direct deposit" },
  loading: { title: "Loading transactions", body: "Pulling the latest from your accounts." },
  error: { title: "Couldn't reach your bank", body: "Your data is safe — we just couldn't refresh right now.", cta: "Retry" },
  cards: [
    { title: "Checking",       body: "Spend, pay bills, share with partner.",     meta: "$4,210.86 available", cta: "Move money" },
    { title: "Savings",        body: "0.4% APY, withdraw anytime.",                meta: "$18,940.00",          cta: "Add funds" },
    { title: "Tax bucket",     body: "We park your tax % out of every deposit.",   meta: "$2,615.20",           cta: "Adjust rule" },
    { title: "Vacation fund",  body: "Saving for Lisbon in October.",              meta: "$1,420 / $3,500",     cta: "Add funds" },
  ],
  formFields: [
    { label: "Legal name",       placeholder: "Jordan A. Walker" },
    { label: "Date of birth",    placeholder: "MM / DD / YYYY" },
    { label: "Social security",  placeholder: "000-00-0000" },
    { label: "Address",          placeholder: "123 Main St" },
  ],
  kpis: [
    { label: "Monthly deposits",      value: "$8,420",  trend: "+4.1%" },
    { label: "Auto-saved this month", value: "$1,210",  trend: "+12%"  },
    { label: "Spending vs. budget",   value: "78%",     trend: "On track" },
    { label: "Investment return YTD", value: "+9.4%",   trend: "+0.6pp" },
  ],
  activityItems: [
    "$2,400 paycheck — auto-split across 3 buckets",
    "$48.20 — Whole Foods (groceries)",
    "$120.00 transferred to Vacation fund",
    "Card ending 4421 used at Shell, Brooklyn",
  ],
  personas: [{
    name: "Jordan Walker",
    role: "Freelance designer, 29",
    quote: "I want to feel like an adult about money without thinking about it daily.",
    goals: ["Stop manually moving money", "Save for taxes without stress", "Invest something every month"],
    frustrations: ["Confusing fees", "Slow transfers", "Apps that surface anxiety, not action"],
    behaviors: ["Checks balance after big invoices", "Pays quarterlies in March, June, Sep, Dec"],
  }],
  journeyStages: [
    { stage: "Awareness",     action: "Hears about it from a freelancer friend", thought: "Could this replace my mess of accounts?", emotion: "Curious",  opportunity: "Lead with peer story" },
    { stage: "Consideration", action: "Reads reviews, compares APY",              thought: "Is my money safe?",                       emotion: "Cautious", opportunity: "Trust + insurance signals up front" },
    { stage: "Onboarding",   action: "Opens account, links payroll",             thought: "Was that really 5 minutes?",              emotion: "Hopeful",  opportunity: "Day-1 first-deposit nudge" },
    { stage: "Activation",    action: "Sees first auto-split deposit",            thought: "Oh, this just works.",                    emotion: "Satisfied", opportunity: "Suggest tax bucket setup" },
    { stage: "Loyalty",       action: "Refers two friends",                       thought: "I'm not switching back.",                 emotion: "Loyal",    opportunity: "Tier rewards on referrals" },
  ],
  kpiTree: {
    nsm: "Monthly active accounts with auto-routing on",
    kgis: ["Funded accounts / wk", "Auto-routing adoption", "Deposit retention"],
    levers: ["Sign-ups", "KYC pass rate", "Direct deposit setup", "First-week balance growth", "Fraud false-positive rate", "Churn"],
  },
  sections: [
    { title: "Set it once. Forget the rest.", body: "Auto-routing handles the boring decisions for you." },
    { title: "Better than savings rates",     body: "Every dollar that sits earns interest. No minimums." },
    { title: "Insured to $250k",             body: "FDIC-insured through partner banks. Your money is safe." },
  ],
};

const HEALTH: DomainCopy = {
  productName: "Tideway Health",
  tagline: "Care that actually shows up.",
  hero: {
    headline: "Primary care, designed around your week",
    subhead: "Same-week appointments. Real conversations. Care plans you'll actually follow.",
    primaryCta: "Find a provider",
    secondaryCta: "How it works",
  },
  navItems: ["Care", "Pricing", "Locations", "Members", "Help"],
  features: [
    { title: "Same-week visits",   body: "Most members see a provider within 4 days, in person or by video." },
    { title: "Continuous care",    body: "One care team. Notes that travel with you between visits." },
    { title: "Mental + physical",  body: "Therapy and primary care under one roof, with shared notes." },
  ],
  testimonials: [
    { quote: "First time I've felt heard at a doctor's office in years.", author: "Lila O.", role: "Member, San Francisco" },
    { quote: "Got a referral, scheduled labs, and started PT in one week.", author: "Tom R.", role: "Member, Brooklyn" },
  ],
  pricingTiers: [
    { name: "Member",       price: "$25/mo",  tagline: "Standard membership", cta: "Join Tideway",   features: ["Unlimited visits", "Mental health support", "Lab work included"] },
    { name: "Member Plus",  price: "$45/mo",  tagline: "For families",        cta: "Add my family",  features: ["Up to 4 family members", "Pediatric care", "Travel coverage"] },
    { name: "Concierge",    price: "$120/mo", tagline: "On-demand specialist access", cta: "Apply", features: ["Dedicated care team", "24/7 messaging", "Same-day in-person"] },
  ],
  empty: { title: "No appointments yet", body: "Book your first visit to start your care plan.", cta: "Book a visit" },
  loading: { title: "Loading your records", body: "Decrypting your chart…" },
  error: { title: "We couldn't reach your provider", body: "Try again or message your care team directly.", cta: "Message care team" },
  cards: [
    { title: "Annual physical",   body: "Routine check-in with Dr. Lena Park",      meta: "Tue, 10:00 am", cta: "Reschedule" },
    { title: "Therapy session",   body: "Weekly check-in with Sam, LCSW",            meta: "Thu, 6:30 pm",  cta: "Join video" },
    { title: "Lab results",       body: "CBC + lipid panel, reviewed by Dr. Park",   meta: "Released today", cta: "Read summary" },
    { title: "Refill: Sertraline", body: "30-day supply, ready at your pharmacy",    meta: "Ready now",     cta: "View" },
  ],
  formFields: [
    { label: "Date of birth",   placeholder: "MM / DD / YYYY" },
    { label: "Insurance ID",    placeholder: "000-00-0000-A" },
    { label: "Allergies",       placeholder: "None known" },
    { label: "Reason for visit", placeholder: "Annual physical" },
  ],
  kpis: [
    { label: "Avg wait to visit", value: "3.2 days", trend: "-0.4d" },
    { label: "NPS",               value: "78",        trend: "+4"   },
    { label: "Member retention",  value: "94%",       trend: "+1pp" },
    { label: "Refill turnaround", value: "26 min",    trend: "-7m"  },
  ],
  activityItems: [
    "Lab results released — CBC, lipid panel",
    "Care team messaged you about Tuesday's visit",
    "Sam, LCSW added new session note",
    "Refill of Sertraline picked up at CVS Bushwick",
  ],
  personas: [{
    name: "Riya Desai",
    role: "Member, 34",
    quote: "I want a doctor who knows my history without me having to repeat it every time.",
    goals: ["See the same provider twice in a row", "Get answers, not just appointments", "Manage my anxiety alongside physical health"],
    frustrations: ["Long waits to see anyone", "Re-explaining symptoms", "Disconnected mental + physical care"],
    behaviors: ["Books visits on lunch breaks", "Reads after-visit summaries the same day"],
  }],
  journeyStages: [
    { stage: "Awareness",     action: "Sees a friend's recommendation", thought: "Is this just a fancier doctor?", emotion: "Curious",  opportunity: "Compare with current provider's wait time" },
    { stage: "Consideration", action: "Checks insurance compatibility",  thought: "Will I actually save anything?",  emotion: "Cautious", opportunity: "Show net cost calculator" },
    { stage: "Trial",         action: "Books first visit",                thought: "Will this feel different?",       emotion: "Hopeful",  opportunity: "Personalized intake before visit" },
    { stage: "Care",          action: "Sees same provider twice",         thought: "Okay, this is real.",             emotion: "Trusting", opportunity: "Connect care team for proactive nudges" },
    { stage: "Loyalty",       action: "Adds spouse to plan",              thought: "I'd recommend this to anyone.",   emotion: "Loyal",    opportunity: "Family-tier upsell" },
  ],
  kpiTree: {
    nsm: "Members with two completed visits in 90 days",
    kgis: ["New members / mo", "Time to first visit", "Visit completion rate"],
    levers: ["Sign-ups", "Insurance verification rate", "Same-week availability", "No-show rate", "Care team response time", "Refill turnaround"],
  },
  sections: [
    { title: "Care without the wait",  body: "Most members see a provider within four days." },
    { title: "Mental + physical, together", body: "Therapy and primary care share notes so you don't have to." },
    { title: "Pricing without surprises", body: "Flat monthly fee. No surprise bills." },
  ],
};

const TRAVEL: DomainCopy = {
  productName: "Wayfinder",
  tagline: "Travel that plans itself.",
  hero: {
    headline: "Tell us where you're going. We'll do the rest.",
    subhead: "Personalized day plans, hotels you'd actually like, and tickets booked in one tap.",
    primaryCta: "Plan a trip",
    secondaryCta: "See sample itinerary",
  },
  navItems: ["Trips", "Stays", "Experiences", "Guides", "Help"],
  features: [
    { title: "AI itineraries",   body: "Tell us your style. We'll plan a day that flows." },
    { title: "Real-time prices", body: "We re-check fares hourly so you book at the right moment." },
    { title: "All in one place", body: "Flights, stays, and experiences in one timeline." },
  ],
  testimonials: [
    { quote: "Best Lisbon trip I've taken — and I've taken three.", author: "Aisha B.", role: "Traveled with partner" },
    { quote: "Saved me 14 hours of planning. I just showed up.",     author: "Daniel R.", role: "Solo traveler" },
  ],
  pricingTiers: [
    { name: "Traveler", price: "$0",   tagline: "Free planning",     cta: "Plan a trip", features: ["AI day plans", "Price alerts", "Save up to 3 trips"] },
    { name: "Plus",     price: "$8/mo", tagline: "Unlimited trips",   cta: "Go Plus",     features: ["Unlimited trips", "Premium guides", "Lounge access deals"] },
  ],
  empty: { title: "No trips yet", body: "Plan your first trip in under two minutes.", cta: "Plan a trip" },
  loading: { title: "Building your itinerary", body: "Choosing the right pace…" },
  error: { title: "We couldn't load your trip", body: "Your itinerary is saved. Try again.", cta: "Retry" },
  cards: [
    { title: "Lisbon, October",  body: "5 days · 2 travelers · slow pace",      meta: "Booked",       cta: "View itinerary" },
    { title: "Tokyo, March",     body: "8 days · solo · food-focused",          meta: "Planning",     cta: "Continue" },
    { title: "Mexico City weekend", body: "3 days · friends · neighborhood walks", meta: "Idea",       cta: "Open" },
  ],
  formFields: [
    { label: "Destination", placeholder: "Lisbon, Portugal" },
    { label: "Dates",       placeholder: "Oct 12 → Oct 17" },
    { label: "Travelers",   placeholder: "2 adults" },
    { label: "Pace",        placeholder: "Slow + scenic" },
  ],
  kpis: [
    { label: "Trips booked",   value: "1,420", trend: "+8.2%" },
    { label: "Avg trip cost",  value: "$1,840", trend: "-3.1%" },
    { label: "5-star ratings", value: "92%",   trend: "+2pp"  },
  ],
  activityItems: [
    "Lisbon trip — flights confirmed",
    "Hotel pricing dropped — saved $84",
    "New experience suggestion: Time Out Market",
    "Itinerary draft saved",
  ],
  personas: [{
    name: "Aisha Bekele",
    role: "Designer + traveler, 31",
    quote: "I want to enjoy the trip, not stress-research it for two weeks.",
    goals: ["Plan in under an hour", "Find places locals actually go", "One source of truth for the trip"],
    frustrations: ["Too many tabs open", "Tour traps", "Itineraries that ignore my pace"],
    behaviors: ["Books 6 weeks ahead", "Saves restaurants in shared notes", "Walks 12k steps a day on trips"],
  }],
  journeyStages: [
    { stage: "Inspiration", action: "Saves Pinterest images of Lisbon", thought: "Could I actually go?",              emotion: "Excited",  opportunity: "Easy starter itinerary" },
    { stage: "Planning",    action: "Compares hotels, reads reviews",   thought: "This will take all weekend.",        emotion: "Drained",  opportunity: "Auto-shortlist by taste" },
    { stage: "Booking",     action: "Reserves flights and stays",       thought: "Did I get a good price?",            emotion: "Anxious",  opportunity: "Price-confidence indicator" },
    { stage: "Travel",      action: "Walks across Alfama on day 2",     thought: "This is exactly the trip I wanted.", emotion: "Joyful",   opportunity: "Day-of nudges that don't interrupt" },
    { stage: "Memory",      action: "Shares trip recap with friends",   thought: "I'll do this again.",                emotion: "Loyal",    opportunity: "Pre-saved next-trip ideas" },
  ],
  kpiTree: {
    nsm: "Trips fully booked end-to-end in app",
    kgis: ["Trips planned / mo", "Plan→book conversion", "Avg trip rating"],
    levers: ["Sign-ups", "Itinerary completeness", "Booking partner uptime", "Recommendations CTR", "Support resolution"],
  },
  sections: [
    { title: "Built around how you travel", body: "Slow or packed, solo or with kids — we plan accordingly." },
    { title: "Books in one place",          body: "Flights, stays, and experiences in a single timeline." },
    { title: "Locals over tour traps",      body: "Editors curate the long tail so you don't have to." },
  ],
};

const GENERIC: DomainCopy = {
  productName: "Layermate",
  tagline: "Your AI design partner inside Figma.",
  hero: {
    headline: "Design with a partner that lives inside Figma",
    subhead: "Layermate generates real, editable layers from chat — screens, flows, variants, and research artifacts in seconds.",
    primaryCta: "Get started",
    secondaryCta: "See examples",
  },
  navItems: ["Home", "Features", "Pricing", "Templates", "Docs"],
  features: [
    { title: "Editable by default", body: "Real frames, components, and auto-layout — never images." },
    { title: "Knows your style",    body: "Picks up your palette, type, and spacing from your selection." },
    { title: "Works offline",       body: "No network calls in the MVP. Your designs never leave Figma." },
  ],
  testimonials: [
    { quote: "First plugin I actually keep open.", author: "Jordan K.", role: "Senior Designer" },
    { quote: "Saved me 6 hours on a flow last week.", author: "Sam R.", role: "PM" },
  ],
  pricingTiers: [
    { name: "Free",       price: "$0",     tagline: "Fully usable",    cta: "Get started",     features: ["Unlimited templates", "Up to 8 variants per set", "Up to 6 screens per flow"] },
    { name: "Pro",        price: "$9",     tagline: "Most popular",    cta: "Choose Pro",      features: ["No quota", "24 variants per set", "16 screens per flow"] },
    { name: "Team",       price: "$24",    tagline: "For collaboration", cta: "Choose Team",   features: ["Shared templates", "Workspace history", "Member usage"] },
    { name: "Enterprise", price: "Custom", tagline: "For large orgs",  cta: "Talk to sales",   features: ["SSO", "Audit log", "Priority support"] },
  ],
  empty: { title: "Nothing here yet", body: "Try a prompt, or pick a template to start.", cta: "Browse templates" },
  loading: { title: "Working on it", body: "Building your design…" },
  error: { title: "Something went wrong", body: "We couldn't generate that. Try a slightly different prompt.", cta: "Try again" },
  cards: [
    { title: "Pricing page",        body: "3-tier with monthly toggle",            meta: "Template", cta: "Open" },
    { title: "Mobile onboarding",   body: "5-screen flow",                          meta: "Template", cta: "Open" },
    { title: "Dashboard",           body: "KPI row, chart, activity feed",          meta: "Template", cta: "Open" },
    { title: "Persona",             body: "Identity, goals, frustrations, quote",   meta: "Template", cta: "Open" },
    { title: "Journey map",         body: "5 stages × 4 rows",                      meta: "Template", cta: "Open" },
    { title: "KPI tree",            body: "NSM → KGIs → levers",                    meta: "Template", cta: "Open" },
  ],
  formFields: [
    { label: "Project name", placeholder: "Project Atlas" },
    { label: "Description",  placeholder: "Internal tools redesign" },
    { label: "Owner",        placeholder: "you@team.com" },
  ],
  kpis: [
    { label: "Designs generated",   value: "1,820",  trend: "+18%" },
    { label: "Active users",        value: "642",    trend: "+12%" },
    { label: "Avg time to first design", value: "47s", trend: "-12s" },
    { label: "5-star feedback",     value: "94%",    trend: "+3pp" },
  ],
  activityItems: [
    "Generated dashboard for Project Atlas",
    "Made 6 product card variants",
    "Inserted persona for Project Aurora",
    "Converted PRD into 4 mockup screens",
  ],
  personas: [{
    name: "Sam Rivera",
    role: "Product designer, 30",
    quote: "If a tool needs setup, I won't open it twice.",
    goals: ["Move from idea to layout in minutes", "Stay in Figma the whole time", "Keep design system consistency"],
    frustrations: ["Tools that produce images", "Generic outputs", "Switching between apps"],
    behaviors: ["Designs in 25-min focus blocks", "Iterates fast, ships often"],
  }],
  journeyStages: [
    { stage: "Awareness",     action: "Sees a friend recommend Layermate", thought: "Could this replace ChatGPT for screens?", emotion: "Curious",  opportunity: "Anchor on 'editable Figma layers'" },
    { stage: "Consideration", action: "Reads docs and examples",            thought: "Does it match my style?",                 emotion: "Cautious", opportunity: "Show selection-aware demo" },
    { stage: "Trial",         action: "Installs and runs first prompt",      thought: "Was that really 5 seconds?",              emotion: "Hopeful",  opportunity: "Empty-state chip set" },
    { stage: "Adoption",      action: "Uses it twice a week",                thought: "I keep this open.",                       emotion: "Trusting", opportunity: "Templates tab promotes deeper flows" },
    { stage: "Loyalty",       action: "Recommends to a teammate",            thought: "I tell every designer to try this.",      emotion: "Loyal",    opportunity: "Workspace sharing" },
  ],
  kpiTree: {
    nsm: "Weekly active designers with shipped artifacts",
    kgis: ["New users / wk", "Activation (1st artifact)", "Weekly retention"],
    levers: ["Install rate", "First-prompt success", "Templates tried", "Refinements / session", "Support load"],
  },
  sections: [
    { title: "Real Figma layers",     body: "Editable frames, components, and auto-layout — never flattened images." },
    { title: "Knows your design system", body: "Tokens, naming, spacing, and density picked up from your selection." },
    { title: "Quiet, fast, focused",  body: "Stays out of your way. Generates in seconds." },
  ],
};

// ─── Public API ──────────────────────────────────────────────────────────

const REGISTRY: Record<Domain, DomainCopy> = {
  saas: SAAS,
  ecommerce: ECOMMERCE,
  fintech: FINTECH,
  health: HEALTH,
  travel: TRAVEL,
  media: GENERIC,
  social: GENERIC,
  developer: GENERIC,
  education: GENERIC,
  generic: GENERIC,
};

export function detectDomain(promptOrDescriptor: string): Domain {
  const s = (promptOrDescriptor || "").toLowerCase();
  if (/(ecommerce|shop|store|product card|cart|checkout|sku|catalog|merch)/.test(s)) return "ecommerce";
  if (/(bank|fintech|wallet|invoice|tax|payments?|payroll|invest|brokerage|crypto)/.test(s)) return "fintech";
  if (/(health|patient|clinic|medical|therap|appointment|prescription|hipaa)/.test(s)) return "health";
  if (/(travel|trip|hotel|flight|booking|itinerary|destination)/.test(s)) return "travel";
  if (/(saas|workspace|collaborate|kanban|sprint|standup|prd|spec|docs?)/.test(s)) return "saas";
  if (/(news|article|video|podcast|stream|media)/.test(s)) return "media";
  if (/(social|feed|community|profile|follow|like)/.test(s)) return "social";
  if (/(developer|api|cli|sdk|terminal|repo|build)/.test(s)) return "developer";
  if (/(education|learn|course|lesson|class|teacher|student)/.test(s)) return "education";
  return "generic";
}

export function getCopy(domain: Domain): DomainCopy {
  return REGISTRY[domain] ?? GENERIC;
}

export function copyFor(prompt: string): DomainCopy {
  return getCopy(detectDomain(prompt));
}
