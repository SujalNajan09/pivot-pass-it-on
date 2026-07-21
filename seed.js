// seed.js — populates data/db.json with realistic sample data (test
// accounts, listings, universities and recommended resources) so the app feels alive
// immediately after setup. Run with: node seed.js
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const { v4: uuid } = require("uuid");

const DB_PATH = path.join(__dirname, "data", "db.json");
const PASSWORD_HASH = bcrypt.hashSync("password123", 10);

function user(name, email, university, department, year, seedName, isAdmin = false) {
  return {
    id: uuid(),
    name,
    email,
    password: PASSWORD_HASH,
    university,
    department,
    year,
    avatar: `https://api.dicebear.com/7.x/notionists/svg?seed=${encodeURIComponent(seedName || name)}`,
    verified: true,
    isAdmin,
    rating: +(3.8 + Math.random() * 1.2).toFixed(1),
    ratingCount: Math.floor(Math.random() * 40) + 5,
    bio: "",
    createdAt: new Date(Date.now() - Math.random() * 1e10).toISOString()
  };
}

const alex = user("Alex R.", "alex.r@vit.ac.in", "VIT", "Computer Science", "3rd Year", "Alex");
const sarah = user("Sarah K.", "sarah.k@vit.ac.in", "VIT", "Physics", "2nd Year", "Sarah");
const david = user("David K.", "david.k@vit.ac.in", "VIT", "Biology", "1st Year", "David");
const anjali = user("Anjali R.", "anjali.r@vit.ac.in", "VIT", "Mathematics", "2nd Year", "Anjali");
const miller = user("Prof. Miller", "miller@vit.ac.in", "VIT", "Physics Dept.", "Faculty", "Miller");
// The Developer account — the single site-owner role, created here with
// isAdmin:true. It can edit or delete ANY listing, user, conversation,
// message, review, university, or recommended resource across the site.
// Every other seeded account is a plain, fully-capable User.
const developer = user("Site Developer", "dev@pivot.dev", "Pivot HQ", "Engineering", "Developer", "Developer", true);

const users = [alex, sarah, david, anjali, miller, developer];

function listing(seller, title, category, price, condition, images, extra = {}) {
  return {
    id: uuid(),
    sellerId: seller.id,
    title,
    category,
    subject: extra.subject || "",
    department: extra.department || seller.department,
    semester: extra.semester || "",
    price,
    condition,
    description: extra.description || `${title} in ${condition.toLowerCase()} condition. Message me for more photos or to negotiate!`,
    notes: extra.notes || "",
    type: extra.type || "Sell",
    images,
    status: extra.status || "Active",
    views: Math.floor(Math.random() * 200) + 20,
    createdAt: new Date(Date.now() - Math.random() * 5e9).toISOString()
  };
}

const listings = [
  listing(sarah, "Fundamentals of Physics - Halliday", "Textbooks", 65, "Good", ["/img/physics.svg"], {
    subject: "Physics", semester: "3rd Semester", description: "Fundamentals of Physics by Halliday, Resnick & Walker. Some highlighting in early chapters, otherwise great condition."
  }),
  listing(sarah, "Student Compound Microscope", "Lab Equipment", 140, "Good", ["/img/microscope.svg"], {
    subject: "Biology", description: "Compound microscope, 40x-1000x magnification. Barely used, comes with case."
  }),
  listing(alex, "TI-84 Plus CE Calculator", "Electronics", 90, "Like New", ["/img/calculator.svg"], {
    description: "TI-84 Plus CE graphing calculator, barely used, includes charging cable."
  }),
  listing(alex, "Fluke 117 Multimeter", "Electronics", 180, "Good", ["/img/multimeter.svg"], {
    status: "Pending", description: "Fluke 117 true-RMS digital multimeter. Great for electronics/EE labs."
  }),
  listing(alex, "Fluke 117 Multimeter", "Electronics", 180, "Good", ["/img/multimeter.svg"]),
  listing(alex, "Digital Multimeter", "Electronics", 50, "Okay", ["/img/caliper.svg"], {
    description: "Basic digital multimeter with digital caliper bundle, works fine, a bit worn."
  }),
  listing(alex, "Professional Drafter Kit", "Drafters", 45, "Good", ["/img/drafter.svg"], {
    description: "Full drafting kit: compass, dividers, scale, and protractor set."
  }),
  listing(alex, "Professional Drafter Kit", "Drafters", 45, "Good", ["/img/drafter.svg"]),
  listing(alex, "Molecular Biology of the Cell - Alberts", "Textbooks", 75, "Good", ["/img/cell.svg"], {
    subject: "Cell Biology", description: "Classic molecular biology reference text, minimal wear."
  }),
  listing(david, "Compound Microscope (Spare)", "Lab Equipment", 130, "Okay", ["/img/microscope.svg"]),
  listing(anjali, "TI-84 Calculator", "Electronics", 85, "Good", ["/img/calculator.svg"], {
    description: "TI-84, screen protector included, can meet on campus."
  }),
  listing(miller, "Lab Equipment Bundle", "Lab Equipment", 220, "Good", ["/img/microscope.svg"], {
    type: "Donate", description: "Donating a bundle of lab equipment from a retired research project — first come, first served."
  })
];

