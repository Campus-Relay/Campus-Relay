export type CampusFee = {
  min: number; max: number; unit: "year" | "programme"; note: string;
};

export type CampusEvidence = {
  badge: string; overview: string; courses: string[]; intakeMonths: string[];
  admissions: string; campusLife: string; undergraduate: CampusFee; postgraduate: CampusFee;
  sources: { label: string; url: string }[];
};

export const planningBudget = {
  min: 1100, max: 2500,
  note: "Illustrative Malaysia-wide budget for accommodation, meals and local transport. Check local room prices and allow extra for deposits.",
  sources: [
    { label: "EMGS cost of living", url: "https://educationmalaysia.gov.my/plan-your-studies/plan-your-budget/cost-of-living" },
    { label: "MYCAS study budget", url: "https://mycas.educationmalaysia.gov.my/why-malaysia.html" },
  ],
};

export const campusEvidence: Partial<Record<string, CampusEvidence>> = {
  "apu": {
    "badge": "Technology-focused campus",
    "overview": "A technology-led campus in Bukit Jalil with routes into computing, cybersecurity, engineering and business. Compare the available specialisms and the optional dual-award arrangements for your programme.",
    "courses": [
      "Computer science and cybersecurity",
      "Computer engineering",
      "Data science and business analytics",
      "Business administration"
    ],
    "intakeMonths": [
      "March",
      "July",
      "September",
      "November"
    ],
    "admissions": "APU uses programme-specific intake calendars. Check which start dates apply to your award and allow time for the university to process your international application.",
    "campusLife": "The main campus is in Technology Park Malaysia, Bukit Jalil. Compare accommodation against the time and cost of your usual class commute.",
    "undergraduate": {
      "min": 108500,
      "max": 137200,
      "unit": "programme",
      "note": "Indicative computing and computer engineering tuition examples"
    },
    "postgraduate": {
      "min": 42000,
      "max": 45800,
      "unit": "programme",
      "note": "MBA and MSc Cyber Security examples"
    },
    "sources": [
      {
        "label": "Undergraduate international fee guide",
        "url": "https://publicwebsite-media.apu.edu.my/assets/2026-02/e2026Jan-APU%20Fee%20Guide_Int%20UG%203.8.pdf#page=2"
      },
      {
        "label": "Computer engineering fees",
        "url": "https://www.apu.edu.my/course/bachelor-of-computer-engineering"
      },
      {
        "label": "MBA fees",
        "url": "https://www.apu.edu.my/course/msc-of-business-administration"
      },
      {
        "label": "Cyber security fees",
        "url": "https://www.apu.edu.my/course/msc-in-cyber-security"
      },
      {
        "label": "Programme intake calendar",
        "url": "https://www.training.apu.edu.my/index.php/intake-calendar"
      }
    ]
  },
  "inti": {
    "badge": "Nilai campus",
    "overview": "INTI’s Nilai campus offers computing, business and other degree pathways. Selected business programmes offer a dual award, making the exact programme and campus on the offer letter worth checking early.",
    "courses": [
      "Business administration",
      "International business",
      "Computing and IT",
      "MBA and business analytics"
    ],
    "intakeMonths": [
      "January",
      "May",
      "August",
      "September"
    ],
    "admissions": "The published business degree example lists January, May and August. The MBA example lists January, May and September. Request an international fee quotation for the Nilai intake.",
    "campusLife": "Check residence options at the Nilai campus and compare local transport for shopping or weekend trips before choosing accommodation.",
    "undergraduate": {
      "min": 83449,
      "max": 85530,
      "unit": "programme",
      "note": "Advertised starting prices for two business degrees. Request an international quote."
    },
    "postgraduate": {
      "min": 41405,
      "max": 44730,
      "unit": "programme",
      "note": "Advertised starting prices for MBA routes. Request an international quote."
    },
    "sources": [
      {
        "label": "Nilai business degree",
        "url": "https://newinti.edu.my/programme/bachelor-of-business-hons-in-business-administration/"
      },
      {
        "label": "International business degree",
        "url": "https://newinti.edu.my/programme/bachelor-of-business-hons-international-business/"
      },
      {
        "label": "Nilai MBA",
        "url": "https://newinti.edu.my/programme/master-of-business-administration-mba-by-inti-international-university_1/"
      },
      {
        "label": "MBA in financial technology",
        "url": "https://newinti.edu.my/programme/master-of-business-administration-financial-technology/"
      },
      {
        "label": "Computing programmes",
        "url": "https://newinti.edu.my/academic-programmes/computing-it/"
      }
    ]
  },
  "monash": {
    "badge": "Australian branch campus",
    "overview": "Monash University Malaysia brings an Australian university campus to Bandar Sunway, with options spanning business, computing, engineering and health sciences. Check the specific programme because tuition and entry pathways vary by school.",
    "courses": [
      "Business and commerce",
      "Computer science",
      "Engineering",
      "Medical bioscience"
    ],
    "intakeMonths": [
      "February",
      "July",
      "October"
    ],
    "admissions": "February and July are the main intakes. Some programmes also start in October. Check course length and the international eligibility requirements before applying.",
    "campusLife": "The Bandar Sunway address makes nearby housing worth comparing with options farther out. Plan for the time and cost of your route to campus.",
    "undergraduate": {
      "min": 53280,
      "max": 57600,
      "unit": "year",
      "note": "2027 arts, business and double-degree examples"
    },
    "postgraduate": {
      "min": 69840,
      "max": 77760,
      "unit": "programme",
      "note": "2027 communications and international business coursework examples"
    },
    "sources": [
      {
        "label": "Undergraduate tuition",
        "url": "https://www.monash.edu.my/study/undergraduate/fees"
      },
      {
        "label": "Postgraduate tuition",
        "url": "https://www.monash.edu.my/study/postgraduate-and-research/fees"
      },
      {
        "label": "Current intake guide",
        "url": "https://www.monash.edu.my/intake"
      }
    ]
  },
  "sunway": {
    "badge": "Bandar Sunway campus",
    "overview": "Sunway’s Bandar Sunway campus offers business, computing and hospitality programmes. Compare the programme-level intake and whether a particular course includes a partner award.",
    "courses": [
      "International business",
      "Computer science",
      "Hospitality management",
      "Business administration"
    ],
    "intakeMonths": [
      "February",
      "May",
      "September"
    ],
    "admissions": "These months are listed for International Business. Other programmes publish their own dates. Ask for the payable MYR amount on the international fee quotation.",
    "campusLife": "Compare student accommodation in Bandar Sunway and check the route to classes. Budget for a room, meals and everyday transport separately from tuition.",
    "undergraduate": {
      "min": 39900,
      "max": 40100,
      "unit": "year",
      "note": "2026 international business and computer science examples, converted at an illustrative MYR 4.10 per USD"
    },
    "postgraduate": {
      "min": 49700,
      "max": 80900,
      "unit": "programme",
      "note": "2026 hospitality and MBA examples, converted at an illustrative MYR 4.10 per USD"
    },
    "sources": [
      {
        "label": "International business programme",
        "url": "https://sunwayuniversity.edu.my/faculty-of-business-and-law/courses/bachelor-of-science-honours-international-business"
      },
      {
        "label": "Computer science programme",
        "url": "https://sunwayuniversity.edu.my/faculty-of-engineering-and-technology/courses/bachelor-of-science-honours-computer-science"
      },
      {
        "label": "Hospitality master’s",
        "url": "https://sunwayuniversity.edu.my/school-of-hospitality-and-tourism-management/courses/master-international-hospitality-management"
      },
      {
        "label": "MBA fees",
        "url": "https://sunwayuniversity.edu.my/sunway-business-school/courses/master-of-business-administration"
      }
    ]
  },
  "taylors": {
    "badge": "Lakeside campus",
    "overview": "Taylor’s Lakeside Campus in Subang Jaya has programmes in business, hospitality, law and biosciences. The degree-specific fee schedules help compare course fees and additional international charges.",
    "courses": [
      "Business and marketing",
      "Hospitality and tourism",
      "Law",
      "Biosciences"
    ],
    "intakeMonths": [
      "February",
      "April",
      "September"
    ],
    "admissions": "Taylor’s lists February, April and September for many undergraduate programmes. Postgraduate and research options have separate dates. Confirm eligibility and the exact intake with the course team.",
    "campusLife": "Compare Lakeside-area housing against your transport plan and the times you expect to be on campus. Keep deposits and one-off student fees separate from the monthly budget.",
    "undergraduate": {
      "min": 126588,
      "max": 136200,
      "unit": "programme",
      "note": "2027 biosciences and business tuition examples, before additional charges"
    },
    "postgraduate": {
      "min": 37100,
      "max": 57680,
      "unit": "programme",
      "note": "2026 selected research master’s and Master of Laws tuition examples"
    },
    "sources": [
      {
        "label": "2027 business fees",
        "url": "https://university.taylors.edu.my/content/dam/taylorsrevamp/university/study/scholarships-and-financial-aid/fees-schedule/taylors-business-school/undergraduate/taylors-fees-schedule-ug-business-usd.pdf#page=3"
      },
      {
        "label": "2027 biosciences fees",
        "url": "https://university.taylors.edu.my/content/dam/taylorsrevamp/university/study/scholarships-and-financial-aid/fees-schedule/school-of-biosciences/undergraduate/taylors-fees-schedule-ug-biosciences-usd.pdf#page=3"
      },
      {
        "label": "Research master’s fees",
        "url": "https://university.taylors.edu.my/content/dam/taylorsrevamp/university/study/scholarships-and-financial-aid/fees-schedule/postgraduate-general/taylors-fees-schedule-pg-master-research-usd.pdf#page=2"
      },
      {
        "label": "Law master’s fees",
        "url": "https://university.taylors.edu.my/content/dam/taylorsrevamp/university/study/scholarships-and-financial-aid/fees-schedule/school-of-law-and-governance/postgraduate/taylors-fees-schedule-pg-master-of-law-and-master-of-laws-in-healthcare-and-medical-law-usd.pdf#page=2"
      },
      {
        "label": "Programme intakes",
        "url": "https://university.taylors.edu.my/en/study/how-to-apply/key-intakes.html"
      }
    ]
  },
  "ucsi": {
    "badge": "Kuala Lumpur campus",
    "overview": "UCSI’s Cheras campus brings together programmes in actuarial science, computing, applied sciences and the arts. The international fee schedule lists tuition separately from other charges, which can make a difference to your total budget.",
    "courses": [
      "Actuarial science",
      "Business analytics",
      "Computer science and cybersecurity",
      "Applied sciences"
    ],
    "intakeMonths": [
      "January",
      "May",
      "September"
    ],
    "admissions": "These intakes appear in several Kuala Lumpur programme guides. Check the exact course and campus, especially when comparing entry dates and fee schedules.",
    "campusLife": "The Kuala Lumpur campus is in Cheras. Compare room costs and your usual commute to the campus before signing a tenancy agreement.",
    "undergraduate": {
      "min": 91945,
      "max": 99005,
      "unit": "programme",
      "note": "Selected actuarial science degree tuition, before fees and tax"
    },
    "postgraduate": {
      "min": 38754,
      "max": 49804,
      "unit": "programme",
      "note": "Selected Actuarial Management routes, including different bridging costs"
    },
    "sources": [
      {
        "label": "International fee schedule",
        "url": "https://www.ucsiuniversity.edu.my/sites/default/files/ucsi_international_fee_structures.pdf#page=11"
      },
      {
        "label": "Kuala Lumpur business analytics",
        "url": "https://www.ucsiuniversity.edu.my/sites/default/files/bachelor_of_business_analytics_honours.pdf#page=1"
      },
      {
        "label": "International admissions",
        "url": "https://www.ucsiuniversity.edu.my/admission-procedure-v2/international/Kuala-lumpur"
      }
    ]
  },
  "um": {
    "badge": "Public research university",
    "overview": "Universiti Malaya is a public research university in Kuala Lumpur, with a broad range of humanities, science, law and computing programmes. Check the official admission channel and fee schedule for your course.",
    "courses": [
      "Computer science and data science",
      "Languages and social sciences",
      "Law",
      "Science and environmental studies"
    ],
    "intakeMonths": [
      "October",
      "February"
    ],
    "admissions": "The published calendar shows an October cycle for selected undergraduate courses and an early-year cycle for limited programmes. Postgraduate windows are listed separately. Check the next deadline and the correct international application route.",
    "campusLife": "Use UM’s international booklet to compare residential college options. If you plan to live off campus, check the journey to your faculty, alongside food and local transport.",
    "undergraduate": {
      "min": 60900,
      "max": 89200,
      "unit": "programme",
      "note": "Selected arts and computer science tuition, from the published international schedule"
    },
    "postgraduate": {
      "min": 34100,
      "max": 48100,
      "unit": "programme",
      "note": "Selected commercial law and artificial intelligence master’s tuition"
    },
    "sources": [
      {
        "label": "International undergraduate fees",
        "url": "https://study.um.edu.my/doc/tution-fee/Fee%20Structure%2C%20UG%2C%20International%20-%20Updated%2022%20Oct%202025.pdf#page=2"
      },
      {
        "label": "International postgraduate fees",
        "url": "https://study.um.edu.my/doc/tution-fee/Fee%20structure%2C%20PG%2C%20International%20-%20Updated%2019%20Nov%202025.pdf#page=1"
      },
      {
        "label": "Apply and check dates",
        "url": "https://study.um.edu.my/how-to-apply"
      },
      {
        "label": "International student booklet",
        "url": "https://study.um.edu.my/doc/booklets/International%20Booklet%20-%20Updated%2015%20Dec%202025.pdf#page=26"
      }
    ]
  }
};
