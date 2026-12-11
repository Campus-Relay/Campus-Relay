export const topics = [
  { slug: "visas", name: "Visas & immigration", description: "Student passes and immigration", icon: "passport", tone: "sage" },
  { slug: "housing", name: "Housing", description: "Where to live and what to expect", icon: "house", tone: "peach" },
  { slug: "admissions", name: "Admissions", description: "Applications and enrolment", icon: "cap", tone: "blue" },
  { slug: "finances", name: "Money & scholarships", description: "Budgets, fees and aid", icon: "wallet", tone: "yellow" },
  { slug: "campus-life", name: "Campus life", description: "Classes, clubs and community", icon: "coffee", tone: "purple" },
  { slug: "getting-settled", name: "Getting settled", description: "Your first weeks in Malaysia", icon: "map", tone: "mint" },
] as const;

export const universities = [
  { slug: "inti", name: "INTI International University", location: "Nilai, Negeri Sembilan", website: "https://newinti.edu.my/campuses/inti-international-university/", short: "INTI", tone: "peach" },
  { slug: "taylors", name: "Taylor’s University", location: "Subang Jaya, Selangor", website: "https://university.taylors.edu.my/en.html", short: "TU", tone: "sage" },
  { slug: "sunway", name: "Sunway University", location: "Bandar Sunway, Selangor", website: "https://sunwayuniversity.edu.my/", short: "SU", tone: "yellow" },
  { slug: "apu", name: "Asia Pacific University", location: "Bukit Jalil, Kuala Lumpur", website: "https://www.apu.edu.my/", short: "APU", tone: "blue" },
  { slug: "monash", name: "Monash University Malaysia", location: "Bandar Sunway, Selangor", website: "https://www.monash.edu.my/", short: "MU", tone: "mint" },
  { slug: "um", name: "Universiti Malaya", location: "Kuala Lumpur", website: "https://www.um.edu.my/", short: "UM", tone: "purple" },
  { slug: "ucsi", name: "UCSI University", location: "Cheras, Kuala Lumpur", website: "https://www.ucsiuniversity.edu.my/", short: "UCSI", tone: "peach" },
] as const;

export const resources = [
  { slug: "emgs-faq", provider: "Education Malaysia Global Services", name: "Study in Malaysia FAQ", description: "Official answers to common questions about studying in Malaysia.", url: "https://educationmalaysia.gov.my/get-in-touch/faq", checked_on: "2026-12-11" },
  { slug: "emgs-visa", provider: "Education Malaysia Global Services", name: "Student visa portal", description: "Find student pass information and application services.", url: "https://visa.educationmalaysia.gov.my/", checked_on: "2026-12-11" },
  { slug: "immigration", provider: "Immigration Department of Malaysia", name: "Malaysia Immigration", description: "Official Malaysian immigration information and services.", url: "https://www.imi.gov.my/index.php/en/", checked_on: "2026-12-11" },
  { slug: "experience", provider: "Education Malaysia Global Services", name: "Experience Education Malaysia", description: "Government-linked pre-arrival and post-arrival student services.", url: "https://experience.educationmalaysia.gov.my/", checked_on: "2026-12-11" },
  { slug: "mqr", provider: "Malaysian Qualifications Agency", name: "Malaysian Qualifications Register", description: "Look up accredited qualifications and programmes.", url: "https://www2.mqa.gov.my/mqr/", checked_on: "2026-12-11" },
  { slug: "rai-study", provider: "MyGovernment Malaysia", name: "Study in Malaysia on MyGovernment", description: "Government information and digital services for international students.", url: "https://rai.malaysia.gov.my/study", checked_on: "2026-12-11" },
];

export const statuses = {
  open: { title: "Awaiting answers", dot: "amber", empty: "No questions are waiting for an answer." },
  discussion: { title: "In discussion", dot: "blue", empty: "New conversations will appear here." },
  resolved: { title: "Resolved", dot: "green", empty: "Questions with an accepted answer will appear here." },
} as const;

export const answerTypes = {
  personal_experience: "Personal experience",
  general_information: "General information",
  policy_claim: "Policy information",
} as const;

export const reportReasons = {
  spam: "Spam",
  harassment: "Harassment",
  personal_information: "Personal information",
  misleading_information: "Misleading information",
  scam: "Scam",
  inappropriate_content: "Inappropriate content",
  other: "Other",
} as const;