// Scientific calculator + M2 reference book + protractor + compass + scales + drawing graphics book (from screenshot 3)
listings.push(
  listing(alex, "Scientific Calculator", "Electronics", 2499, "Good", ["/img/calculator.svg"], { description: "Casio scientific calculator, engineering approved model." }),
  listing(anjali, "M2 Reference Book", "Textbooks", 549, "Good", ["/img/textbook.svg"], { subject: "Engineering Mathematics" }),
  listing(anjali, "Protractor", "Drafters", 99, "Good", ["/img/protractor.svg"]),
  listing(anjali, "Compass Set", "Drafters", 399, "Good", ["/img/drafter.svg"]),
  listing(anjali, "Scale Set", "Drafters", 149, "Good", ["/img/drafter.svg"]),
  listing(anjali, "Engineering Graphics - Drawing Book", "Textbooks", 449, "Good", ["/img/textbook.svg"], { subject: "Engineering Graphics" }),
  listing(anjali, "M2 Engineering Mathematics Study Guide", "Textbooks", 549, "Good", ["/img/textbook.svg"], { subject: "Engineering Mathematics" })
);

const conversations = [];
const messages = [];

const convo1 = {
  id: uuid(),
  listingId: listings[0].id,
  buyerId: sarah.id,
  sellerId: sarah.id === listings[0].sellerId ? alex.id : sarah.id, // placeholder, fixed below
  deletedFor: [],
  createdAt: new Date(Date.now() - 3600 * 1000).toISOString()
};
// Fix roles properly: buyer = alex asking sarah about physics book
convo1.buyerId = alex.id;
convo1.sellerId = sarah.id;
conversations.push(convo1);

messages.push(
  { id: uuid(), conversationId: convo1.id, senderId: sarah.id, receiverId: alex.id, text: "Hi! I saw your listing for the Physics textbook. Is the price negotiable?", read: true, createdAt: new Date(Date.now() - 3500 * 1000).toISOString() },
  { id: uuid(), conversationId: convo1.id, senderId: alex.id, receiverId: sarah.id, text: "Hey Sarah! I could do $60.", read: true, createdAt: new Date(Date.now() - 3400 * 1000).toISOString() },
  { id: uuid(), conversationId: convo1.id, senderId: sarah.id, receiverId: alex.id, text: "Perfect! I'll take it. Can you meet at the library today at 4 PM?", read: false, createdAt: new Date(Date.now() - 60 * 1000).toISOString() }
);

const universities = [
  {
    id: uuid(),
    name: "Savitribai Phule Pune University",
    shortName: "SPPU",
    description: "Recommended books and lab manuals for SPPU's engineering syllabus.",
    logo: "/img/textbook.svg",
    createdAt: new Date(Date.now() - 3e9).toISOString()
  },
  {
    id: uuid(),
    name: "VIT Pune",
    shortName: "VIT Pune",
    description: "Official reference material and lab guides recommended for VIT Pune students.",
    logo: "/img/calculator.svg",
    createdAt: new Date(Date.now() - 2.8e9).toISOString()
  },
  {
    id: uuid(),
    name: "University of Mumbai",
    shortName: "Mumbai University",
    description: "Curriculum-aligned books and study material for Mumbai University courses.",
    logo: "/img/drafter.svg",
    createdAt: new Date(Date.now() - 2.6e9).toISOString()
  }
];
const [sppu, vitPune, mumbaiUni] = universities;

const resources = [
  {
    id: uuid(),
    universityId: sppu.id,
    branch: "Computer Engineering",
    semester: "Semester 1",
    subject: "Engineering Physics",
    title: "Fundamentals of Physics",
    author: "Halliday, Resnick & Walker",
    publisher: "Wiley",
    price: 799,
    description: "The standard reference textbook for first-year engineering physics, matched to the SPPU syllabus. New edition, hardcover.",
    affiliateLink: "https://www.amazon.in/s?k=fundamentals+of+physics+halliday",
    badge: "Recommended by University Syllabus",
    image: "/img/physics.svg",
    visible: true,
    createdAt: new Date(Date.now() - 2e9).toISOString()
  },
  {
    id: uuid(),
    universityId: sppu.id,
    branch: "All Branches",
    semester: "Semester 2",
    subject: "Engineering Mathematics II",
    title: "Engineering Mathematics M2 Reference Guide",
    author: "B.S. Grewal",
    publisher: "Khanna Publishers",
    price: 549,
    description: "Concise reference guide covering the full SPPU M2 syllabus with solved examples and previous years' questions.",
    affiliateLink: "https://www.amazon.in/s?k=engineering+mathematics+2+reference+book",
    badge: "Official University Recommended",
    image: "/img/textbook.svg",
    visible: true,
    createdAt: new Date(Date.now() - 1.5e9).toISOString()
  },
  {
    id: uuid(),
    universityId: sppu.id,
    branch: "Mechanical Engineering",
    semester: "Semester 3",
    subject: "Engineering Graphics",
    title: "Precision Drafter & Geometry Box Set",
    author: "—",
    publisher: "Camlin",
    price: 349,
    description: "Full metal drafting set — compass, dividers, scale and protractor — built for engineering drawing labs.",
    affiliateLink: "https://www.amazon.in/s?k=engineering+drafter+geometry+box",
    badge: "Recommended by University Syllabus",
    image: "/img/drafter.svg",
    visible: true,
    createdAt: new Date(Date.now() - 1e9).toISOString()
  },
  {
    id: uuid(),
    universityId: vitPune.id,
    branch: "All Branches",
    semester: "Semester 1",
    subject: "General",
    title: "Casio FX-991EX Scientific Calculator",
    author: "—",
    publisher: "Casio",
    price: 1450,
    description: "Engineering-approved scientific calculator with 552 functions, ideal for VIT Pune exams and labs.",
    affiliateLink: "https://www.amazon.in/s?k=casio+fx-991ex",
    badge: "Official University Recommended",
    image: "/img/calculator.svg",
    visible: true,
    createdAt: new Date(Date.now() - 5e8).toISOString()
  },
  {
    id: uuid(),
    universityId: mumbaiUni.id,
    branch: "Information Technology",
    semester: "Semester 4",
    subject: "Database Management Systems",
    title: "Database System Concepts",
    author: "Silberschatz, Korth & Sudarshan",
    publisher: "McGraw Hill",
    price: 899,
    description: "Core DBMS textbook aligned with the Mumbai University IT syllabus, covering relational models through transaction management.",
    affiliateLink: "https://www.amazon.in/s?k=database+system+concepts+silberschatz",
    badge: "Recommended by University Syllabus",
    image: "/img/textbook.svg",
    visible: true,
    createdAt: new Date(Date.now() - 3e8).toISOString()
  }
];

const data = {
  users,
  listings,
  conversations,
  messages,
  universities,
  resources,
  reviews: [
    { id: uuid(), fromUserId: sarah.id, toUserId: alex.id, listingId: listings[2].id, rating: 5, comment: "Smooth transaction, calculator works great!", createdAt: new Date().toISOString() },
    { id: uuid(), fromUserId: david.id, toUserId: alex.id, listingId: listings[3].id, rating: 4, comment: "Good seller, item as described.", createdAt: new Date().toISOString() }
  ],
  saved: [
    { id: uuid(), userId: alex.id, listingId: listings[1].id }
  ],
  notifications: [
    { id: uuid(), userId: alex.id, type: "message", text: "New message from Sarah K.", read: false, createdAt: new Date(Date.now() - 60 * 1000).toISOString() },
    { id: uuid(), userId: alex.id, type: "system", text: "Your Fluke 117 Multimeter listing is trending!", read: true, createdAt: new Date(Date.now() - 86400 * 1000).toISOString() }
  ]
};

// recompute ratings from reviews cleanly
data.users.forEach((u) => {
  const rs = data.reviews.filter((r) => r.toUserId === u.id);
  if (rs.length) {
    u.rating = +(rs.reduce((s, r) => s + r.rating, 0) / rs.length).toFixed(1);
    u.ratingCount = rs.length;
  }
});

fs.mkdirSync(path.join(__dirname, "data"), { recursive: true });
fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));
console.log("Seed complete.");
console.log("Test login → email: alex.r@vit.ac.in | password: password123");
console.log("Other test accounts (same password): sarah.k@vit.ac.in, david.k@vit.ac.in, anjali.r@vit.ac.in, miller@vit.ac.in");
console.log("Developer login → email: dev@pivot.dev | password: password123");
console.log("(New accounts become the Developer role too if they sign up with the code: PIVOT-DEV-2026)");
